import type { ReactNode } from 'react'
import { ChevronDown } from 'lucide-react'

/**
 * The `/materials` controls on a phone: one "Filters" line, with how many
 * filters are on, so the first screen shows materials rather than four rows
 * of choices. From `md` there is no fold at all, and the controls stand open
 * as they always did.
 *
 * A native `<details>`, so it opens by keyboard and without scripting; every
 * control inside is still the plain `<Link>` it was. From `md` its summary is
 * hidden and its content shown whether or not it is open, through
 * `::details-content`. A browser without that pseudo-element (before 2025)
 * keeps the summary on every width, so nothing is ever left closed with no
 * way to open it.
 */
export function FiltersFold({
  activeCount,
  children,
}: {
  /** The filters that narrow the list: word, family, class and records. */
  activeCount: number
  children: ReactNode
}) {
  return (
    <details className="group/filters mt-8 border-y border-border md:[&::details-content]:block md:[&::details-content]:[content-visibility:visible]">
      <summary className="flex h-12 cursor-pointer list-none items-center gap-1.5 text-sm font-medium outline-none focus-visible:ring-3 focus-visible:ring-ring supports-[selector(::details-content)]:md:hidden [&::-webkit-details-marker]:hidden">
        Filters
        {activeCount === 0 ? null : (
          <span className="text-muted-foreground tabular-nums">
            <span aria-hidden="true">· </span>
            {activeCount} on
          </span>
        )}
        <ChevronDown
          aria-hidden="true"
          className="size-4 shrink-0 text-muted-foreground group-open/filters:rotate-180"
        />
      </summary>
      {children}
    </details>
  )
}
