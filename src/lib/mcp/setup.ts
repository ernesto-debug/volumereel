import { KEY_ENV } from '../prompts'
import { SITE } from '../site'

// The setup lines shown on /docs and /api-keys. Only clients that were tested end to end against /mcp are listed.

export const MCP_URL = `${SITE}/mcp`

/** Claude Code, user scope so it works in every project. The shell fills in the key from the env var. */
export const CLAUDE_CODE_SETUP = `export ${KEY_ENV}="vrk_live_..."
claude mcp add --transport http --scope user volumereel ${MCP_URL} \\
  --header "Authorization: Bearer $${KEY_ENV}"`

/** Codex CLI reads the key from the env var each time it starts, so the key is never written to its config. */
export const CODEX_SETUP = `export ${KEY_ENV}="vrk_live_..."
codex mcp add volumereel --url ${MCP_URL} --bearer-token-env-var ${KEY_ENV}`

/** Something to say once it is connected. */
export const MCP_FIRST_PROMPT = 'Find a shocked woman reaction on VolumeReel, show me the face, then save it to assets/hooks.'
