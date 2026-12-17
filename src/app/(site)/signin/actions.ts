'use server'

import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { after } from 'next/server'
import { clearLicenseCookie, licenseFromRequestCookies, setLicenseCookie } from '@/lib/billing/license'
import { safeReturnPath } from '@/lib/return-path'
import { clientTag, hit, LIMITS } from '@/lib/security/ratelimit'
import { atLeast, requestSignInCode, verifySignInCode } from '@/lib/signin'

// Server actions: Next compares Origin with Host on every one, so another site cannot post to them.
// Every redirect here goes to a fixed path: the library, or one of the few pages in src/lib/return-path.ts.

export interface SignInState {
  step: 'email' | 'code'
  email: string
  error: string | null
  /** Bumped every time a code is asked for, so the form can show "sent" again. */
  sent: number
}

const MESSAGES = {
  invalid: 'That does not look like an email address.',
  bad: 'That code is not right or has expired. Check it, or send a new one.',
  slow: 'Too many tries. Wait 10 minutes, then try again.',
  off: 'Email sign-in is being set up. Use your license key for now.',
  server: 'Something went wrong on our side. Try again in a minute.',
}

// Every answer is held to a floor, so a buyer's email (one more query) and an unknown one
// take the same time from outside. The email itself is sent after the answer has gone.
const REQUEST_FLOOR_MS = 1200
const VERIFY_FLOOR_MS = 400

async function requestCode(prev: SignInState, email: string): Promise<SignInState> {
  // `prev` comes back from the browser, so only its two known fields are read.
  const sent = Number.isInteger(prev?.sent) && prev.sent >= 0 ? prev.sent : 0
  const back: SignInState = { step: prev?.step === 'code' ? 'code' : 'email', email, error: null, sent }
  try {
    const result = await atLeast(REQUEST_FLOOR_MS, (async () => requestSignInCode(email, clientTag(await headers())))())
    if (result.status === 'off') return { ...back, step: 'email', error: MESSAGES.off }
    if (result.status === 'invalid') return { ...back, step: 'email', error: MESSAGES.invalid }
    if (result.status === 'slow') return { ...back, error: MESSAGES.slow }
    if (result.send) after(result.send)
    // The same answer whether or not anything was sent.
    return { step: 'code', email: email.trim(), error: null, sent: sent + 1 }
  } catch (err) {
    console.error('[signin] request', err instanceof Error ? err.message : 'error')
    return { ...back, error: MESSAGES.server }
  }
}

/** The /signin form, both steps. `intent` says which button was pressed. */
export async function signInAction(prev: SignInState, formData: FormData): Promise<SignInState> {
  const email = String(formData.get('email') ?? '').slice(0, 300)
  if (formData.get('intent') !== 'verify') return requestCode(prev, email)

  const code = String(formData.get('code') ?? '').slice(0, 40)
  const back: SignInState = { step: 'code', email, error: null, sent: Number.isInteger(prev?.sent) ? prev.sent : 1 }
  let ok = false
  try {
    const result = await atLeast(VERIFY_FLOOR_MS, (async () => verifySignInCode(email, code, clientTag(await headers())))())
    if (!result.ok) return { ...back, error: result.reason === 'slow' ? MESSAGES.slow : MESSAGES.bad }
    await setLicenseCookie(result.licenseKey)
    ok = true
  } catch (err) {
    console.error('[signin] verify', err instanceof Error ? err.message : 'error')
    return { ...back, error: MESSAGES.server }
  }
  // `next` comes from the form, so it is only used when it is one of the allowed pages.
  if (ok) redirect(safeReturnPath(formData.get('next')) ?? '/reactions')
  return back
}

/** Sidebar and /account: forget the license on this browser. */
export async function signOutAction(): Promise<void> {
  await clearLicenseCookie()
  redirect('/')
}

/** /account: the license key of the signed-in browser, only when asked for. */
export async function revealLicenseKeyAction(): Promise<{ key: string | null }> {
  try {
    const lic = await licenseFromRequestCookies()
    if (!lic) return { key: null }
    if (!(await hit(`reveal:${lic.key}`, LIMITS.keyReveal)).ok) return { key: null }
    return { key: lic.key }
  } catch (err) {
    console.error('[account] reveal', err instanceof Error ? err.message : 'error')
    return { key: null }
  }
}
