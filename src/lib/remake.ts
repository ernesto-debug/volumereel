import type { Format } from './queries'
import { compact, outlier, PLATFORM } from './fmt'

export interface MyApp {
  name: string
  what: string
}

/** The brief that turns a viral format into versions for someone's app. Used by the format page and the MCP tools. */
export function remakePrompt(f: Format, me: MyApp): string {
  const ox = outlier(f.outlier)
  const kind = f.slideshow ? 'slideshow' : 'short-form video'
  return `Recreate this viral ${kind} for my app.

THE ORIGINAL
- ${f.slideshow ? 'TikTok photo slideshow' : (PLATFORM[f.platform ?? ''] ?? 'Short video')}, ${compact(f.views)} views${ox ? ` (${ox} the creator's normal)` : ''}
${f.category ? `- Format: ${f.category}\n` : ''}${f.app ? `- App it promoted: ${f.app.name}\n` : ''}- Hook / caption: "${f.hook.trim()}"
${f.videoUrl ? `- Link: ${f.videoUrl}\n` : ''}
MY APP
- Name: ${me.name || '[your app]'}
- What it does: ${me.what || '[one line]'}

WHAT I NEED
1. In 3 lines, why the original works: the hook, the turn, where the app shows up.
${f.slideshow
  ? `2. Three versions for my app with the same slide structure. For each: slide 1 hook text (8 words max) and the image to use, the text and image for every slide after it, the slide where the app shows up, a caption with 3 to 5 hashtags.
3. Native to the feed: real-looking photos, plain text, the app is part of the story.`
  : `2. Three versions for my app with the same structure and pacing. For each: on-screen hook (8 words max), shot list with seconds, text overlays, the moment the app shows up, a caption with 3 to 5 hashtags.
3. Native to the feed: filmed on a phone, no ad voice, the app is part of the story.`}`
}
