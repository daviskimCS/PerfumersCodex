'use client'

import { useProductChoice } from '@/components/material/use-product-choice'

/**
 * The line under a table of changed limits (`limit-changes.tsx`): how many
 * categories it leaves out because nothing changed for them, and whether the
 * reader's own is one. The table tints their row when it moved. When it did
 * not, there is no row to tint, and this is what answers them.
 */
export function UnchangedCategories({ ids }: { ids: string[] }) {
  const { category, settled } = useProductChoice()
  const own = ids.includes(category)
  return (
    <p
      data-unsettled={settled ? undefined : ''}
      className="mt-2 text-sm text-muted-foreground"
    >
      {ids.length === 1
        ? `${own ? `Category ${category}` : '1 category'} is unchanged.`
        : `${ids.length} categories are unchanged${own ? `, including Category ${category}` : ''}.`}
    </p>
  )
}
