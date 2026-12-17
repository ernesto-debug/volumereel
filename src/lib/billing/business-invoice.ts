import type Stripe from 'stripe'
import type postgres from 'postgres'
import { sql } from '../db'
import { CALL_PLAN } from '../call-plan'
import { CHECKOUT_APP_TAG, isPaid } from './fulfill'
import { getStripe, idOf } from './stripe'

// Invoices for buyers who pay as a company: their company name, VAT ID and address on a real Stripe invoice.
//
// At checkout (src/lib/billing/checkout-session.ts) Stripe collects these itself ("I'm purchasing as a business"),
// and the invoice Stripe makes for every purchase carries them. This file is for everyone else: people who paid
// before that, or did not tick the box. From /account they type the details once (POST /api/invoice) and get:
//
//   one invoice per purchase, for exactly what they paid, marked paid out of band (no money moves, and Stripe
//   charges no Invoicing fee for it), dated today, with the original payment date in its description.
//
// Rules this file keeps:
//   - Whose purchase it is comes from the database rows of the signed-in license, never from the request.
//   - A purchase is only invoiced if it was a real Stripe payment of more than $0 that was not refunded.
//     Free access (private/grant-free.mjs, a $0 "comp_" purchase) has nothing to invoice.
//   - One invoice per purchase (table business_invoices, db/invoices.sql). Asking again returns the same one.
//     An invoice voided in the Stripe dashboard (possible only before it was paid) counts as none, so the buyer can
//     ask again. A paid one cannot be changed: a mistake on it is fixed by hand in Stripe (a credit note).
//   - The amount, currency and date come from Stripe's own record of the payment, checked against ours.
//   - Nothing here charges anyone and nothing here sends an email: the invoice is made with auto_advance off and
//     paid out of band, and Stripe sends nothing for either.
//
// No Next.js imports on purpose, so a test script can call these functions with its own database and Stripe client.

type Db = postgres.ISql

// ---- what the buyer types ----------------------------------------------------------------------------

export interface BusinessDetails {
  companyName: string
  /** As typed, cleaned up. null = none given. */
  vatId: string | null
  line1: string
  line2: string | null
  city: string
  postalCode: string | null
  state: string | null
  /** ISO 3166-1 alpha-2, upper case. */
  country: string
}

// Every country Stripe takes in an address, minus the ones it cannot do business with.
const COUNTRY_CODES = (
  'AD AE AF AG AI AL AM AO AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BW BY BZ CA CC CD CF ' +
  'CG CH CI CK CL CM CN CO CR CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG ' +
  'GH GI GL GM GN GP GQ GR GT GU GW GY HK HN HR HT HU ID IE IL IM IN IO IQ IS IT JE JM JO JP KE KG KH KI KM KN KR KW KY ' +
  'KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF ' +
  'NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK ' +
  'SL SM SN SO SR SS ST SV SX SZ TC TD TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG US UY UZ VA VC VE VG VI VN VU WF WS ' +
  'XK YE YT ZA ZM ZW'
).split(' ')
const COUNTRIES: ReadonlySet<string> = new Set(COUNTRY_CODES)

function countryName(code: string): string {
  try {
    return new Intl.DisplayNames(['en'], { type: 'region' }).of(code) ?? code
  } catch {
    return code
  }
}

/** Every country a buyer can pick, by English name. */
export function countryOptions(): { code: string; name: string }[] {
  return COUNTRY_CODES.map((code) => ({ code, name: countryName(code) })).sort((a, b) => a.name.localeCompare(b.name, 'en'))
}

