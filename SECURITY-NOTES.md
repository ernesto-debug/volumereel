# VolumeReel security notes

Written Nov 30 2026 with the API key work, for the reviewer who comes next. It says what protects what, where the code is, and what is still open.

## What is worth stealing

1. The clean 1080 x 1920 originals (the product). They live in a private Vercel Blob store.
   Since the Nov 30 lock, the small previews (540 x 960, silent) of every clip that is not one of the 100 free ones count too: they are in the same private store, not in the deployment.
2. License keys (`VR-XXXX-XXXX-XXXX`, 60 random bits). A key is the credential behind a buyer's account. Since Dec 1 the buyer does not need to see it: paying signs the browser in, and they come back with their email and a one-time code (see "Accounts and sign-in"). The key still works at `/activate`.
3. API keys (`vrk_live_` + 64 hex, 256 random bits).
4. Server secrets: `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `BLOB_READ_WRITE_TOKEN`, `DATABASE_URL`, `LICENSE_COOKIE_SECRET`.

## Previews: what is public and what is locked (Nov 30, late)

Before this, every clip had four public files in `public/reactions` (watermarked and clean, video and poster), and every id is in the page source. The blur and the lock on the library page were CSS only. That folder is gone from the deployment.

What anyone can load now, with no license:

| Thing | Where | Why it is fine |
| --- | --- | --- |
| Preview + poster of the 100 free clips | `public/free/<id>.mp4`, `.jpg` (static files) | The free set, by design. No watermark (owner's call). |
| A blur of every clip | `public/blur/<id>.jpg` | 36 x 64 JPEG made from a 9 x 16 pixel copy of the poster, under 1 KB. Colour and light only, no face. |
| The list of clips | `src/lib/reactions.json`, `src/lib/free-ids.json` in the page bundle | Ids, persona, reaction name, seconds. Text. |
| The 10 "viral vs ours" pairs | `public/examples/pairs` | Landing page. 10 of our clips at 540 x 960 are public here whether or not they are in the free set. |
| Persona face circles | `public/personas` | Stills of the base faces. |
| Discover clips | `public/discover` | Other people's posts, not our product. |

What needs a license:

| Route | Who gets the file | Everyone else |
| --- | --- | --- |
| `GET /api/reactions/[id]/preview` (mp4), `/poster` (jpg) | A browser with a signed license cookie whose license is `active` | 402 |
| `GET /api/v1/reactions/[id]/preview`, `/poster` | `Authorization: Bearer <API key>`, key not revoked, license `active` | 401 / 403 |

- The files are `previews/<id>.mp4` and `previews/<id>.jpg` in the private Blob store, read through `src/lib/preview.ts`. The id always comes out of `findReaction()` (exact match against the list). There is no public file and no storage URL behind a locked clip.
- The cookie route checks the cookie signature first (no database, no storage). A request without a cookie we signed is answered 402 before anything is read, so the open internet cannot make the route pull from storage. With a signed cookie the database check, the rate limit and the storage read run side by side, and the file is only sent when the license is active and inside its limit.
- The answer is `Cache-Control: private, max-age=86400` with `Vary: Cookie, Authorization`: the buyer's browser keeps it for a day, the CDN and proxies may not store it. Range requests work (Safari needs them).
- Rate limit: 1,200 previews and posters a minute per license (`LIMITS.preview`). The API routes share the 120 a minute per key.
- The free set is `src/lib/free-ids.json`, written by `scripts/build-free.mjs` from `pickFree()` in `src/lib/reaction-pick.ts`. The pages, the routes and the build all read that one file. The same script makes `public/free` hold exactly those 200 files and deletes anything else there.
- The guard: `scripts/check-public.mjs` runs before every `next build` (`npm run build`, so on Vercel too) and at the end of `build-free.mjs`. The build stops if `public/reactions` holds any media, if `public/free` holds a file that is not a free clip, if any file in `public/` is named after a locked clip, or if a file in `public/blur` is bigger than 4 KB.
- `scripts/build-reactions.py` writes previews to `private/previews` (never deployed, `.vercelignore` has `/private`) and blurs to `public/blur`. It no longer writes a face into `public/`. `scripts/upload-originals.mjs` puts previews and originals in the private store.
- The watermark is gone. It was never the protection once the clean files were public, and now the lock is. The old watermarked and clean files were moved to `private/old-public-reactions-nov30` on the owner's machine (not deployed, safe to delete once he is happy).
- A license holder can save the previews of everything, and the originals too. That is what the license is. What a leaked cookie can pull is capped by the rate limits, and a refund turns the cookie off at once.

### Old deployments and Skew Protection (found and closed Nov 30)

- Deployment URLs (`opreels-<hash>-...vercel.app`) still answer 302 to the Vercel login (`ssoProtection: all_except_custom_domains`). Checked again on 4 old deployments.
- **Skew Protection was a way in.** It is on for this project (12 hours), and it lets the production domain serve a file from an older deployment when the request names it: `?dpl=<deployment id>`, the `x-deployment-id` header or the `__vdpl` cookie. Deployment ids are printed in every page's HTML. Right after the lock went live, `volumereel.com/reactions/<id>-clean.mp4?dpl=<old id>` still gave the video (720 of 720 tries).
- Closed by setting the project's `skewProtectionBoundaryAt` to the creation time of the first locked deployment (`dpl_GxZNfevwCzzpKEgzM6MfqDHm6rTR`, 1796098221980). Deployments made before that can no longer be asked for. After the change: 900 of 900 tries answer 404. To undo: PATCH the project with `skewProtectionBoundaryAt: null` (do not, while any deployment from before Nov 30 23:10 EST exists).
- **Never roll back or promote a deployment made before Nov 30 2026 23:10 EST.** Those builds contain the open `public/reactions` folder. Deleting them in the Vercel dashboard would remove the files for good.
- What cannot be undone: the previews were public until this deploy. Anyone who downloaded them before has them.

### Attacker test on production (Nov 30, no cookie, no key)

60 locked ids picked at random, 2,910 requests, 0 gave a video or a picture. `/reactions/<id>.mp4`, `.jpg`, `-clean.mp4`, `-clean.jpg`, `/free/<id>.*`, `/previews/<id>.mp4`, `/private/previews/<id>.mp4` and the image optimizer: 404 (400 for the optimizer on a route). The preview, poster and download routes: 402, also with an unsigned cookie, a badly signed cookie, `?key=`, a license key as a Bearer token, a Range header and HEAD. The `/api/v1` routes: 401 (429 after 20 made-up keys). Old deployments through the production domain: 404. Old deployment URLs: 302 to the Vercel login. `www.volumereel.com` and `opreels-app.vercel.app` answer the same. All 100 free clips load (200 files), and the largest blur file is 741 bytes.

Not tested on production: the licensed path (there is no buyer and no test license in the production database). It was tested on a local production build against the real Blob store: active license 200 and the same bytes as the source file, Range 206, refunded / pending / unknown / forged cookie 402, a refund turns the cookie and the API key off on the next request, request 1,201 in a minute gets 429.

### Cost of the locked previews

A locked preview is about 150 KB and a poster about 45 KB. Each one a buyer loads is one function call (two small database queries and one Blob read) and is then kept by the browser for a day. A grid page of 40 tiles is 40 poster calls plus a video call for each tile that scrolls into view. One buyer who scrolls the whole library once loads about 2,650 files, about 250 MB out of the Blob store and through the functions. At tens of buyers this is cents. If it ever matters, the next step is short-lived signed Blob URLs (`presignUrl` in `@vercel/blob`), which take the bytes off the functions; that puts storage URLs in the buyer's browser, so it was not done now.

## Who can reach the originals

Only two routes read the Blob store, both through `src/lib/original.ts`:

| Route | Who gets the file | Everyone else |
| --- | --- | --- |
| `GET /api/reactions/[id]/download` | A browser with a valid signed license cookie whose license is `active` in the database | 402 |
| `GET /api/v1/reactions/[id]/download` | A request with `Authorization: Bearer <API key>`, key not revoked, license `active` | 401 / 403 |
| `GET /api/reactions/[id]/download?t=<token>` | A one-time link from the MCP tool `download_reaction`: MAC valid for this clip and key, not expired (10 min), never used, key not revoked, license `active`, license download budget left | 403 / 410 / 429 |

- The storage path is `originals/<id>.mp4` and `<id>` always comes out of `findReaction()`, which is an exact match against `src/lib/reactions.json`. Request text is never put into a path. The v1 routes also test the id against `REACTION_ID_RE` first. `../` ids were tested: 404.
- The store is private: a blob URL without the server token gives nothing, and the routes stream the bytes, so no storage URL ever reaches a client.
- Removed today: the license key as `?key=VR-...` or as a Bearer token on the cookie route. Keys in URLs leak into logs, history and Referer headers.
- `/mcp` (Dec 6 2026, rebuilt on the official MCP SDK, `src/app/mcp/route.ts` + `src/lib/mcp/`). Stateless Streamable HTTP, POST only, one message per request (batches 400), body max 64 KB (413), an `Origin` from another site 403, any key-like query parameter 400. Auth = the /api/v1 rule: `Authorization: Bearer vrk_live_...` through `verifyApiKey()`; wrong/revoked key 401, inactive license 403, any other Authorization header 401. No header = free tier: the tools only ever see the 100 free ids (`src/lib/mcp/catalog.ts`), no downloads; a locked id gets the same answer as an id that does not exist. Limits: with a key every request counts in `api:<key id>` (shared with /api/v1), `download_reaction` in `apidl:<key id>`; without a key `mcpfree:<ip tag>` (60 a minute); wrong keys `apibad:<ip tag>`.
- MCP download links (`src/lib/mcp/download-link.ts`): `/api/reactions/<id>/download?t=<exp>.<key id>.<nonce>.<mac>`, HMAC-SHA256 with a key derived from `LICENSE_COOKIE_SECRET` over clip id, key id, expiry and nonce. On use: MAC and expiry first (no database), then key not revoked and license active (looked up again, so a revoke or refund after the link was made stops it), then the one-use mark (a row in `rate_limits` keyed by a hash of the nonce), then the license's shared download budget. HEAD with a token is 405 so it cannot burn the link. With a token the cookie is never read.
- `/api/formats` and `/api/appsearch` (an open proxy to the iTunes search API) are closed too (410, flag `LEGACY_API`). The pages that used them already redirect.

## API keys (`src/lib/apikeys.ts`, `db/api.sql`)

- Made with `crypto.randomBytes(32)`. Format `vrk_live_<64 hex>`.
- The database holds only the SHA-256 hex of the key (`key_hash`, unique) and a display prefix (`vrk_live_` + 6 characters). The full key is in the create response once and nowhere else. It is not logged.
- Each key belongs to one license (`license_key`, foreign key, `on delete cascade`). At most 5 active keys per license. The create runs in a transaction that locks the license row, so two requests at once cannot both pass the count.
- Check on every call (`verifyApiKey`): regex first (a malformed key never reaches the database), look up by hash where `revoked_at is null`, join `licenses`, compare the hashes with `timingSafeEqual`, then require `licenses.status = 'active'`.
- Revoke sets `revoked_at`; the next call fails with 401. There is no cache in front of the check.
- Refund: the Stripe webhook (`refundCharge` in `src/lib/billing/fulfill.ts`) sets the license to `refunded` when nothing paid is left. Because of the join, every key of that license answers 403 from then on. Tested locally.
- A revoked key and a key that never existed give the same 401.
- Who can make a key: only a browser whose license cookie maps to an `active` license. "Subscription" in the owner's words means this paid license; there is no subscription product in the code yet (only a TODO).

## The REST API (`src/app/api/v1/*`, shared code in `src/lib/api/v1.ts`)

- Auth is the `Authorization` header only. A request with `key`, `api_key`, `apikey`, `token` or `access_token` in the query string gets 400 `key_in_url`.
- Errors are always `{ "error": { "code", "message" } }`. A thrown error is logged on the server and answered as a plain 500 `internal_error`: no stack trace, no SQL, no file path.
- Every answer has `Cache-Control: no-store` and `X-Content-Type-Options: nosniff`. `await connection()` keeps the handlers out of prerendering and the cache.
- Input: `limit` 1 to 100, `offset` 0 to 100000, digits only; `persona` and `emotion` are letters, numbers, space and dash, 40 characters at most. Anything else is 400. The filters run over an in-memory list, not SQL.
- No CORS headers on purpose: a web page on another origin cannot read the API, which keeps keys out of browser code.
- Links in answers are built from the constant `SITE` (`src/lib/site.ts`), never from the Host header.

## Key management routes (`src/app/api/keys/*`, `src/lib/api/keys-guard.ts`)

- `GET /api/keys`, `POST /api/keys`, `DELETE /api/keys/[id]`. All need the license cookie.
- POST and DELETE also need `sameOrigin()` (`src/lib/security/origin.ts`): an `Origin` header whose host equals the `Host` header, and `Sec-Fetch-Site: same-origin` when the browser sends it. No Origin means refused. POST must be `application/json` (a cross-site HTML form cannot send that without a preflight).
- Revoke is scoped by `license_key` in the SQL, so one license cannot revoke another's key (tested: 404). Key ids are random UUIDs.
- Key names are stripped to letters, numbers, space and `._-()`, 40 characters, and React escapes them on output.

## Rate limits (`src/lib/security/ratelimit.ts`, table `rate_limits`)

Postgres fixed-window counters, because the site runs on serverless functions and memory is not shared between instances. One upsert per check. IP addresses are stored only as an HMAC tag.

| What | Bucket | Limit |
| --- | --- | --- |
| Full-size downloads in the browser (cookie route) | per license | 120 a minute (added in the independent review) |
| Previews and posters of locked clips in the browser (cookie routes) | per license | 1,200 a minute |
| API calls | per API key | 120 a minute |
| API downloads | per API key | 30 a minute (also counted above) |
| API calls with a well-formed but unknown key | per IP | 20 a minute |
| License key tries on `/activate` | per IP | 10 per 10 minutes |
| License key tries, everyone together | global | 300 per 10 minutes |
| Checkout sessions started | per IP | 10 per 10 minutes |
| `/welcome` look-ups (each one calls Stripe) | per IP | 20 per 10 minutes |
| API keys made or revoked | per license / per IP | 20 an hour / 40 an hour |
| Sign-in codes asked for (`/signin` step 1) | per IP | 10 per 10 minutes |
| Sign-in codes asked for | per email | 3 per 10 minutes, 10 a day |
| Sign-in codes asked for, everyone together | global | 200 per 10 minutes |
| Sign-in code tries (`/signin` step 2) | per IP | 20 per 10 minutes |
| Sign-in code tries | per email | 10 per 10 minutes, 20 a day |
| Wrong tries on one code | per code (in `login_codes.attempts`) | 5, then the code is dead |
| License key shown on `/account` | per license | 20 an hour |
| "Get an invoice" with company details (`POST /api/invoice`) | per IP / per license | 20 an hour / 8 an hour |
| "Download invoice" (`GET /api/invoice/latest`, each one asks Stripe) | per IP | 30 per 10 minutes |
| Flags saved, changed or removed (`POST`/`DELETE /api/reactions/[id]/flag`) | per license / per IP | 60 / 120 per 10 minutes |

- The API, activate, sign-in and key routes fail closed: if the counter cannot be written the request is refused (they need the database anyway).
- Checkout and `/welcome` fail open (`hitOrAllow`), so a database hiccup does not block a sale.
- The IP comes from `x-real-ip`, then the first `x-forwarded-for` entry. On Vercel both are set by the platform. Behind any other proxy this must be looked at again. Checked on production in the review: 23 calls with a different made-up `X-Forwarded-For`, `X-Real-IP`, `Forwarded`, `X-Vercel-Forwarded-For` and `CF-Connecting-IP` each time still hit the per-IP limit (429), so a caller cannot dodge a limit by sending those headers.
- On `/activate` the per-IP counter is checked first, and only a caller inside their own limit adds to the shared `activate:all` counter. (Before the review both were counted every time, so one address sending 300 requests in 10 minutes locked activation for every buyer.) The shared ceiling can still be used up by about 30 addresses working together; see the open list.
- Sign-in counts in this order: the caller's address, then the email, then the shared ceiling. A caller who is over an earlier limit adds nothing to a later counter, so a blocked address cannot use up a buyer's per-email allowance or the ceiling (tested). Emails are in the bucket name only as an HMAC tag.
- `/api/price` asks the database at most once every 5 seconds per server instance.

## License cookie (`src/lib/billing/license.ts`)

- `vr_license = <key>.<HMAC-SHA256(key, LICENSE_COOKIE_SECRET)>`, checked with `timingSafeEqual`.
- Flags: `HttpOnly`, `Secure` in production, `SameSite=Lax`, `Path=/`, 400 days (the longest browsers keep).
- The cookie alone is not enough: every read looks the key up and needs `status = 'active'`, so a refunded key stops working at once even with a valid cookie.
- It is set in three places and nowhere else: the `/activate` server action (a license key), the `/signin` server action (email + code), and `GET /welcome` (the browser that just paid, see "Accounts and sign-in"). Next checks Origin against Host on every server action.
- It is cleared by the sign-out server action (sidebar and `/account`). Signing out forgets the license on that browser only. There is no server-side session list: a copied cookie keeps working until the license is refunded or `LICENSE_COOKIE_SECRET` is changed (which signs everybody out).

## Accounts and sign-in (Dec 1 2026)

The email typed at Stripe checkout is the account. Nothing new identifies a buyer on the server: every way in ends with the same signed `vr_license` cookie for one ACTIVE license, and every read still checks `licenses.status = 'active'`.

### After paying (`GET /welcome`, `src/app/(site)/welcome/route.ts`)

- `POST /api/checkout` puts 16 random bytes in the cookie `vr_checkout` (`HttpOnly`, `Secure`, `SameSite=Lax`, 2 hours) and their SHA-256 in the Stripe session's metadata (`claim`). One value per browser, reused across checkouts.
- Stripe sends the buyer back to `/welcome?session_id=...`. The handler asks Stripe, fulfills the session (same code as the webhook), and sets the license cookie only when all of this is true: the session is paid, it belongs to this app, its license is active, the session was created less than 2 hours ago, and the browser holds the `vr_checkout` value whose hash is in the session. Then it redirects to `/reactions?welcome=1` (a one-time banner; the flag is taken out of the address bar by the page).
- Everyone else is sent to `/signin` with a plain notice and gets no cookie. So a session id from browser history, a forwarded link, or a link an attacker made with their own purchase and sent to a victim does nothing. This is stricter than the old page, which showed the key and set the cookie for anyone holding the link, for as long as Stripe kept the session.
- Tested locally with a real test-mode payment: the paying browser lands in the library signed in; the same link without the cookie, or with another cookie value, answers `307 /signin?paid=yes` with no `Set-Cookie`. Not tested: the 2 hour edge (it is one comparison against `session.created`).
- Cost of being strict: a buyer who starts checkout in one browser and finishes in another (an in-app browser handing over to Safari) lands on `/signin` instead of the library.

### Sign in with email + code (`/signin`, `src/lib/signin.ts`, table `login_codes` in `db/signin.sql`)

- Step 1 takes an email. It is trimmed and lowercased and matched against `lower(customers.email)`. Only an email with an `active` license gets a code. With several licenses, a lifetime one wins, then the newest.
- **Enumeration.** The answer is always "If that email has a purchase, we sent a code", for a buyer, a stranger, a refunded and an unpaid license (tested: the two pages are identical). No email is sent when there is no license. The answer is held to a 1.2 second floor and the email goes out after the answer (`after()`), so talking to the mail provider cannot show in the timing. The limits count the same for every email, so a "too many tries" answer says nothing either. Cost: if the provider refuses the email the buyer is not told; the code is killed and the failure is logged without the address.
- **Codes.** 6 digits from `crypto.randomInt`. Stored only as HMAC-SHA256 over row id + email + code, with a key derived from `LICENSE_COOKIE_SECRET` (so a database leak alone cannot test guesses). Good for 10 minutes, single use, dead after 5 wrong tries, and a new request kills every older code of that email. The try counter goes up in the same SQL statement that reads the row, so tries sent at the same moment cannot share one (tested: 8 at once stop at 5; 4 right ones at once, one gets in). Compared with `timingSafeEqual`. The license is checked again when the code is used (a refund in between refuses it).
- **Nothing in clear.** `login_codes` holds an HMAC of the email, not the address, and no code. Logs get neither. The email itself goes to Resend over HTTPS and nowhere else.
- **Email sending** is `src/lib/email.ts`, a plain `fetch` to Resend. It needs `RESEND_API_KEY` and `MAIL_FROM`. While either is missing, `/signin` says email sign-in is being set up and points at the license key; the action refuses and no code is made (tested). A test-only outbox (`SIGNIN_TEST_OUTBOX`) exists only when `NODE_ENV` is not `production`; `next build` compiles it out.

### Guessing a code: the numbers

A code is one of 1,000,000.

| Attacker's reach | Tries | Chance of getting in |
| --- | --- | --- |
| One code | 5 | 1 in 200,000 |
| One email, 10 minutes | 10 (2 codes' worth; the per-email try limit stops the 3rd code early) | 1 in 100,000 |
| One email, one day | 20 (the daily try limit; without it 10 codes x 5 = 50) | 1 in 50,000 |
| One email, attacked every day for a year | 7,300 | 0.73% |
| 100 buyer emails known, every day for a year | 730,000 | about 52% of getting into one of them |

- The last row is the honest weak spot of a 6-digit code. It needs the attacker to know real buyer emails, and each of those buyers gets at least 4 code emails a day for as long as it runs, which is hard to miss. What a hit gives: that buyer's library and API key page, their email and license key on `/account`. No payment data is on the site.
- The per-IP limits (10 requests and 20 tries per 10 minutes) slow one address down but do not change the table: the per-email day limit is what the odds rest on. All windows are fixed, so twice the limit can land across a window edge.
- If the buyer list grows or this is ever seen in the logs: go to 8 digits (100 times better), or lock an email's sign-in for a day after 3 dead codes. Both are small changes in `src/lib/signin.ts`.

### What is still open here

- **Q. A known buyer email can be annoyed and locked out of email sign-in.** Anyone can ask for codes for it: the buyer gets up to 10 emails a day, and once the day's 10 requests or 20 tries are used the buyer cannot sign in by email until the UTC day ends. The license key at `/activate` still works.
- **R. Until `RESEND_API_KEY` and `MAIL_FROM` are set on Vercel, email sign-in is off** and a buyer on a new device needs the key from the Stripe receipt.
- **S. The inbox is now a way in** (see point 2 in the list below).
- **T. `/api/me` tells a browser whether its own cookie is a live license.** That is all it says, and only to the cookie holder.

### Tested (Dec 1)

- 40 scripted checks of `src/lib/signin.ts` against the real database with made-up `example.com` buyers (all removed after): unknown email, buyer, wrong code x5, expired, reused, replaced by a newer code, refunded before and after the code, pending, another buyer's code, tries in parallel, provider error, every limit, the shared ceiling, the order of the counters, no key. Plus: both functions throw when the counter cannot be written (the actions answer "try again").
- A headless browser at 375 px on a dev server: the whole flow (ask, wrong code, right code, library, banner once, header and buy buttons switch to "Open library", `/account`, show key, sign out in both places). On a production build: the "being set up" page with no key, cookie flags `HttpOnly; Secure; SameSite=Lax; Path=/`, cross-origin server actions refused, `/api/reactions/<locked id>/preview|poster|download` 402 and `/api/v1` 401 without a license.
- One test-mode Stripe payment end to end (test key, test card), then the replay checks above. The test purchase, license, customer and counters were deleted.
- On production after the deploy, logged out: locked preview, poster and download 402 (also with a forged cookie), `/api/v1` 401, old public files 404, `/signin` shows the "being set up" page, the header says "Sign in", `/api/me` says `false`, `/welcome` with no or a bogus session goes to `/signin`, a cross-site checkout POST gets 403, and a same-site checkout start sets `vr_checkout` with `HttpOnly; Secure; SameSite=Lax`.
- Not tested: a real email through Resend (no key yet), a live-mode payment on production, the 2 hour edge.

## CSRF, route by route

| Route | Changes state | Guard |
| --- | --- | --- |
| `POST /api/checkout` | yes (pending license row, Stripe session) | `sameOrigin()` + rate limit (added today) |
| `POST /api/keys`, `DELETE /api/keys/[id]` | yes | `sameOrigin()` + license cookie + rate limit |
| Server actions: activate, sign in (ask for a code, enter a code), sign out, show license key | yes (cookie, codes) | Next's built-in Origin check + rate limits. Tested on a production build: a POST with a foreign `Origin` gets 500 "Invalid Server Actions request" and no cookie is set or cleared. |
| `GET /welcome?session_id=` | yes (sets the license cookie) | It is a GET that arrives from Stripe, so there is no Origin to check. The guard is the `vr_checkout` cookie: only the browser that started that checkout is signed in (see "Accounts and sign-in"). Rate limit 20 per 10 minutes per IP. |
| `GET /api/me` | no | Answers `{ licensed: true/false }` and nothing else. No CORS headers, and the Lax cookie is not sent on another site's fetch. |
| `POST /api/stripe/webhook` | yes | Stripe signature (`constructEvent` on the raw body); no cookie involved |
| `POST /api/invoice` | yes (Stripe customer details, a Stripe invoice, a `business_invoices` row) | `sameOrigin()` + `application/json` + license cookie + rate limits |
| `GET /api/invoice/latest` | no | license cookie; redirects to the Stripe PDF of the caller's own latest purchase |
| `/api/v1/*` | no (GET only) | Bearer key; cookies are ignored |
| `GET /api/reactions/[id]/download` | no | license cookie, `SameSite=Lax` |
| `GET /api/reactions/[id]/preview`, `/poster` | no | license cookie, `SameSite=Lax`. A Lax cookie is not sent on another site's `<video>`, `<img>` or fetch, and there are no CORS headers. |
| `POST`, `DELETE /api/reactions/[id]/flag` | yes (a `reaction_flags` row) | license cookie + `sameOrigin()` + `application/json` (POST) + rate limits |
| `GET /api/flags` | no | license cookie; the caller's own open flags only |
| `GET`, `POST /api/owner/flags` | POST yes (flag status) | owner check first (404 for everyone else), then `sameOrigin()` + `application/json` on POST |

## Stripe

- The webhook verifies the signature over the raw body and answers 400 without one. Handlers are idempotent on the Checkout session id.
- Prices are decided on the server at checkout time. The client sends only `{ kind }`.
- `/welcome` is a route handler now (`src/app/(site)/welcome/route.ts`). It takes a `session_id`, checks its shape, asks Stripe, fulfills a paid session of this app (`metadata.app`), and redirects. It never shows a key. See "Accounts and sign-in" for when it signs the browser in.
- The live key on Vercel is a restricted key (see the project memory).

## Flash sale, shown as "Discounted" (Dec 4 2026, built and tested on localhost only)

- `src/lib/flash-sale.ts`. On only while `FLASH_SALE_START` <= server clock < `FLASH_SALE_END` (both ISO with a time zone, end after start, at most 2 hours 10 minutes apart) AND `DISCOUNT_POST_URL` is a link to a post on X (`https://x.com/<handle>/status/<id>`). Anything else = no sale, logged once. Unset = the site as before. So nothing can start before the post exists.
- Only the plain lifetime plan is discounted: `POST /api/checkout` charges `floor(ladder price / 2)` as `unit_amount` only when `saleOpen()` is true at the moment the session is made AND the body's `discountFrom` is that very post, by `matchDiscountPost()` in `src/lib/discount-link.ts`, run on the server. Missing either one, the normal price. A session made after the end gets the normal price. The call plan, the call add-on and packs are untouched.
- Same post means: host x.com or twitter.com (www., mobile., m. in front are the same), http or https, path `/<handle>/status/<id>` (anything after the id ignored), query and fragment ignored, same id digits, handle compared without case. Spaces around the paste are ignored. The page runs the same check first, only for a fast answer.
- The link proves nothing (anyone can copy a public post). It is a soft gate that makes buyers open the post. What it can never do is lower the price outside the window, below half, or for a link that is not the post.
- Sale sessions: `allow_promotion_codes: false` (no code stacks on the 50%), metadata `sale=flash_50`, `regular_cents` and `discount_from` (the pasted link, cut to Stripe's 500 characters), and `expires_at` = the sale's end, but never under the 31 minutes Stripe needs and never over the usual hour. So a checkout opened in the last minutes can still be paid up to about 30 minutes after the end. Nothing new is needed in Stripe.
- A sale purchase is a normal paid lifetime purchase (`amount_cents` = what was charged), so it counts on the ladder like any sale.
- `/api/price` adds `sale` (prices, start, end, server time, the count of paid lifetime purchases since the start, and `postUrl`, the public post). The page only draws the sale from that answer and drops it when its count down reaches `endsAt`.
- `public/discount/copy-the-link.mp4` and `.jpg`: the "copy the link, paste it here" tutorial on the discount step. Not a clip, not named after one; `check-public.mjs` passes.
- No route that serves a clip changed. The bar is a client component; no page became dynamic.

## Flag a reaction (Dec 5 2026, built and tested on localhost only)

A license holder can report a problem with a clip ("Face looks wrong / glitch", "Wrong emotion", "Looks AI", "Bad quality / cut", "Other", plus an optional note of up to 300 characters). The owner reviews the flags at `/owner/flags`.

**Buyer side.** A flag next to Download on each tile and in the viewer's bottom bar, drawn only for a browser with a license (the same `access === 'unlocked'` the Download button uses). Code: `src/components/reactions/FlagControl.tsx`, `src/lib/use-flags.ts`, `src/lib/flag-reasons.ts`.

| Route | Who | Everyone else |
| --- | --- | --- |
| `POST /api/reactions/[id]/flag` `{ reason, note? }` | signed license cookie, license `active` in the database | 402 (no, forged, unsigned or refunded cookie); 404 unknown id; 403 another site; 415 not JSON; 413 over 2,000 characters; 400 bad reason or note; 429 over the limit |
| `DELETE /api/reactions/[id]/flag` | the same; removes only the caller's own open flag | the same |
| `GET /api/flags` | the same; the caller's own open flags (id, reason, note, time) | 402 |

- One row per license per clip (unique key). Flagging again changes the row and opens it again.
- The id must be an exact match through `findReaction()`. A flag is a short row of text: no route here reads storage or sends a file.
- The note is cleaned on the server (control and direction characters out, at most one blank line in a row, trimmed) and refused over 300 characters. It is shown with React escaping only (tested with an `<img onerror>` note: it shows as text).
- Table `reaction_flags` (`db/flags.sql`, new table, no foreign keys, safe to run twice). The license is stored as the hex SHA-256 of its key (`license_hash`), never the key. The owner page shows the first 6 characters of it as "buyer abc123" so flags from the same buyer can be told apart. To find a buyer: `select key from licenses where encode(sha256(key::bytea), 'hex') like 'abc123%'`.

**Owner side.** There was no owner or admin role before this. The smallest one that reuses the sign-in:

- `OWNER_LICENSE_SHA256` = comma-separated hex SHA-256 of the owner's license key(s) (`printf %s 'VR-XXXX-XXXX-XXXX' | shasum -a 256`). Only the hash is in the environment. Unset means nobody is the owner.
- The owner is a browser signed in (`/signin` or `/activate`) to one of those licenses, with the license `active` (`isOwnerRequest()` in `src/lib/security/owner-session.ts`). It is tied to the key and not to an email on purpose: the email on a license is whatever was typed at Stripe checkout, so anyone can buy a license with the owner's address.
- `/owner/flags` (`src/app/(dash)/owner/flags/page.tsx`): with Cache Components a page answers 200 before a request-time check can run, so `src/proxy.ts` (matcher `/owner/:path*` only) checks the cookie signature and the owner list first, with no database, and rewrites everyone else to the site's normal 404 page with a 404 status. The page checks again in full and calls `notFound()`. The static shell holds only a loading block and the title.
- `GET`/`POST /api/owner/flags`: 404 for everyone but the owner, whatever else is in the request. POST `{ id, from, to }` moves every flag of one clip between `open`, `fixed` and `dismissed` (Mark fixed, Dismiss, Reopen). The id is matched against stored rows only.
- The owner page plays previews through the same URLs as the library (`public/free` or the license-checked preview route), so it opens no new way to a clip: the owner's own license cookie is what loads a locked preview. No storage URL or license key is in any answer.
- The proxy rewrites a non-owner to `/_vr-no-page`, a path with no route, so the answer is the one any unknown URL gets. Checked on production Dec 6 2026: Vercel does not send `x-middleware-rewrite` (it shows only on `next start`), and the headers match a random unknown URL (`x-matched-path: /404`). The first build rewrote to `/404` itself, which Vercel serves with a 200; that is why the target changed.

**Added for the Dec 6 go-live (built on `~/Projects/opreels-deploy-dec6`, a byte-for-byte copy of the live source plus this feature).**

- The owner page shows each flagging buyer's email under the flag (a `mailto:` link), so the owner can reply. `flagGroups()` matches `reaction_flags.license_hash` to `encode(sha256(licenses.key), 'hex')` and reads `customers.email` (the address typed at Stripe checkout). Only `flagGroups()` reads it, and only the owner page and `GET /api/owner/flags` call that (404 for everyone else). `/api/flags` and the buyer pages never carry an email.
- A "Flags" row (with the number of clips that have open flags) under "Owner" in the sidebar and at the end of the phone top bar, drawn only for the owner (`isOwnerRequest()` in `Sidebar.tsx`). The path is passed from the server as a prop, so it is not in the shared nav JS and nobody else gets it in the page data. The only client file that names `/api/owner/flags` is the owner page's own chunk, linked only from that page.
- Phone viewer: the "2 of 129" count no longer truncates (the persona is left out under 640 px, since the "All of" pill names her, and the count is `shrink-0`).
- Production owner = the license of the owner's own $49 purchase (Dec 1 2026); `OWNER_LICENSE_SHA256` holds its hash only.

**Tested on a local production build (port 3160, local database).** 84 scripted checks: every refusal in the tables above (no cookie, forged, unsigned, refunded, unknown id, traversal, wrong case, no Origin, other Origin, `Sec-Fetch-Site: cross-site`, text/plain, form body, bad JSON, array body, bad reason, note 301 characters, body over 2,000, GET 405), save, change (still one row), remove, another buyer cannot see or remove it, no license key stored, the owner API and page answer 404 to no cookie, a buyer, a forged owner cookie, an unsigned owner key and a refunded license, owner grouping and ordering, fixed / dismissed / reopen, a re-flag reopens a dismissed flag, notes escaped. Rate limit: 60 flags pass, the 61st gets 429 with `Retry-After`, another license is not affected. Paywall unchanged: locked preview, poster, download and zip 402 without a license (also forged and refunded), `/api/v1` 401, no locked file in `public/`. In a browser at 1440 and 390 px: no flag control and no `/api/flags` request without a license; flag, change, remove, Escape closes the picker before the viewer, arrow keys in the note do not change the clip; the viewer card stays the video's width (checked on 120 clips against the old build); owner page Mark fixed, Dismiss, filters, Reopen. Not tested: production, a locked clip's preview on the owner page (no Blob token locally, so locked previews show the blur).

## Hook bank (Dec 4 2026)

- `/hooks`. The list is `src/lib/hooks.json`, read only by `src/lib/hooks.ts`, which starts with `import 'server-only'`. Without a license the page gets the 20 free hooks (all General) and only the tags of the others, as numbers. A license (the same cookie check as the library) gets all of them. Nothing is in `public/`.
- Rows are text only: no clip, poster or preview loads on `/hooks`.

## Invoices with company details (Dec 3 2026)

- **At checkout** every session has `tax_id_collection` (Stripe's own "I'm purchasing as a business" box: company name and VAT ID, optional) and `invoice_creation`. Visitors from the EU, EEA, UK and Switzerland (Vercel's `x-vercel-ip-country`) are asked for the full billing address; everyone else gets the short card form. With a known Stripe customer, `customer_update` lets Checkout save the name and address on it. Code: `invoiceCheckoutParams()` in `src/lib/billing/checkout-session.ts`, and `private/custom-checkout.mjs`.
- **After the fact** (`/account`, `POST /api/invoice`, `src/lib/billing/business-invoice.ts`): the buyer types company name, VAT ID, address and country. The purchases invoiced are the signed-in license's own rows (`purchases` paid and > $0 with a `cs_` session, `call_signups` add-ons); the body names no purchase and no id, so there is nothing to change to reach someone else's. Each Checkout session is read back from Stripe and must be ours, paid, for the same amount, and (when it names one) for the same license.
- One invoice per purchase: table `business_invoices` (`db/invoices.sql`), unique on the Checkout session. A row is claimed with a 90 second lease, so two requests at once make one invoice (the other is told "busy"). The Stripe invoice id is stored as soon as the draft exists and the create call has an idempotency key, so a request that dies halfway is carried on, not repeated. Asking again returns the same invoice and does not touch the customer.
- The invoice is never charged: `charge_automatically` with `auto_advance: false` (Stripe does not collect, send or advance it), finalized, then `pay` with `paid_out_of_band: true`. Stripe sends no email for any of this, and charges no Invoicing fee for invoices marked paid out of band. The PDF is rendered at finalization, so it reads "Amount due" with a memo "Paid in full on <date> through Stripe. Nothing is due."; Stripe's hosted page for it (the "Receipt" link) says "Invoice paid".
- $0 purchases (`private/grant-free.mjs`, `comp_` sessions) and refunded ones are never invoiced (403 / left out). Input is cleaned and length-capped on the server; the country must be in a fixed list; a VAT ID Stripe refuses is a 400 and nothing on the customer changes.
- Tested Dec 3: the whole flow against Stripe test mode with the real database in a rolled-back transaction (35 checks: two purchases, asking again, refused VAT ID and retry, unknown tax ID type, two requests at once, resume after a crash, a voided invoice); on the live account with a test customer up to the finalized invoice (then voided, customer deleted); every checkout path with live sessions (expired, never paid).

## Headers (`next.config.ts`, every path)

- `Content-Security-Policy`: `default-src 'self'`; scripts, styles, fonts, frames and fetches from this site only; `object-src 'none'`, `base-uri 'self'`, `form-action 'self'`, `frame-ancestors 'none'`, `upgrade-insecure-requests`. Images and video also allow `storage.googleapis.com` (covers on the old format pages).
- `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Strict-Transport-Security: max-age=63072000; includeSubDomains`, `Permissions-Policy` (camera, microphone, geolocation, payment, usb off), `Cross-Origin-Opener-Policy: same-origin`.
- `X-Powered-By` is off.

## Redirects

- All redirects are fixed paths in `next.config.ts` or in code: `/reactions`, `/reactions?welcome=1`, `/signin?paid=yes|pending|error|none`, `/`. No redirect takes its target from the request, so there is no open redirect (tested: `next=` and `redirect=` on `/welcome` are ignored). `/signin` shows a notice only for those four `paid` values.
- Checkout's `success_url` and `cancel_url` use the request origin. With the `sameOrigin()` check the Origin must equal the Host, and Vercel only routes hosts that belong to the project.

## Secrets in the client bundle

Checked after `next build` (script in the Nov 30 session): every file in `.next/static` and every prerendered HTML and RSC file was searched for the actual values in `.env.local` and for `sk_live_`, `sk_test_`, `rk_live_`, `whsec_`, `vercel_blob_rw_`, `postgres://`, `rlwy.net`. No secret value was found. Two harmless matches: the text `vrk_live_...` in the docs, and the `postgres` npm package's own source, which Turbopack copies into `.next/static/media` (it contains the string `postgres://` in library code, not our URL). There is no `NEXT_PUBLIC_` variable in the code.

## Independent review, Nov 30 2026 (evening)

A second reviewer went through the code and production. Fixed and deployed:

1. **The database connection was not encrypted.** `postgres.js` only uses TLS when told to, and `DATABASE_URL` has no `sslmode`. Every query between Vercel and Railway (license keys, emails, API key hashes) crossed the public internet in clear text; `pg_stat_ssl` on production showed `ssl = false` for the app's connections. `src/lib/db.ts` now forces `ssl: 'require'` for every host that is not local. Railway's certificate is self-signed, so the connection is encrypted but the server is not verified against a CA (an attacker who can sit in the network path and answer as the database is not stopped; a passive listener is).
2. **One address could lock activation for everyone** (see Rate limits). Fixed in `src/app/(site)/activate/actions.ts`.
3. **License keys were written to the server log** by the Stripe webhook (`JSON.stringify(result)` held the full key, and the refund line held every revoked key). Logs now get `VR-…` plus the last 4 characters.
4. **The browser download route had no limit.** One license, or one stolen cookie, could pull files out of storage in a loop for as long as it liked. Now 120 a minute per license (`browserDownload`).
5. **`/api/price` ran a database query on every call with no limit.** Now memoized for 5 seconds per instance, and a database error answers 503 instead of an unhandled 500.
6. `.gitignore` now lists `/private` and `/work-example`. The folder with the clean originals and the deploy logs was untracked but not ignored, so one `git add -A` would have put it in the repository.

Checked and found fine: every item in the sections above was re-tested, not taken on trust. In particular: deployment URLs (`opreels-<hash>-...vercel.app`) sit behind Vercel's login (but see "Old deployments and Skew Protection" above: the production domain could serve old builds until the boundary was set), so old builds with the open `/mcp`, `?key=` downloads and the App Store proxy cannot be reached; nothing under `/private`, `/scripts`, `/db`, `.env*`, `.git` or `.vercel` is served; there are no source maps in the build or on the site; the client bundle and all prerendered pages hold no secret value and no storage URL; a licensed download answers with our own headers only (no Blob URL); all SQL is parameterized; there is no `dangerouslySetInnerHTML`; production runs a restricted live Stripe key; the production database holds no active license without a paid purchase.

## Known gaps (open)

Found in the independent review and left for the owner (each one is a product or account decision):

- **A. The price ladder is not reserved.** `/api/checkout` reads the price, then makes a Stripe session that stays payable for an hour. There is no transaction and no seat count. Everyone who starts checkout while the price is $49 pays $49, even if that is 50 people and only one seat was left. Nobody can pay less than the price shown at the time they started, and the client cannot choose an amount. Fixing it means holding seats for open sessions, which lets anyone push the price up by opening sessions and not paying; that trade is the owner's call. A cheaper step: `expires_at` of 30 minutes (Stripe's minimum).
- **B. (closed Nov 30) All previews were public without a watermark.** Fixed by the lock above: only the 100 free clips and the 10 landing pairs have a public preview now.
- **C. Chargebacks do not revoke a license.** Only `charge.refunded` (a full refund) does. Add `charge.dispute.created` or `charge.dispute.funds_withdrawn` to the webhook and to the endpoint in the Stripe dashboard.
- **D. Any promotion code in the Stripe account works at checkout** (`allow_promotion_codes: true`, and the line item is made on the fly so a code cannot be tied to this product). A 100% code gives a free license (`no_payment_required` counts as paid, on purpose). Keep 100% codes single-use.
- **E. (closed Dec 1) `/welcome?session_id=...` showed the license key for as long as the session existed in Stripe.** It shows nothing now, and only signs in the browser that started the checkout, for 2 hours.
- **F. Refund race if the webhook is ever broken:** a paid session that was never fulfilled, then refunded, can still be turned into an active license by opening `/welcome` (Stripe keeps `payment_status: paid` after a refund). Not reachable while the webhook works. Fix: have `/welcome` look at the charge's `refunded` flag (the restricted key needs read access to charges for that).
- **G. The live webhook has never run** (zero purchases in the database). The signature check answers 400 to unsigned and badly signed posts, but only a real purchase and a real refund prove that `STRIPE_WEBHOOK_SECRET` matches the endpoint. Do one of each.
- **H. The app logs in to Postgres as the `postgres` superuser** over Railway's public proxy. Make a role that can only read and write this app's tables, and use Railway private networking or an IP allow list if it is ever available to the host. The Preview environment on Vercel also holds a `DATABASE_URL`.
- **I. The shared activation ceiling (300 tries per 10 minutes for everyone)** can be used up by about 30 addresses, which stops buyers from activating until the window ends. A license key has 60 random bits, so the per-IP limit alone already makes guessing hopeless; raising or removing the shared ceiling is reasonable.
- **J. `/api/price` tells anyone how many licenses were sold** (`sold`).
- **K. No firewall in front.** Every limit above costs a function call and a database write. Vercel WAF rate limiting on `/api/*`, `/activate` and `/welcome`, plus a spend cap on the project, is the real answer to a flood.
- **L. `npm audit --omit=dev`: 4 high**, all one advisory (zod memory exhaustion, GHSA-mrhx-c7xc-m3w5) inside `@vercel/blob` -> `@vercel/oidc` -> `@vercel/cli-config`. That code validates local config, not request input, so it is not reachable from the site. The offered fix downgrades `@vercel/blob` to 2.4.0; wait for a patched release instead.
- **M. License keys are stored in clear text in `licenses.key`** (and in Stripe metadata and receipts, by design). A database leak leaks every license. API keys are hashed; license keys are not.
- **N. The web functions hold the read-write Blob token.** They only read. A read-only token, if Vercel offers one for the store, would mean a server bug could not overwrite or delete originals.
- **O. Pending license rows are never cleaned up** (one per started checkout, at most 10 per address per 10 minutes).
- **P. `www.volumereel.com` serves the site too** instead of redirecting to the apex. Cookies are per host, so a buyer who activates on one has to activate again on the other.

From the first write-up:

1. **CSP allows inline scripts** (`script-src 'self' 'unsafe-inline'`). Pages are prerendered, and a nonce needs every page to render per request. So the CSP stops outside scripts, frames and exfiltration to other hosts, but not an injected inline script. There is no user-written HTML on the site today (key names are escaped by React). Next's experimental SRI option is the way to tighten this without losing static pages.
2. **The license key still works on its own.** Anyone who gets a buyer's key (a forwarded receipt, a screenshot, the `/account` page on an unlocked laptop) can activate it and make API keys. There is no device limit. Stolen-key recovery is manual (refund or change the row). Since Dec 1 there is a second way in, the buyer's email inbox: whoever reads a buyer's email can sign in as them.
3. **Rate limits are fixed windows**, so a caller can do up to twice the limit across a window edge. They also cost one database write per call; a flood of well-formed fake keys still reaches Postgres (2 queries each until the per-IP limit trips). Vercel Firewall or WAF rate limiting in front of `/api/*` would stop that earlier. It is not set up.
4. **No audit log** of key creation, revocation or downloads beyond `last_used_at` and the server logs.
5. (closed Nov 30) The `NO_WATERMARK` flag is gone. Previews have no watermark and the ones that are not free are behind the license.
6. **`/api/price`** is public and runs one count query per call with no rate limit.
7. **The cookie name has no `__Host-` prefix.** Changing it would sign out every buyer, so it was left.
8. **HSTS has no `preload`** and was not submitted to the preload list. `includeSubDomains` is on: every subdomain of volumereel.com must serve HTTPS.
9. **The old format pages are still in the repo**, switched off by redirects. (The old `?key=` MCP code and its `MCP_ENABLED` flag were deleted on Dec 6 2026 when `/mcp` was rebuilt.)
10. **Downloads are not resumable** (no Range support) and each one streams through a function. Fine at this size. Every locked preview and poster also goes through a function now (about 150 KB and 45 KB each); see the cost note in the previews section.
11. **Discover shows 3-second silent clips of real creators' posts** (`public/discover`), labeled as real posts with a link to each post. That is a rights question for the owner, not a technical one.
12. The Stripe webhook signature check could not be exercised locally in this session (no webhook secret in the test server). On production an unsigned POST was checked and gets 400.

## How it was tested

Local `next start` against a throwaway Postgres with test licenses: 89 scripted checks (auth, validation, traversal, revoke, refund, CSRF, headers, redirects), then the rate limits, then Puppeteer for the pages and the activate limit. The script was `test.sh` in the session scratchpad; the checks are listed in the session report.

## Multi-select and zip download (Dec 1 2026)

A license holder can pick many clips in the library and get them as one zip. This adds a third route that reads the originals.

| Route | Who gets the file | Everyone else |
| --- | --- | --- |
| `POST /api/reactions/download-zip` with `{ "ids": [...] }` | A browser with a signed license cookie whose license is `active` | 402 |

Code: `src/app/api/reactions/download-zip/route.ts`, `src/lib/zip.ts` (the zip writer), `src/lib/original.ts` (`originalBytes`), `src/lib/security/download-budget.ts`, `src/lib/bulk.ts` (the cap), `src/components/reactions/SelectBar.tsx` (the browser side).

- Order of the checks: (1) the cookie signature, with no database and no storage: no cookie we signed means 402 whatever else is in the request; (2) `sameOrigin()` (403) and `Content-Type: application/json` (415); (3) the body: at most 8,000 characters, `ids` must be an array of 1 to 100 strings, and every one must be an exact match in the library list through `findReaction()`. One bad id refuses the whole request with 400. The same id twice is one file. (4) the license must be `active` in the database right now (402; a refund turns it off at once); (5) the download budget (429); (6) storage.
- Request text is never put into a storage path. The path is `originals/<id>.mp4` where `<id>` is the id of the clip `findReaction()` returned.
- The zip is built in the function and streamed: store mode (no compression), one file read whole at a time with up to 4 fetched ahead, CRC and size in each header. No storage URL is in the answer or its headers. A 100-clip zip (110 MB) added about 30 MB to the server's memory in the local test.
- The first file is read before the answer starts, so broken storage is a clean 500. If a later file fails the stream is aborted, and the browser side only saves a zip that arrived whole.
- Cap: 100 clips a zip (`ZIP_MAX_CLIPS`), about 115 MB on average, 240 MB for the 100 largest. `maxDuration` is 300 seconds. When more are picked the page asks for several zips one after another. If a zip is cut off (a slow line hitting the 300 seconds) the page asks again for half as many.
- GET is 405. There is no API key version of this route; `/api/v1` was left alone.
- Without a license the Select button is not rendered, and locked tiles never get the select control. That is only the page: the route is the lock.

### The download budget (replaces "120 a minute" in the table above)

Full-size clips in the browser are now counted in clips, in one budget per license shared by the single download route and the zip route. A zip of 80 clips takes 80, so the zip is not a way around the per-clip limit.

| Window | Limit | Constant |
| --- | --- | --- |
| A minute | 300 clips per license | `LIMITS.browserDownload` |
| A day (UTC) | 4,000 clips per license | `LIMITS.browserDownloadDay` |

- Why these numbers: the library is about 1,330 clips and 1.5 GB. A buyer can take all of it in one sitting (14 zips, about 5 minutes of budget; the page waits out a per-minute 429 by itself and carries on), and can do that three times a day. A shared or stolen cookie stops at 4,000 clips a day. Before this the single route allowed 120 a minute with no daily ceiling, which is 172,800 a day.
- The count is taken before anything is read from storage, with `spend()` in `ratelimit.ts`: it takes the whole amount or nothing, so a refused request does not use up what is left. The minute is charged first; a request refused by the daily limit has still used its clips of that minute.
- A zip that the buyer cancels or that fails halfway has been counted in full.
- Fails closed: if the counter cannot be written the answer is 500 and nothing is read.
- Not covered: the API download route keeps its own limit (30 a minute per key, up to 5 keys per license, no daily ceiling). If the daily ceiling should hold for API keys too, charge `dld:<license hash>` in `src/app/api/v1/reactions/[id]/download/route.ts`.
- The windows are fixed (see gap 3 in the first write-up): up to twice the per-minute number can pass across a window edge.

### How it was tested (Dec 1)

Local production build against the real Blob store and the real database, with one test license row (`VR-TEST-...`, made for the test and deleted after, with its counters):

- No cookie, a forged cookie, a refunded license, a pending license: 402 (also with no Origin and a junk body). No Origin or another site's Origin: 403. `text/plain`: 415. GET: 405.
- 400 for: `../../etc/passwd`, an id with `/../`, an id in the wrong case, an id with `.mp4`, an unknown id next to a good one, a number, an empty list, a string instead of a list, a bare array, bad JSON, 101 ids.
- 3 ids plus one repeated: a zip with 3 files, each byte-for-byte the source file, 1080 x 1920 h264, decodes. `unzip`, Python `zipfile` and macOS `ditto` all read it.
- 100 clips: 110 MB in 12 seconds, zip tests clean.
- Budget: with 203 of the minute used, a zip of 100 gets 429 and the counter stays at 203. With 3,990 of the day used, a zip of 100 gets 429, a zip of 3 passes, 7 single downloads pass, the next single download and the next zip get 429.
- In a headless browser: Select, click, shift-click range, Select all, Clear, Esc, a 5-clip zip, and 135 clips as two zips ("Part 1 of 2", "Part 2 of 2"). Without a license there is no Select button. No console errors. At 375 px the bar does not cover the last row.
