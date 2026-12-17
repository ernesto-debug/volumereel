'use server'

import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { lookupLicense, setLicenseCookie } from '@/lib/billing/license'
import { clientTag, hit, LIMITS } from '@/lib/security/ratelimit'

export interface ActivateState {
  error: string | null
  key: string
}

const MESSAGES = {
  invalid: 'That doesn’t look like a license key. It starts with VR-.',
  missing: 'We couldn’t find that key. Check it against your receipt email.',
  pending: 'This key isn’t active yet. If you just paid, wait a minute and try again.',
  refunded: 'This key was refunded, so it no longer unlocks VolumeReel.',
  server: 'Something went wrong on our side. Try again in a minute.',
  slow: 'Too many tries. Wait 10 minutes, then try again.',
}

/**
 * Key guessing guard: a few tries per IP address, and a ceiling for everyone together.
 * Counted before the key is looked at. If the counter cannot be read the try is refused.
 */
async function allowed(): Promise<boolean> {
  const tag = clientTag(await headers())
  // Per address first. A caller who is already over their own limit must NOT add to the
  // shared counter: otherwise one address could use up the ceiling and lock every buyer out.
  const mine = await hit(`activate:${tag}`, LIMITS.activate)
  if (!mine.ok) return false
  const all = await hit('activate:all', LIMITS.activateAll)
  return all.ok
}

type Check = { ok: true; key: string } | { ok: false; error: string }

async function checkKey(input: unknown): Promise<Check> {
  if (typeof input !== 'string' || !input.trim()) return { ok: false, error: MESSAGES.invalid }
  const license = await lookupLicense(input)
  if (!license) {
    return { ok: false, error: /^\s*VR/i.test(input) || input.replace(/\W/g, '').length >= 12 ? MESSAGES.missing : MESSAGES.invalid }
  }
  if (license.status === 'pending') return { ok: false, error: MESSAGES.pending }
  if (license.status === 'refunded') return { ok: false, error: MESSAGES.refunded }
  return { ok: true, key: license.key }
}

/** /activate form: paste a key, get the cookie, go to the library. */
export async function activateLicenseAction(_prev: ActivateState, formData: FormData): Promise<ActivateState> {
  const raw = String(formData.get('key') ?? '')
  let result: Check
  try {
    if (!(await allowed())) return { error: MESSAGES.slow, key: raw }
    result = await checkKey(raw)
    if (result.ok) await setLicenseCookie(result.key)
  } catch (err) {
    console.error('[activate]', err)
    return { error: MESSAGES.server, key: raw }
  }
  if (!result.ok) return { error: result.error, key: raw }
  redirect('/reactions')
}
