import type { CurrentLicense } from '@/lib/billing/license'
import { accountInvoices, countryOptions } from '@/lib/billing/business-invoice'
import { BusinessInvoiceForm } from './BusinessInvoiceForm'

const money = (cents: number, currency: string) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: currency.toUpperCase(), minimumFractionDigits: cents % 100 ? 2 : 0 }).format(cents / 100)
const day = (sec: number) => new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(sec * 1000))

/**
 * The "Invoices" card on /account. Server component: it reads this license's paid purchases and asks Stripe for the
 * invoice of each (the business invoice when there is one, else the one from checkout), so the links are always fresh.
 *   - nothing paid (free access, or nothing bought yet): nothing
 *   - otherwise: one row per purchase with its invoice, and "Get an invoice" while a purchase has no company details on it
 * Rendered inside its own Suspense boundary: it waits on Stripe.
 */
export async function InvoicesCard({ lic }: { lic: CurrentLicense }) {
  let data
  try {
    data = await accountInvoices(lic.key)
  } catch (err) {
    console.error('[invoice] card', err instanceof Error ? err.message : 'error')
    return null
  }
  if (!data.purchases.length) return null

  return (
    <section id="invoices" aria-labelledby="invoices-title" className="mt-5 scroll-mt-24 rounded-2xl bg-card ring-1 ring-line">
      <h2 id="invoices-title" className="px-5 pt-5 text-[15px] font-semibold">
        Invoices
      </h2>
      <ul className="mt-2 divide-y divide-line">
        {data.purchases.map((p, i) => (
          <li key={i} className="flex flex-col gap-2 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
            <div className="min-w-0">
              <div className="text-[14.5px]">{p.label}</div>
              <div className="num text-[13px] text-ink-3">
                {day(p.paidAtSec)} · {money(p.amountCents, p.currency)}
                {p.business ? ' · With your company details' : ''}
              </div>
            </div>
            {p.invoice?.pdfUrl ? (
              <div className="flex shrink-0 items-center gap-3 self-start sm:self-auto">
                {/* Stripe's page for the invoice says "Invoice paid" and has the receipt: the proof of payment. */}
                {p.invoice.hostedUrl && (
                  <a href={p.invoice.hostedUrl} target="_blank" rel="noopener noreferrer" className="text-[13px] text-ink-2 underline decoration-line-2 underline-offset-4 hover:text-ink">
                    Receipt
                  </a>
                )}
                <a
                  href={p.invoice.pdfUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="rounded-full bg-hover px-3.5 py-1.5 text-[13px] font-medium text-ink ring-1 ring-line-2 hover:bg-white/8"
                >
                  Download invoice
                </a>
              </div>
            ) : (
              <span className="shrink-0 text-[13px] text-ink-3">Not ready yet</span>
            )}
          </li>
        ))}
      </ul>
      <BusinessInvoiceForm countries={countryOptions()} defaultCountry={data.country} canRequest={data.purchases.some((p) => !p.business)} />
    </section>
  )
}
