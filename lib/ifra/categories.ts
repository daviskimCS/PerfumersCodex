import type { UsageLimit } from '@/lib/types'

/** One of IFRA's product categories, as a limit row names it. */
export type IfraCategory = Pick<UsageLimit, 'categoryId' | 'categoryName'>

/** "4", "5A", "10B": by the number, then the letter. */
const CODE_ORDER = new Intl.Collator('en', { numeric: true })

/**
 * Every category the rows name, once, in IFRA's order: the choices of a
 * picker that stands over more than one Standard. Any row with a category
 * will do, a limit or what an amendment did to one. Empty for no rows, and
 * then there is nothing to pick.
 */
export function categoriesOf(rows: readonly IfraCategory[]): IfraCategory[] {
  const names = new Map(
    rows.map(({ categoryId, categoryName }) => [categoryId, categoryName])
  )
  return [...names]
    .map(([categoryId, categoryName]) => ({ categoryId, categoryName }))
    .sort((a, b) => CODE_ORDER.compare(a.categoryId, b.categoryId))
}
