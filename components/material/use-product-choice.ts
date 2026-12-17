'use client'

import { useSyncExternalStore } from 'react'

import {
  getProductChoice,
  getServerProductChoice,
  subscribeToProductChoice,
  type ProductChoice,
} from '@/lib/ifra/product-store'

/**
 * The reader's product category and loads (`lib/ifra/product-store.ts`).
 * On the server and while hydrating this is fine fragrance with
 * `settled: false`; whatever prints a figure from it sets `data-unsettled`
 * until the browser's copy has been read.
 */
export function useProductChoice(): ProductChoice {
  return useSyncExternalStore(
    subscribeToProductChoice,
    getProductChoice,
    getServerProductChoice
  )
}
