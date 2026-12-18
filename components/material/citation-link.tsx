import type { MaterialColumn } from '@/lib/compare/columns'

import { citationMark, sourceAnchorId } from './citations'

/**
 * One numbered citation superscript.
 *
 * The number is structural, not decorative: it is the index of the source in
 * `MaterialDetail.sources` plus one (see `lib/types.ts` and the ordering
 * contract in `lib/db/materials.ts`). `components/material/citations.tsx`
 * resolves a `sourceId` to that number; this component only renders it.
 *
 * The Sources list is on the same page (`sections.tsx`), so this is a plain
 * in-page link, like a footnote. Its entry is focusable and highlights as the
 * `:target`, so a keyboard reader who follows "[3]" lands at source 3. Older
 * links of the form `?tab=sources#source-3` still land, because the query is
 * ignored and the fragment does the work.
 *
 * Not selectable: it follows its fact with no space, so copying a CAS number
 * took the citation with it and "54464-57-2" pasted as "54464-57-21".
 */
export function CitationLink({
  number,
  of,
  column,
}: {
  number: number
  /** What it is the source of, for a reader tabbing from link to link. */
  of?: string
  /** On /compare, whose source it is: the mark is then "A4", not "4". */
  column?: MaterialColumn
}) {
  const mark = citationMark(number, column)
  const label = of === undefined ? `Source ${mark}` : `Source ${mark} for ${of}`
  return (
    <sup className="ms-0.5 text-2xs select-none">
      <a
        href={`#${sourceAnchorId(number, column)}`}
        // With the name as well as the letter: a listener cannot glance up at
        // the column's heading.
        aria-label={column === undefined ? label : `${label}, ${column.name}`}
        // The mark is a few pixels across, too small to tap. The invisible
        // box around it takes the tap as well, without moving anything or
        // changing how the mark looks or copies.
        className="relative rounded-sm px-px text-brand underline-offset-2 after:absolute after:-inset-x-1.5 after:-inset-y-2 after:content-[''] hover:underline"
      >
        {mark}
      </a>
    </sup>
  )
}
