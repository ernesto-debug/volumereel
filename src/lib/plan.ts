/**
 * What the lifetime plan comes with. One list for the pricing section on the landing page
 * and the paywall overlay, so the two can never say different things.
 */
export function planLines(reactionCount: number): string[] {
  return [
    `All ${reactionCount} reactions, full size, no watermark`,
    'Every reaction added after you buy',
    'A library of viral formats to clone, with the prompts',
    'API keys and docs, made for Claude Code',
    'One purchase, works on any device',
  ]
}
