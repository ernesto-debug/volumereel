import { ReactionTile } from '@/components/reactions/ReactionTile'
import type { Reaction } from '@/lib/reactions'

/**
 * The landing's reaction row: every clip slides left on a loop and pauses on hover.
 * The list is drawn twice so the -50% marquee loops without a jump; each tile carries its own
 * right padding (not a flex gap) so the two halves are exactly the same width.
 */
export function ReactionSlider({ clips }: { clips: Reaction[] }) {
  return (
    <div className="group overflow-hidden [mask-image:linear-gradient(to_right,transparent,#000_5%,#000_95%,transparent)]">
      <div className="flex w-max animate-[marquee_45s_linear_infinite] group-hover:[animation-play-state:paused]">
        {[...clips, ...clips].map((c, i) => (
          <div key={`${c.id}-${i}`} className="w-[172px] shrink-0 pr-3 sm:w-[224px]" aria-hidden={i >= clips.length || undefined}>
            <ReactionTile clip={c} />
          </div>
        ))}
      </div>
    </div>
  )
}