/** Plain text: normal form, no control characters or line breaks, single spaces, trimmed. */
function clean(v: unknown): string {
  if (typeof v !== 'string') return ''
  return v
    .normalize('NFC')
    .replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

export type Checked = { ok: true; details: BusinessDetails } | { ok: false; error: string }

/** The form, checked on the server. Every message is shown to the buyer as is. */
export function validateBusinessDetails(body: unknown): Checked {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return { ok: false, error: 'Bad request.' }
  const b = body as Record<string, unknown>
  const companyName = clean(b.companyName)
  const vatRaw = clean(b.vatId).toUpperCase()
  const line1 = clean(b.line1)
  const line2 = clean(b.line2)
  const city = clean(b.city)
  const postalCode = clean(b.postalCode).toUpperCase()
  const state = clean(b.state)
  const country = clean(b.country).toUpperCase()

  if (companyName.length < 2) return { ok: false, error: 'Add your company name.' }
  if (companyName.length > 100) return { ok: false, error: 'The company name can be 100 characters at most.' }
  if (vatRaw.length > 30) return { ok: false, error: 'The VAT ID can be 30 characters at most.' }
  if (vatRaw && !/^[A-Z0-9][A-Z0-9 .\-/]*$/.test(vatRaw)) return { ok: false, error: 'The VAT ID can only have letters, numbers, spaces, dots, dashes and slashes.' }
  if (line1.length < 2) return { ok: false, error: 'Add the street address.' }
  if (line1.length > 120 || line2.length > 120) return { ok: false, error: 'An address line can be 120 characters at most.' }
  if (!city) return { ok: false, error: 'Add the city.' }
  if (city.length > 80) return { ok: false, error: 'The city can be 80 characters at most.' }
  if (postalCode.length > 20 || (postalCode && !/^[A-Z0-9][A-Z0-9 \-]*$/.test(postalCode))) return { ok: false, error: 'That postal code does not look right.' }
  if (state.length > 80) return { ok: false, error: 'The state or region can be 80 characters at most.' }
  if (!COUNTRIES.has(country)) return { ok: false, error: 'Pick the country.' }

  return {
    ok: true,
    details: { companyName, vatId: vatRaw || null, line1, line2: line2 || null, city, postalCode: postalCode || null, state: state || null, country },
  }
}

// ---- tax IDs -----------------------------------------------------------------------------------------

type TaxIdType = Stripe.CustomerCreateTaxIdParams.Type

/** The prefix an EU VAT number starts with, per country. Greece uses EL. */
const EU_VAT_PREFIX: Record<string, string> = {
  AT: 'AT', BE: 'BE', BG: 'BG', CY: 'CY', CZ: 'CZ', DE: 'DE', DK: 'DK', EE: 'EE', ES: 'ES', FI: 'FI', FR: 'FR', GR: 'EL', HR: 'HR', HU: 'HU',
  IE: 'IE', IT: 'IT', LT: 'LT', LU: 'LU', LV: 'LV', MT: 'MT', NL: 'NL', PL: 'PL', PT: 'PT', RO: 'RO', SE: 'SE', SI: 'SI', SK: 'SK',
}

/** Countries outside the EU whose usual business tax number Stripe knows, and its type there. */
const OTHER_TAX_ID: Record<string, TaxIdType> = {
  GB: 'gb_vat', CH: 'ch_vat', NO: 'no_vat', IS: 'is_vat', LI: 'li_vat', AU: 'au_abn', NZ: 'nz_gst', IN: 'in_gst', SG: 'sg_gst',
  ZA: 'za_vat', AE: 'ae_trn', SA: 'sa_vat', TR: 'tr_tin', UA: 'ua_vat', MX: 'mx_rfc', US: 'us_ein',
}

const compact = (v: string) => v.toUpperCase().replace(/[\s.\-/]/g, '')

/**
 * The Stripe tax ID for what the buyer typed, or null when Stripe has no type for that country (the number then goes on
 * the invoice as a plain "Tax ID" line instead). EU numbers get their country prefix if it was left off.
 */
export function taxIdFor(country: string, raw: string): { type: TaxIdType; value: string } | null {
  const prefix = EU_VAT_PREFIX[country]
  if (prefix) {
    let v = compact(raw)
    if (country === 'GR' && v.startsWith('GR')) v = `EL${v.slice(2)}`
    return { type: 'eu_vat', value: v.startsWith(prefix) ? v : `${prefix}${v}` }
  }
  const type = OTHER_TAX_ID[country]
  if (!type) return null
  if (type === 'gb_vat') {
    const v = compact(raw)
    return { type, value: v.startsWith('GB') ? v : `GB${v}` }
  }
  // These keep their own punctuation ("CHE-123.456.789 MWST", "12-3456789"); Stripe checks the format.
  if (type === 'ch_vat' || type === 'li_vat' || type === 'in_gst' || type === 'mx_rfc' || type === 'us_ein') return { type, value: raw.trim() }
  return { type, value: compact(raw) }
}

/** The buyer gave details Stripe will not take (a VAT ID in the wrong format). The message is for the buyer. */
export class DetailsError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'DetailsError'
  }
}

