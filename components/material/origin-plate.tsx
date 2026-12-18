import type { Citation, OriginKind, OriginStep } from '@/lib/types'
import { cn } from '@/lib/utils'

import { Cite } from './cite'

/** The label on the page, and what a citation beside the step is the source of. */
const TERMS: Record<OriginKind, { label: string; of: string }> = {
  plant: { label: 'Plant', of: 'the plant' },
  part: { label: 'Part', of: 'the part used' },
  product: { label: 'Made into', of: 'what it is made into' },
  carrier: { label: 'Sold as', of: 'what it is sold as' },
}

/**
 * Where a mixture comes from, in the column the molecule has on other pages:
 * the plant, the part, what it is made into and, when it is sold diluted,
 * what it is sold as. A mixture has no single structure to draw, so its
 * origin is what tells it apart.
 *
 * The line is drawn in the molecule's own ink (ORIGIN in app/globals.css) and
 * is decoration: the steps are an ordered list of words, each with its
 * citation. `alone` sets them larger when nothing follows in the column.
 */
export function OriginPlate({
  origin,
  sources,
  alone,
}: {
  origin: OriginStep[]
  sources: Citation[]
  alone: boolean
}) {
  return (
    <ol
      aria-label="Where it comes from"
      className={cn('origin', alone && 'origin-alone')}
    >
      {origin.map(({ kind, value, sourceId }) => (
        <li key={kind} className="origin-step relative pl-7">
          <span className="block text-xs">{TERMS[kind].label}</span>
          <span
            className={cn(
              'block text-2xl leading-tight font-medium break-words',
              alone ? 'lg:text-4xl' : 'lg:text-3xl'
            )}
          >
            {value}
            <Cite sources={sources} sourceId={sourceId} of={TERMS[kind].of} />
          </span>
        </li>
      ))}
    </ol>
  )
}
