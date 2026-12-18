'use client'

import { useId } from 'react'

import { CategoryPicker } from '@/components/material/category-picker'
import { useProductChoice } from '@/components/material/use-product-choice'
import { Label } from '@/components/ui/label'
import type { IfraCategory } from '@/lib/ifra/categories'

/**
 * The one category picker of a page that prints the limits of several
 * materials: /compare, beside its row of them, and /ifra, above its lists.
 * The choice is the same one a material page makes, so each of these pages
 * opens on it.
 */
export function PageCategory({
  options,
  label,
}: {
  /** The categories of every Standard on the page (`categoriesOf`). */
  options: IfraCategory[]
  /** Where nothing beside the picker says what it is for. */
  label?: string
}) {
  const { category, settled } = useProductChoice()
  const id = useId()
  return (
    <div
      data-unsettled={settled ? undefined : ''}
      className="flex flex-col items-start gap-1.5"
    >
      {label === undefined ? null : <Label htmlFor={id}>{label}</Label>}
      <CategoryPicker
        id={label === undefined ? undefined : id}
        options={options}
        category={category}
        missing="not listed in any Standard here"
      />
    </div>
  )
}
