import { createHash } from 'node:crypto'
import { get } from '@vercel/blob'
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { z } from 'zod'
import { sql } from '../db'
import { isFree, type Reaction } from '../reactions'
import { hit, LIMITS } from '../security/ratelimit'
import { SITE } from '../site'
import {
  CLIP_ID_RE,
  EMOTION_FAMILIES,
  emotionList,
  FREE_COUNT,
  findClip,
  libraryMatches,
  lookOf,
  personaList,
  search,
  TOTAL_COUNT,
  understand,
  type Tier,
} from './catalog'
import { LINK_TTL_SEC, mintDownloadLink } from './download-link'

// The VolumeReel MCP tools. One McpServer per request (stateless), built for one caller, so a tool can never see
// another caller's tier or key. The caller was checked by src/app/mcp/route.ts before this runs.
//
// Free tier (no key): the 100 free clips only, previews only, no downloads. A locked clip id is never returned.
// Licensed tier (an API key on an active license): the whole library, poster frames, and one-time download links.
// No answer ever holds a storage URL, a private path, or a key.

export type Caller = { tier: 'free' } | { tier: 'licensed'; keyId: string; licenseKey: string }

const BUY = `${SITE}/#pricing`
const KEYS_PAGE = `${SITE}/api-keys`
const MAX_RESULTS = 24
const MAX_OFFSET = 2_400
const POSTER_MAX_BYTES = 400_000

type Content = { type: 'text'; text: string } | { type: 'image'; data: string; mimeType: string }
type Out = { content: Content[]; isError?: boolean }
const ok = (body: unknown, extra: Content[] = []): Out => ({ content: [{ type: 'text', text: JSON.stringify(body, null, 1) }, ...extra] })
const refuse = (code: string, message: string, more: Record<string, unknown> = {}): Out => ({
  isError: true,
  content: [{ type: 'text', text: JSON.stringify({ error: { code, message, ...more } }, null, 1) }],
})

function clipOut(c: Reaction, tier: Tier) {
  const free = isFree(c.id)
  return {
    id: c.id,
    persona: c.persona,
    look: lookOf(c.persona),
    emotion: c.emotion,
    seconds: c.seconds,
    free,
    // Free clip: the public preview file. Locked clip (licensed tier only): the REST preview, which needs the API key header.
    preview_url: free ? `${SITE}/free/${c.id}.mp4` : `${SITE}/api/v1/reactions/${c.id}/preview`,
    ...(free ? {} : { preview_needs_api_key_header: true }),
    downloadable: tier === 'licensed',
  }
}

/** The poster frame of a clip in the caller's view, read server side from the private store. Null when missing. */
async function posterBytes(c: Reaction): Promise<Buffer | null> {
  try {
    const file = await get(`previews/${c.id}.jpg`, { access: 'private' })
    if (file?.statusCode !== 200 || file.blob.size > POSTER_MAX_BYTES) {
      await file?.stream?.cancel().catch(() => {})
      return null
    }
    return Buffer.from(await new Response(file.stream).arrayBuffer())
  } catch (err) {
    console.error('[mcp] poster', c.id, err instanceof Error ? err.message : 'error')
    return null
  }
}

export function instructions(caller: Caller): string {
  const base =
    `VolumeReel is a library of ${TOTAL_COUNT.toLocaleString('en-US')} AI UGC reaction clips: one face reacting (shock, laugh, crying, confused and more), about 3 seconds, 1080 x 1920, no sound. ` +
    'Marketers put one in the first seconds of a short video, with the hook as text on top, then cut to the app demo. ' +
    'Use search_reactions with plain words ("shocked woman", "laughing guy", "crying"), get_reaction to look at one, list_personas and list_emotions to see what exists.'
  if (caller.tier === 'licensed') {
    return `${base} This connection has an active license: search covers the whole library, and download_reaction gives a one-time link (${LINK_TTL_SEC / 60} minutes) to the full-size clip.`
  }
  return `${base} This connection has no API key, so it is the free tier: only the ${FREE_COUNT} free clips, previews only, no downloads. A license unlocks the whole library and downloads: ${BUY}`
}

