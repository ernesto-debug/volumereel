'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import type { Format } from '@/lib/queries'
import type { StoreApp } from '@/app/api/appsearch/route'
import { compact, outlier } from '@/lib/fmt'
import { BuyCta } from '@/components/landing/BuyCta'

interface Saved {
  app: StoreApp | null
  niche: string | null
  picks: string[]
}

const KEY = 'opreels:onboarding'
const STEPS = ['Your app', 'Your niche', 'Formats', 'Ready']

/** Four short steps: find your app, confirm the niche, pick formats you'd make, see your plan. */
export function Onboarding({ niches }: { niches: string[] }) {
  const [step, setStep] = useState(0)
  const [s, setS] = useState<Saved>({ app: null, niche: null, picks: [] })

  useEffect(() => {
    try {
      const raw = localStorage.getItem(KEY)
      if (raw) setS(JSON.parse(raw))
    } catch {}
  }, [])
  const save = (p: Partial<Saved>) => {
    const next = { ...s, ...p }
    setS(next)
    try {
      localStorage.setItem(KEY, JSON.stringify(next))
    } catch {}
  }

  return (
    <div className="mx-auto max-w-3xl pt-6">
      <div className="mb-10 flex items-center gap-2">
        {STEPS.map((label, i) => (
          <button
            key={label}
            onClick={() => i < step && setStep(i)}
            disabled={i > step}
            className="flex flex-1 flex-col gap-2 text-left disabled:cursor-default"
          >
            <span className={`h-1 rounded-full ${i <= step ? 'bg-ink' : 'bg-line-2'}`} />
            <span className={`text-[12px] ${i === step ? 'font-medium text-ink' : 'text-ink-3'}`}>{label}</span>
          </button>
        ))}
      </div>

      {step === 0 && (
        <AppStep
          app={s.app}
          onPick={(app) => {
            const match = niches.find((n) => n.toLowerCase() === app.genre.toLowerCase()) ?? null
            save({ app, niche: s.niche ?? match })
            setStep(1)
          }}
        />
      )}
      {step === 1 && (
        <NicheStep
          niches={niches}
          niche={s.niche}
          suggested={s.app?.genre}
          onPick={(niche) => {
            save({ niche, picks: niche === s.niche ? s.picks : [] })
            setStep(2)
          }}
        />
      )}
      {step === 2 && s.niche && (
        <FormatsStep
          niche={s.niche}
          picks={s.picks}
          onChange={(picks) => save({ picks })}
          onNext={() => setStep(3)}
        />
      )}
      {step === 3 && <DoneStep saved={s} />}
    </div>
  )
}

function Title({ children, sub }: { children: React.ReactNode; sub: string }) {
  return (
    <div className="mb-6">
      <h1 className="text-[30px] leading-tight font-semibold tracking-tight sm:text-[36px]">{children}</h1>
      <p className="mt-2 text-[15px] text-ink-2">{sub}</p>
    </div>
  )
}

function AppStep({ app, onPick }: { app: StoreApp | null; onPick: (a: StoreApp) => void }) {
  const [q, setQ] = useState('')
  const [results, setResults] = useState<StoreApp[]>([])
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  useEffect(() => {
    if (q.trim().length < 2) {
      setResults([])
      return
    }
    const t = setTimeout(async () => {
      setBusy(true)
      setErr(null)
      try {
        const r = await fetch(`/api/appsearch?q=${encodeURIComponent(q.trim())}`)
        const d = (await r.json()) as { apps: StoreApp[]; error?: string }
        setResults(d.apps)
        if (d.error) setErr(d.error)
      } catch {
        setErr('App Store search is busy. Try again.')
      } finally {
        setBusy(false)
      }
    }, 350)
    return () => clearTimeout(t)
  }, [q])

  return (
    <>
      <Title sub="Search the App Store, or paste your app's link.">What app are you growing?</Title>
      <input
        autoFocus
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="App name or apps.apple.com link"
        className="h-12 w-full rounded-2xl bg-card px-4 text-[15px] ring-1 ring-line-2 outline-none placeholder:text-ink-3 focus:ring-ink/40"
      />
      {err && <p className="mt-2 text-[13px] text-red-600">{err}</p>}
      <div className="mt-3 divide-y divide-line rounded-2xl bg-card ring-1 ring-line empty:hidden">
        {results.map((a) => (
          <button key={a.storeId} onClick={() => onPick(a)} className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-hover">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={a.icon} alt="" className="size-11 rounded-xl" />
            <div className="min-w-0 flex-1">
              <div className="truncate text-[14.5px] font-medium">{a.name}</div>
              <div className="truncate text-[12.5px] text-ink-3">
                {a.genre} · {a.developer}
              </div>
            </div>
            <span className="text-[13px] text-ink-3">Select</span>
          </button>
        ))}
      </div>
      {busy && <p className="mt-3 text-[13px] text-ink-3">Searching…</p>}
      {app && results.length === 0 && !q && (
        <button onClick={() => onPick(app)} className="mt-4 flex w-full items-center gap-3 rounded-2xl bg-card px-4 py-3 text-left ring-1 ring-line hover:bg-hover">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={app.icon} alt="" className="size-11 rounded-xl" />
          <div className="min-w-0 flex-1">
            <div className="truncate text-[14.5px] font-medium">{app.name}</div>
            <div className="text-[12.5px] text-ink-3">Continue with this app</div>
          </div>
          <span className="text-[13px] text-ink-3">→</span>
        </button>
      )}
    </>
  )
}

