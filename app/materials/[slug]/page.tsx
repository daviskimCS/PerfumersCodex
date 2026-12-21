import type { Metadata } from 'next'
import { cache, Fragment, Suspense } from 'react'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Columns2 } from 'lucide-react'

import { BenchFacts } from '@/components/material/bench-facts'
import { categoryLimits } from '@/components/material/category-limits'
import { Cite } from '@/components/material/cite'
import {
  ComputedPropertiesModule,
  hasComputedProperties,
} from '@/components/material/computed-properties'
import { Constituents } from '@/components/material/constituents'
import { humanize } from '@/components/material/format'
import { MaterialIdentity } from '@/components/material/identity'
import { materialFieldStyle } from '@/components/material/odor-styles'
import { OdorPredictionsModule } from '@/components/material/odor-predictions'
import { OlfactiveSection } from '@/components/material/olfactive-panel'
import { OriginPlate } from '@/components/material/origin-plate'
import { PinnedBar } from '@/components/material/pinned-bar'
import { SafetyPanel } from '@/components/material/safety-panel'
import { ScentBands } from '@/components/material/scent-bands'
import {
  SimilarMaterialsModule,
  hasSimilarMaterials,
} from '@/components/material/similar-materials'
import { SourcesPanel } from '@/components/material/sources-panel'
import { MaterialStructureFigure } from '@/components/material/structure-figure'
import { MaterialSections } from '@/components/material/sections'
import { titleSizeClass } from '@/components/material/title-size'
import { UsagePanel } from '@/components/material/usage-panel'
import { PageLocation } from '@/components/navigation/page-location'
import {
  NoteEditor,
  NoteEditorSkeleton,
  NoteEditorUnavailable,
} from '@/components/note-editor'
import { SaveButton, SaveButtonSkeleton } from '@/components/save-button'
import { Button } from '@/components/ui/button'
import { compareHref } from '@/lib/compare/address'
import { getCurrentUserId, isMaterialSaved } from '@/lib/db/bookmarks'
import { getMaterialBySlug } from '@/lib/db/materials'
import { getNote } from '@/lib/db/notes'
import { ifraStanding } from '@/lib/ifra/product'
import type { MaterialDetail } from '@/lib/types'
import { cn } from '@/lib/utils'
import { withReturnPath } from '@/lib/validation/auth'

// Without this, `next build` statically prerenders the route and the DB query
// runs at build time — so the build starts depending on a live database,
// which CI does not have. The deliberate caching pass (cacheLife/cacheTag)
// comes after seeding settles (wave-4.md, wave-specific constraint 3).
export const dynamic = 'force-dynamic'

// generateMetadata and the page body both need the material; React's cache()
// dedupes them to one DB read per request.
const getMaterial = cache(getMaterialBySlug)

/** The <h1>, which the pinned bar watches. */
const NAME_ID = 'material-name'

interface MaterialRouteProps {
  params: Promise<{ slug: string }>
}

/**
 * Names only what this material's page actually carries: a fixed list would
 * promise IFRA limits, hazards and guidance to search results for materials
 * that have none.
 */
function metaDescription(material: MaterialDetail): string {
  const parts = ['identifiers']
  if (material.origin.length > 0) parts.push('botanical origin')
  if (material.usageLimits.length > 0) parts.push('IFRA limits')
  else if (material.ifraAbsences.length > 0) parts.push('IFRA status')
  if (material.hazards.length > 0) parts.push('GHS hazards')
  if (material.olfactive !== null) parts.push('an olfactive description')
  if (material.citedOdors.length > 0) {
    parts.push('what sources say it smells like')
  }
  if (material.usageGuidance !== null) parts.push('usage guidance')
  const list =
    parts.length === 1
      ? parts[0]
      : `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`
  return `${material.canonicalName} in the Perfumers Codex: cited ${list}.`
}

