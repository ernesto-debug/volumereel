'use client'

import { useEffect, useRef, useState } from 'react'
import { ChatGPTLogo, ClaudeLogo } from '@/components/AiLogos'

const AIS = [
  { name: 'Claude', logo: <ClaudeLogo className="mr-[0.18em] inline-block size-[0.8em] align-[-0.08em]" /> },
  { name: 'ChatGPT', logo: <ChatGPTLogo className="mr-[0.18em] inline-block size-[0.74em] align-[-0.06em]" /> },
]

/** "Claude" in the headline, swapping to "ChatGPT" and back. The box eases to each word's width so the line doesn't jump. */
export function RotatingAI() {
  const [i, setI] = useState(0)
  const [prev, setPrev] = useState<number | null>(null)
  const [tick, setTick] = useState(0)
  const [widths, setWidths] = useState<number[]>([])
  const layers = useRef<(HTMLSpanElement | null)[]>([])

  useEffect(() => {
    const measure = () => setWidths(layers.current.map((el) => el?.offsetWidth ?? 0))
    measure()
    void document.fonts?.ready.then(measure)
    window.addEventListener('resize', measure)
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return () => window.removeEventListener('resize', measure)
    const t = setInterval(() => {
      setI((cur) => {
        setPrev(cur)
        return (cur + 1) % AIS.length
      })
      setTick((n) => n + 1)
    }, 2600)
    return () => {
      clearInterval(t)
      window.removeEventListener('resize', measure)
    }
  }, [])

  return (
    <span
      // clip-path, not overflow:hidden: overflow would move the baseline to the box's bottom edge and lift the word.
      className="relative inline-block align-baseline whitespace-nowrap transition-[width] duration-500 ease-out [clip-path:inset(-0.08em_0_-0.24em_0)]"
      style={widths[i] ? { width: widths[i] } : undefined}
    >
      {/* In the flow, invisible: gives the box its height and baseline. */}
      <span className="invisible">
        {AIS[i].logo}
        {AIS[i].name}
      </span>
      {AIS.map((ai, j) => (
        <span
          key={`${j}-${j === i || j === prev ? tick : 'idle'}`}
          ref={(el) => {
            layers.current[j] = el
          }}
          aria-hidden={j !== i}
          className={`absolute top-0 left-0 ${
            j === i ? (tick ? 'word-in' : '') : j === prev ? 'word-out' : 'opacity-0'
          }`}
        >
          {ai.logo}
          {ai.name}
        </span>
      ))}
    </span>
  )
}
