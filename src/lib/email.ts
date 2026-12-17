// Outgoing email, through Resend's HTTP API (https://resend.com/docs/api-reference/emails/send-email).
// Needs RESEND_API_KEY and MAIL_FROM (an address on a domain verified in that Resend account,
// e.g. "VolumeReel <signin@volumereel.com>"). Without both, nothing is sent and callers must say so:
// the site never pretends an email went out.

const ENDPOINT = 'https://api.resend.com/emails'

/**
 * Tests only. Outside a production build, SIGNIN_TEST_OUTBOX=<file> makes sendEmail() append the
 * message to that file instead of sending it. `next build` replaces process.env.NODE_ENV with
 * 'production', so this is always null in what gets deployed.
 */
function testOutbox(): string | null {
  return process.env.NODE_ENV !== 'production' ? process.env.SIGNIN_TEST_OUTBOX || null : null
}

export function emailConfigured(): boolean {
  if (testOutbox()) return true
  return Boolean(process.env.RESEND_API_KEY?.trim() && process.env.MAIL_FROM?.trim())
}

export interface Mail {
  to: string
  subject: string
  text: string
  /** Optional HTML part. The text part is always sent with it. */
  html?: string
}

export type SendResult = { ok: true } | { ok: false; reason: 'not_configured' | 'rejected' | 'network'; status?: number }

/** Sends one email (plain text, plus HTML when given). Never throws and never logs the recipient, the subject or the body. */
export async function sendEmail({ to, subject, text, html }: Mail): Promise<SendResult> {
  const outbox = testOutbox()
  if (outbox) {
    const { appendFile } = await import('node:fs/promises')
    await appendFile(outbox, JSON.stringify({ to, subject, text, ...(html ? { html } : {}) }) + '\n')
    return { ok: true }
  }
  const key = process.env.RESEND_API_KEY?.trim()
  const from = process.env.MAIL_FROM?.trim()
  if (!key || !from) return { ok: false, reason: 'not_configured' }
  try {
    const res = await fetch(ENDPOINT, {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from, to: [to], subject, text, ...(html ? { html } : {}) }),
      signal: AbortSignal.timeout(8000),
      cache: 'no-store',
    })
    if (!res.ok) {
      console.error('[email] provider answered', res.status)
      return { ok: false, reason: 'rejected', status: res.status }
    }
    return { ok: true }
  } catch (err) {
    console.error('[email] could not reach the provider', err instanceof Error ? err.name : 'error')
    return { ok: false, reason: 'network' }
  }
}

/** The sign-in code email. Short and plain on purpose. */
export function signInCodeMail(to: string, code: string): Mail {
  return {
    to,
    subject: `Your VolumeReel code: ${code}`,
    text: [
      `Your VolumeReel sign-in code is ${code}`,
      '',
      'It expires in 10 minutes and works once.',
      '',
      'If you did not ask for this, ignore it. Nobody can sign in without the code.',
    ].join('\n'),
  }
}
