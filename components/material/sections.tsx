import type { ReactNode } from 'react'

import { OnThisPage } from '@/components/on-this-page'
import type { PageSection } from '@/components/on-this-page'

/**
 * The body of a material page: every section on one page, in reading order,
 * with an "On this page" list of links to them.
 *
 * It replaced four tabs (Safety, Olfactive, Usage, Sources) on 2026-10-14.
 * One page keeps everything visible and findable with the browser's own
 * search, prints whole, and lets a citation superscript be a plain link to
 * its entry under Sources, like a footnote.
 *
 * The order: olfactive first (the maker's description, the part only he can
 * write, or what sources say until he has: `OlfactiveSection`), then safety (what someone at the bench checks), then usage, and the
 * reference list last.
 *
 * Server component. The list and the layout around it are the shared
 * `components/on-this-page.tsx`, which /about uses too.
 */

export const MATERIAL_SECTIONS = [
  { id: 'olfactive', label: 'Olfactive' },
  { id: 'safety', label: 'Safety' },
  { id: 'usage', label: 'Usage' },
  { id: 'sources', label: 'Sources' },
] as const

export type MaterialSectionId = (typeof MATERIAL_SECTIONS)[number]['id']

export function MaterialSections({
  sections,
  after = [],
  children,
}: {
  sections: Record<MaterialSectionId, ReactNode>
  /**
   * The list's links to the blocks in `children`: structure-derived context,
   * so kept apart from the cited facts.
   */
  after?: readonly PageSection[]
  /**
   * The blocks themselves, below the sections but beside the list. The list
   * stays pinned only as far as what it stands beside, and it used to leave
   * the screen at Sources, so the mark for "Computed" was never seen.
   */
  children?: ReactNode
}) {
  return (
    <OnThisPage sections={[...MATERIAL_SECTIONS, ...after]}>
      <div className="flex flex-col gap-14">
        {MATERIAL_SECTIONS.map(({ id, label }) => (
          <section
            key={id}
            id={id}
            aria-labelledby={`${id}-label`}
            // A link landing here clears the sticky header and the pinned
            // list through the page's scroll-padding (globals.css).
            className="border-t border-border pt-8 first:border-t-0 first:pt-0"
          >
            {/* The section rises in as it scrolls into view (`reveal`,
                globals.css). It is this wrapper that moves, never the
                section, because a browser aims an in-page link at where the
                target is drawn: a section still 24px low when "Safety" is
                clicked would land 24px under the header. Sources only fades
                (`--reveal-rise: 0`), since each entry in it is itself a
                citation's target. */}
            <div
              className={
                id === 'sources' ? 'reveal [--reveal-rise:0px]' : 'reveal'
              }
            >
              <p
                id={`${id}-label`}
                className="font-mono text-xs tracking-widest text-muted-foreground uppercase"
              >
                {label}
              </p>
              <div className="mt-6 text-base">{sections[id]}</div>
            </div>
          </section>
        ))}
      </div>
      {children}
    </OnThisPage>
  )
}
