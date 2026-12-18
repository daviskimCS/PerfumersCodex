/**
 * A category's row in a limit table, tinted when it is the reader's own
 * (`category-row.tsx`). The row is client code and its header cell is not, so
 * the two halves of the tint are kept together here.
 *
 * A plain module: a `'use client'` file can hand a server component its
 * components, not its strings.
 */
export const CATEGORY_ROW_CLASS =
  'group/row border-b border-border/60 align-top data-[picked=true]:bg-brand-subtle'

/** On the row's header cell: the bar at its leading edge. */
export const CATEGORY_ROW_MARK_CLASS =
  'group-data-[picked=true]/row:shadow-[inset_3px_0_0_var(--brand)]'
