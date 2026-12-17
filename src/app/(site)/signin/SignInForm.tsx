'use client'

import { useActionState } from 'react'
import type { ReturnPath } from '@/lib/return-path'
import { signInAction, type SignInState } from './actions'

const initial: SignInState = { step: 'email', email: '', error: null, sent: 0 }

const INPUT = 'h-12 w-full min-w-0 shrink-0 rounded-full bg-card px-5 text-[16px] ring-1 ring-line-2 outline-none placeholder:text-ink-3 focus:ring-ink/40'
const PRIMARY = 'h-12 shrink-0 rounded-full bg-ink px-6 text-[14.5px] font-medium text-bg hover:bg-ink/85 disabled:opacity-60'
const QUIET = 'text-ink-2 underline decoration-line-2 underline-offset-4 hover:text-ink disabled:opacity-60'

/** Step 1: the email. Step 2: the 6-digit code that was sent to it. `next` is where to go after (checked again on the server). */
export function SignInForm({ next = null }: { next?: ReturnPath | null }) {
  const [state, action, pending] = useActionState(signInAction, initial)

  if (state.step === 'code') {
    return (
      <form action={action} className="mt-8">
        <input type="hidden" name="email" value={state.email} />
        {next && <input type="hidden" name="next" value={next} />}
        <p key={state.sent} className="text-[14.5px] leading-relaxed text-ink-2">
          {state.sent > 1 ? 'New code requested. ' : ''}If <span className="break-all text-ink">{state.email}</span> has a purchase, we sent it a 6-digit code. It can take a minute to arrive, and it expires in 10 minutes.
        </p>
        <label htmlFor="code" className="mt-6 block text-[13px] font-medium text-ink-2">
          Code
        </label>
        <div className="mt-2 flex flex-col gap-2 sm:flex-row">
          <input
            id="code"
            name="code"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9 \-]*"
            maxLength={9}
            placeholder="123456"
            spellCheck={false}
            autoFocus
            required
            className={`${INPUT} font-mono tracking-[0.3em] sm:flex-1`}
          />
          <button type="submit" name="intent" value="verify" disabled={pending} className={PRIMARY}>
            {pending ? 'Checking…' : 'Sign in'}
          </button>
        </div>
        <p role="alert" aria-live="polite" className="mt-3 min-h-[20px] text-[13px] text-red-500">
          {state.error}
        </p>
        <p className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-[13px]">
          <button type="submit" name="intent" value="request" formNoValidate disabled={pending} className={QUIET}>
            Send a new code
          </button>
          <a href={next ? `/signin?next=${encodeURIComponent(next)}` : '/signin'} className={QUIET}>
            Use a different email
          </a>
        </p>
      </form>
    )
  }

  return (
    <form action={action} className="mt-8">
      {next && <input type="hidden" name="next" value={next} />}
      <label htmlFor="email" className="text-[13px] font-medium text-ink-2">
        Email you paid with
      </label>
      <div className="mt-2 flex flex-col gap-2 sm:flex-row">
        <input
          id="email"
          name="email"
          type="email"
          inputMode="email"
          autoComplete="email"
          autoCapitalize="none"
          spellCheck={false}
          defaultValue={state.email}
          placeholder="you@example.com"
          maxLength={254}
          required
          className={`${INPUT} sm:flex-1`}
        />
        <button type="submit" name="intent" value="request" disabled={pending} className={PRIMARY}>
          {pending ? 'Sending…' : 'Send code'}
        </button>
      </div>
      <p role="alert" aria-live="polite" className="mt-3 min-h-[20px] text-[13px] text-red-500">
        {state.error}
      </p>
    </form>
  )
}
