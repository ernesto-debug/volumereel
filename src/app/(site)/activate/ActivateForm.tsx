'use client'

import { useActionState } from 'react'
import { activateLicenseAction, type ActivateState } from './actions'

const initial: ActivateState = { error: null, key: '' }

export function ActivateForm() {
  const [state, action, pending] = useActionState(activateLicenseAction, initial)
  return (
    <form action={action} className="mt-8">
      <label htmlFor="key" className="text-[13px] font-medium text-ink-2">
        License key
      </label>
      <div className="mt-2 flex flex-col gap-2 sm:flex-row">
        <input
          id="key"
          name="key"
          defaultValue={state.key}
          placeholder="VR-XXXX-XXXX-XXXX"
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          required
          className="h-12 w-full min-w-0 shrink-0 rounded-full sm:w-auto sm:flex-1 sm:shrink bg-card px-5 font-mono text-[15px] tracking-wider ring-1 ring-line-2 outline-none placeholder:text-ink-3 focus:ring-ink/40"
        />
        <button
          type="submit"
          disabled={pending}
          className="h-12 shrink-0 rounded-full bg-ink px-6 text-[14.5px] font-medium text-bg hover:bg-ink/85 disabled:opacity-60"
        >
          {pending ? 'Checking…' : 'Activate'}
        </button>
      </div>
      <p role="alert" aria-live="polite" className="mt-3 min-h-[20px] text-[13px] text-red-600">
        {state.error}
      </p>
    </form>
  )
}
