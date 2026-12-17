/** A numbered step card, used by every "three steps" row on the site. */
export function Step({ n, title, text }: { n: string; title: string; text: React.ReactNode }) {
  return (
    <div className="rounded-[28px] bg-hover p-6 sm:p-7">
      <span className="num rounded-full bg-card px-2.5 py-1 text-[13px] font-medium ring-1 ring-line">{n}</span>
      <div className="mt-5 text-[19px] font-semibold tracking-tight">{title}</div>
      <p className="mt-1.5 text-[15px] leading-relaxed text-ink-2">{text}</p>
    </div>
  )
}
