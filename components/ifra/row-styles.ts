/**
 * A category's row in a limit table, tinted when it is the one being
 * followed: the reader's own category on a material page
 * (`category-row.tsx`), fine fragrance on /ifra (`limit-changes.tsx`). One
 * set of classes for both, so the two cannot drift.
 *
 * A plain module: a `'use client'` file can hand a server component its
 * components, not its strings.
 */
export const CATEGORY_ROW_CLASS =
  'group/row border-b border-border/60 align-top data-[picked=true]:bg-brand-subtle'

/** On the row's header cell: the bar at its leading edge. */
export const CATEGORY_ROW_MARK_CLASS =
  'group-data-[picked=true]/row:shadow-[inset_3px_0_0_var(--brand)]'
