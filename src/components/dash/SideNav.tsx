'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'

interface Item {
  href: string
  label: string
  icon: React.ReactNode
  match: (p: string) => boolean
  soon?: boolean
}

const stroke = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round', strokeLinejoin: 'round' } as const

const GROUPS: { title: string; items: Item[] }[] = [
  {
    title: 'Library',
    items: [
      {
        href: '/reactions',
        label: 'Reactions',
        match: (p) => p.startsWith('/reactions'),
        icon: (
          <svg viewBox="0 0 16 16" {...stroke}>
            <circle cx="8" cy="8" r="6" />
            <path d="M5.6 9.4c.6.9 1.4 1.4 2.4 1.4s1.8-.5 2.4-1.4M6 6.4v.2M10 6.4v.2" />
          </svg>
        ),
      },
      {
        href: '/hooks',
        label: 'Hooks',
        match: (p) => p.startsWith('/hooks'),
        icon: (
          <svg viewBox="0 0 16 16" {...stroke}>
            <path d="M2.5 3.5h11v7.5H8l-3 2.5V11H2.5z" />
            <path d="M5.5 6.2h5M5.5 8.4h3" />
          </svg>
        ),
      },
      {
        href: '/discover',
        label: 'Discover',
        match: (p) => p.startsWith('/discover'),
        icon: (
          <svg viewBox="0 0 16 16" {...stroke}>
            <circle cx="8" cy="8" r="6" />
            <path d="M10.4 5.6L9 9l-3.4 1.4L7 7z" />
          </svg>
        ),
      },
    ],
  },
  {
    title: 'Developers',
    items: [
      {
        href: '/api-keys',
        label: 'API',
        match: (p) => p.startsWith('/api-keys'),
        icon: (
          <svg viewBox="0 0 16 16" {...stroke}>
            <path d="M5.5 4.5L2 8l3.5 3.5M10.5 4.5L14 8l-3.5 3.5" />
          </svg>
        ),
      },
      {
        href: '/docs',
        label: 'Docs',
        match: (p) => p.startsWith('/docs'),
        icon: (
          <svg viewBox="0 0 16 16" {...stroke}>
            <path d="M4 2.5h5.5L12 5v8.5H4zM9.5 2.5V5H12M6 8h4M6 10.5h4" />
          </svg>
        ),
      },
    ],
  },
  {
    title: 'You',
    items: [
      {
        href: '/account',
        label: 'Account',
        match: (p) => p.startsWith('/account'),
        icon: (
          <svg viewBox="0 0 16 16" {...stroke}>
            <circle cx="8" cy="6" r="2.5" />
            <path d="M3 13.2c.8-2 2.7-3.2 5-3.2s4.2 1.2 5 3.2" />
          </svg>
        ),
      },
    ],
  },
]

const ALL = GROUPS.flatMap((g) => g.items)

/**
 * The owner's own row (the flag review). The server passes it only to the owner's browser (Sidebar.tsx), so the path
 * is not in this file and nobody else gets it, not even in the page data. `count` = clips with open flags.
 */
export interface OwnerItem {
  href: string
  label: string
  count: number | null
}

const flagIcon = (
  <svg viewBox="0 0 16 16" {...stroke}>
    <path d="M4 14V2.5" />
    <path d="M4 3h7.5L9.9 5.75 11.5 8.5H4" />
  </svg>
)

function ownerGroup(owner: OwnerItem): { title: string; items: Item[] } {
  return {
    title: 'Owner',
    items: [{ href: owner.href, label: owner.label, match: (p) => p.startsWith(owner.href), icon: flagIcon }],
  }
}

/** The sidebar's rows, grouped. */
export function SideNav({ owner }: { owner?: OwnerItem | null }) {
  const path = usePathname()
  const groups = owner ? [...GROUPS, ownerGroup(owner)] : GROUPS
  return (
    <nav className="space-y-5">
      {groups.map((g) => (
        <div key={g.title}>
          <div className="px-2.5 pb-1.5 text-[11.5px] font-medium text-ink-3">{g.title}</div>
          <div className="space-y-0.5">
            {g.items.map((n) => {
              const on = n.match(path)
              return (
                <Link
                  key={n.href}
                  href={n.href}
                  aria-current={on ? 'page' : undefined}
                  className={`flex h-9 items-center gap-2.5 rounded-xl px-2.5 text-[13.5px] transition-colors ${
                    on ? 'bg-white/10 font-medium text-ink shadow-[0_0_0_1px_rgb(255_255_255/0.06)]' : 'text-ink-2 hover:bg-white/5 hover:text-ink'
                  }`}
                >
                  <span className={`size-4 shrink-0 [&>svg]:size-4 ${on ? 'text-brand-ink' : ''}`}>{n.icon}</span>
                  {n.label}
                  {n.soon && <span className="ml-auto text-[11px] text-ink-3">Soon</span>}
                  {owner && n.href === owner.href && owner.count != null && owner.count > 0 && (
                    <span className="num ml-auto text-[11.5px] text-ink-3">{owner.count}</span>
                  )}
                </Link>
              )
            })}
          </div>
        </div>
      ))}
    </nav>
  )
}

/** The phone top bar: the same rows as one line, without the developer pages (API keys and docs are desktop things). */
const PHONE = ALL.filter((n) => n.href !== '/api-keys' && n.href !== '/docs')

export function TopNav({ owner }: { owner?: OwnerItem | null }) {
  const path = usePathname()
  const items = owner ? [...PHONE, ...ownerGroup(owner).items] : PHONE
  return (
    <nav className="no-scrollbar flex min-w-0 flex-1 gap-0.5 overflow-x-auto">
      {items.map((n) => (
        <Link
          key={n.href}
          href={n.href}
          className={`rounded-full px-3 py-1.5 text-[13.5px] whitespace-nowrap ${n.match(path) ? 'bg-white/10 font-medium text-ink' : 'text-ink-2'}`}
        >
          {n.label}
        </Link>
      ))}
    </nav>
  )
}
