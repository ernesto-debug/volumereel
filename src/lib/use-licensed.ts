'use client'

import { useSyncExternalStore } from 'react'

// Does this browser hold an active license? Asked from /api/me and shared by every button that
// cares, so a page makes one request. null = not known yet (render the logged-out version, it is
// the static HTML). It is asked again whenever a page's first button mounts, so signing in or out
// shows up on the next page without a reload.

let value: boolean | null = null
let loading = false
const listeners = new Set<() => void>()

function load() {
  if (loading) return
  loading = true
  fetch('/api/me', { credentials: 'same-origin', cache: 'no-store' })
    .then((r) => (r.ok ? r.json() : null))
    .then((d) => {
      value = Boolean(d && d.licensed === true)
    })
    .catch(() => {
      value = false
    })
    .finally(() => {
      loading = false
      listeners.forEach((l) => l())
    })
}

function subscribe(listener: () => void) {
  if (listeners.size === 0) load()
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function useLicensed(): boolean | null {
  return useSyncExternalStore(
    subscribe,
    () => value,
    () => null,
  )
}
