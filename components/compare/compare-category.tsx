'use client'

import { CategoryPicker } from '@/components/material/category-picker'
import { useProductChoice } from '@/components/material/use-product-choice'

/**
 * The page's one category picker, beside the row of limits it changes
 * (`BenchLimit` in each column). The choice is the same one a material page
 * makes, so either page opens on it.
 */
export function CompareCategory({
  options,
}: {
  options: { categoryId: string; categoryName: string }[]
}) {
  const { category, settled } = useProductChoice()
  return (
    <div data-unsettled={settled ? undefined : ''}>
      <CategoryPicker
        options={options}
        category={category}
        missing="not listed in any Standard here"
      />
    </div>
  )
}
