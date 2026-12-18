import type { ReactNode } from 'react'
import { ChevronRight, Info } from 'lucide-react'

import { cn } from '@/lib/utils'

/**
 * Context a page can be read without, folded until a reader asks for it
 * (maker's decision 2026-12-17: the pages said too much at first glance).
 *
 * Both are a native `<details>`, like the site's other folds (DISCLOSURE in
 * app/globals.css, which needs the one wrapper around the content): no client
 * code, opened by keyboard and without scripting, and searched by find-in-page
 * while closed.
 *
 * What may go in one is method and background. A line that limits what a
 * figure or a heading claims ("that is not a statement that a material is
 * safe at any dose", whose words a list is) stays outside, or goes in the
 * summary as `note`, where it shows open or closed. Never put a link or a
 * citation in a summary: a control inside a control cannot be reached
 * reliably by keyboard.
 */

const SUMMARY_FOCUS =
  'cursor-pointer list-none outline-none focus-visible:ring-3 focus-visible:ring-ring [&::-webkit-details-marker]:hidden'

/**
 * A page's or a figure's explanation, behind one quiet line under its lead:
 * "How to read it". For a material page's sections use `PanelSection`'s
 * `info`, which sits in the heading row.
 */
export function About({
  label,
  className,
  children,
}: {
  /** What the line says. It names what is folded, as a heading would. */
  label: string
  className?: string
  children: ReactNode
}) {
  return (
    <details className={cn('disclosure group/about', className)}>
      <summary
        className={cn(
          SUMMARY_FOCUS,
          'inline-flex items-center gap-1.5 rounded-md py-1 text-sm text-muted-foreground transition-colors hover:text-foreground group-open/about:text-foreground'
        )}
      >
        <Info aria-hidden="true" strokeWidth={1.75} className="size-4" />
        {label}
      </summary>
      <div className="pt-2">
        <div className="max-w-measure space-y-2 rounded-md border border-border/60 bg-muted/40 px-4 py-3 text-sm text-muted-foreground">
          {children}
        </div>
      </div>
    </details>
  )
}

/**
 * A whole section folded under its heading, in a list of such rows: wrap them
 * in `FoldList`. The heading is a real one, so the page's outline is the same
 * open or closed.
 */
export function Fold({
  title,
  headingLevel,
  count,
  note,
  open = false,
  children,
}: {
  title: string
  headingLevel: 2 | 3
  /** How many items are folded, so a reader can tell before opening. */
  count?: number
  /** A caveat the heading must never stand without. Shown open or closed. */
  note?: string
  /** Start open, for a reader sent here to see what is inside. */
  open?: boolean
  children: ReactNode
}) {
  const Heading = `h${headingLevel}` as const

  return (
    <details
      className="disclosure group/fold border-t border-border"
      open={open}
    >
      <summary
        className={cn(
          SUMMARY_FOCUS,
          'flex items-start gap-2 py-3 hover:bg-muted/40'
        )}
      >
        <ChevronRight
          aria-hidden="true"
          className="disclosure-marker mt-1.5 size-4 shrink-0 text-muted-foreground group-open/fold:rotate-90"
        />
        <span className="min-w-0 flex-1">
          <Heading className="inline text-lg">{title}</Heading>
          {note === undefined ? null : (
            <span className="text-sm text-muted-foreground">
              {' · '}
              {note}
            </span>
          )}
        </span>
        {count === undefined ? null : (
          <span className="mt-1 font-mono text-sm text-muted-foreground tabular-nums">
            <span className="sr-only">, </span>
            {count}
          </span>
        )}
      </summary>
      <div className="pb-6 pl-6">{children}</div>
    </details>
  )
}

/** The rule under the last row of folds. */
export function FoldList({
  className,
  children,
}: {
  className?: string
  children: ReactNode
}) {
  return (
    <div className={cn('border-b border-border', className)}>{children}</div>
  )
}