export function buildServer(caller: Caller): McpServer {
  const tier: Tier = caller.tier
  const server = new McpServer({ name: 'volumereel', title: 'VolumeReel', version: '2.0.0', websiteUrl: SITE }, { instructions: instructions(caller) })

  // ---- search_reactions -------------------------------------------------------------------------
  server.registerTool(
    'search_reactions',
    {
      title: 'Find reaction clips',
      description:
        'Search reaction clips in plain words, e.g. "shocked woman", "laughing guy", "crying blonde", "confused". ' +
        'Understands emotions (and words like shocked, crying, lol, gross), woman or man, hair (blonde, brown, red, dark, braids) and persona names. ' +
        `Words it cannot use (like "faith app hook") come back under understood.ignored. At most ${MAX_RESULTS} results a call. ` +
        `Free tier: only the ${FREE_COUNT} free clips. With a license: the whole library.`,
      inputSchema: {
        query: z.string().max(200).optional().describe('What you want, in plain words. Example: "shocked woman reaction for a faith app hook".'),
        emotion: z.string().max(40).optional().describe('One emotion, e.g. "shock", "laugh", "sad". See list_emotions.'),
        persona: z.string().max(40).optional().describe('One face by name, e.g. "Skylar". See list_personas.'),
        gender: z.enum(['woman', 'man']).optional(),
        limit: z.number().int().min(1).max(MAX_RESULTS).optional().describe(`How many, 1 to ${MAX_RESULTS}. Default 8.`),
        offset: z.number().int().min(0).max(MAX_OFFSET).optional().describe(`Skip this many (paging), at most ${MAX_OFFSET}.`),
      },
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async (a) => {
      const u = understand(a.query, { persona: a.persona, emotion: a.emotion, gender: a.gender })
      const limit = a.limit ?? 8
      const offset = a.offset ?? 0
      const all = search(u, tier)
      const page = all.slice(offset, offset + limit)
      const nothingUsable = !u.emotions.length && !u.gender && !u.hair && !u.personas.length && !!a.query
      const inLibrary = tier === 'free' ? libraryMatches(u) : all.length
      return ok({
        understood: { emotions: u.emotions, gender: u.gender ?? null, hair: u.hair ?? null, personas: u.personas, ignored: u.ignored },
        searched: tier === 'licensed' ? 'the whole library' : `the ${FREE_COUNT} free clips (free tier)`,
        total_matches: all.length,
        showing: page.length,
        offset,
        results: page.map((c) => clipOut(c, tier)),
        ...(tier === 'free' && inLibrary > all.length
          ? { paid_library: `${(inLibrary - all.length).toLocaleString('en-US')} more clips that fit are in the paid library. A license unlocks them: ${BUY}` }
          : {}),
        ...(nothingUsable ? { hint: `No emotion, look or persona found in that. Emotions: ${Object.keys(EMOTION_FAMILIES).join(', ')}.` } : {}),
        next: tier === 'licensed' ? 'get_reaction(id) to look at one. download_reaction(id) to save it.' : 'get_reaction(id) to look at one. Downloads need a license.',
      })
    },
  )

  // ---- get_reaction -----------------------------------------------------------------------------
  server.registerTool(
    'get_reaction',
    {
      title: 'One reaction clip',
      description: 'Details of one clip by id. By default also returns its poster frame as an image, so you can check the face fits the hook.',
      inputSchema: {
        id: z.string().max(80).regex(CLIP_ID_RE, 'a clip id from search_reactions, like "skylar-shock-004"').describe('Clip id from search_reactions.'),
        include_image: z.boolean().optional().describe('Return the poster frame as an image. Default true.'),
      },
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async ({ id, include_image }) => {
      const c = findClip(id, tier)
      if (!c) {
        return tier === 'free'
          ? refuse('not_found', `That id is not one of the ${FREE_COUNT} free clips. The rest of the library needs a license.`, { buy: BUY })
          : refuse('not_found', 'No clip has that id.')
      }
      const extra: Content[] = []
      let image = 'not requested'
      if (include_image !== false) {
        const jpg = await posterBytes(c)
        if (jpg) extra.push({ type: 'image', data: jpg.toString('base64'), mimeType: 'image/jpeg' })
        image = jpg ? 'attached (poster frame, 540 x 960)' : 'not available right now'
      }
      return ok(
        {
          ...clipOut(c, tier),
          original: `1080 x 1920 mp4, silent, ${(c.bytes / 1e6).toFixed(1)} MB`,
          page_url: `${SITE}/reactions/${c.persona.toLowerCase()}`,
          poster_image: image,
          how_to_use: 'Put it in the first 1 to 3 seconds, hook text on top, then cut to the app screen recording.',
        },
        extra,
      )
    },
  )

  // ---- list_personas ----------------------------------------------------------------------------
  server.registerTool(
    'list_personas',
    {
      title: 'List faces',
      description: 'Every persona (face) in the library: look, how many clips, how many are free.',
      inputSchema: {},
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async () =>
      ok({
        personas: personaList(tier),
        tier,
        ...(tier === 'free' ? { note: 'Free tier: only the clips counted under free_clips can be searched and previewed.' } : {}),
      }),
  )

  // ---- list_emotions ----------------------------------------------------------------------------
  server.registerTool(
    'list_emotions',
    {
      title: 'List emotions',
      description: 'Every emotion in the library with clip counts, and the words search_reactions understands for each.',
      inputSchema: {},
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async () => ok({ emotions: emotionList(), tier }),
  )

  // ---- download_reaction ------------------------------------------------------------------------
  server.registerTool(
    'download_reaction',
    {
      title: 'Download a clip',
      description:
        `License only. Makes a one-time link to the full-size clip (works once, for ${LINK_TTL_SEC / 60} minutes) and a ready shell command that saves it into a folder. ` +
        'In Claude Code, run the command. Elsewhere, open the link. One clip per call.',
      inputSchema: {
        id: z.string().max(80).regex(CLIP_ID_RE, 'a clip id from search_reactions, like "skylar-shock-004"').describe('Clip id from search_reactions.'),
        folder: z
          .string()
          .max(200)
          .regex(/^[A-Za-z0-9 ._~/-]{1,200}$/, 'letters, numbers, space and . _ ~ / - only')
          .optional()
          .describe('Folder to save into, e.g. "assets/hooks". Default "volumereel-clips".'),
      },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
    },
    async ({ id, folder }) => {
      if (caller.tier !== 'licensed') {
        return refuse('license_required', `Downloads need an active VolumeReel license. You can still search and watch the ${FREE_COUNT} free previews.`, {
          buy: BUY,
          then: `make an API key at ${KEYS_PAGE} and add it to this connection`,
        })
      }
      const c = findClip(id, 'licensed')
      if (!c) return refuse('not_found', 'No clip has that id.')
      // Same per-key download limit as GET /api/v1/reactions/{id}/download. The link itself is charged to the
      // license's download budget when it is used.
      const dl = await hit(`apidl:${caller.keyId}`, LIMITS.apiDownload)
      if (!dl.ok) return refuse('rate_limited', `At most ${LIMITS.apiDownload.limit} downloads a minute per key. Try again in ${dl.resetSec} s.`, { retry_after_seconds: dl.resetSec })
      const { url, expiresAt } = mintDownloadLink(c.id, caller.keyId)
      const dir = (folder ?? 'volumereel-clips').replace(/\/+$/, '') || '.'
      const file = `${c.id}.mp4`
      return ok({
        id: c.id,
        file_name: file,
        url,
        expires_at: expiresAt.toISOString(),
        expires_in_seconds: LINK_TTL_SEC,
        single_use: true,
        save_command: `mkdir -p '${dir}' && curl -fsSL -o '${dir}/${file}' '${url}'`,
      })
    },
  )

  // ---- account_status ---------------------------------------------------------------------------
  server.registerTool(
    'account_status',
    {
      title: 'My access',
      description: 'Which tier this connection is on, and how many downloads are left today.',
      inputSchema: {},
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async () => {
      if (caller.tier !== 'licensed') {
        return ok({ tier: 'free', api_key: 'none on this connection', can_download: false, free_clips: FREE_COUNT, buy: BUY, then: `make an API key at ${KEYS_PAGE}` })
      }
      // The license's daily download budget (shared with downloads in the browser), read without spending it.
      const tag = createHash('sha256').update(caller.licenseKey).digest('hex').slice(0, 32)
      const day = LIMITS.browserDownloadDay
      const [[key], [used]] = await Promise.all([
        sql<{ name: string; prefix: string }[]>`select name, prefix from api_keys where id = ${caller.keyId}`,
        sql<{ count: number }[]>`
          select count::int as count from rate_limits
          where bucket = ${`dld:${tag}`}
            and window_start = to_timestamp(floor(extract(epoch from now()) / ${day.windowSec}::int) * ${day.windowSec}::int)
        `,
      ])
      return ok({
        tier: 'licensed',
        license: 'active',
        api_key: key ? { name: key.name, starts_with: `${key.prefix}...` } : null,
        can_download: true,
        downloads_today: { used: used?.count ?? 0, left: Math.max(0, day.limit - (used?.count ?? 0)), limit: day.limit },
        downloads_per_minute: LIMITS.apiDownload.limit,
        link_lifetime_seconds: LINK_TTL_SEC,
        manage_keys: KEYS_PAGE,
      })
    },
  )

  return server
}
