'use client'

import { useId, useState } from 'react'
import { useRouter } from 'next/navigation'

interface Made {
  label: string
  number: string | null
  pdfUrl: string | null
  hostedUrl: string | null
  state: 'new' | 'existing' | 'busy'
}

const INPUT = 'mt-1.5 block h-12 w-full min-w-0 rounded-2xl bg-bg px-4 text-[16px] ring-1 ring-line-2 outline-none placeholder:text-ink-3 focus:ring-ink/40'
const LABEL = 'block text-[13px] font-medium text-ink-2'
const QUIET = 'rounded-full bg-hover px-3.5 py-1.5 text-[13px] font-medium text-ink ring-1 ring-line-2 hover:bg-white/8'

/**
 * "Get an invoice" on /account: the company name, VAT ID and address for an invoice of what they already paid.
 * It posts to /api/invoice, which reads whose purchases they are from the signed license cookie. Every check that
 * matters is on the server; the `required` attributes here only save a round trip.
 * `canRequest` = at least one purchase has no invoice with company details yet. After a success the server card
 * refreshes and shows the new links; this keeps the confirmation on screen while it does.
 */
export function BusinessInvoiceForm({ countries, defaultCountry, canRequest }: { countries: { code: string; name: string }[]; defaultCountry: string | null; canRequest: boolean }) {
  const id = useId()
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [made, setMade] = useState<Made[] | null>(null)

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    const text = (k: string) => String(f.get(k) ?? '')
    setBusy(true)
    setErr(null)
    try {
      const r = await fetch('/api/invoice', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({
          companyName: text('companyName'),
          vatId: text('vatId'),
          line1: text('line1'),
          line2: text('line2'),
          city: text('city'),
          postalCode: text('postalCode'),
          state: text('state'),
          country: text('country'),
        }),
      })
      const d = (await r.json().catch(() => ({}))) as { ok?: unknown; invoices?: Made[]; error?: unknown }
      if (r.ok && d.ok === true && Array.isArray(d.invoices)) {
        setMade(d.invoices)
        setOpen(false)
        router.refresh()
      } else setErr(typeof d.error === 'string' && d.error ? d.error : 'Could not make the invoice. Try again.')
    } catch {
      setErr('Could not reach the server. Check your connection.')
    } finally {
      setBusy(false)
    }
  }

  if (made) {
    return (
      <div role="status" className="border-t border-line px-5 py-5">
        <div className="text-[14.5px] font-medium">Your invoice is ready</div>
        <ul className="mt-2 space-y-1.5 text-[14px]">
          {made.map((m, i) => (
            <li key={i} className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="text-ink-2">{m.label}</span>
              {m.pdfUrl ? (
                <>
                  <a href={m.pdfUrl} target="_blank" rel="noopener noreferrer" className="text-ink underline decoration-line-2 underline-offset-4 hover:decoration-ink">
                    Download {m.number ?? 'invoice'}
                  </a>
                  {m.hostedUrl && (
                    <a href={m.hostedUrl} target="_blank" rel="noopener noreferrer" className="text-ink-2 underline decoration-line-2 underline-offset-4 hover:text-ink">
                      Receipt
                    </a>
                  )}
                </>
              ) : (
                <span className="text-ink-3">{m.state === 'busy' ? 'Still being made. Open this page again in a minute.' : 'Not ready yet. Open this page again in a minute.'}</span>
              )}
            </li>
          ))}
        </ul>
      </div>
    )
  }

  if (!canRequest) return null

  if (!open) {
    return (
      <div className="flex flex-col gap-3 border-t border-line px-5 py-5 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-[14px] text-ink-2">Paying as a company? Get an invoice with your company name, VAT ID and address.</p>
        <button type="button" onClick={() => setOpen(true)} className={`shrink-0 cursor-pointer self-start sm:self-auto ${QUIET}`}>
          Get an invoice
        </button>
      </div>
    )
  }

  return (
    <form onSubmit={submit} noValidate className="border-t border-line px-5 py-5">
      <div className="text-[14.5px] font-medium">Company details for your invoice</div>
      <p className="mt-0.5 text-[13.5px] text-ink-3">One invoice per purchase, for what you paid. Check the details first: an invoice can’t be changed once it’s made.</p>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label htmlFor={`${id}-co`} className={LABEL}>
            Company name
          </label>
          <input id={`${id}-co`} name="companyName" required autoComplete="organization" maxLength={100} className={INPUT} />
        </div>
        <div className="sm:col-span-2">
          <label htmlFor={`${id}-vat`} className={LABEL}>
            VAT ID <span className="font-normal text-ink-3">(optional)</span>
          </label>
          <input id={`${id}-vat`} name="vatId" autoCapitalize="characters" spellCheck={false} maxLength={30} placeholder="DE123456789" className={INPUT} />
        </div>
        <div className="sm:col-span-2">
          <label htmlFor={`${id}-l1`} className={LABEL}>
            Address
          </label>
          <input id={`${id}-l1`} name="line1" required autoComplete="address-line1" maxLength={120} className={INPUT} />
        </div>
        <div className="sm:col-span-2">
          <label htmlFor={`${id}-l2`} className={LABEL}>
            Address line 2 <span className="font-normal text-ink-3">(optional)</span>
          </label>
          <input id={`${id}-l2`} name="line2" autoComplete="address-line2" maxLength={120} className={INPUT} />
        </div>
        <div>
          <label htmlFor={`${id}-city`} className={LABEL}>
            City
          </label>
          <input id={`${id}-city`} name="city" required autoComplete="address-level2" maxLength={80} className={INPUT} />
        </div>
        <div>
          <label htmlFor={`${id}-zip`} className={LABEL}>
            Postal code
          </label>
          <input id={`${id}-zip`} name="postalCode" autoComplete="postal-code" maxLength={20} className={INPUT} />
        </div>
        <div>
          <label htmlFor={`${id}-st`} className={LABEL}>
            State or region <span className="font-normal text-ink-3">(optional)</span>
          </label>
          <input id={`${id}-st`} name="state" autoComplete="address-level1" maxLength={80} className={INPUT} />
        </div>
        <div>
          <label htmlFor={`${id}-cc`} className={LABEL}>
            Country
          </label>
          <select id={`${id}-cc`} name="country" required autoComplete="country" defaultValue={defaultCountry ?? ''} className={`${INPUT} cursor-pointer`}>
            <option value="" disabled>
              Pick one
            </option>
            {countries.map((c) => (
              <option key={c.code} value={c.code}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div className="mt-5 flex flex-wrap items-center gap-3">
        <button type="submit" disabled={busy} className="h-10 cursor-pointer rounded-full bg-ink px-5 text-[14px] font-medium text-bg hover:bg-ink/85 disabled:cursor-wait disabled:opacity-60">
          {busy ? 'Making it…' : 'Make my invoice'}
        </button>
        <button type="button" onClick={() => { setOpen(false); setErr(null) }} className={`cursor-pointer ${QUIET}`}>
          Cancel
        </button>
      </div>
      <p role="alert" aria-live="polite" className="mt-2 min-h-[20px] text-[13px] text-red-500">
        {err}
      </p>
    </form>
  )
}
