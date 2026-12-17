import { useId } from 'react'

// Logo candidates for VolumeReel. Each mark is drawn on a 64x64 grid with two colors: ink and the brand green.

const INK = '#0E0F0C'
const GREEN = '#12A15F'

type Mark = (p: { className?: string; ink?: string; accent?: string }) => React.ReactElement

/** A: Loud play. A play button with volume waves coming off it. */
export const LoudPlay: Mark = ({ className, ink = INK, accent = GREEN }) => (
  <svg viewBox="0 0 64 64" className={className} aria-hidden>
    <path d="M12 19.5c0-3 3.2-4.9 5.8-3.4l18.6 10.9c2.6 1.5 2.6 5.3 0 6.8L17.8 44.9c-2.6 1.5-5.8-.4-5.8-3.4z" fill={ink} />
    <path d="M43 25.5a9 9 0 0 1 0 13" stroke={accent} strokeWidth="5" strokeLinecap="round" fill="none" />
    <path d="M50 19a18 18 0 0 1 0 26" stroke={accent} strokeWidth="5" strokeLinecap="round" fill="none" />
  </svg>
)

/** B: Rising bars. A volume meter that reads as views going up. */
export const RisingBars: Mark = ({ className, ink = INK, accent = GREEN }) => (
  <svg viewBox="0 0 64 64" className={className} aria-hidden>
    <rect x="10" y="38" width="9" height="16" rx="4.5" fill={ink} />
    <rect x="22.5" y="28" width="9" height="26" rx="4.5" fill={ink} />
    <rect x="35" y="18" width="9" height="36" rx="4.5" fill={ink} />
    <rect x="47.5" y="8" width="9" height="46" rx="4.5" fill={accent} />
  </svg>
)

/** C: Reel stack. A pile of vertical videos, the top one playing. */
export const ReelStack: Mark = ({ className, ink = INK, accent = GREEN }) => (
  <svg viewBox="0 0 64 64" className={className} aria-hidden>
    <rect x="30" y="6" width="26" height="42" rx="7" fill={ink} opacity="0.18" transform="rotate(12 43 27)" />
    <rect x="22" y="9" width="26" height="42" rx="7" fill={ink} opacity="0.4" transform="rotate(6 35 30)" />
    <rect x="14" y="13" width="26" height="42" rx="7" fill={ink} />
    <path d="M23.5 27.6c0-1.5 1.6-2.4 2.9-1.7l8.4 4.9c1.3.8 1.3 2.6 0 3.4l-8.4 4.9c-1.3.7-2.9-.2-2.9-1.7z" fill={accent} />
  </svg>
)

/** D: V play. A play button turned down into a V. */
export const VPlay: Mark = ({ className, accent = GREEN }) => (
  <svg viewBox="0 0 64 64" className={className} aria-hidden>
    <path
      fillRule="evenodd"
      d="M10.6 16.5C9 13.8 11 10.5 14.1 10.5h35.8c3.1 0 5.1 3.3 3.5 6L35.5 47.6c-1.6 2.7-5.4 2.7-7 0zM24.5 18.5 32 31.5l7.5-13z"
      fill={accent}
      transform="translate(0 6)"
    />
  </svg>
)

/** E: Wave reel. A phone screen with an audio wave across it. */
export const WaveReel: Mark = ({ className, ink = INK, accent = GREEN }) => (
  <svg viewBox="0 0 64 64" className={className} aria-hidden>
    <rect x="15" y="4" width="34" height="56" rx="10" fill={ink} />
    {[
      [21, 8],
      [26.5, 16],
      [32, 24],
      [37.5, 14],
      [43, 7],
    ].map(([x, h]) => (
      <rect key={x} x={x - 2} y={32 - h / 2} width="4" height={h} rx="2" fill={accent} />
    ))}
  </svg>
)

/** F: Dial. A volume knob turned all the way up. */
export const Dial: Mark = ({ className, ink = INK, accent = GREEN }) => (
  <svg viewBox="0 0 64 64" className={className} aria-hidden>
    <path d="M17.5 48.5a22 22 0 1 1 29 0" stroke={ink} strokeOpacity="0.15" strokeWidth="7" strokeLinecap="round" fill="none" />
    <path d="M17.5 48.5a22 22 0 1 1 29 0" stroke={accent} strokeWidth="7" strokeLinecap="round" fill="none" strokeDasharray="112 200" />
    <path d="M27 25.6c0-1.6 1.7-2.6 3.1-1.8l9.6 5.6c1.4.8 1.4 2.8 0 3.6l-9.6 5.6c-1.4.8-3.1-.2-3.1-1.8z" fill={ink} />
  </svg>
)

export const LOGO_OPTIONS: { id: string; name: string; idea: string; Mark: Mark }[] = [
  { id: 'A', name: 'Loud play', idea: 'Play button + volume waves. Says "video" and "volume" at once.', Mark: LoudPlay },
  { id: 'B', name: 'Rising bars', idea: 'A volume meter that doubles as a chart going up. Reads as growth.', Mark: RisingBars },
  { id: 'C', name: 'Reel stack', idea: 'A stack of vertical videos. Says "a library of reels".', Mark: ReelStack },
  { id: 'D', name: 'V play', idea: 'A play button flipped into a V for Volume. The most ownable shape.', Mark: VPlay },
  { id: 'E', name: 'Wave reel', idea: 'A phone with a sound wave across it. Short-form + audio.', Mark: WaveReel },
  { id: 'F', name: 'Dial', idea: 'A volume knob cranked up, with a play button in the middle.', Mark: Dial },
]

