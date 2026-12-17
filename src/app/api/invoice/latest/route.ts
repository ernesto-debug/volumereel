import type { NextRequest } from 'next/server'
import { licenseFromRequestCookies } from '@/lib/billing/license'
import { latestInvoicePdf } from '@/lib/billing/business-invoice'
import { stripeConfigured } from '@/lib/billing/stripe'
import { clientTag, hit, LIMITS } from '@/lib/security/ratelimit'

// GET /api/invoice/latest: the "Download invoice" link right after paying (the library's welcome banner, /call/seat).
// It sends the signed-in buyer to the PDF of the invoice for their own most recent purchase: the one with their
// company details if they asked for one, otherwise the one Stripe made at checkout.
// The license comes from the signed cookie; nothing in the request picks the purchase. Every redirect is a fixed path
// on this site or the URL Stripe gave for that invoice.

const to = (location: string) => new Response(null, { status: 303, headers: { Location: location, 'Cache-Control': 'private, no-store', 'Referrer-Policy': 'no-referrer' } })

export async function GET(req: NextRequest) {
  const origin = req.nextUrl.origin
  try {
    if (!stripeConfigured()) return to(`${origin}/account`)
    // Each one asks Stripe, so one address only gets a few. If it cannot be counted, nothing is looked up.
    if (!(await hit(`invoicelink:${clientTag(req.headers)}`, LIMITS.invoiceLinkIp)).ok) return to(`${origin}/account`)
    const lic = await licenseFromRequestCookies()
    if (!lic) return to(`${origin}/signin?next=/account`)
    const pdf = await latestInvoicePdf(lic.key)
    // Not there yet (Stripe makes it a moment after the payment) or none: the account page lists every invoice.
    return to(pdf && pdf.startsWith('https://') ? pdf : `${origin}/account#invoices`)
  } catch (err) {
    console.error('[invoice] latest', err instanceof Error ? err.message : 'error')
    return to(`${origin}/account#invoices`)
  }
}
