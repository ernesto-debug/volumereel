'use client'

import { useEffect, useId, useRef, useState } from 'react'
import Image from 'next/image'

export interface DropdownOption {
  value: string
  label: string
  count?: number
  /** A face, shown in the circle. */
  image?: string
  /** A few faces, shown as a small stack (the "all" option). */
  images?: string[]
  /** An emoji, shown in the same circle slot. */
  emoji?: string
}

const POPOVER_WIDTH = 272
const EDGE = 12

/** A select that can show a picture: a button and a popover listbox, with the keyboard handling of a native one. */
export function Dropdown({
  label,
  options,
  value,
  onChange,
}: {
  label: string
  options: DropdownOption[]
  value: string
  onChange: (value: string) => void
}) {
  const id = useId()
  const root = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  const list = useRef<HTMLUListElement>(null)
  const typed = useRef({ text: '', at: 0 })
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  // Where the popover sits against the button, so it stays inside the screen on a phone.
  const [place, setPlace] = useState({ width: POPOVER_WIDTH, shift: 0 })

  const selectedIndex = Math.max(0, options.findIndex((o) => o.value === value))
  const selected = options[selectedIndex]

  function show(at = selectedIndex) {
    const rect = button.current?.getBoundingClientRect()
    if (rect) {
      const screen = document.documentElement.clientWidth
      const width = Math.min(POPOVER_WIDTH, screen - EDGE * 2)
      const shift = Math.max(Math.min(0, screen - EDGE - (rect.left + width)), EDGE - rect.left)
      setPlace({ width, shift })
    }
    setActive(at)
    setOpen(true)
  }

  function hide(refocus = true) {
    setOpen(false)
    if (refocus) button.current?.focus()
  }

  function pick(i: number) {
    const o = options[i]
    hide()
    if (o && o.value !== value) onChange(o.value)
  }

  // Focus goes into the list while it is open. A click or a tap anywhere else closes it.
  useEffect(() => {
    if (!open) return
    list.current?.focus({ preventScroll: true })
    const away = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', away)
    return () => document.removeEventListener('pointerdown', away)
  }, [open])

  // Keep the highlighted row in view when the list is long.
  useEffect(() => {
    if (open) document.getElementById(`${id}-${active}`)?.scrollIntoView({ block: 'nearest' })
  }, [open, active, id])

  function onButtonKey(e: React.KeyboardEvent) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      show()
    } else if (e.key === 'Home') {
      e.preventDefault()
      show(0)
    } else if (e.key === 'End') {
      e.preventDefault()
      show(options.length - 1)
    }
  }

  function onListKey(e: React.KeyboardEvent) {
    const last = options.length - 1
    if (e.key === 'ArrowDown') setActive((i) => Math.min(last, i + 1))
    else if (e.key === 'ArrowUp') setActive((i) => Math.max(0, i - 1))
    else if (e.key === 'Home') setActive(0)
    else if (e.key === 'End') setActive(last)
    else if (e.key === 'Enter' || e.key === ' ') pick(active)
    else if (e.key === 'Escape') hide()
    else if (e.key === 'Tab') {
      // Let focus move on, as a native select does.
      setOpen(false)
      return
    } else if (e.key.length === 1 && !e.metaKey && !e.ctrlKey && !e.altKey) {
      // Type a name to jump to it.
      const now = e.timeStamp
      const text = (now - typed.current.at > 600 ? '' : typed.current.text) + e.key.toLowerCase()
      typed.current = { text, at: now }
      const hit = options.findIndex((o) => o.label.toLowerCase().startsWith(text))
      if (hit >= 0) setActive(hit)
    } else return
    e.preventDefault()
  }

  return (
    <div ref={root} className="relative min-w-0">
      <button
        ref={button}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? `${id}-list` : undefined}
        aria-label={`${label}: ${selected?.label ?? ''}`}
        onClick={() => (open ? hide() : show())}
        onKeyDown={onButtonKey}
        className={`flex h-10 max-w-full cursor-pointer items-center gap-2 rounded-full bg-card pr-3.5 text-[14px] text-ink ring-1 outline-none hover:ring-line-2 focus-visible:ring-brand ${selected && (selected.image || selected.images?.length || selected.emoji) ? 'pl-2' : 'pl-4'} ${open ? 'ring-line-2' : 'ring-line'}`}
      >
        {selected && <Slot option={selected} />}
        <span className="min-w-0 truncate">{selected?.label}</span>
        <svg viewBox="0 0 16 16" className="size-3.5 shrink-0 text-ink-3" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M4 6l4 4 4-4" />
        </svg>
      </button>
      {open && (
        <ul
          ref={list}
          id={`${id}-list`}
          role="listbox"
          aria-label={label}
          aria-activedescendant={`${id}-${active}`}
          tabIndex={-1}
          onKeyDown={onListKey}
          onBlur={(e) => {
            if (!root.current?.contains(e.relatedTarget)) setOpen(false)
          }}
          style={{ width: place.width, left: place.shift }}
          className="absolute top-full z-30 mt-1.5 max-h-[min(22rem,60vh)] overflow-y-auto overscroll-contain rounded-2xl bg-card p-1 ring-1 ring-line-2 outline-none"
        >
          {options.map((o, i) => (
            <li
              key={o.value}
              id={`${id}-${i}`}
              role="option"
              aria-selected={i === selectedIndex}
              onPointerMove={() => setActive(i)}
              onClick={() => pick(i)}
              className={`flex h-10 cursor-pointer items-center gap-2.5 rounded-xl pr-3 text-[14px] ${o.image || o.images?.length || o.emoji ? 'pl-2' : 'pl-3'} ${i === active ? 'bg-hover' : ''} ${i === selectedIndex ? 'text-ink' : 'text-ink-2'}`}
            >
              <Slot option={o} />
              <span className="min-w-0 flex-1 truncate">{o.label}</span>
              {o.count !== undefined && <span className="num shrink-0 text-[12.5px] text-ink-3">{o.count}</span>}
              <svg viewBox="0 0 16 16" className={`size-3.5 shrink-0 text-brand-ink ${i === selectedIndex ? '' : 'invisible'}`} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="M3.5 8.5l3 3 6-7" />
              </svg>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

/** The circle in front of a name: a face, a small stack of faces, or an emoji. */
function Slot({ option }: { option: DropdownOption }) {
  if (option.image) return <Face src={option.image} />
  if (option.images?.length)
    return (
      <span className="flex shrink-0 -space-x-2.5">
        {option.images.map((src) => (
          <Face key={src} src={src} stacked />
        ))}
      </span>
    )
  if (option.emoji)
    return (
      <span aria-hidden className="flex size-[26px] shrink-0 items-center justify-center rounded-full bg-hover text-[14px] leading-none ring-1 ring-line-2">
        {option.emoji}
      </span>
    )
  return null
}

function Face({ src, stacked }: { src: string; stacked?: boolean }) {
  return (
    <Image
      src={src}
      alt=""
      width={26}
      height={26}
      sizes="26px"
      className={`size-[26px] shrink-0 rounded-full bg-hover object-cover ${stacked ? 'ring-2 ring-card' : 'ring-1 ring-line-2'}`}
    />
  )
}