export async function generateMetadata({
  params,
}: MaterialRouteProps): Promise<Metadata> {
  const { slug } = await params
  const material = await getMaterial(slug)
  // The page owns the 404; this names the tab (see app/families/[slug]),
  // as its not-found.tsx does. Never by the slug: an unpublished material
  // must not be named.
  if (!material) return { title: 'Material not found' }

  const description = metaDescription(material)

  return {
    // Exercises the root layout's title.template ("%s · Perfumers Codex").
    title: material.canonicalName,
    description,
    alternates: { canonical: `/materials/${material.slug}` },
    openGraph: {
      type: 'article',
      title: material.canonicalName,
      description,
      url: `/materials/${material.slug}`,
    },
    twitter: {
      // Inherited from the layout would be enough, but `twitter` here
      // replaces the layout's object wholesale, so the card type is restated
      // (see app/layout.tsx on why not `summary`).
      card: 'summary_large_image',
      title: material.canonicalName,
      description,
    },
  }
}

/** "Synthetic · Woody": the hero's first line, without its links. */
function materialKind(material: MaterialDetail): string {
  const type = humanize(material.materialType)
  const families = material.families.map((family) => family.name).join(', ')
  const line = families === '' ? type : `${type} · ${families}`
  return line.charAt(0).toUpperCase() + line.slice(1)
}

