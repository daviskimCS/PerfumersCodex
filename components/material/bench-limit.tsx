'use client'

import type { MaterialColumn } from '@/lib/compare/columns'
import { limitFor } from '@/lib/ifra/product'
import { cn } from '@/lib/utils'

import type { CategoryLimit } from './category-limits'
import { CategoryPicker } from './category-picker'
import { CitationLink } from './citation-link'
import { SectionLink } from './section-link'
import { useProductChoice } from './use-product-choice'

/**
 * The IFRA limit in the hero, for the reader's own product category: the
 * one figure of `bench-facts.tsx` that depends on who is reading. It renders
 * that row's two `<dd>`s, the limit and the picker under it.
 *
 * The server renders fine fragrance, which is right for a reader who never
 * chose. For one who did, the browser's copy is not known until the page
 * hydrates, and `data-unsettled` keeps the fine-fragrance figure off the
 * screen until then (PRODUCT CATEGORY in app/globals.css): another
 * category's limit must never stand under the name, even for a second.
 *
 * It says which amendment issued the limit (docs/data-strategy.md) and that
 * a row has a note, because a note can change what the figure covers (one
 * limit for all rose ketones together). The note itself is printed with the
 * concentrate sum, in the section the link goes to.
 *
 * /compare shows the same figure in each material's `column`, with no picker:
 * one picker there moves them all (components/compare/).
 */
export function BenchLimit({
  limits,
  detailClassName,
  column,
}: {
  limits: CategoryLimit[]
  /** The row's second `<dd>`, laid out by whichever page it is on. */
  detailClassName: string
  column?: MaterialColumn
}) {
  const { category, settled } = useProductChoice()
  const limit = limitFor(limits, category)
  const unsettled = settled ? undefined : ''

  return (
    <>
      <dd
        data-unsettled={unsettled}
        className="flex min-w-0 flex-wrap items-baseline gap-x-2"
      >
        {limit === null ? (
          <span className="text-base font-semibold">No single limit</span>
        ) : (
          <>
            <span>
              <span
                className={cn(
                  'text-base font-semibold',
                  limit.restrictionType === 'prohibition' && 'text-destructive'
                )}
              >
                {limit.phrase}
              </span>
              {limit.citation === null ? null : (
                <CitationLink
                  number={limit.citation}
                  of={`category ${limit.categoryId}`}
                  column={column}
                />
              )}
            </span>
            <span className="text-xs">{limit.amendment} Amendment</span>
            {limit.notes === null ? null : (
              <SectionLink
                section="safety"
                column={column}
                className="text-xs underline underline-offset-4"
              >
                Read its note
              </SectionLink>
            )}
          </>
        )}
      </dd>
      {column === undefined || limit === null ? (
        <dd data-unsettled={unsettled} className={detailClassName}>
          {column === undefined ? (
            <CategoryPicker
              options={limits}
              category={category}
              className="@max-md:flex"
            />
          ) : null}
          {limit === null ? (
            <p className={cn('text-xs', column === undefined && 'mt-1.5')}>
              This Standard gives no single limit for the category.{' '}
              <SectionLink
                section="safety"
                column={column}
                className="underline underline-offset-4"
              >
                See its table
              </SectionLink>
            </p>
          ) : null}
        </dd>
      ) : null}
    </>
  )
}
