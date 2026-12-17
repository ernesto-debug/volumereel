'use client'

import { useEffect, useState, useSyncExternalStore } from 'react'
import { usePathname } from 'next/navigation'

type Choice = 'allow' | 'decline' | 'gpc' | 'unset' | 'loading'
function read(): Choice {
  if ((navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl) return 'gpc'
  const preference = document.cookie.match(/(?:^|; )vr_analytics=(allow|decline)(?:;|$)/)
  return preference?.[1] === 'allow' ? 'allow' : preference ? 'decline' : 'unset'
}

function subscribe(update: () => void) {
  const events = ['vr-choice', 'focus', 'pageshow']
  events.forEach(name => window.addEventListener(name, update))
  return () => events.forEach(name => window.removeEventListener(name, update))
}

function clearIds() {
  document.cookie = 'beacon_vid=; Max-Age=0; Path=/; SameSite=Lax'
  try {
    for (const key of ['beacon_vid', 'beacon_sid', 'beacon_sid_ts']) localStorage.removeItem(key)
  } catch { return }
}

function startAnalytics() {
  if (process.env.NODE_ENV !== 'production' || document.getElementById('vr-beacon')) return
  const beacon = document.createElement('script')
  beacon.id = 'vr-beacon'
  beacon.src = '/js/beacon.js'
  beacon.dataset.site = 'bk_239Bky8NX3dskbkhrstp'
  beacon.dataset.api = 'https://beacon-analytics-one.vercel.app/api/event'
  const traffic = document.createElement('script')
  traffic.src = 'https://www.ship-or-die.com/hackathon/verify.js'
  traffic.dataset.site = '82bb6c5d75c5ebb9c675c94e2ad11273594dd69e'
  document.head.append(beacon, traffic)
}

export function PrivacyChoices({ inline = false }: { inline?: boolean }) {
  const choice = useSyncExternalStore(subscribe, read, (): Choice => 'loading')
  const [blocked, setBlocked] = useState(false)
  const path = usePathname()
  useEffect(() => {
    if (inline || choice === 'loading') return
    if (choice === 'allow') startAnalytics()
    else {
      clearIds()
      if (document.getElementById('vr-beacon')) location.reload()
    }
  }, [choice, inline])

  function save(value: 'allow' | 'decline') {
    document.cookie = 'vr_analytics=' + value + '; Path=/; Max-Age=15552000; SameSite=Lax' + (location.protocol === 'https:' ? '; Secure' : '')
    setBlocked(read() !== value)
    window.dispatchEvent(new Event('vr-choice'))
  }

  if (choice === 'loading' || (!inline && (path === '/privacy' || choice !== 'unset'))) return null
  const button = 'rounded-full px-4 py-2 font-medium ring-1 ring-line-2 hover:bg-hover focus-visible:outline-brand-ink aria-pressed:bg-brand-soft aria-pressed:text-brand-ink'
  return (
    <section aria-label="Analytics choices" className={inline ? 'mt-5 rounded-2xl bg-card p-5 ring-1 ring-line-2' : 'fixed inset-x-3 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-50 mx-auto max-w-md rounded-2xl bg-card p-4 text-sm shadow-xl ring-1 ring-line-2 sm:inset-x-auto sm:right-5 sm:bottom-5'}>
      {inline ? <p role="status">{choice === 'gpc' ? 'Analytics are off because your browser sends Global Privacy Control.' : choice === 'allow' ? 'You allowed analytics on this browser.' : 'Optional analytics are off.'}</p> :
        <p>May we use Beacon analytics and Ship or Die traffic verification? They help us understand visits and purchases. <a href="/privacy" className="text-brand-ink underline">Privacy policy</a></p>}
      {choice !== 'gpc' && <div className="mt-4 flex flex-wrap gap-3 text-sm text-ink">
        <button type="button" className={button} aria-pressed={choice === 'decline'} onClick={() => save('decline')}>Decline</button>
        <button type="button" className={button} aria-pressed={choice === 'allow'} onClick={() => save('allow')}>Allow analytics</button>
      </div>}
      {blocked && <p role="alert">Your browser couldn’t save this choice. Check your cookie settings.</p>}
    </section>
  )
}