// ---- Reel stack, premium round (his pick: C, "a lot more premium and unique") ----

/** C1 Fan: three reels fanned like a hand of cards, the front one with the play cut out of it. */
export const StackFan: Mark = ({ className, ink = INK, accent = GREEN }) => {
  const id = useId().replace(/:/g, '')
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden>
      <defs>
        <linearGradient id={`f${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={ink} stopOpacity="0.92" />
          <stop offset="1" stopColor={ink} />
        </linearGradient>
        <mask id={`m${id}`}>
          <rect width="64" height="64" fill="#fff" />
          <path d="M28.2 27.4c0-1.7 1.8-2.7 3.3-1.9l8.8 5.1c1.5.9 1.5 3 0 3.8l-8.8 5.1c-1.5.8-3.3-.2-3.3-1.9z" fill="#000" />
        </mask>
      </defs>
      <rect x="21" y="9" width="22" height="38" rx="6.5" fill={accent} opacity="0.35" transform="rotate(-16 32 52)" />
      <rect x="21" y="9" width="22" height="38" rx="6.5" fill={accent} opacity="0.7" transform="rotate(16 32 52)" />
      <rect x="20" y="12" width="24" height="42" rx="7" fill={`url(#f${id})`} mask={`url(#m${id})`} />
    </svg>
  )
}

/** C2 Layers: an offset deck, back reels drawn as fine outlines, the front one solid. */
export const StackLayers: Mark = ({ className, ink = INK, accent = GREEN }) => (
  <svg viewBox="0 0 64 64" className={className} aria-hidden>
    <rect x="27" y="5" width="25" height="40" rx="7" fill="none" stroke={ink} strokeOpacity="0.28" strokeWidth="2.4" />
    <rect x="20" y="11.5" width="25" height="40" rx="7" fill="none" stroke={ink} strokeOpacity="0.55" strokeWidth="2.4" />
    <rect x="12" y="18" width="26" height="41" rx="7.5" fill={ink} />
    <path d="M21.5 32.2c0-1.6 1.7-2.6 3.1-1.8l8.2 4.7c1.4.8 1.4 2.8 0 3.6l-8.2 4.7c-1.4.8-3.1-.2-3.1-1.8z" fill={accent} />
  </svg>
)

/** C3 Spine: the deck seen from an angle, so it reads as a thick library of reels. */
export const StackSpine: Mark = ({ className, ink = INK, accent = GREEN }) => (
  <svg viewBox="0 0 64 64" className={className} aria-hidden>
    {[0, 1, 2, 3].map((i) => (
      <path
        key={i}
        d={`M${16 + i * 4} ${14 - i * 3}l22 6.5c2 .6 3.4 2.4 3.4 4.5v26c0 2.6-2.4 4.4-4.9 3.7L${18 + i * 4} ${48.2 - i * 3}c-2-.6-3.4-2.4-3.4-4.5V${18.2 - i * 3}c0-2.6 2.4-4.4 4.9-3.7z`}
        fill={i === 3 ? ink : accent}
        opacity={i === 3 ? 1 : 0.25 + i * 0.2}
      />
    ))}
    <path d="M32 26.3c0-1.5 1.6-2.4 2.9-1.6l7.2 4.6c1.2.8 1.2 2.6 0 3.4l-7.2 4.6c-1.3.8-2.9-.1-2.9-1.6z" fill={accent} />
  </svg>
)

/** C4 Window: a green reel with the play knocked out, two ink reels peeking behind it. */
export const StackWindow: Mark = ({ className, ink = INK, accent = GREEN }) => {
  const id = useId().replace(/:/g, '')
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden>
      <defs>
        <linearGradient id={`g${id}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={accent} />
          <stop offset="1" stopColor={accent} stopOpacity="0.82" />
        </linearGradient>
        <mask id={`w${id}`}>
          <rect width="64" height="64" fill="#fff" />
          <path d="M27 28.4c0-1.8 2-2.9 3.5-2l10 5.8c1.6.9 1.6 3.2 0 4.1l-10 5.8c-1.5.9-3.5-.2-3.5-2z" fill="#000" />
        </mask>
      </defs>
      <rect x="31" y="4" width="24" height="40" rx="7" fill={ink} opacity="0.2" />
      <rect x="23" y="9" width="24" height="40" rx="7" fill={ink} opacity="0.55" />
      <rect x="13" y="15" width="28" height="45" rx="8.5" fill={`url(#g${id})`} mask={`url(#w${id})`} />
    </svg>
  )
}

export const PREMIUM_STACKS: { id: string; name: string; idea: string; Mark: Mark }[] = [
  { id: 'C1', name: 'Fan', idea: 'Three reels fanned like a winning hand. The play is cut out of the front reel, so it works in one color too.', Mark: StackFan },
  { id: 'C2', name: 'Layers', idea: 'A deck seen from the front: fine outlines behind, one solid reel in front. The quietest, most "Apple" of the four.', Mark: StackLayers },
  { id: 'C3', name: 'Spine', idea: 'The deck turned to an angle so you see its thickness. Reads as "a whole library".', Mark: StackSpine },
  { id: 'C4', name: 'Window', idea: 'Green front reel with the play knocked out, ink reels behind. Brand color first.', Mark: StackWindow },
]
