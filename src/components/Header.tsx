import Link from 'next/link'
import { HeaderActions } from './HeaderActions'
import { StackFan } from './LogoOptions'

export function Logo({ compact }: { compact?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2">
      <StackFan className="size-[24px]" ink="#f2f2ee" />
      <span className={`text-[16px] font-semibold tracking-tight ${compact ? 'max-[419px]:hidden' : ''}`}>VolumeReel</span>
    </span>
  )
}

/** A floating glass pill instead of a full-width bar. */
export function Header() {
  return (
    <header className="fixed inset-x-0 top-[calc(12px+var(--sale-h))] z-40 px-3">
      <div className="glass mx-auto flex h-14 max-w-[1080px] items-center gap-2 rounded-full pr-2 pl-4 sm:gap-4 sm:pl-5">
        <Link href="/" className="shrink-0">
          <Logo compact />
        </Link>
        <HeaderActions />
      </div>
    </header>
  )
}
