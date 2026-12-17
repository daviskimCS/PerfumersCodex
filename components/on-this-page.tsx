import type { ReactNode } from 'react'

import { OnThisPageLinks } from './on-this-page-links'

/**
 * A page's sections beside an "On this page" list of links to them: the
 * layout material pages and /about share.
 *
 * On a phone the list is a row pinned under the site header; from `md` it is
 * a column beside the sections that stays in view while they scroll. On a
 * material page both sit below the pinned bar (`--pinned-bar`, PINNED BAR in
 * app/globals.css).
 *
 * Server component. The list is ordinary in-page links that scroll smoothly
 * (globals.css keys the smooth scroll, and the extra scroll-padding a phone
 * needs under the pinned row, on this nav's `aria-label`); its one piece of
 * client code marks the section being read (`on-this-page-links.tsx`).
 *
 * The caller renders the sections as `children`, each an element whose `id`
 * is the one listed for it in `sections`, in the same order. The pinned row
 * bleeds to the screen edges by undoing the page's own `px-gutter`, so this
 * sits directly inside a container that has it.
 */

export type PageSection = { id: string; label: string }

export function OnThisPage({
  sections,
  children,
}: {
  sections: readonly PageSection[]
  children: ReactNode
}) {
  return (
    <div className="md:grid md:grid-cols-[9rem_minmax(0,1fr)] md:gap-12">
      <nav
        aria-label="On this page"
        className="sticky top-[calc(3.5rem+var(--pinned-bar))] z-10 -mx-gutter mb-10 border-b border-border bg-background px-gutter md:static md:mx-0 md:mb-0 md:border-0 md:bg-transparent md:px-0"
      >
        {/* A long list in a short window (a phone on its side) scrolls
            inside this box instead of running off the screen. The padding
            and matching negative margin leave room for a link's focus
            outline, which the scrolling box would otherwise clip. */}
        <div className="md:sticky md:top-[calc(6rem+var(--pinned-bar))] md:-m-1 md:max-h-[calc(100dvh-7rem-var(--pinned-bar))] md:overflow-y-auto md:p-1">
          <p className="hidden font-mono text-xs tracking-widest text-muted-foreground uppercase md:block">
            On this page
          </p>
          <OnThisPageLinks sections={sections} />
        </div>
      </nav>

      <div className="min-w-0">{children}</div>
    </div>
  )
}
