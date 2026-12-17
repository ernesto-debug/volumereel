import { CALL_PLAN } from './call-plan'
import type { Mail } from './email'
import { SITE } from './site'

// The emails around a purchase and the live call. Each one is written once as a list of blocks and rendered
// twice from it: a plain-text part and a simple HTML part, so the two can never say different things.
// Nothing a buyer typed goes into these emails. Every value is escaped in the HTML anyway.
// Pure functions, no I/O: sending is src/lib/email.ts.

type Block = { p: string } | { list: string[] } | { facts: [string, string][] } | { link: [label: string, url: string] } | { sign: string }

const esc = (v: string) => v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;')

function toText(blocks: Block[]): string {
  return blocks
    .map((b) => {
      if ('p' in b) return b.p
      if ('list' in b) return b.list.map((l) => `- ${l}`).join('\n')
      if ('facts' in b) return b.facts.map(([k, v]) => `${k}: ${v}`).join('\n')
      if ('link' in b) return `${b.link[0]}: ${b.link[1]}`
      return b.sign
    })
    .join('\n\n')
}

const P = 'margin:0 0 16px;font-size:16px;line-height:24px;color:#1b1c19;'
const A = 'color:#0e8a50;text-decoration:underline;'

function toHtml(subject: string, blocks: Block[]): string {
  const body = blocks
    .map((b) => {
      if ('p' in b) return `<p style="${P}">${esc(b.p)}</p>`
      if ('list' in b) return `<ul style="margin:0 0 16px;padding:0 0 0 20px;font-size:16px;line-height:24px;color:#1b1c19;">${b.list.map((l) => `<li style="margin:0 0 4px;">${esc(l)}</li>`).join('')}</ul>`
      if ('facts' in b)
        return `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 16px;border-collapse:collapse;border-top:1px solid #e3e4df;width:100%;">${b.facts
          .map(([k, v]) => `<tr><td style="padding:10px 16px 10px 0;border-bottom:1px solid #e3e4df;font-size:14px;line-height:20px;color:#6d7069;white-space:nowrap;vertical-align:top;">${esc(k)}</td><td style="padding:10px 0;border-bottom:1px solid #e3e4df;font-size:16px;line-height:22px;color:#1b1c19;width:100%;">${esc(v)}</td></tr>`)
          .join('')}</table>`
      if ('link' in b) return `<p style="${P}">${esc(b.link[0])}: <a href="${esc(b.link[1])}" style="${A}">${esc(b.link[1].replace(/^https:\/\//, ''))}</a></p>`
      return `<p style="${P}margin-top:24px;">${esc(b.sign)}</p>`
    })
    .join('\n')
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(subject)}</title>
</head>
<body style="margin:0;padding:0;background:#ffffff;">
<div style="max-width:560px;margin:0 auto;padding:32px 20px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif;">
<p style="margin:0 0 24px;font-size:14px;line-height:20px;font-weight:600;color:#0e8a50;">VolumeReel</p>
${body}
</div>
</body>
</html>
`
}

function mail(to: string, subject: string, blocks: Block[]): Mail {
  return { to, subject, text: toText(blocks) + '\n', html: toHtml(subject, blocks) }
}

const SIGN_IN = `${SITE}/signin`
const LIBRARY = `${SITE}/reactions`
const ACCOUNT = `${SITE}/account`

/** Written as Ernesto, so "I". Same three things as CALL_COVERS. */
const COVERS = ['How I scaled Prayer Lock to $150K a month', 'How to use the reactions', 'Live Q&A, bring your questions']

const CALL_FACTS: [string, string][] = [
  ['When', `${CALL_PLAN.whenLabel} (New York time)`],
  ['How long', '1 hour, live, with me'],
]

/**
 * The call, for someone who has a seat. `joinUrl` is the real link (env CALL_JOIN_URL) or null until it is set.
 * `account` = they have a VolumeReel account, where the link and the details form also live.
 */
function callBlocks(joinUrl: string | null, account: boolean): Block[] {
  return [
    { facts: CALL_FACTS },
    ...(joinUrl ? [{ link: ['Join link', joinUrl] } as Block] : []),
    {
      p: joinUrl
        ? account
          ? 'Keep this email. The join link is also on your account page.'
          : 'Keep this email. That link is how you get in.'
        : account
          ? 'The join link comes by email before the call. It will also be on your account page.'
          : 'The join link comes by email before the call.',
    },
    { p: 'What I cover:' },
    { list: COVERS },
    ...(account
      ? [{ p: 'One thing that helps me prepare: tell me about your app and the one question you most want answered. It takes a minute, on your account page.' } as Block, { link: ['Your account', ACCOUNT] } as Block]
      : []),
  ]
}

export type PurchaseMailKind = 'lifetime' | 'lifetime_call' | 'call_addon' | 'call_only'

/**
 * The one email a buyer gets after paying.
 *   lifetime       you have access, how to sign in, where the library is
 *   lifetime_call  the same, plus the call
 *   call_addon     an existing buyer added the call: the call, and a reminder of how to sign in
 *   call_only      a seat bought through the shared link with an email that has no license: the call, nothing else.
 *                  It never mentions a library, an account or signing in.
 * `joinUrl` is put in the three call emails when it is set.
 */
export function purchaseMail(to: string, kind: PurchaseMailKind, joinUrl: string | null = null): Mail {
  const access: Block[] = [
    { p: 'Sign in any time with this email address. We send you a 6-digit code, there is no password.' },
    { link: ['Sign in', SIGN_IN] },
    { link: ['The library', LIBRARY] },
  ]
  if (kind === 'lifetime') {
    return mail(to, 'You are in. Your VolumeReel access', [{ p: 'Your payment went through. You now have lifetime access to VolumeReel.' }, ...access, { p: 'Every reaction is yours to download, and every new one we add.' }, { sign: 'Ernesto' }])
  }
  if (kind === 'lifetime_call') {
    return mail(to, 'You are in. VolumeReel access and the live call on December 9', [
      { p: 'Your payment went through. You now have lifetime access to VolumeReel, and a seat on the live call.' },
      ...access,
      { p: 'The live call' },
      ...callBlocks(joinUrl, true),
      { sign: 'Ernesto' },
    ])
  }
  if (kind === 'call_only') {
    return mail(to, 'You are in for the live call on December 9', [{ p: 'Your payment went through. You have a seat on the live call.' }, ...callBlocks(joinUrl, false), { sign: 'Ernesto' }])
  }
  return mail(to, 'You are in for the live call on December 9', [
    { p: 'Your payment went through. You have a seat on the live call.' },
    ...callBlocks(joinUrl, true),
    { p: 'Your library is where it always was. Sign in with this email address, we send you a 6-digit code.' },
    { link: ['Sign in', SIGN_IN] },
    { sign: 'Ernesto' },
  ])
}

/**
 * The two reminders. Not scheduled by the site: private/call-reminder.mjs sends them by hand.
 * `joinUrl` is the real link (env CALL_JOIN_URL). A reminder is not sent without it.
 */
export function callReminderMail(to: string, when: 'day' | 'hour', joinUrl: string): Mail {
  const tail: Block[] = [{ link: ['Join the call', joinUrl] }, { p: 'The link is also on your account page.' }, { link: ['Your account', ACCOUNT] }, { p: 'What I cover:' }, { list: COVERS }, { sign: 'Ernesto' }]
  if (when === 'day') {
    return mail(to, `Tomorrow at ${CALL_PLAN.timeLabel}: the VolumeReel live call`, [
      { p: `The live call is tomorrow, ${CALL_PLAN.whenLabel} (New York time). It runs 1 hour.` },
      { p: 'If you have not told me about your app yet, do it today on your account page so I can prepare.' },
      ...tail,
    ])
  }
  return mail(to, 'The VolumeReel live call starts in 1 hour', [{ p: `We start in 1 hour, at ${CALL_PLAN.timeLabel} (New York time). It runs 1 hour.` }, ...tail])
}
