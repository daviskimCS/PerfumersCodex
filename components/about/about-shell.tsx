import Link from 'next/link'
import type { ReactNode } from 'react'

import { OnThisPage } from '@/components/on-this-page'
import type { PageSection } from '@/components/on-this-page'
import { cn } from '@/lib/utils'

/**
 * The shell the About pages share: title, lead, the row of links between
 * them, and the sections beside an "On this page" list.
 *
 * About was one long page until 2026-12-17 (maker's decision). It is now a
 * short page at `/about` and four under it, so a reader who wants only the
 * safety rules does not scroll past the chemistry. `ABOUT_PAGES` is the one
 * list of them: `/about` prints it with a line about each, and `AboutHeader`
 * prints it as the row under every lead. Another page is an entry here, a
 * label in `lib/navigation.ts` and a line in `app/sitemap.ts`.
 *
 * `/about/example` is not sections of text but a whole material page, so it
 * takes `AboutHeader` alone and lays out the rest itself.
 */
export const ABOUT_PAGES = [
  {
    href: '/about',
    label: 'About',
    summary: 'What the site is, and what it is not.',
  },
  {
    href: '/about/reading',
    label: 'Reading a page',
    summary:
      'What each part of a material page shows: names, the olfactive description, usage, computed values, and how to find a material.',
  },
  {
    href: '/about/safety',
    label: 'Safety and standards',
    summary:
      'IFRA limits and GHS hazards, why most materials have no IFRA Standard, and the rules this site does not record.',
  },
  {
    href: '/about/sources',
    label: 'Sources',
    summary:
      'How citations work, which facts must carry one, and how a fact is checked before it is published.',
  },
  {
    href: '/about/example',
    label: 'An example page',
    summary:
      'One material page with a note on each part of it, read by scrolling or with the arrow keys.',
  },
] as const

export type AboutPath = (typeof ABOUT_PAGES)[number]['href']

/** Title, lead and the row of links between the About pages. */
export function AboutHeader({
  path,
  title,
  lead,
  className,
}: {
  /** The page being drawn, so the row can mark it. */
  path: AboutPath
  title: string
  lead: ReactNode
  className?: string
}) {
  return (
    <header className={cn('max-w-measure', className)}>
      <h1 className="text-3xl">{title}</h1>

      <p className="mt-8 text-lg text-balance">{lead}</p>

      <nav aria-label="About pages" className="mt-8">
        <ul className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
          {ABOUT_PAGES.map(({ href, label }) => (
            <li key={href}>
              <Link
                href={href}
                aria-current={href === path ? 'page' : undefined}
                className={cn(
                  'rounded-sm underline-offset-4 transition-colors',
                  href === path
                    ? 'text-foreground underline decoration-brand'
                    : 'text-muted-foreground hover:text-foreground'
                )}
              >
                {label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </header>
  )
}

export function AboutShell({
  path,
  title,
  lead,
  sections,
  children,
}: {
  /** The page being drawn, so the row can mark it. */
  path: AboutPath
  title: string
  lead: ReactNode
  /** One entry per section among `children`, in order. */
  sections: readonly PageSection[]
  children: ReactNode
}) {
  return (
    <div className="mx-auto w-full max-w-page px-gutter py-section md:px-gutter-lg">
      <AboutHeader path={path} title={title} lead={lead} className="mb-14" />

      <OnThisPage sections={sections}>
        <div className="max-w-measure">{children}</div>
      </OnThisPage>
    </div>
  )
}
