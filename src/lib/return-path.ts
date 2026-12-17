// Where sign-in may send a buyer back to. A fixed list of this site's own pages: nothing else is ever
// used as a redirect target, so ?next= cannot send anyone to another site (or to a path that is not a page).

const RETURN_PATHS = ['/account', '/call'] as const
export type ReturnPath = (typeof RETURN_PATHS)[number]

/** The path, if it is exactly one of the allowed ones. Anything else (another site, //host, a longer path, not a string) is null. */
export function safeReturnPath(input: unknown): ReturnPath | null {
  return typeof input === 'string' && (RETURN_PATHS as readonly string[]).includes(input) ? (input as ReturnPath) : null
}
