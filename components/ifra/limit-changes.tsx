import { Cite } from '@/components/material/cite'
import { limitPhrase } from '@/components/material/format'
import type { LimitChange, LimitDirection } from '@/lib/ifra/changes'
import type { Citation, UsageLimit } from '@/lib/types'
import { cn } from '@/lib/utils'

import { CategoryRow } from './category-row'
import { CATEGORY_ROW_MARK_CLASS } from './row-styles'
import { UnchangedCategories } from './unchanged-categories'

/**
 * One Standard against the one it replaced: the categories whose limit
 * moved, and a count of those that did not. Shared by the IFRA amendments
 * page and a material page's safety section, so a change reads the same in
 * both.
 *
 * The direction is a word, never a colour alone, and it describes the number
 * ("lower limit"), not whether the change is good.
 *
 * It follows the reader's own category: that row is tinted, to be found at a
 * glance (`CategoryRow`), or the line under the table says it is among the
 * unchanged.
 */
const DIRECTION_LABELS: Record<Exclude<LimitDirection, 'same'>, string> = {
  tighter: 'Stricter',
  looser: 'Looser',
  changed: 'Changed',
  added: 'New category',
  removed: 'No longer listed',
}

function LimitCell({
  limit,
  sources,
}: {
  limit: UsageLimit | null
  sources: Citation[]
}) {
  if (limit === null) {
    return <span className="text-muted-foreground">Not listed</span>
  }
  return (
    <>
      {limitPhrase(limit)}
      <Cite sources={sources} sourceId={limit.sourceId} />
      {limit.notes ? (
        <span className="mt-1 block text-xs text-muted-foreground sm:text-sm">
          {limit.notes}
        </span>
      ) : null}
    </>
  )
}

export function LimitChanges({
  changes,
  from,
  to,
  sources,
}: {
  changes: LimitChange[]
  /** The two amendments' labels: "49th", "51st". */
  from: string
  to: string
  sources: Citation[]
}) {
  const moved = changes.flatMap((change) =>
    change.direction === 'same'
      ? []
      : [{ ...change, label: DIRECTION_LABELS[change.direction] }]
  )
  const same = changes.filter((change) => change.direction === 'same')

  if (moved.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        The {to} Amendment re-issued the Standard with the same limits in{' '}
        {same.length === 1
          ? 'its one category'
          : `all ${same.length} categories`}
        .
      </p>
    )
  }

  return (
    <div>
      <table className="w-full border-collapse text-left">
        <caption className="sr-only">
          Limits that differ between the {from} and the {to} Amendment
        </caption>
        <thead>
          <tr className="border-b border-border text-xs text-muted-foreground">
            <th scope="col" className="py-2 pr-4 font-medium">
              Category
            </th>
            <th scope="col" className="py-2 pr-4 font-medium">
              {from}
            </th>
            <th scope="col" className="py-2 pr-4 font-medium">
              {to}
            </th>
            <th scope="col" className="hidden py-2 font-medium sm:table-cell">
              Change
            </th>
          </tr>
        </thead>
        <tbody>
          {moved.map((change) => (
            <CategoryRow key={change.categoryId} categoryId={change.categoryId}>
              <th
                scope="row"
                className={cn(
                  'w-2/5 py-2 pr-3 pl-2 font-normal sm:py-3 sm:pr-4',
                  CATEGORY_ROW_MARK_CLASS
                )}
              >
                <span className="grid gap-x-2 sm:grid-cols-[2.5rem_minmax(0,1fr)]">
                  <span className="font-mono text-sm text-muted-foreground">
                    {change.categoryId}
                  </span>
                  <span className="max-sm:text-xs">{change.categoryName}</span>
                </span>
              </th>
              {/* Set small on a phone: at body size the one word
                  "specification" pushed the table past the screen. */}
              <td className="py-2 pr-3 text-muted-foreground max-sm:text-sm sm:py-3 sm:pr-4">
                <LimitCell limit={change.before} sources={sources} />
              </td>
              <td className="py-2 font-medium max-sm:text-sm sm:py-3 sm:pr-4">
                <LimitCell limit={change.after} sources={sources} />
                <span className="mt-1 block text-xs font-normal text-muted-foreground sm:hidden">
                  {change.label}
                </span>
              </td>
              <td className="hidden py-3 text-sm whitespace-nowrap sm:table-cell">
                {change.label}
              </td>
            </CategoryRow>
          ))}
        </tbody>
      </table>
      {same.length > 0 ? (
        <UnchangedCategories ids={same.map((change) => change.categoryId)} />
      ) : null}
    </div>
  )
}
