import { licenseFromRequestCookies } from '@/lib/billing/license'
import { issueBusinessInvoices, validateBusinessDetails } from '@/lib/billing/business-invoice'
import { stripeConfigured } from '@/lib/billing/stripe'
import { sameOrigin } from '@/lib/security/origin'
import { clientTag, hit, LIMITS } from '@/lib/security/ratelimit'

// POST { companyName, vatId, line1, line2, city, postalCode, state, country } -> { ok: true, invoices: [...] }
// "Get an invoice" on /account: an invoice with the buyer's company details for each purchase they paid for
// (src/lib/billing/business-invoice.ts). One per purchase: asking again returns the same invoices.
//
// Who may call it: a browser holding the signed license cookie of an active license. The purchases invoiced are that
// license's own, read from the database. Nothing in the body says whose they are or which one: there is no id to change.

const HEADERS = { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' }
const fail = (error: string, status: number, extra: Record<string, string> = {}) => Response.json({ error }, { status, headers: { ...HEADERS, ...extra } })

/** The form at its longest is under 1 KB of JSON. */
const MAX_BODY_BYTES = 8 * 1024

export async function POST(req: Request) {
  if (!sameOrigin(req)) return fail('Bad request.', 403)
  if (!(req.headers.get('content-type') ?? '').toLowerCase().startsWith('application/json')) return fail('Bad request.', 415)
  if (!stripeConfigured()) return fail('Invoices are not set up yet.', 503)

  try {
    // Counted per address before the license is looked up, so a flood without a cookie costs one cheap query each.
    const ip = await hit(`invoice:ip:${clientTag(req.headers)}`, LIMITS.invoiceIp)
    if (!ip.ok) return fail('Too many tries. Wait a little and try again.', 429, { 'Retry-After': String(ip.resetSec) })

    const lic = await licenseFromRequestCookies()
    if (!lic) return fail('Sign in first, with the email you paid with.', 401)

    const rate = await hit(`invoice:${lic.key}`, LIMITS.invoice)
    if (!rate.ok) return fail('Too many tries. Wait a little and try again.', 429, { 'Retry-After': String(rate.resetSec) })

    const declared = Number(req.headers.get('content-length') ?? '0')
    if (declared > MAX_BODY_BYTES) return fail('That is too long.', 413)
    const raw = await req.text()
    if (Buffer.byteLength(raw) > MAX_BODY_BYTES) return fail('That is too long.', 413)
    let body: unknown
    try {
      body = JSON.parse(raw)
    } catch {
      return fail('Bad request.', 400)
    }

    const checked = validateBusinessDetails(body)
    if (!checked.ok) return fail(checked.error, 400)

    const result = await issueBusinessInvoices(lic.key, checked.details)
    if (!result.ok) return fail(result.error, result.status)
    // Only what the buyer needs to see: no Stripe ids, no customer ids.
    const invoices = result.invoices.map((i) => ({
      label: i.label,
      paidAtSec: i.paidAtSec,
      amountCents: i.amountCents,
      currency: i.currency,
      number: i.number,
      pdfUrl: i.pdfUrl,
      hostedUrl: i.hostedUrl,
      state: i.state,
    }))
    return Response.json({ ok: true, invoices }, { headers: HEADERS })
  } catch (err) {
    // A limit that cannot be counted, the database or Stripe being down: nothing is half shown. A retry carries on safely.
    console.error('[invoice] issue', err instanceof Error ? err.message : 'error')
    return fail('Something went wrong on our side. Try again in a minute.', 500)
  }
}
