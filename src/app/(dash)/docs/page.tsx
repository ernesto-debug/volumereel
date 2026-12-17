import Link from 'next/link'
import type { Metadata } from 'next'
import { MAX_ACTIVE_KEYS } from '@/lib/apikeys'
import { claudePrompt, KEY_ENV } from '@/lib/prompts'
import { CLAUDE_CODE_SETUP, CODEX_SETUP, MCP_FIRST_PROMPT, MCP_URL } from '@/lib/mcp/setup'
import { LINK_TTL_SEC } from '@/lib/mcp/download-link'
import { FREE_IDS } from '@/lib/reactions'
import { REACTIONS } from '@/lib/reactions'
import { LIMITS } from '@/lib/security/ratelimit'
import { SITE } from '@/lib/site'
import { Code } from '@/components/docs/Code'

export const metadata: Metadata = {
  title: 'API docs',
  description: 'The VolumeReel REST API and MCP server: search reactions, get one, download the full-size file. Auth with an API key. Works with Claude Code.',
}

const BASE = `${SITE}/api/v1`
const EX = REACTIONS[0]
const AUTH = `-H "Authorization: Bearer $${KEY_ENV}"`
const JS_HEAD = `const headers = { Authorization: \`Bearer \${process.env.${KEY_ENV}}\` }`
const PY_HEAD = `import os, requests\nheaders = {"Authorization": f"Bearer {os.environ['${KEY_ENV}']}"}`

const SECTIONS = [
  ['start', 'Quick start'],
  ['mcp', 'MCP'],
  ['auth', 'Auth'],
  ['list', 'List reactions'],
  ['get', 'Get one reaction'],
  ['download', 'Download the file'],
  ['personas', 'List personas'],
  ['errors', 'Errors'],
  ['limits', 'Rate limits'],
  ['claude', 'Use it with Claude'],
] as const

const ERRORS: [string, string, string][] = [
  ['400', 'invalid_request', 'A query value is out of range or not a number.'],
  ['400', 'key_in_url', 'The key was sent in the URL. Send it in the header.'],
  ['401', 'missing_key', 'No Authorization header.'],
  ['401', 'invalid_key', 'The key is wrong or was revoked.'],
  ['403', 'license_inactive', 'The license behind the key is not active, for example after a refund.'],
  ['404', 'not_found', 'No reaction has that id, or no such endpoint.'],
  ['429', 'rate_limited', 'Too many requests. Wait for the seconds in Retry-After.'],
  ['500', 'internal_error', 'Our side. Try again in a minute.'],
]

