'use client'

import type { ReactNode } from 'react'

import { useProductChoice } from '@/components/material/use-product-choice'

import { CATEGORY_ROW_CLASS } from './row-styles'

/**
 * A limit table's row, on a material page and on /ifra, tinted when its
 * category is the reader's own (`lib/ifra/product-store.ts`). Only the
 * `<tr>` is client code: the cells arrive as `children`, rendered on the
 * server with their citations.
 *
 * The tint is a finding aid, not a fact: the category is named in the
 * picker above the table, so nothing is said by colour alone.
 */
export function CategoryRow({
  categoryId,
  children,
}: {
  categoryId: string
  children: ReactNode
}) {
  const { category } = useProductChoice()
  return (
    <tr data-picked={category === categoryId} className={CATEGORY_ROW_CLASS}>
      {children}
    </tr>
  )
}
