import { Fragment, type ReactNode } from 'react'
import Link from 'next/link'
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
import { Button } from '@/components/ui/button'
import { compareHref } from '@/lib/compare/address'
import { ifraStanding } from '@/lib/ifra/product'
import type { MaterialDetail } from '@/lib/types'
import { cn } from '@/lib/utils'

/**
 * A material's page, from the pinned bar to the model output: everything
 * `/materials/[slug]` draws from the material alone.
 *
 * It is a component so that `/about/example` shows the same page a reader
 * meets on the site, and not a copy that drifts from it. What belongs to the
 * reader and not to the material stays with the route and comes in as a slot:
 * the save button (`save`) and the private note (`note`). The example page
 * passes neither.
 *
 * The parts the example's notes point at carry `data-part`
 * (`lib/about/example-tour.ts` lists them); the sections are found by the ids
 * they already have.
 */

/** The material's name, which the pinned bar watches. */
const NAME_ID = 'material-name'

/** "Synthetic · Woody": the hero's first line, without its links. */
function materialKind(material: MaterialDetail): string {
  const type = humanize(material.materialType)
  const families = material.families.map((family) => family.name).join(', ')
  const line = families === '' ? type : `${type} · ${families}`
  return line.charAt(0).toUpperCase() + line.slice(1)
}

export function MaterialArticle({
  material,
  nameLevel = 1,
  save,
  note,
}: {
  material: MaterialDetail
  /**
   * The heading level of the material's name. 1 on its own page; 2 where the
   * page around it already has a title.
   */
  nameLevel?: 1 | 2
  /** The reader's save button, beside Compare. */
  save?: ReactNode
  /** The reader's private note, below everything else. */
  note?: ReactNode
}) {
  const standing = ifraStanding(material.usageLimits, material.ifraAbsences)
  const Name = nameLevel === 1 ? 'h1' : 'h2'

  return (
    <article>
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
          HERO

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
                <div data-part="name">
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

                  <Name
                    id={NAME_ID}
                    className={cn(
                      'mt-2 font-display break-words',
                      titleSizeClass(material.canonicalName)
                    )}
                  >
                    {material.canonicalName}
                  </Name>
                </div>

                <div>
                  <div data-part="identifiers">
                    {material.casNumber ? (
                      <p className="font-mono text-sm">
                        CAS {material.casNumber}
                        <Cite
                          sources={material.sources}
                          sourceId={material.identitySourceId}
                        />
                      </p>
                    ) : null}

                    {/* Formula and weight sit with the CAS number because
                        they are what a reader checks at a glance; the rest of
                        the identity block folds away below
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
                  </div>

                  {/* What someone at the bench came for, before the molecule
                      and the bands push it down the page: the IFRA limit for
                      their product, the use level and the hazard codes. */}
                  <div data-part="facts">
                    <BenchFacts material={material} />
                  </div>

                  {/* The save button is the reader's, so the route passes it
                      in, behind its own Suspense boundary: the material
                      renders as soon as the database answers, and the button
                      arrives in a box its skeleton already reserved. */}
                  <div className="mt-5 flex flex-wrap items-start gap-2">
                    {save}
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
                <div
                  data-part="figure"
                  className="flex w-full max-w-xl min-w-0 flex-col justify-center gap-8 md:justify-self-end"
                >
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

        <div data-part="bands">
          <ScentBands
            citedOdors={material.citedOdors}
            sources={material.sources}
            familySlug={material.families[0]?.slug}
          />
        </div>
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

        {/* The reader's own private note, below the sections and outside
          every panel, so nothing about the layout can put a personal scribble
          next to a cited fact (AGENTS.md). Last on purpose: signed out, the
          region renders nothing, and there is no content below it for that
          collapse to shift. */}
        {note}
      </div>
    </article>
  )
}
