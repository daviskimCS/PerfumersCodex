import type { CSSProperties } from 'react'

/**
 * The layout of /compare, shared by the comparison and the skeleton that
 * stands in for it, so the second cannot drift from the first.
 */

/** The page's width. The band of names runs wider, edge to edge. */
export const PAGE = 'mx-auto w-full max-w-page px-gutter md:px-gutter-lg'

/** A row: its heading beside its cells from `lg`, above them otherwise. */
export const ROW = 'lg:grid lg:grid-cols-[13rem_minmax(0,1fr)] lg:gap-x-8'

/**
 * A row's cells: two to a line on a phone, a column for each material from
 * `md`. Somewhere above them, `columnCount` says how many that is.
 */
export const CELLS =
  'grid grid-cols-2 gap-x-4 gap-y-5 md:grid-cols-[repeat(var(--columns),minmax(0,1fr))] md:gap-x-6'

export function columnCount(materials: number): CSSProperties {
  return { '--columns': materials } as CSSProperties
}
