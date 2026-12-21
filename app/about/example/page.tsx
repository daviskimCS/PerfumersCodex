import type { Metadata } from 'next'
import Link from 'next/link'
import { Suspense } from 'react'

import { AboutHeader } from '@/components/about/about-shell'
import { PageTour } from '@/components/about/page-tour'
import { EXAMPLE_SLUG } from '@/components/about/structure-example'
import { EmptyState } from '@/components/empty-state'
import { citationNumber, sourceAnchorId } from '@/components/material/citations'
import { datePart, sourceTypeLabel } from '@/components/material/format'
import { MaterialArticle } from '@/components/material/material-article'
import { MaterialSkeleton } from '@/components/material/material-skeleton'
import { Button } from '@/components/ui/button'
import { getMaterialBySlug } from '@/lib/db/materials'
import type { Citation } from '@/lib/types'

/**
 * One material's page with a note on each part of it, for a reader new to
 * the site (maker's decision 2026-12-21). One of the About pages
 * (`components/about/about-shell.tsx`): `/about/reading` says the same in
 * text, and each note links to its passage there.
 *
 * The page shown is the real one. It is read through `getMaterialBySlug`,
 * the reviewed, fingerprint-checked read a material page makes, and drawn by
 * the component that page is drawn by (`MaterialArticle`), so it shows
 * nothing a reader could not already see at `/materials/iso-e-super` and
 * cannot drift from it. What belongs to a reader, the save button and the
 * private note, is left out. If the material is not published (the review
 * gate hides a page whenever its data changes), the page says the example is
 * hidden and points to the text.
 *
 * The notes, the numbers and the arrow keys are `PageTour`
 * (`components/about/page-tour.tsx`); what each note says is
 * `lib/about/example-tour.ts`. A note describes the page. It never describes
 * a smell and never states a fact about the material.
 *
 * The read streams behind the page's own skeleton, so the title never waits
 * for the database; `loading.tsx` and `error.tsx` cover the rest
 * (docs/architecture.md D4).
 */

// Without this Next prerenders the page and the read runs at build time, so
// `next build` would need a live database (CI has none).
export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'A material page, explained',
  description:
    'One Perfumers Codex material page with a note on each part of it: the name line, the IFRA limit, the colored bands, each section and the citations.',
}

export default function AboutExamplePage() {
  return (
    <>
      <div className="mx-auto w-full max-w-page px-gutter pt-section pb-10 md:px-gutter-lg">
        <AboutHeader
          path="/about/example"
          title="A material page, explained"
          lead="One material’s page, with a note on each part as you reach it."
        />
      </div>

      <Suspense fallback={<MaterialSkeleton reader={false} />}>
        <Example />
      </Suspense>
    </>
  )
}

async function Example() {
  const material = await getMaterialBySlug(EXAMPLE_SLUG)

  if (material === null) {
    return (
      <div className="mx-auto w-full max-w-page px-gutter pb-section md:px-gutter-lg">
        <EmptyState
          title="The example is hidden for now"
          description="Its page is being reviewed again and shows nothing until that is done. Reading a page explains the same parts in words."
          action={
            <Button asChild variant="outline" size="lg">
              <Link href="/about/reading">Reading a page</Link>
            </Button>
          }
        />
      </div>
    )
  }

  // The first citation on the page is the one beside the CAS number.
  const number = material.casNumber
    ? citationNumber(material.sources, material.identitySourceId)
    : null

  return (
    <PageTour
      citation={
        number === null ? undefined : (
          <CitedSource source={material.sources[number - 1]} number={number} />
        )
      }
    >
      {/* The name is a second-level heading here: the page already has its
          title. */}
      <MaterialArticle material={material} nameLevel={2} />
    </PageTour>
  )
}

/**
 * A source as the Sources list prints it (`SourceEntry`), for the note that
 * explains citations. Its title links to the entry itself, where the small
 * number leads.
 */
function CitedSource({ source, number }: { source: Citation; number: number }) {
  return (
    <>
      <p className="font-mono text-xs tracking-widest text-muted-foreground uppercase">
        Source {number} of this page
      </p>
      <p className="mt-1 break-words">
        <a
          href={`#${sourceAnchorId(number)}`}
          className="text-brand underline underline-offset-4 hover:no-underline"
        >
          {source.title}
        </a>
      </p>
      <p className="mt-1 text-muted-foreground">
        {source.author ? `${source.author} · ` : null}
        {sourceTypeLabel(source.type)}
        {` · accessed ${datePart(source.accessedAt)}`}
      </p>
    </>
  )
}
