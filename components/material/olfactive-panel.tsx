import { SprayCan } from 'lucide-react'

import { EmptyState } from '@/components/empty-state'
import { Badge } from '@/components/ui/badge'
import type { Citation, CitedOdor, OlfactiveDescription } from '@/lib/types'

import { Cite } from './cite'
import { CitedOdorsPanel } from './cited-odors'
import { humanize } from './format'
import { Field, FieldList, PanelSection } from './section'

/**
 * The Olfactive section: the maker's description, then what sources say,
 * quoted. Two visibly separate blocks (AGENTS.md).
 *
 * Until the maker has written a description, the section leads with what
 * sources say, and the unwritten description is one short line after it:
 * opening on "No olfactive description yet" above a list of quotes read as
 * though the section were empty.
 */
export function OlfactiveSection({
  slug,
  olfactive,
  citedOdors,
  sources,
  familySlug,
}: {
  slug: string
  olfactive: OlfactiveDescription | null
  citedOdors: CitedOdor[]
  sources: Citation[]
  /** The material's first family, for the marked words' colours. */
  familySlug: string | undefined
}) {
  const cited = (
    <CitedOdorsPanel
      slug={slug}
      citedOdors={citedOdors}
      sources={sources}
      familySlug={familySlug}
    />
  )
  if (olfactive === null) {
    return (
      <>
        {cited}
        <section className="mt-10">
          <EmptyState
            compact
            headingLevel={2}
            title="No olfactive description yet"
            description="The maker writes these by hand, from the bench. This one hasn't been written."
          />
        </section>
      </>
    )
  }
  return (
    <>
      <OlfactivePanel olfactive={olfactive} sources={sources} />
      {cited}
    </>
  )
}

/**
 * Olfactive tab: the human-written description and its measured-by-nose
 * qualifiers.
 *
 * Model output does not appear here, or anywhere near here — `odorPredictions`
 * renders in its own separated, labelled module below the tabs (AGENTS.md hard
 * rule; the schema keeps `odor_predictions` and `material_descriptions` apart
 * so the UI has no excuse to blur them).
 *
 * A NULL `sourceId` is not a missing citation: `lib/types.ts` defines it as
 * "written from the maker's own experience". Saying so in words beats an
 * absent superscript, which reads as an oversight.
 */
export function OlfactivePanel({
  olfactive,
  sources,
}: {
  olfactive: OlfactiveDescription | null
  sources: Citation[]
}) {
  if (olfactive === null) {
    return (
      <PanelSection title="Olfactive description" icon={SprayCan}>
        <EmptyState
          compact
          icon={SprayCan}
          headingLevel={3}
          title="No olfactive description yet"
          description="Descriptions are written by hand, from the bench, one material at a time. This one hasn't been written."
        />
      </PanelSection>
    )
  }

  return (
    <PanelSection title="Olfactive description" icon={SprayCan}>
      <p className="max-w-measure text-lg">
        {olfactive.description}
        <Cite sources={sources} sourceId={olfactive.sourceId} />
      </p>

      {olfactive.keyFacets.length > 0 ? (
        <ul className="mt-6 flex flex-wrap gap-2">
          {olfactive.keyFacets.map((facet) => (
            <li key={facet}>
              <Badge variant="outline">{facet}</Badge>
            </li>
          ))}
        </ul>
      ) : null}

      {olfactive.tenacity !== null || olfactive.projection !== null ? (
        <FieldList>
          <Field
            term="Tenacity"
            value={olfactive.tenacity ? humanize(olfactive.tenacity) : null}
          />
          <Field
            term="Projection"
            value={olfactive.projection ? humanize(olfactive.projection) : null}
          />
        </FieldList>
      ) : null}

      {olfactive.sourceId === null ? (
        <p className="mt-6 max-w-measure text-sm text-muted-foreground">
          Written from the maker&apos;s own bench experience rather than a cited
          source.
        </p>
      ) : null}
    </PanelSection>
  )
}
