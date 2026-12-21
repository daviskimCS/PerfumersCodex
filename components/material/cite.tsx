import { Fragment } from 'react'

import type { MaterialColumn } from '@/lib/compare/columns'
import type { Citation } from '@/lib/types'

import { CitationLink } from './citation-link'
import { citationNumber } from './citations'

/**
 * The numbered superscript for one `sourceId`.
 *
 * Renders nothing when the row carries no source — `OlfactiveDescription`
 * and `UsageGuidance` both have a nullable `sourceId` on purpose (the maker's
 * own bench experience), and a phantom "[0]" would misrepresent that. The
 * panels say so in words instead.
 */
export function Cite({
  sources,
  sourceId,
  of,
  column,
}: {
  sources: Citation[]
  sourceId: string | null
  of?: string
  column?: MaterialColumn
}) {
  const number = citationNumber(sources, sourceId)
  if (number === null) return null
  return <CitationLink number={number} of={of} column={column} />
}

/**
 * The superscripts for several sources at once, as for a term that more than
 * one source prints. Ascending and comma-separated, so sources 1 and 3 never
 * read as source 13. An id that resolves to no source is skipped, as `Cite`
 * skips it. In a column, where marks are longer and room is short, the list
 * may wrap after a comma.
 */
export function CiteAll({
  sources,
  sourceIds,
  of,
  column,
  wraps = false,
}: {
  sources: Citation[]
  sourceIds: string[]
  of?: string
  column?: MaterialColumn
  /** The list may break after a comma: for a place narrower than the list. */
  wraps?: boolean
}) {
  const numbers = [
    ...new Set(
      sourceIds
        .map((sourceId) => citationNumber(sources, sourceId))
        .filter((number): number is number => number !== null)
    ),
  ].sort((a, b) => a - b)
  return numbers.map((number, index) => (
    <Fragment key={number}>
      {index > 0 ? (
        <sup
          aria-hidden="true"
          className="text-2xs text-muted-foreground select-none"
        >
          ,
        </sup>
      ) : null}
      {index > 0 && (wraps || column !== undefined) ? <wbr /> : null}
      <CitationLink number={number} of={of} column={column} />
    </Fragment>
  ))
}