export default function DocsPage() {
  return (
    <div className="max-w-3xl">
      <h1 className="text-[28px] font-semibold tracking-tight sm:text-[32px]">API docs</h1>
      <p className="mt-1 text-[14.5px] text-ink-2">
        A small REST API and an MCP server for the reaction library: list, get, download. Every API call needs an API key, and only license holders can make one.
      </p>
      <nav className="mt-5 flex flex-wrap gap-1.5">
        {SECTIONS.map(([id, label]) => (
          <a key={id} href={`#${id}`} className="rounded-full bg-card px-3 py-1.5 text-[12.5px] text-ink-2 ring-1 ring-line hover:text-ink">
            {label}
          </a>
        ))}
      </nav>

      <H id="start">Quick start</H>
      <P>
        1. Make a key on the <A href="/api-keys">API page</A>. You see it once, so copy it then.
      </P>
      <P>2. Save it as an env var in your terminal. Do not put it in code, in a link or in a chat.</P>
      <Code tabs={[{ label: 'Terminal', code: `export ${KEY_ENV}="vrk_live_..."` }]} />
      <P>3. Call the API.</P>
      <Code
        tabs={[
          { label: 'curl', code: `curl ${AUTH} \\\n  "${BASE}/reactions?emotion=shock&limit=5"` },
          { label: 'JavaScript', code: `${JS_HEAD}\nconst res = await fetch('${BASE}/reactions?emotion=shock&limit=5', { headers })\nconst { data } = await res.json()\nconsole.log(data)` },
          { label: 'Python', code: `${PY_HEAD}\nr = requests.get("${BASE}/reactions", params={"emotion": "shock", "limit": 5}, headers=headers)\nprint(r.json()["data"])` },
        ]}
      />


      <H id="mcp">MCP</H>
      <P>
        Connect Claude Code to <M>{MCP_URL}</M> and it can search the reactions, look at a clip&apos;s first frame, and save the clips you pick into your project. It uses the same API key and the same limits as the REST API.
      </P>
      <Code
        tabs={[
          { label: 'Claude Code', code: CLAUDE_CODE_SETUP },
          { label: 'Codex CLI', code: CODEX_SETUP },
        ]}
      />
      <P>
        Then start <M>claude</M> and type <M>/mcp</M> to check it is connected. Ask in plain words, for example:
      </P>
      <Code wrap tabs={[{ label: 'Prompt', code: MCP_FIRST_PROMPT }]} />
      <Table
        head={['Tool', 'What it does', 'Without a license']}
        rows={[
          ['search_reactions', 'Finds clips from plain words, like "laughing guy" or "crying blonde".', `The ${FREE_IDS.length} free clips only`],
          ['get_reaction', 'One clip, with its first frame as an image.', 'Free clips only'],
          ['list_personas', 'Every face, its look and how many clips it has.', 'Yes'],
          ['list_emotions', 'Every emotion and how many clips it has.', 'Yes'],
          ['download_reaction', `A link to the full-size file that works once, for ${LINK_TTL_SEC / 60} minutes, and a command that saves it.`, 'No'],
          ['account_status', 'Your tier and how many downloads are left today.', 'Yes'],
        ]}
      />
      <ul className="mt-3 list-disc space-y-1.5 pl-5 text-[14.5px] leading-relaxed text-ink-2">
        <li>Leave out the key and it connects as the free tier: the {FREE_IDS.length} free clips, previews only, no downloads.</li>
        <li>A wrong or revoked key, or a key whose license is not active, is refused. Revoke a key on the API page and it stops at once.</li>
        <li>Claude Code keeps the key in its own settings on your computer. To change it, run <M>claude mcp remove volumereel -s user</M> and add it again.</li>
        <li>
          Every MCP request counts toward the {LIMITS.api.limit} a minute per key. Download links: {LIMITS.apiDownload.limit} a minute per key, and each file counts toward the {LIMITS.browserDownloadDay.limit.toLocaleString('en-US')} downloads a day of your license.
        </li>
      </ul>

      <H id="auth">Auth</H>
      <P>
        Send the key in the <M>Authorization</M> header as a Bearer token on every call. The base URL is <M>{BASE}</M>.
      </P>
      <Code tabs={[{ label: 'Header', code: `Authorization: Bearer $${KEY_ENV}` }]} />
      <ul className="mt-3 list-disc space-y-1.5 pl-5 text-[14.5px] leading-relaxed text-ink-2">
        <li>A key in the URL is refused, because links end up in logs and history.</li>
        <li>You can have {MAX_ACTIVE_KEYS} keys. Revoke one on the API page and it stops working at once.</li>
        <li>A key only works while its license is active.</li>
        <li>The API is for servers and scripts. It sends no CORS headers, so it will not answer a web page on another site.</li>
      </ul>

      <H id="list">List reactions</H>
      <Endpoint path="/reactions" />
      <P>Every reaction, or the ones that match. All query values are optional.</P>
      <Table
        head={['Query', 'What it does']}
        rows={[
          ['persona', 'Only this face, for example mina.'],
          ['emotion', 'Only this reaction type, for example shock.'],
          ['limit', '1 to 100. The default is 50.'],
          ['offset', 'Skip this many. The default is 0.'],
        ]}
      />
      <Code
        tabs={[
          { label: 'curl', code: `curl ${AUTH} \\\n  "${BASE}/reactions?persona=${EX.persona.toLowerCase()}&limit=2"` },
          { label: 'JavaScript', code: `${JS_HEAD}\nconst res = await fetch('${BASE}/reactions?persona=${EX.persona.toLowerCase()}&limit=2', { headers })\nconst page = await res.json()` },
          { label: 'Python', code: `${PY_HEAD}\npage = requests.get("${BASE}/reactions", params={"persona": "${EX.persona.toLowerCase()}", "limit": 2}, headers=headers).json()` },
        ]}
      />
      <Code
        tabs={[
          {
            label: 'Response',
            code: JSON.stringify(
              {
                data: [{ id: EX.id, persona: EX.persona, emotion: EX.emotion, seconds: EX.seconds, preview_url: `${SITE}/api/v1/reactions/${EX.id}/preview`, poster_url: `${SITE}/api/v1/reactions/${EX.id}/poster` }],
                total: REACTIONS.filter((r) => r.persona === EX.persona).length,
                limit: 2,
                offset: 0,
                has_more: true,
              },
              null,
              2,
            ),
          },
        ]}
      />
      <P>The preview is small (540 x 960) and silent. Its links need the same Authorization header, except for the 100 free clips, whose links are plain files. The full-size file comes from the download endpoint.</P>

      <H id="get">Get one reaction</H>
      <Endpoint path="/reactions/{id}" />
      <P>
        One reaction by id, with its size and a <M>download_url</M>.
      </P>
      <Code
        tabs={[
          { label: 'curl', code: `curl ${AUTH} \\\n  ${BASE}/reactions/${EX.id}` },
          { label: 'JavaScript', code: `${JS_HEAD}\nconst clip = await (await fetch('${BASE}/reactions/${EX.id}', { headers })).json()` },
          { label: 'Python', code: `${PY_HEAD}\nclip = requests.get("${BASE}/reactions/${EX.id}", headers=headers).json()` },
        ]}
      />

      <H id="download">Download the file</H>
      <Endpoint path="/reactions/{id}/download" />
      <P>The clean 1080 x 1920 mp4, no watermark, no sound. The answer is the file itself.</P>
      <Code
        tabs={[
          { label: 'curl', code: `curl -sS --fail ${AUTH} \\\n  -o ${EX.id}.mp4 \\\n  ${BASE}/reactions/${EX.id}/download` },
          {
            label: 'JavaScript',
            code: `import { writeFile } from 'node:fs/promises'\n${JS_HEAD}\nconst res = await fetch('${BASE}/reactions/${EX.id}/download', { headers })\nif (!res.ok) throw new Error((await res.json()).error.message)\nawait writeFile('${EX.id}.mp4', Buffer.from(await res.arrayBuffer()))`,
          },
          {
            label: 'Python',
            code: `${PY_HEAD}\nr = requests.get("${BASE}/reactions/${EX.id}/download", headers=headers)\nr.raise_for_status()\nopen("${EX.id}.mp4", "wb").write(r.content)`,
          },
        ]}
      />

      <H id="personas">List personas</H>
      <Endpoint path="/personas" />
      <P>Every face in the library, how many clips it has, and which reaction types.</P>
      <Code
        tabs={[
          { label: 'curl', code: `curl ${AUTH} ${BASE}/personas` },
          { label: 'JavaScript', code: `${JS_HEAD}\nconst { data } = await (await fetch('${BASE}/personas', { headers })).json()` },
          { label: 'Python', code: `${PY_HEAD}\npersonas = requests.get("${BASE}/personas", headers=headers).json()["data"]` },
        ]}
      />

      <H id="errors">Errors</H>
      <P>Every error is JSON in the same shape. Check the HTTP status first, then the code.</P>
      <Code tabs={[{ label: 'Error', code: JSON.stringify({ error: { code: 'invalid_key', message: 'That API key is not valid or was revoked.' } }, null, 2) }]} />
      <Table head={['Status', 'Code', 'What happened']} rows={ERRORS} mono={[1]} />

      <H id="limits">Rate limits</H>
      <Table
        head={['What', 'Limit']}
        rows={[
          ['All calls', `${LIMITS.api.limit} a minute per key`],
          ['Downloads', `${LIMITS.apiDownload.limit} a minute per key`],
          ['Calls with a wrong key', `${LIMITS.apiBadKey.limit} a minute per IP address`],
          ['MCP without a key', `${LIMITS.mcpFree.limit} a minute per IP address`],
        ]}
      />
      <P>
        Over the limit you get a 429 with a <M>Retry-After</M> header in seconds. Every answer also has <M>X-RateLimit-Limit</M>, <M>X-RateLimit-Remaining</M> and <M>X-RateLimit-Reset</M>.
      </P>

      <H id="claude">Use it with Claude</H>
      <P>
        Claude Code runs on your computer, so it can call the API and cut the video with ffmpeg. Set the env var in the same terminal, start Claude Code, then paste this. Swap in your own caption and screen recording.
      </P>
      <Code tabs={[{ label: 'Terminal', code: `export ${KEY_ENV}="vrk_live_..."\nclaude` }]} />
      <Code wrap tabs={[{ label: 'Prompt', code: claudePrompt() }]} />
      <P>
        Claude reads the key from the env var, so the key itself never goes into the chat. For prompts built on real viral posts, see <A href="/discover">Discover</A>.
      </P>
    </div>
  )
}

