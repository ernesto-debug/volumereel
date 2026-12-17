import { SITE } from './site'

/** The env var the docs and every prompt use. The key itself is never pasted into a chat. */
export const KEY_ENV = 'VOLUMEREEL_API_KEY'

/** A prompt for Claude Code: get one reaction with the API key, caption it, cut to the app. */
export function recreatePrompt(id: string, caption: string): string {
  return [
    `Using my VolumeReel API key in $${KEY_ENV} (never print it), download reaction "${id}":`,
    `curl -sS -H "Authorization: Bearer $${KEY_ENV}" -o ${id}.mp4 ${SITE}/api/v1/reactions/${id}/download`,
    `Put the caption "${caption}" on the first 3 seconds in TikTok style: bold white text, black outline, centered.`,
    'Then cut to my screen recording demo.mp4. Export one 1080x1920 mp4 with ffmpeg.',
  ].join('\n')
}

/** The longer prompt on /docs: Claude picks the reaction itself. */
export function claudePrompt(emotion = 'shock', caption = 'wait this app does WHAT??'): string {
  return [
    `My VolumeReel API key is in the environment variable ${KEY_ENV}. Never print it and never ask me to paste it.`,
    `The API is described at ${SITE}/docs. Send the key as the header "Authorization: Bearer $${KEY_ENV}".`,
    `1. List the ${emotion} reactions: GET ${SITE}/api/v1/reactions?emotion=${emotion}&limit=20`,
    '2. Pick one and download it from its /download link into this folder.',
    `3. With ffmpeg, put the reaction first, write the caption "${caption}" on it in TikTok style (bold white text, black outline, centered), then cut to my screen recording demo.mp4.`,
    '4. Export one 1080x1920 mp4 and tell me the file name.',
  ].join('\n')
}