const stripeCode = (err: unknown) => (err && typeof err === 'object' && 'code' in err ? String((err as { code?: unknown }).code ?? '') : '')

/**
 * Puts the company details on the Stripe customer: name, address, and exactly the tax ID the buyer gave (any other
 * tax ID on the customer is removed, so the invoice shows only that one). Returns the invoice's custom fields: a
 * "Tax ID" line when Stripe has no tax ID type for the country. Throws DetailsError for a VAT ID Stripe refuses,
 * before anything on the customer was changed.
 */
export async function applyBusinessDetails(stripe: Stripe, customerId: string, d: BusinessDetails): Promise<{ name: string; value: string }[]> {
  const wanted = d.vatId ? taxIdFor(d.country, d.vatId) : null
  const same = (t: { type: string; value: string }) => wanted != null && t.type === wanted.type && compact(t.value) === compact(wanted.value)
  const have = (await stripe.customers.listTaxIds(customerId, { limit: 50 })).data

  if (wanted && !have.some(same)) {
    try {
      await stripe.customers.createTaxId(customerId, wanted)
    } catch (err) {
      if (stripeCode(err) === 'tax_id_invalid') {
        throw new DetailsError(`That VAT ID does not look right for ${countryName(d.country)}. Check it, or leave it empty.`)
      }
      throw err
    }
  }
  for (const t of have) if (!same(t)) await stripe.customers.deleteTaxId(customerId, t.id)

  await stripe.customers.update(customerId, {
    name: d.companyName,
    business_name: d.companyName,
    address: { line1: d.line1, line2: d.line2 ?? '', city: d.city, postal_code: d.postalCode ?? '', state: d.state ?? '', country: d.country },
  })
  return d.vatId && !wanted ? [{ name: 'Tax ID', value: d.vatId }] : []
}

// ---- purchases ---------------------------------------------------------------------------------------

export type InvoiceKind = 'lifetime' | 'pack' | 'call_addon'

export interface InvoiceablePurchase {
  sessionId: string
  kind: InvoiceKind
  /** What it was, for the buyer: "Lifetime access", "Live group call". */
  label: string
  amountCents: number
  currency: string
  /** When we recorded the payment, in seconds. */
  paidAtSec: number
}

/**
 * The purchases of this license that can have an invoice, oldest first: paid through Stripe (a cs_ session),
 * more than $0, not refunded. The live call bought on its own lives in call_signups, not purchases.
 */
export async function invoiceablePurchases(licenseKey: string, db: Db = sql): Promise<InvoiceablePurchase[]> {
  return db<InvoiceablePurchase[]>`
    select * from (
      select p.stripe_session_id as "sessionId", p.kind,
             case when p.kind = 'pack' then 'Reaction pack' || coalesce(': ' || k.name, '')
                  when exists (select 1 from call_signups c where c.stripe_session_id = p.stripe_session_id) then 'Lifetime access + group call'
                  else 'Lifetime access' end as label,
             p.amount_cents::int as "amountCents", lower(p.currency) as currency, extract(epoch from p.created_at)::float8 as "paidAtSec"
      from purchases p left join packs k on k.id = p.pack_id
      where p.license_key = ${licenseKey} and p.status = 'paid' and p.amount_cents > 0 and left(p.stripe_session_id, 3) = 'cs_'
      union all
      select c.stripe_session_id, 'call_addon', 'Live group call', c.amount_cents::int, 'usd', extract(epoch from c.registered_at)::float8
      from call_signups c
      where c.license_key = ${licenseKey} and c.status = 'registered' and c.source = 'addon' and c.amount_cents > 0 and left(c.stripe_session_id, 3) = 'cs_'
    ) t
    order by "paidAtSec"
  `
}

