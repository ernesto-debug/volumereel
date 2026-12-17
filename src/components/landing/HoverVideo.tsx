'use client'

import { useRef } from 'react'

/** A still that plays its silent clip while the pointer is over it (or after a tap on a phone), and resets when it leaves. */
export function HoverVideo({ src, poster, className = '' }: { src: string; poster: string; className?: string }) {
  const ref = useRef<HTMLVideoElement>(null)
  const play = () => ref.current?.play().catch(() => {})
  const stop = () => {
    const v = ref.current
    if (!v) return
    v.pause()
    v.currentTime = 0
  }
  return (
    <video
      ref={ref}
      src={src}
      poster={poster}
      muted
      loop
      playsInline
      preload="none"
      disablePictureInPicture
      onMouseEnter={play}
      onMouseLeave={stop}
      onTouchStart={play}
      onFocus={play}
      onBlur={stop}
      className={className}
    />
  )
}