function H({ id, children }: { id: string; children: React.ReactNode }) {
  return (
    <h2 id={id} className="mt-14 scroll-mt-24 border-t border-line pt-8 text-[20px] font-semibold tracking-tight">
      {children}
    </h2>
  )
}

function P({ children }: { children: React.ReactNode }) {
  return <p className="mt-3 text-[14.5px] leading-relaxed text-ink-2">{children}</p>
}

function M({ children }: { children: React.ReactNode }) {
  return <code className="rounded-md bg-hover px-1.5 py-0.5 font-mono text-[12.5px] break-all text-ink">{children}</code>
}

function A({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link href={href} className="text-ink underline decoration-line-2 underline-offset-4">
      {children}
    </Link>
  )
}

function Endpoint({ path }: { path: string }) {
  return (
    <div className="mt-4 flex items-center gap-2.5 font-mono text-[13px]">
      <span className="rounded-md bg-brand-soft px-2 py-0.5 font-medium text-brand-ink">GET</span>
      <span className="break-all text-ink">/api/v1{path}</span>
    </div>
  )
}

function Table({ head, rows, mono = [0] }: { head: string[]; rows: string[][]; mono?: number[] }) {
  return (
    <div className="mt-4 overflow-x-auto rounded-2xl ring-1 ring-line">
      <table className="w-full text-left text-[13.5px]">
        <thead>
          <tr className="border-b border-line text-ink-3">
            {head.map((h) => (
              <th key={h} className="px-4 py-2.5 font-medium">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {rows.map((r) => (
            <tr key={r.join('|')}>
              {r.map((c, i) => (
                <td key={i} className={`px-4 py-2.5 align-top ${mono.includes(i) ? 'font-mono text-[12.5px] whitespace-nowrap text-ink' : 'text-ink-2'}`}>
                  {c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
