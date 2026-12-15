import { Children, isValidElement } from 'react'
import type { ReactNode } from 'react'

import { OnThisPage } from '@/components/on-this-page'
import type { PageSection } from '@/components/on-this-page'
import { cn } from '@/lib/utils'

/**
 * The shared shell for the two legal documents, `/privacy` and `/terms`.
 *
 * It exists so the pair cannot drift apart. The title block, the
 * last-updated line, the draft notice and the reading measure are declared
 * once here; a page supplies only its own words. Adding a third document
 * means importing this, not copying a layout.
 *
 * No new styles: the layout shell (`max-w-page` / `px-gutter` / `py-section`
 * around a `max-w-measure` column) is the one every text page in the app
 * uses, and the section rhythm mirrors `components/material/section.tsx`
 * rather than inventing a second heading treatment.
 *
 * Both documents are long, so the shell puts their sections beside the "On
 * this page" list material pages and /about have
 * (`components/on-this-page.tsx`). The list is read off the page's own
 * `LegalSection`s, so a section cannot be added without appearing in it.
 *
 * No `loading.tsx` / `error.tsx` beside either page (docs/architecture.md
 * D4): both segments are static text — they fetch nothing and have no
 * failure mode, so those files would be scaffolding for states that cannot
 * occur.
 */

/**
 * Both documents carry the same date, because they were drafted together.
 * Change it here when either one is revised, and say what changed in the
 * page's own "Changes" section.
 */
export const LEGAL_LAST_UPDATED = '14 December 2026'

/**
 * The one contact address, shown on both documents. It is a forward to the
 * maker's own inbox, set at the domain's registrar (2026-12-14), so it
 * receives mail but is not a mailbox anyone signs in to.
 */
export const LEGAL_CONTACT_EMAIL = 'hello@perfumerscodex.com'

/**
 * Link styling for prose. The same treatment as the footer's licence links
 * (`components/site-footer.tsx`) — underline in the muted brand hue, warming
 * on hover — so a link reads the same wherever it appears.
 */
export const LEGAL_LINK_CLASSNAME =
  'text-foreground underline decoration-brand-muted underline-offset-4 transition-colors hover:decoration-brand'

/**
 * The draft notice.
 *
 * ============================ REMOVING THIS ============================
 * Delete the `<DraftNotice />` line in `LegalPage` below. That is the whole
 * change — one line, deliberately, so that taking the notice down is an act
 * rather than an oversight. Do it only once Davis has read both documents
 * end to end and is content to publish them as his own words; until then
 * every reader should see that these are drafts.
 *
 * It is rendered by the shell rather than by each page so it cannot be left
 * on one document and forgotten on the other.
 * ======================================================================
 *
 * `role="note"` rather than `alert`: this is standing context on a static
 * page, not something that appeared in response to an action. An alert would
 * interrupt a screen-reader user mid-page for text that is simply part of
 * the document.
 */
function DraftNotice() {
  return (
    <div
      role="note"
      aria-labelledby="legal-draft-notice-heading"
      className="mt-6 rounded-lg border border-brand-muted bg-brand/5 px-4 py-3"
    >
      <p
        id="legal-draft-notice-heading"
        className="text-sm font-medium text-foreground"
      >
        Draft — not yet reviewed
      </p>
      <p className="mt-1 text-sm text-muted-foreground">
        This document was written from what the code actually does, but it is a
        draft awaiting Davis Kim’s review, and it is not legal advice. Treat it
        as an honest description of the site rather than a settled agreement.
      </p>
    </div>
  )
}

/**
 * A blank the maker has to fill in, marked so it is impossible to publish by
 * accident — visible in the rendered page, not only in the source.
 *
 * Used where guessing would be worse than an obvious gap: the contact
 * address, and the governing law on `/terms`.
 */
export function LegalPlaceholder({ children }: { children: ReactNode }) {
  return (
    <mark className="rounded-sm bg-brand/15 px-1.5 py-0.5 font-medium text-foreground">
      [ {children} ]
    </mark>
  )
}

interface LegalSectionProps {
  /** The section's id, and so the anchor a link can point at. */
  id: string
  heading: string
  /**
   * What `LegalPage`'s "On this page" list calls the section, when the
   * heading is too long for it: the list is a narrow column, and on a phone
   * one row. About fifteen characters fit on a line. Navigation only: the
   * heading stays the document's own wording.
   */
  label?: string
  children: ReactNode
}

/**
 * One `h2` section of a document, with its heading tied to the region.
 *
 * The section carries `id`, so `/terms#corrections` and an "On this page"
 * link land on it. Until 2026-12-14 only the heading had an id
 * (`corrections-heading`), and links written to the bare slug went nowhere.
 */
export function LegalSection({ id, heading, children }: LegalSectionProps) {
  const headingId = `${id}-heading`
  return (
    <section id={id} aria-labelledby={headingId} className="mt-10 first:mt-0">
      <h2 id={headingId} className="border-b border-border pb-2 text-xl">
        {heading}
      </h2>
      <div className="mt-4 space-y-4">{children}</div>
    </section>
  )
}

/** A bulleted list inside a section, with the house spacing. */
export function LegalList({
  children,
  className,
}: {
  children: ReactNode
  className?: string
}) {
  return (
    <ul className={cn('list-disc space-y-2 pl-5 marker:text-brand', className)}>
      {children}
    </ul>
  )
}

/**
 * The "On this page" entries for a document: one per `LegalSection` among
 * its direct children, in order, under the section's `label` or, without
 * one, its heading. A section wrapped in another element is not seen, so
 * keep them direct children of `LegalPage`.
 */
function sectionsOf(children: ReactNode): PageSection[] {
  return Children.toArray(children).flatMap((child) =>
    isValidElement<LegalSectionProps>(child) && child.type === LegalSection
      ? [
          {
            id: child.props.id,
            label: child.props.label ?? child.props.heading,
          },
        ]
      : []
  )
}

export function LegalPage({
  title,
  lead,
  children,
}: {
  title: string
  /** One or two sentences under the title, before the sections. */
  lead: ReactNode
  /** The document's `LegalSection`s, as direct children. */
  children: ReactNode
}) {
  return (
    <div className="mx-auto w-full max-w-page px-gutter py-section md:px-gutter-lg">
      <header className="mb-14 max-w-measure">
        <h1 className="text-3xl">{title}</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Last updated {LEGAL_LAST_UPDATED}
        </p>

        <DraftNotice />

        <p className="mt-8 text-lg text-balance">{lead}</p>
      </header>

      <OnThisPage sections={sectionsOf(children)}>
        <div className="max-w-measure">{children}</div>
      </OnThisPage>
    </div>
  )
}
