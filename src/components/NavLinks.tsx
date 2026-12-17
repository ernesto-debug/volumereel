'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'

const NAV = [
  { href: '/reactions', label: 'Reactions', match: (p: string) => p.startsWith('/reactions') },
  { href: '/discover', label: 'Discover', match: (p: string) => p.startsWith('/discover') },
  { href: '/docs', label: 'API', match: (p: string) => p.startsWith('/docs') },
  { href: '/#pricing', label: 'Pricing', match: () => false },
]

export function NavLinks() {
  const path = usePathname()
  return (
    <nav className="no-scrollbar flex gap-0.5 overflow-x-auto">
      {NAV.map((n) => (
        <Link
          key={n.href}
          href={n.href}
          className={`rounded-full px-3 py-1.5 text-[13.5px] whitespace-nowrap transition-colors ${
            n.match(path) ? "bg-white/10 font-medium text-ink shadow-[0_0_0_1px_rgb(255_255_255/0.06)]" : "text-ink-2 hover:text-ink"
          }`}
        >
          {n.label}
        </Link>
      ))}
    </nav>
  )
}
