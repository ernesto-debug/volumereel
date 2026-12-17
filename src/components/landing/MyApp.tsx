import data from '@/lib/my-app.json'


export function MyApp() {
  return (
    <div id="my-app" className="mx-auto max-w-6xl scroll-mt-24 px-4 sm:px-6">
      <h2 className="text-center text-[38px] leading-[1.04] font-semibold tracking-[-0.035em] text-balance sm:text-[52px]">
        My results using VolumeReel reactions.
        <br />
        <span className="text-ink-3">{data.screenshotViews} views.</span>
      </h2>
      <p className="mx-auto mt-6 max-w-2xl text-center text-[17px] leading-relaxed text-ink-2 sm:text-[18px]">
        That&apos;s on the TikTok pages for my new app. My top 5 posts there are all reactions from this library.
      </p>

      <figure className="mx-auto mt-10 max-w-5xl">
        <div className="grid items-start gap-3 sm:grid-cols-[1.06fr_1.86fr]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/examples/my-app/post-superwall.jpg" width={1206} height={1140} alt="Superwall notifications: a trial conversion, a trial start and 2 renewals. App names hidden." loading="lazy" className="block h-auto w-full rounded-2xl ring-1 ring-line" />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/examples/my-app/post-viewtrack.jpg" width={1199} height={644} alt="My ViewTrack totals for these pages" loading="lazy" className="block h-auto w-full rounded-2xl ring-1 ring-line" />
        </div>
        <figcaption className="mt-3 text-center text-[13px] text-ink-3">
          The 2 screenshots from{' '}
          <a href="https://x.com/ErnestoSOFTWARE/status/2131455027944308936" target="_blank" rel="noopener noreferrer" className="underline decoration-line-2 underline-offset-4 hover:text-ink">
            my post on X
          </a>
          . App names are hidden.
        </figcaption>
      </figure>

    </div>
  )
}