function NicheStep({ niches, niche, suggested, onPick }: { niches: string[]; niche: string | null; suggested?: string; onPick: (n: string) => void }) {
  return (
    <>
      <Title sub={suggested ? `The App Store lists your app under ${suggested}. Pick the niche whose videos you want to copy.` : 'Pick the niche whose videos you want to copy.'}>
        Which niche are you in?
      </Title>
      <div className="flex flex-wrap gap-2">
        {niches.map((n) => (
          <button
            key={n}
            onClick={() => onPick(n)}
            className={`rounded-full px-4 py-2 text-[14px] ring-1 transition-colors ${
              n === niche ? 'bg-ink text-bg ring-ink' : 'bg-card text-ink-2 ring-line-2 hover:text-ink'
            }`}
          >
            {n}
          </button>
        ))}
      </div>
    </>
  )
}

function FormatsStep({ niche, picks, onChange, onNext }: { niche: string; picks: string[]; onChange: (p: string[]) => void; onNext: () => void }) {
  const [items, setItems] = useState<Format[] | null>(null)
  useEffect(() => {
    fetch(`/api/formats?niche=${encodeURIComponent(niche)}&sort=outliers`)
      .then((r) => r.json())
      .then((d: { formats: Format[] }) => setItems(d.formats.slice(0, 15)))
      .catch(() => setItems([]))
  }, [niche])
  const toggle = (id: string) => onChange(picks.includes(id) ? picks.filter((p) => p !== id) : [...picks, id])
  return (
    <>
      <Title sub={`The biggest breakouts in ${niche}. Pick at least 3 you could make for your app.`}>Pick formats you’d make</Title>
      {!items ? (
        <div className="grid grid-cols-3 gap-3 sm:grid-cols-5">
          {Array.from({ length: 10 }, (_, i) => (
            <div key={i} className="aspect-[9/16] animate-pulse rounded-2xl bg-hover" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-3 gap-3 sm:grid-cols-5">
          {items.map((f) => {
            const on = picks.includes(f.id)
            return (
              <button key={f.id} onClick={() => toggle(f.id)} className="text-left">
                <div className={`relative aspect-[9/16] overflow-hidden rounded-2xl bg-hover ring-2 transition ${on ? 'ring-brand' : 'ring-transparent'}`}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {f.coverUrl && <img src={f.coverUrl} alt="" className="size-full object-cover" loading="lazy" />}
                  {outlier(f.outlier) && <span className="absolute top-2 left-2 rounded-full bg-black/55 text-white backdrop-blur-sm px-2 py-0.5 text-[11px] font-semibold">{outlier(f.outlier)}</span>}
                  <span className={`absolute top-2 right-2 grid size-6 place-items-center rounded-full text-[12px] ${on ? 'bg-brand text-white' : 'bg-white/80 text-transparent'}`}>✓</span>
                  <span className="num absolute bottom-2 left-2 text-[11.5px] font-semibold text-white drop-shadow">{compact(f.views)}</span>
                </div>
                <div className="mt-1.5 truncate text-[12px] text-ink-2">{f.app?.name}</div>
              </button>
            )
          })}
        </div>
      )}
      <div className="sticky bottom-0 mt-8 flex items-center justify-between border-t border-line bg-bg/90 py-4 backdrop-blur">
        <span className="text-[13.5px] text-ink-2">{picks.length} picked</span>
        <button
          onClick={onNext}
          disabled={picks.length < 3}
          className="h-11 rounded-full bg-ink px-6 text-[14.5px] font-medium text-bg hover:bg-ink/85 disabled:opacity-40"
        >
          Continue
        </button>
      </div>
    </>
  )
}

function DoneStep({ saved }: { saved: Saved }) {
  const href = saved.niche ? `/formats?niche=${encodeURIComponent(saved.niche)}&sort=outliers` : '/formats'
  return (
    <>
      <Title sub="Your library opens on your niche's biggest breakouts. The formats you picked are saved on this device.">You’re set up.</Title>
      <div className="rounded-[28px] bg-card p-5 ring-1 ring-line">
        {saved.app && (
          <div className="flex items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={saved.app.icon} alt="" className="size-14 rounded-2xl" />
            <div className="min-w-0">
              <div className="truncate text-[17px] font-semibold">{saved.app.name}</div>
              <div className="text-[13px] text-ink-3">
                {saved.niche} · {saved.picks.length} formats picked
              </div>
            </div>
          </div>
        )}
        <div className="mt-6 flex flex-wrap gap-3">
          <Link href={href} className="inline-flex h-11 items-center rounded-full bg-ink px-6 text-[14.5px] font-medium text-bg hover:bg-ink/85">
            Open my library
          </Link>
          <Link href="/connect" className="inline-flex h-11 items-center rounded-full bg-card px-6 text-[14.5px] font-medium ring-1 ring-line-2 hover:bg-hover">
            Connect Claude
          </Link>
        </div>
      </div>
      <div className="mt-6 rounded-[28px] bg-hover p-6">
        <div className="text-[16px] font-semibold">Get the agent for {saved.app?.name ?? 'your app'}</div>
        <p className="mt-1 text-[14px] text-ink-2">Lifetime access includes the agent that remakes these formats with your app demo, plus tracking, as they launch.</p>
        <div className="mt-4">
          <BuyCta size="md" />
        </div>
      </div>
    </>
  )
}