/** Stripe's record of a purchase, checked against ours. */
export interface PaidRecord {
  sessionId: string
  customerId: string
  amountCents: number
  currency: string
  paidAtSec: number
  /** The line on the invoice: the product name the buyer paid for. */
  label: string
  /** The invoice Stripe made at checkout. hasTaxId = it already shows a company's tax ID. */
  checkoutInvoice: { id: string; number: string | null; hasTaxId: boolean } | null
}

const FALLBACK_LINE: Record<InvoiceKind, string> = {
  lifetime: 'VolumeReel lifetime access',
  pack: 'VolumeReel reaction pack',
  call_addon: CALL_PLAN.addonStripeName,
}

/** Reads the paid Checkout session from Stripe and makes sure it is this license's real, paid VolumeReel payment. */
export async function loadPaidRecord(stripe: Stripe, p: InvoiceablePurchase, licenseKey: string): Promise<PaidRecord> {
  const s = await stripe.checkout.sessions.retrieve(p.sessionId, { expand: ['invoice'] })
  const meta = s.metadata ?? {}
  if (meta.app !== CHECKOUT_APP_TAG || s.mode !== 'payment' || !isPaid(s)) throw new Error('not a paid VolumeReel checkout')
  // Sessions from the site carry the license they were bought for. The shared call link carries none: its seat was
  // given to this license by the email paid with, which is how the call_signups row got here.
  if (meta.license_key && meta.license_key !== licenseKey) throw new Error('checkout belongs to another license')
  if ((s.amount_total ?? -1) !== p.amountCents) throw new Error('amount on Stripe differs from our records')

  const inv = s.invoice && typeof s.invoice === 'object' ? s.invoice : null
  let customerId = idOf(s.customer)
  if (!customerId) {
    // Every checkout since launch creates a customer (customer_creation: 'always'); this is a fallback only.
    const c = await stripe.customers.create(
      { email: s.customer_details?.email ?? undefined, metadata: { app: CHECKOUT_APP_TAG, checkout_session: s.id } },
      { idempotencyKey: `vr-business-invoice-customer-${s.id}` },
    )
    customerId = c.id
  }
  return {
    sessionId: s.id,
    customerId,
    amountCents: s.amount_total ?? p.amountCents,
    currency: (s.currency ?? p.currency).toLowerCase(),
    paidAtSec: inv?.status_transitions?.paid_at ?? Math.floor(p.paidAtSec),
    label: inv?.lines?.data?.[0]?.description?.trim() || FALLBACK_LINE[p.kind],
    checkoutInvoice: inv ? { id: inv.id!, number: inv.number ?? null, hasTaxId: Boolean(inv.customer_tax_ids?.length) } : null,
  }
}