export default async function MaterialPage({ params }: MaterialRouteProps) {
  const { slug } = await params
  const material = await getMaterial(slug)
  // A wrong slug is a 404, not an error state (docs/architecture.md D4).
  if (!material) notFound()

  const standing = ifraStanding(material.usageLimits, material.ifraAbsences)

  return (
    <article>
      <PageLocation name={material.canonicalName} />

      {/* First in the article, so it can stay pinned to the article's end. */}
      <PinnedBar
        nameId={NAME_ID}
        name={material.canonicalName}
        kind={materialKind(material)}
        limits={
          standing.kind === 'standard'
            ? categoryLimits(standing.limits, material.sources)
            : null
        }
        style={materialFieldStyle(material.families[0]?.slug)}
      />

      {/* ────────────────────────────────────────────────────────────────
          HERO — deliberately inline rather than a component. Wave 5 mounts
          the save button here, and factoring this out would turn that into
          an edit outside its file list (wave-4.md, W4-C).

          The name and the molecule on a field of the family's colour, edge to
          edge, with the words sources use as bands along its foot
          (MATERIAL COLOURS in globals.css; lib/odor-colors.ts). A material
          in several families takes the first one's colour.
          ──────────────────────────────────────────────────────────────── */}
      <header>
        <div
          className="swatch material-field"
          style={materialFieldStyle(material.families[0]?.slug)}
        >
          <div className="mx-auto w-full max-w-page px-gutter pt-8 pb-8 md:px-gutter-lg md:pt-10 md:pb-10">
            <div
              className={cn(
                'grid gap-8 md:gap-12',
                (material.smiles !== null || material.origin.length > 0) &&
                  'md:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]'
              )}
            >
              <div className="flex min-w-0 flex-col justify-between gap-8">
                <div>
                  <p className="text-sm md:text-base">
                    <span className="inline-block first-letter:uppercase">
                      {humanize(material.materialType)}
                    </span>
                    {material.families.map((family, index) => (
                      <Fragment key={family.slug}>
                        {index === 0 ? ' · ' : ', '}
                        <Link
                          href={`/families/${family.slug}`}
                          className="underline-offset-4 hover:underline"
                        >
                          {family.name}
                        </Link>
                      </Fragment>
                    ))}
                  </p>

                  <h1
                    id={NAME_ID}
                    className={cn(
                      'mt-2 font-display break-words',
                      titleSizeClass(material.canonicalName)
                    )}
                  >
                    {material.canonicalName}
                  </h1>
                </div>

                <div>
                  {material.casNumber ? (
                    <p className="font-mono text-sm">
                      CAS {material.casNumber}
                      <Cite
                        sources={material.sources}
                        sourceId={material.identitySourceId}
                      />
                    </p>
                  ) : null}

                  {/* Formula and weight sit with the CAS number because they
                      are what a reader checks at a glance; the rest of the
                      identity block folds away below
                      (components/material/identity.tsx). */}
                  {material.molecularFormula !== null ||
                  material.molecularWeight !== null ? (
                    <p className="mt-1 font-mono text-sm">
                      {[
                        material.molecularFormula,
                        material.molecularWeight === null
                          ? null
                          : `${material.molecularWeight} g/mol`,
                      ]
                        .filter((part) => part !== null)
                        .join(' · ')}
                    </p>
                  ) : null}

                  {/* What someone at the bench came for, before the molecule
                      and the bands push it down the page: the IFRA limit for
                      their product, the use level and the hazard codes. */}
                  <BenchFacts material={material} />

                  {/* W5-B mounts here — the reason this hero stayed inline.
                      Its own Suspense boundary keeps the session round-trip
                      off the critical path: the material renders as soon as
                      the database answers, and the button arrives in a box
                      the skeleton already reserved. */}
                  <div className="mt-5 flex flex-wrap items-start gap-2">
                    <Suspense fallback={<SaveButtonSkeleton />}>
                      <SaveControl
                        materialId={material.id}
                        slug={material.slug}
                      />
                    </Suspense>
                    <Button asChild variant="outline" size="lg">
                      <Link href={compareHref([material.slug])}>
                        <Columns2 aria-hidden="true" />
                        Compare
                      </Link>
                    </Button>
                  </div>
                </div>
              </div>

              {/* Drawn at seed time and inlined here, with the chemical
                  classes under it as highlight toggles and a "View in 3D"
                  button when the seed stored a conformer; nothing renders at
                  all when the material has no SMILES. */}
              <MaterialStructureFigure material={material} />

              {/* A mixture has no structure, so its origin takes the column,
                  then the molecules IFRA restricts in it. Only one of the two
                  ever renders: validation refuses an origin beside a SMILES. */}
              {material.origin.length > 0 ? (
                <div className="flex w-full max-w-xl min-w-0 flex-col justify-center gap-8 md:justify-self-end">
                  <OriginPlate
                    origin={material.origin}
                    sources={material.sources}
                    alone={material.constituents.length === 0}
                  />
                  <Constituents
                    constituents={material.constituents}
                    sources={material.sources}
                  />
                </div>
              ) : null}
            </div>
          </div>
        </div>

        <ScentBands
          citedOdors={material.citedOdors}
          sources={material.sources}
          familySlug={material.families[0]?.slug}
        />
      </header>

      <div className="mx-auto w-full max-w-page px-gutter pb-section md:px-gutter-lg">
        <MaterialIdentity material={material} />

        <div className="mt-14">
          <MaterialSections
            after={[
              ...(hasComputedProperties(material)
                ? [{ id: 'computed', label: 'Computed' }]
                : []),
              ...(hasSimilarMaterials(material)
                ? [{ id: 'similar', label: 'Similar' }]
                : []),
            ]}
            sections={{
              // The maker's description and what sources say, quoted: one
              // section, two visibly separate blocks (AGENTS.md).
              olfactive: (
                <OlfactiveSection
                  slug={material.slug}
                  olfactive={material.olfactive}
                  citedOdors={material.citedOdors}
                  sources={material.sources}
                  familySlug={material.families[0]?.slug}
                />
              ),
              safety: (
                <SafetyPanel
                  usageLimits={material.usageLimits}
                  ifraAbsences={material.ifraAbsences}
                  hazards={material.hazards}
                  sources={material.sources}
                />
              ),
              usage: (
                <UsagePanel
                  usageGuidance={material.usageGuidance}
                  landmarkUses={material.landmarkUses}
                  sources={material.sources}
                />
              ),
              sources: (
                <SourcesPanel
                  sources={material.sources}
                  materialName={material.canonicalName}
                />
              ),
            }}
          >
            {/* Structure-derived context. After the sections, not among them: none
            of it is a cited fact, and none of it is editorial. */}
            <ComputedPropertiesModule
              computed={material.computed}
              smiles={material.smiles}
              mapHref={
                material.molecularWeight !== null &&
                material.computed?.logp != null
                  ? `/volatility?highlight=${encodeURIComponent(material.slug)}`
                  : null
              }
            />
            <SimilarMaterialsModule
              similar={material.similar}
              smiles={material.smiles}
            />
          </MaterialSections>
        </div>

        {/* Model output — its own separated, labelled block, never intermixed
          with the human-written description (AGENTS.md). */}
        <OdorPredictionsModule predictions={material.odorPredictions} />

        {/* W6-A mounts here: the reader's own private note, below the sections
          and outside every panel, so nothing about the layout can put a personal
          scribble next to a cited fact (AGENTS.md). Its own Suspense boundary
          keeps the session and note round trips off the critical path — the
          material renders as soon as the database answers. Mounted *last* on
          purpose: signed out, the whole region renders nothing, and there is
          no content below it for that collapse to shift. */}
        <Suspense fallback={<NoteEditorSkeleton />}>
          <NoteRegion materialId={material.id} />
        </Suspense>
      </div>
    </article>
  )
}

