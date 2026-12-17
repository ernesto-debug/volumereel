'use client'

import { useSyncExternalStore } from 'react'
import { isFlagReason, type FlagReason } from './flag-reasons'

// The visitor's own open flags, shared by every flag button on the page so the library asks /api/flags once.
// Only components that are drawn for a license holder use it, so a visitor without a license never asks.
// Asked again whenever the first flag button of a page mounts (like use-licensed.ts).

export interface MyFlag {
  reason: FlagReason
  note: string
}

const EMPTY: ReadonlyMap<string, MyFlag> = new Map()
let flags: ReadonlyMap<string, MyFlag> = EMPTY
let loading = false
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())

function load() {
  if (loading) return
  loading = true
  fetch('/api/flags', { credentials: 'same-origin', cache: 'no-store' })
    .then((r) => (r.ok ? r.json() : null))
    .then((d: { flags?: { id?: unknown; reason?: unknown; note?: unknown }[] } | null) => {
      const next = new Map<string, MyFlag>()
      for (const f of d?.flags ?? []) {
        if (typeof f.id === 'string' && isFlagReason(f.reason)) next.set(f.id, { reason: f.reason, note: typeof f.note === 'string' ? f.note : '' })
      }
      flags = next
    })
    .catch(() => {})
    .finally(() => {
      loading = false
      emit()
    })
}

function subscribe(listener: () => void) {
  if (listeners.size === 0) load()
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function useMyFlags(): ReadonlyMap<string, MyFlag> {
  return useSyncExternalStore(
    subscribe,
    () => flags,
    () => EMPTY,
  )
}

function set(id: string, flag: MyFlag | null) {
  const next = new Map(flags)
  if (flag) next.set(id, flag)
  else next.delete(id)
  flags = next
  emit()
}

type Result = { ok: true } | { ok: false; message: string }

async function send(id: string, init: RequestInit): Promise<Result> {
  try {
    const res = await fetch(`/api/reactions/${encodeURIComponent(id)}/flag`, { ...init, credentials: 'same-origin', cache: 'no-store' })
    if (res.ok) return { ok: true }
    const data = (await res.json().catch(() => ({}))) as { error?: unknown }
    return { ok: false, message: typeof data.error === 'string' ? data.error : 'Could not save that. Try again.' }
  } catch {
    return { ok: false, message: 'Could not reach the server.' }
  }
}

/** Flags a clip, or changes the flag. The server checks the license again. */
export async function saveFlag(id: string, reason: FlagReason, note: string): Promise<Result> {
  const r = await send(id, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ reason, note }) })
  if (r.ok) set(id, { reason, note: note.trim() })
  return r
}

export async function removeFlag(id: string): Promise<Result> {
  const r = await send(id, { method: 'DELETE' })
  if (r.ok) set(id, null)
  return r
}
