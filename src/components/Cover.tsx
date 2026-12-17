'use client'

import { useState } from 'react'

/** A cover image that steps aside when the CDN link is dead, leaving the card's grey. */
export function Cover({ src, className }: { src: string; className?: string }) {
  const [broken, setBroken] = useState(false)
  if (broken) return null
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt="" loading="lazy" onError={() => setBroken(true)} className={className} />
}