/**
 * Server-side data wiring for the save button (W5-B).
 *
 * Both facts the button renders from are settled here, on the server: whether
 * there is a session (`getUser()`, validated against the auth server, never
 * `getSession()`) and whether this material is already on that user's shelf
 * (read through the Supabase client, so RLS decides what is visible). The
 * client component is handed the answers; it never asks Supabase anything.
 */
async function SaveControl({
  materialId,
  slug,
}: {
  materialId: string
  slug: string
}) {
  let signedIn = false
  let saved = false

  try {
    signedIn = (await getCurrentUserId()) !== null
    if (signedIn) saved = await isMaterialSaved(materialId)
  } catch (error) {
    // A public reference page must survive an auth-service or bookmark hiccup.
    // This degrades one control — to the signed-out link, or to an unsaved
    // button whose save is an idempotent upsert either way — and logs the real
    // failure, rather than throwing the whole cited material page to
    // error.tsx over a feature nobody came here for.
    console.error('[bookmarks] save state unavailable:', error)
  }

  return (
    <SaveButton
      materialId={materialId}
      signInHref={withReturnPath('/login', `/materials/${slug}`)}
      signedIn={signedIn}
      initialSaved={saved}
    />
  )
}

/**
 * Server-side data wiring for the private note (W6-A).
 *
 * Both facts the editor renders from are settled here, on the server: whether
 * there is a session (`getUser()`, validated against the auth server, never
 * `getSession()`) and the note's current text (read through the Supabase
 * client, so RLS decides what is visible — `lib/db/notes.ts` never touches
 * Drizzle, which would bypass RLS). The client component is handed the answers;
 * it never asks Supabase anything.
 *
 * The two failure modes are deliberately not the same failure:
 *
 * - the *session* read failed, so the reader cannot be identified at all → the
 *   region renders nothing, exactly as it would for a signed-out visitor. A
 *   public reference page must survive an auth-service hiccup, and claiming a
 *   note problem to someone who may not even have an account would be noise.
 * - the *note* read failed for a reader we know is signed in → say so. An empty
 *   textarea here would read as "you have no note" and invite them to type over
 *   one that still exists (D4: never catch-and-render-blank).
 */
async function NoteRegion({ materialId }: { materialId: string }) {
  let signedIn = false
  let body: string | null = null
  let unavailable = false

  try {
    signedIn = (await getCurrentUserId()) !== null
    if (signedIn) body = await getNote(materialId)
  } catch (error) {
    console.error('[notes] private note unavailable:', error)
    // True only when the session resolved and the note read is what threw.
    unavailable = signedIn
  }

  if (unavailable) return <NoteEditorUnavailable />

  return (
    <NoteEditor
      materialId={materialId}
      signedIn={signedIn}
      initialBody={body ?? ''}
    />
  )
}
