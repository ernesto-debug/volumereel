/**
 * The second plan: lifetime access plus one live group call. One place for its price, its date and its wording,
 * so the pricing section, the paywall overlay, the checkout route, the account page and the emails can never
 * say different things.
 *
 * It is the same license as the lifetime plan (kind 'lifetime' in purchases), so a sale counts on the price ladder.
 * The call is a dated event with a fixed number of seats: the plan stops being sold when the call starts
 * (CALL_PLAN.closesAt) or when the seats are gone, and the page hides it.
 *
 * This file is imported by client components. Nothing secret belongs here (the join link lives in src/lib/call.ts).
 */
export type PlanId = 'base' | 'call'

export const CALL_PLAN = {
  /** The lowest the call plan ever costs. */
  priceCents: 14700,
  /** What the call adds on top of the lifetime price, wherever the ladder is: $99 -> $147, $149 -> $197. */
  gapCents: 4800,
  /** What the call costs a buyer who already owns lifetime access (the add-on on /account). */
  addonCents: 5000,
  /** Seats on the call. Every registration takes one, from the plan or from the add-on. */
  seats: 100,
  title: 'Lifetime + group call',
  short: 'Everything in Lifetime, plus a 1-hour live group call with Ernesto.',
  /** Shown on the page. Keep in step with startsAt. */
  dateLabel: 'Wednesday, December 9',
  timeLabel: '7:00 PM EST',
  whenLabel: 'Wednesday, December 9 at 7:00 PM EST',
  /** The start of the call: 7:00 PM in New York (EST is UTC-5 in December). */
  startsAt: '2026-12-09T19:00:00-05:00',
  durationMin: 60,
  /** Last moment the call is sold: when it starts. */
  closesAt: '2026-12-09T19:00:00-05:00',
  /** The calendar entry. */
  eventTitle: 'VolumeReel live call with Ernesto',
  /** On the Stripe checkout page and the receipt. */
  stripeName: 'VolumeReel lifetime access + group call',
  stripeDescription: 'Lifetime access to VolumeReel, plus a 1-hour live group call with Ernesto on Wednesday, December 9 at 7:00 PM EST. The link is sent to the email you pay with.',
  addonStripeName: 'VolumeReel live group call',
  /** The shared link in the email (GET /call/join): the same seat, bought without signing in. */
  sharedStripeName: 'VolumeReel live call, December 9',
  sharedStripeDescription: 'A seat on the 1-hour live group call with Ernesto on Wednesday, December 9 at 7:00 PM EST. The join link is shown right after payment and emailed to you.',
  addonStripeDescription: 'A seat on the 1-hour live group call with Ernesto on Wednesday, December 9 at 7:00 PM EST. The link is sent to the email you pay with.',
} as const

/** What the call plan adds, under "Everything in Lifetime". */
export const CALL_LINES: string[] = [
  'A 1-hour live group call with Ernesto (@ErnestoSOFTWARE)',
  'Ernesto scaled an app to $150K a month and several other businesses past $100K',
  'He shows you how to get the most out of VolumeReel: the reactions and the full workflow',
  `${CALL_PLAN.whenLabel}. The link comes by email`,
]

/** The overlay's short version of the same, shown on top of the list when the call plan is picked. */
export const CALL_LINES_SHORT: string[] = [
  'A 1-hour live group call with Ernesto (@ErnestoSOFTWARE)',
  'He scaled an app to $150K a month and several other businesses past $100K',
  'He shows you how to get the most out of VolumeReel',
]

/** What the call covers, for the pages and emails a registered buyer sees. */
export const CALL_COVERS: string[] = ['How Ernesto scaled Prayer Lock to $150K a month', 'How to use the reactions', 'Live Q&A']

// Two switches, both server side, both off unless the environment sets them, so a deploy never puts
// either one live by accident:
//   CALL_PLAN=on   the "Lifetime + group call" plan for new buyers: the pricing section and the paywall overlay.
//   CALL_ADDON=on  the call add-on for people who already own lifetime access: the card on /account and its checkout.
// With only CALL_ADDON on, the public pages show the single lifetime plan and never mention the call.
// The closing time and the seat cap apply to both. Seats are a second condition: see callOffer() in src/lib/call.ts.

/** Which way the call is being bought. */
export type CallWay = 'plan' | 'addon'

const beforeClose = (now: number) => now < Date.parse(CALL_PLAN.closesAt)

/** True while the "Lifetime + group call" plan is on sale, as far as the switch and the calendar go. Server only (the page learns it from /api/price). */
export function callPlanOpen(now: number = Date.now()): boolean {
  return process.env.CALL_PLAN === 'on' && beforeClose(now)
}

/** True while the add-on for existing buyers is on sale, as far as the switch and the calendar go. Server only. */
export function callAddonOpen(now: number = Date.now()): boolean {
  return process.env.CALL_ADDON === 'on' && beforeClose(now)
}

/**
 * True until the call is over, while either switch is on. This is what a buyer who already has a seat depends on:
 * their card on /account, the /call page, the details form and the calendar file. Server only.
 */
export function callVisible(now: number = Date.now()): boolean {
  const on = process.env.CALL_PLAN === 'on' || process.env.CALL_ADDON === 'on'
  return on && now < Date.parse(CALL_PLAN.startsAt) + CALL_PLAN.durationMin * 60_000
}

/** The call plan's price for a given lifetime price. */
export function callPlanCents(baseCents: number): number {
  return Math.max(CALL_PLAN.priceCents, baseCents + CALL_PLAN.gapCents)
}

/** "37 of 100 seats left". Only ever called with a number the server counted. */
export function seatsLine(left: number): string {
  return `${left} of ${CALL_PLAN.seats} seats left`
}
