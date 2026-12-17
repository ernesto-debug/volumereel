import { recreatePrompt } from './prompts'
import { isFree, REACTIONS, type Reaction } from './reactions'

// The example posts on the landing page and /examples: a reaction from the
// library, a hook to put on it, and a prompt that makes the post with Claude Code
// through the REST API (an API key in an env var, see /docs).

export interface Example {
  clip: Reaction
  /** The hook, written on top of the reaction. */
  caption: string
  prompt: string
}

/** Persona and emotion as they are named in the library, plus a hook that fits the face. */
const IDEAS: [persona: string, emotion: string, caption: string][] = [
  ['Mina', 'Shock', 'wait this app does WHAT??'],
  ['Nia', 'Laugh', "my friend sent me this app and I can't stop"],
  ['Ivy', 'Confused', 'why is nobody talking about this app'],
  ['Bruna', 'Gasp', 'nobody told me you could do this'],
  ['Daniela', 'Disgust', 'what I paid for before I found this'],
  ['Sadie', 'Surprise', 'it took 10 seconds. 10.'],
  ['Bruna', 'Tired', 'me before I found this app'],
  ['Layla', 'Shock', 'I just checked my screen time'],
  ['Bea', 'Embarrassed', 'how long I did this the hard way'],
  ['Anaya', 'Happy', 'day 7 of using this app'],
  ['Skylar', 'Laugh', 'the 1 star reviews on my old app'],
  ['Bruna', 'Side eye', "when they say they don't need an app for that"],
]

export function promptFor(clip: Reaction, caption: string): string {
  return recreatePrompt(clip.id, caption)
}

/**
 * Every idea that has a FREE clip in the library right now (the library changes, so nothing is hard-coded by id).
 * Only free clips: these cards play on public pages, and a locked clip has no public preview file.
 */
export const EXAMPLES: Example[] = (() => {
  const used = new Set<string>()
  const out: Example[] = []
  for (const [persona, emotion, caption] of IDEAS) {
    const free = REACTIONS.filter((r) => isFree(r.id) && r.id !== 'mina-tired-625' && !used.has(r.id) && r.emotion.toLowerCase() === emotion.toLowerCase())
    const clip = free.find((r) => r.persona === persona) ?? free[0]
    if (!clip) continue
    used.add(clip.id)
    out.push({ clip, caption, prompt: promptFor(clip, caption) })
  }
  return out
})()
