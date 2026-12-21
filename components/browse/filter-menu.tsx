'use client'

import { useEffect, useRef, type MouseEvent, type ReactNode } from 'react'
import { ChevronDown } from 'lucide-react'

import { cn } from '@/lib/utils'

/**
 * The line of menus over the list on `/materials` (maker's decision
 * 2026-12-20): sort, word, family, class and the rest stand as one line of
 * buttons, and each opens its choices under the whole line. Five rows of
 * choices used to stand open between the title and the first material.
 *
 * `FilterBar` is the line, `FilterMenu` one button in it and `FilterChips`
 * the row of what is chosen. Every choice is still a plain `<Link>` passed in
 * as a child, so a view stays an address.
 */

/** One name for the bar's menus, so the browser opens one at a time. */
const MENUS = 'materials-filters'

/** The line the menus stand in, and the box their choices open across. */
export function FilterBar({ children }: { children: ReactNode }) {
  return (
    <div
      role="group"
      aria-label="Sort and filter"
      data-filter-bar=""
      className="relative flex flex-wrap items-center gap-1.5 border-y border-border py-2.5"
    >
      {children}
    </div>
  )
}

/**
 * One menu of the bar. A native `<details>`, so it opens by keyboard and
 * without scripting, and `name` closes the others when it opens. Its choices
 * lie over the list instead of pushing it down: the list is what a choice
 * changes, and it should not move twice.
 *
 * What is left to a script: closing after a choice (the page changes in
 * place, so the choices would stay open over the results they changed), and
 * closing on Escape or a press anywhere else, as a menu does.
 */
export function FilterMenu({
  summary,
  active = false,
  children,
}: {
  /** What the button says. Read out as its name. */
  summary: ReactNode
  /** Something in this menu is chosen. */
  active?: boolean
  children: ReactNode
}) {
  const menu = useRef<HTMLDetailsElement>(null)
  const line = useRef<HTMLElement>(null)

  useEffect(() => {
    function pressElsewhere(event: PointerEvent) {
      const details = menu.current
      if (
        details?.open &&
        event.target instanceof Node &&
        !details.contains(event.target)
      ) {
        details.open = false
      }
    }
    function escape(event: KeyboardEvent) {
      const details = menu.current
      if (event.key !== 'Escape' || !details?.open) return
      const within = details.contains(document.activeElement)
      details.open = false
      // A keyboard reader was inside the choices, which are gone now.
      if (within) line.current?.focus()
    }
    document.addEventListener('pointerdown', pressElsewhere)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', pressElsewhere)
      document.removeEventListener('keydown', escape)
    }
  }, [])

  function settle(event: MouseEvent) {
    // `<Link>` prevents the default when it changes this page. A click that
    // opens a new tab does not come to that, and nothing closes or moves.
    if (!event.defaultPrevented || menu.current === null) return
    menu.current.open = false
    // The link that was followed is hidden now. Focus on the button keeps a
    // keyboard reader in place.
    line.current?.focus()
  }

  return (
    <details
      ref={menu}
      name={MENUS}
      onClick={settle}
      className="group/menu min-w-0"
    >
      <summary
        ref={line}
        className={cn(
          'flex h-9 max-w-full cursor-pointer list-none items-center gap-1.5 rounded-lg border border-input px-2.5 text-sm font-medium transition-colors outline-none hover:bg-muted focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring dark:bg-input/30 dark:hover:bg-input/50 [&::-webkit-details-marker]:hidden',
          // Brand-tinted, with the brand's edge: in dark mode the neutral
          // pressed fill is darker than a button at rest, and read as off.
          active &&
            'border-brand bg-brand-subtle hover:bg-brand-subtle dark:bg-brand-subtle dark:hover:bg-brand-subtle'
        )}
      >
        <span className="min-w-0 truncate">{summary}</span>
        <ChevronDown
          aria-hidden="true"
          className="size-4 shrink-0 text-muted-foreground group-open/menu:rotate-180"
        />
      </summary>
      {/* Placed against the bar, not the button, so every menu opens across
          the same width. */}
      <div className="absolute inset-x-0 top-full z-20 -mt-px rounded-b-xl border border-border bg-popover p-4 text-popover-foreground shadow-lg">
        {children}
      </div>
    </details>
  )
}

/**
 * What is chosen, each a link that clears it. Clearing one removes its link
 * from the page, so focus goes to the first menu instead of being dropped.
 */
export function FilterChips({ children }: { children: ReactNode }) {
  function keepPlace(event: MouseEvent<HTMLUListElement>) {
    if (!event.defaultPrevented) return
    event.currentTarget.parentElement
      ?.querySelector<HTMLElement>('[data-filter-bar] summary')
      ?.focus()
  }

  return (
    <ul
      aria-label="Filters on"
      onClick={keepPlace}
      className="flex flex-wrap items-center gap-1.5 pt-3"
    >
      {children}
    </ul>
  )
}