const longDate = (sec: number) => new Intl.DateTimeFormat('en-US', { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(sec * 1000))

/** The text at the top of the invoice. Plain words: it is read by the buyer's accountant. */
export function invoiceMemo(paid: Pick<PaidRecord, 'paidAtSec' | 'checkoutInvoice'>): string {
  const replaces = paid.checkoutInvoice?.number ? ` It replaces invoice ${paid.checkoutInvoice.number} for the same payment, with your company details added.` : ''
  return `Paid in full on ${longDate(paid.paidAtSec)} through Stripe. Nothing is due.${replaces}`
}

/**
 * The business invoices already on Stripe for this purchase: the one an earlier, unfinished request made (if any),
 * and how many were voided (by hand, to correct one). The count keeps each new attempt's idempotency key fresh.
 */
async function findEarlier(stripe: Stripe, paid: PaidRecord): Promise<{ live: Stripe.Invoice | null; voided: number }> {
  const list = await stripe.invoices.list({ customer: paid.customerId, limit: 100 })
  const ours = list.data.filter((i) => i.metadata?.kind === 'business_invoice' && i.metadata?.checkout_session === paid.sessionId)
  return { live: ours.find((i) => i.status !== 'void') ?? null, voided: ours.filter((i) => i.status === 'void').length }
}

/**
 * Makes (or finishes) the invoice for one paid purchase and returns it paid. Safe to run again after a failure at
 * any step: it carries on with the invoice it already made. `onDraft` stores the new invoice's id right away.
 */
export async function issueOnStripe(
  stripe: Stripe,
  paid: PaidRecord,
  customFields: { name: string; value: string }[],
  knownInvoiceId: string | null,
  licenseKey: string,
  onDraft: (invoiceId: string) => Promise<void>,
): Promise<Stripe.Invoice> {
  let inv: Stripe.Invoice | null = knownInvoiceId ? await stripe.invoices.retrieve(knownInvoiceId) : null
  if (inv && (inv.status === 'void' || idOf(inv.customer) !== paid.customerId)) inv = null
  const earlier = inv ? null : await findEarlier(stripe, paid)
  if (earlier?.live) inv = earlier.live
  if (!inv) {
    inv = await stripe.invoices.create(
      {
        customer: paid.customerId,
        currency: paid.currency,
        // Never charged: auto_advance off means Stripe does not try to collect it, send it or advance it by itself,
        // and it is marked paid out of band right after it is finalized. charge_automatically (not send_invoice) so
        // Stripe needs no email to make it and the PDF shows no due date.
        collection_method: 'charge_automatically',
        auto_advance: false,
        pending_invoice_items_behavior: 'exclude',
        description: invoiceMemo(paid),
        metadata: {
          app: CHECKOUT_APP_TAG,
          kind: 'business_invoice',
          checkout_session: paid.sessionId,
          license_key: licenseKey,
          ...(paid.checkoutInvoice ? { replaces_invoice: paid.checkoutInvoice.id } : {}),
        },
      },
      // A request that died after Stripe made the invoice but before we stored its id gets the same invoice back.
      { idempotencyKey: `vr-business-invoice-${paid.sessionId}-${paid.customerId}${earlier?.voided ? `-${earlier.voided}` : ''}` },
    )
  }
  await onDraft(inv.id!)

  if (inv.status === 'draft') {
    await stripe.invoices.update(inv.id!, { custom_fields: customFields.length ? customFields : '' })
    if (!inv.lines?.data?.length) {
      await stripe.invoiceItems.create(
        { customer: paid.customerId, invoice: inv.id!, amount: paid.amountCents, currency: paid.currency, description: paid.label },
        { idempotencyKey: `vr-business-invoice-item-${inv.id}` },
      )
    }
    inv = await stripe.invoices.retrieve(inv.id!)
    // Never finalize anything but exactly what was paid.
    if (inv.total !== paid.amountCents || inv.currency !== paid.currency || (inv.lines?.data?.length ?? 0) !== 1) {
      throw new Error(`draft ${inv.id} does not match the payment`)
    }
    inv = await stripe.invoices.finalizeInvoice(inv.id!, { auto_advance: false })
  }
  if (inv.status === 'open') inv = await stripe.invoices.pay(inv.id!, { paid_out_of_band: true })
  if (inv.status !== 'paid') throw new Error(`invoice ${inv.id} is ${inv.status}`)
  return inv
}

// ---- the database side: one invoice per purchase -------------------------------------------------------

type Claim = { state: 'issued'; invoiceId: string } | { state: 'busy' } | { state: 'mine'; invoiceId: string | null }

/** Takes this purchase's row for this request. 'busy' = another request is working on it right now. */
async function claim(db: Db, p: InvoiceablePurchase, licenseKey: string): Promise<Claim> {
  await db`
    insert into business_invoices (stripe_session_id, license_key, amount_cents, currency)
    values (${p.sessionId}, ${licenseKey}, ${p.amountCents}, ${p.currency})
    on conflict (stripe_session_id) do nothing
  `
  const [row] = await db<{ licenseKey: string; status: string; invoiceId: string | null }[]>`
    select license_key as "licenseKey", status, stripe_invoice_id as "invoiceId" from business_invoices where stripe_session_id = ${p.sessionId}
  `
  if (!row || row.licenseKey !== licenseKey) throw new Error('business invoice row belongs to another license')
  if (row.status === 'issued' && row.invoiceId) return { state: 'issued', invoiceId: row.invoiceId }
  const [leased] = await db<{ invoiceId: string | null }[]>`
    update business_invoices set lease_until = now() + interval '90 seconds'
    where stripe_session_id = ${p.sessionId} and status = 'started' and (lease_until is null or lease_until < now())
    returning stripe_invoice_id as "invoiceId"
  `
  return leased ? { state: 'mine', invoiceId: leased.invoiceId } : { state: 'busy' }
}

export interface InvoiceLink {
  number: string | null
  pdfUrl: string | null
  hostedUrl: string | null
}

export const linkOf = (inv: Stripe.Invoice): InvoiceLink => ({ number: inv.number ?? null, pdfUrl: inv.invoice_pdf ?? null, hostedUrl: inv.hosted_invoice_url ?? null })

export interface IssuedInvoice extends InvoiceLink {
  label: string
  paidAtSec: number
  amountCents: number
  currency: string
  /** new = made now. existing = made before (asking again never makes a second one). busy = another request is making it. */
  state: 'new' | 'existing' | 'busy'
}

export type IssueResult = { ok: true; invoices: IssuedInvoice[] } | { ok: false; status: 400 | 403; error: string }

export interface IssueDeps {
  db?: Db
  stripe?: Stripe
  /** For tests: Stripe's record of a purchase, instead of reading the Checkout session. */
  load?: (stripe: Stripe, p: InvoiceablePurchase, licenseKey: string) => Promise<PaidRecord>
}

/**
 * Makes the business invoice for every paid purchase of this license that does not have one yet, and returns all of
 * them. The license must come from the signed cookie of an active license (the caller checks).
 */
export async function issueBusinessInvoices(licenseKey: string, details: BusinessDetails, deps: IssueDeps = {}): Promise<IssueResult> {
  const db = deps.db ?? sql
  const purchases = await invoiceablePurchases(licenseKey, db)
  if (!purchases.length) {
    return { ok: false, status: 403, error: 'There is no payment on this account to put on an invoice. Access that was given for free has no invoice.' }
  }
  const stripe = deps.stripe ?? getStripe()
  const load = deps.load ?? loadPaidRecord
  /** The details go on each Stripe customer once per request. */
  const applied = new Map<string, Promise<{ name: string; value: string }[]>>()
  const out: IssuedInvoice[] = []

  for (const p of purchases) {
    const base = { label: p.label, paidAtSec: p.paidAtSec, amountCents: p.amountCents, currency: p.currency }
    let c = await claim(db, p, licenseKey)
    if (c.state === 'issued') {
      const existing = await stripe.invoices.retrieve(c.invoiceId)
      if (existing.status !== 'void') {
        out.push({ ...base, ...linkOf(existing), state: 'existing' })
        continue
      }
      // Voided in the Stripe dashboard (it never got paid out of band): this purchase may get a new one.
      await db`update business_invoices set status = 'started', stripe_invoice_id = null, issued_at = null where stripe_session_id = ${p.sessionId} and stripe_invoice_id = ${c.invoiceId}`
      c = await claim(db, p, licenseKey)
      if (c.state === 'issued') {
        out.push({ ...base, ...linkOf(await stripe.invoices.retrieve(c.invoiceId)), state: 'existing' })
        continue
      }
    }
    if (c.state === 'busy') {
      out.push({ ...base, number: null, pdfUrl: null, hostedUrl: null, state: 'busy' })
      continue
    }
    try {
      const paid = await load(stripe, p, licenseKey)
      let inv: Stripe.Invoice
      if (!c.invoiceId && paid.checkoutInvoice?.hasTaxId) {
        // Bought with "I'm purchasing as a business" ticked: the invoice from checkout already has the company on it.
        inv = await stripe.invoices.retrieve(paid.checkoutInvoice.id)
      } else {
        let fields = applied.get(paid.customerId)
        if (!fields) {
          fields = applyBusinessDetails(stripe, paid.customerId, details)
          applied.set(paid.customerId, fields)
        }
        const customFields = await fields
        inv = await issueOnStripe(stripe, paid, customFields, c.invoiceId, licenseKey, async (id) => {
          await db`update business_invoices set stripe_invoice_id = ${id}, stripe_customer_id = ${paid.customerId} where stripe_session_id = ${p.sessionId}`
        })
      }
      await db`
        update business_invoices
        set status = 'issued', stripe_invoice_id = ${inv.id!}, stripe_customer_id = ${paid.customerId}, issued_at = now(), lease_until = null
        where stripe_session_id = ${p.sessionId}
      `
      out.push({ ...base, ...linkOf(inv), state: 'new' })
    } catch (err) {
      await db`update business_invoices set lease_until = null where stripe_session_id = ${p.sessionId} and status = 'started'`.catch(() => {})
      if (err instanceof DetailsError) return { ok: false, status: 400, error: err.message }
      throw err
    }
  }
  return { ok: true, invoices: out }
}

// ---- links for the pages ------------------------------------------------------------------------------

export interface PurchaseInvoice extends InvoiceablePurchase {
  invoice: InvoiceLink | null
  /** The invoice shows a company: a business invoice was made, or the buyer ticked the business box at checkout. */
  business: boolean
}

/**
 * Every invoiceable purchase of this license with the invoice to give for it: the business invoice when one was made,
 * otherwise the one Stripe made at checkout. Also the country paid from, to start the form on. Never throws on a
 * Stripe error: that purchase just has no link.
 */
export async function accountInvoices(licenseKey: string, deps: { db?: Db; stripe?: Stripe } = {}): Promise<{ purchases: PurchaseInvoice[]; country: string | null }> {
  const db = deps.db ?? sql
  const purchases = await invoiceablePurchases(licenseKey, db)
  if (!purchases.length) return { purchases: [], country: null }
  const stripe = deps.stripe ?? getStripe()
  const rows = await db<{ sessionId: string; invoiceId: string }[]>`
    select stripe_session_id as "sessionId", stripe_invoice_id as "invoiceId"
    from business_invoices where license_key = ${licenseKey} and status = 'issued' and stripe_invoice_id is not null
  `
  const list = await Promise.all(
    purchases.map(async (p): Promise<PurchaseInvoice & { country?: string | null }> => {
      try {
        const issued = rows.find((r) => r.sessionId === p.sessionId)
        const made = issued ? await stripe.invoices.retrieve(issued.invoiceId) : null
        if (made && made.status !== 'void') return { ...p, invoice: linkOf(made), business: true }
        const s = await stripe.checkout.sessions.retrieve(p.sessionId, { expand: ['invoice'] })
        const inv = s.invoice && typeof s.invoice === 'object' ? s.invoice : null
        return { ...p, invoice: inv ? linkOf(inv) : null, business: Boolean(inv?.customer_tax_ids?.length), country: s.customer_details?.address?.country ?? null }
      } catch (err) {
        console.error('[invoice] links', err instanceof Error ? err.message : 'error')
        return { ...p, invoice: null, business: false }
      }
    }),
  )
  const country = list.map((p) => p.country).filter((c): c is string => Boolean(c && COUNTRIES.has(c))).at(-1) ?? null
  return {
    purchases: list.map((p) => ({ sessionId: p.sessionId, kind: p.kind, label: p.label, amountCents: p.amountCents, currency: p.currency, paidAtSec: p.paidAtSec, invoice: p.invoice, business: p.business })),
    country,
  }
}

/** The PDF of the invoice for this license's most recent purchase (for "Download invoice" right after paying), or null. */
export async function latestInvoicePdf(licenseKey: string, deps: { db?: Db; stripe?: Stripe } = {}): Promise<string | null> {
  const db = deps.db ?? sql
  const latest = (await invoiceablePurchases(licenseKey, db)).at(-1)
  if (!latest) return null
  const stripe = deps.stripe ?? getStripe()
  const [issued] = await db<{ invoiceId: string }[]>`
    select stripe_invoice_id as "invoiceId" from business_invoices
    where stripe_session_id = ${latest.sessionId} and license_key = ${licenseKey} and status = 'issued' and stripe_invoice_id is not null
  `
  const made = issued ? await stripe.invoices.retrieve(issued.invoiceId) : null
  const inv =
    made && made.status !== 'void'
      ? made
      : await stripe.checkout.sessions.retrieve(latest.sessionId, { expand: ['invoice'] }).then((s) => (s.invoice && typeof s.invoice === 'object' ? s.invoice : null))
  return inv?.invoice_pdf ?? inv?.hosted_invoice_url ?? null
}
