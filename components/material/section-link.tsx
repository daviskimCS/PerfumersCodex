import type { ReactNode } from 'react'
import Link from 'next/link'

import type { MaterialColumn } from '@/lib/compare/columns'
import { cn } from '@/lib/utils'

import type { MaterialSectionId } from './sections'

/**
 * A link to one of a material's sections, from a value that stands both on
 * the material's own page and in its column on /compare.
 *
 * On its own page it is a plain in-page link, which keeps Back working
 * (`HashHistory`). From a column it opens that page at the section. There it
 * is brand brown, like every link outside a material's colour field, and it
 * names the material for a reader who hears the link on its own: four columns
 * can each have a "Read its note".
 */
export function SectionLink({
  section,
  column,
  className,
  children,
}: {
  section: MaterialSectionId
  column?: MaterialColumn
  className?: string
  children: ReactNode
}) {
  return column === undefined ? (
    <a href={`#${section}`} className={className}>
      {children}
    </a>
  ) : (
    <Link
      href={`${column.href}#${section}`}
      className={cn('text-brand hover:no-underline', className)}
    >
      {children}
      <span className="sr-only">, {column.name}</span>
    </Link>
  )
}
