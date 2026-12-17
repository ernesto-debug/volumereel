// What a buyer can say is wrong with a clip. Shared by the flag picker, the flag route and the owner page.
// The keys are what the database stores (db/flags.sql has the same list in a check).

export const FLAG_REASONS = [
  { key: 'face', label: 'Face looks wrong / glitch' },
  { key: 'emotion', label: 'Wrong emotion' },
  { key: 'ai', label: 'Looks AI' },
  { key: 'quality', label: 'Bad quality / cut' },
  { key: 'other', label: 'Other' },
] as const

export type FlagReason = (typeof FLAG_REASONS)[number]['key']

export const FLAG_NOTE_MAX = 300

export function isFlagReason(v: unknown): v is FlagReason {
  return typeof v === 'string' && FLAG_REASONS.some((r) => r.key === v)
}

export function reasonLabel(key: string): string {
  return FLAG_REASONS.find((r) => r.key === key)?.label ?? key
}

export const FLAG_STATUSES = ['open', 'fixed', 'dismissed'] as const
export type FlagStatus = (typeof FLAG_STATUSES)[number]

export function isFlagStatus(v: unknown): v is FlagStatus {
  return typeof v === 'string' && (FLAG_STATUSES as readonly string[]).includes(v)
}

/**
 * The note as typed, cleaned: control characters out (line breaks kept, at most one blank line in a row), spaces
 * trimmed. Returns null for "no note", or 'too_long' when it is over FLAG_NOTE_MAX characters after cleaning.
 */
export function cleanFlagNote(v: unknown): string | null | 'too_long' | 'bad' {
  if (v === undefined || v === null) return null
  if (typeof v !== 'string') return 'bad'
  if (v.length > FLAG_NOTE_MAX * 4) return 'too_long'
  const s = v
    .replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0009\u000B-\u001F\u007F-\u009F​-‏‪-‮⁦-⁩]/g, '')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
  if (!s) return null
  return s.length > FLAG_NOTE_MAX ? 'too_long' : s
}
