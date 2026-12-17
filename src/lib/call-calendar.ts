import { CALL_COVERS, CALL_PLAN } from './call-plan'
import { SITE } from './site'

// The calendar entry for the live call: a Google Calendar link and an .ics file, both built from CALL_PLAN.
// Neither carries the join link. It is sent by email and shown on /account to registered buyers only.

const stamp = (ms: number) => new Date(ms).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z')

function times(): { start: string; end: string } {
  const start = Date.parse(CALL_PLAN.startsAt)
  return { start: stamp(start), end: stamp(start + CALL_PLAN.durationMin * 60_000) }
}

const DETAILS = `1-hour live group call with Ernesto. ${CALL_COVERS.join('. ')}. The join link is sent by email before the call and is on your account page: ${SITE}/account`

export function googleCalendarUrl(): string {
  const { start, end } = times()
  const q = new URLSearchParams({ action: 'TEMPLATE', text: CALL_PLAN.eventTitle, dates: `${start}/${end}`, details: DETAILS })
  return `https://calendar.google.com/calendar/render?${q.toString()}`
}

/** Text values in an .ics file escape backslash, semicolon, comma and line breaks (RFC 5545). */
const icsText = (v: string) => v.replace(/\\/g, '\\\\').replace(/;/g, '\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n')

/** Lines longer than 75 bytes are folded: the rest goes on the next line after one space. The text here is ASCII. */
function fold(line: string): string {
  const parts: string[] = []
  let rest = line
  while (rest.length > 74) {
    parts.push(rest.slice(0, 74))
    rest = rest.slice(74)
  }
  parts.push(rest)
  return parts.join('\r\n ')
}

export function callIcs(): string {
  const { start, end } = times()
  return (
    [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//VolumeReel//Live call//EN',
      'CALSCALE:GREGORIAN',
      'METHOD:PUBLISH',
      'BEGIN:VEVENT',
      'UID:live-call-2026-12-09@volumereel.com',
      `DTSTAMP:${start}`,
      `DTSTART:${start}`,
      `DTEND:${end}`,
      `SUMMARY:${icsText(CALL_PLAN.eventTitle)}`,
      `DESCRIPTION:${icsText(DETAILS)}`,
      `URL:${SITE}/account`,
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      `DESCRIPTION:${icsText(CALL_PLAN.eventTitle)}`,
      'TRIGGER:-PT1H',
      'END:VALARM',
      'END:VEVENT',
      'END:VCALENDAR',
    ]
      .map(fold)
      .join('\r\n') + '\r\n'
  )
}
