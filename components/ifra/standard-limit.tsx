'use client'

import type { CategoryLimit } from '@/components/material/category-limits'
import { CitationLink } from '@/components/material/citation-link'
import { useProductChoice } from '@/components/material/use-product-choice'
import { FINE_FRAGRANCE_CATEGORY, limitFor } from '@/lib/ifra/product'

/**
 * A Standard's row for one category, cut down to what its line prints: /ifra
 * sends one for every category of every Standard on the page.
 */
export interface StandardRow extends Pick<
  CategoryLimit,
  'categoryId' | 'phrase' | 'citation'
> {
  hasNote: boolean
}

/**
 * One Standard in one line of /ifra: its limit for the reader's own product
 * category, the same choice a material page leads with
 * (components/material/bench-limit.tsx). The server can only render fine
 * fragrance, so the line is `data-unsettled` until the stored choice is read
 * (PRODUCT CATEGORY in app/globals.css).
 *
 * Every line names its category: the picker that chose it is off the screen
 * by the tenth. It also says when the row has a note, because a note can
 * change what the figure covers (one limit for all rose ketones together).
 * The note itself is on the material's page, where the name beside the line
 * leads.
 */
export function StandardLimit({
  rows,
  issuedBy,
}: {
  rows: StandardRow[]
  /** The amendment that issued it, where that is not the one being read. */
  issuedBy?: string
}) {
  const { category, settled } = useProductChoice()
  const row = limitFor(rows, category)
  // "No single limit" is a statement about the Standard, so it cites it too.
  const citation = (row ?? rows[0])?.citation ?? null

  return (
    <span data-unsettled={settled ? undefined : ''}>
      {category === FINE_FRAGRANCE_CATEGORY
        ? `Fine fragrance (Category ${category})`
        : `Category ${category}`}
      :{' '}
      <span className="text-foreground">
        {row === null ? 'No single limit' : row.phrase}
      </span>
      {citation === null ? null : (
        <CitationLink number={citation} of={`category ${category}`} />
      )}
      {issuedBy === undefined ? null : ` · issued by the ${issuedBy}`}
      {row?.hasNote ? ' · with a note on its page' : null}
    </span>
  )
}
