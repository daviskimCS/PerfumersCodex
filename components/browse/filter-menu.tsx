'use client'

import { useRef, type MouseEvent, type ReactNode } from 'react'
import { ChevronDown } from 'lucide-react'

/**
 * A control with too many choices for a row of links: one line, with every
 * choice folded under it. The odor words and the IFRA categories of
 * `/materials` are its two uses, and each choice is a plain `<Link>` passed
 * in as a child.
 *
 * A native `<details>`, so it opens by keyboard and without scripting like
 * the site's other folds (DISCLOSURE in app/globals.css, which needs the one
 * wrapper around the choices). The only thing left to a script is what
 * follows a choice: the page changes in place, so the list would stay open
 * above the results it changed, a screen or two of it on a phone.
 */
export function FilterMenu({
  summary,
  chosen,
  children,
}: {
  /** What the line says, such as the choice made. Read out as its name. */
  summary: ReactNode
  /** A link that undoes the choice, to stand before the line. */
  chosen?: ReactNode
  children: ReactNode
}) {
  const menu = useRef<HTMLDetailsElement>(null)
  const line = useRef<HTMLElement>(null)

  function settle(event: MouseEvent) {
    // `<Link>` prevents the default when it changes this page. A click that
    // opens a new tab does not come to that, and nothing closes or moves.
    if (!event.defaultPrevented || menu.current === null) return
    menu.current.open = false
    // The link that was followed is hidden now, or about to go. Focus on the
    // line keeps a keyboard reader in place, and brings the line back into
    // view where a long list had scrolled it away.
    line.current?.focus()
  }

  return (
    <>
      {chosen === undefined ? null : (
        <div onClick={settle} className="max-w-full min-w-0">
          {chosen}
        </div>
      )}
      {/* On a phone the fold has a line to itself, so its choices get the
          whole width; from `md` it stands in the row and opens to its end. */}
      <details
        ref={menu}
        onClick={settle}
        className="disclosure group/menu min-w-0 max-md:basis-full md:flex-1"
      >
        <summary
          ref={line}
          className="flex h-9 w-fit max-w-full cursor-pointer list-none items-center gap-1.5 rounded-lg border border-input px-2.5 text-sm font-medium transition-colors outline-none hover:bg-muted focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring dark:bg-input/30 dark:hover:bg-input/50 [&::-webkit-details-marker]:hidden"
        >
          <span className="min-w-0 truncate">{summary}</span>
          <ChevronDown
            aria-hidden="true"
            className="disclosure-marker size-4 shrink-0 text-muted-foreground group-open/menu:rotate-180"
          />
        </summary>
        <div className="pt-3">{children}</div>
      </details>
    </>
  )
}
