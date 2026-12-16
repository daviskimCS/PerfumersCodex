'use client'

import { useLayoutEffect } from 'react'
import { usePathname } from 'next/navigation'

import type { PageName } from '@/lib/navigation'

import { reportPageName } from './page-names'

/**
 * Tells the location bar what this page is called. Every route whose name
 * comes from the database renders one; pages with a fixed name are listed in
 * `lib/navigation.ts` instead.
 *
 * A layout effect, so the bar has the name before the page is painted.
 */
export function PageLocation({ name, parents, returnable }: PageName) {
  const pathname = usePathname()

  useLayoutEffect(() => {
    reportPageName(pathname, { name, parents, returnable })
  }, [pathname, name, parents, returnable])

  return null
}
