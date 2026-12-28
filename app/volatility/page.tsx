import type { Metadata } from 'next'
import Link from 'next/link'
import { ScatterChart } from 'lucide-react'

import { EmptyState } from '@/components/empty-state'
import { About } from '@/components/fold'
import { MapSwitch } from '@/components/maps/map-switch'
import { VolatilityChart } from '@/components/volatility-chart'
import { getVolatilityMap } from '@/lib/db/volatility'
import { formatLogP } from '@/components/material/format'
import { fieldStyle } from '@/components/material/odor-styles'
import { cn } from '@/lib/utils'
import {
  familiesOnMap,
  firstFamily,
  pickedFamily,
  volatilityHref,
} from '@/lib/volatility/families'

/**
 * The volatility map: every published material with a structure, placed by
 * molecular weight and computed logP.
 *
 * Read per request like every editorial page: no cache, so a re-seed that
 * hides a material takes it off the map at once (AGENTS.md, review gate).
 * `?highlight=<slug>` marks one material, which is how a material page links
 * here. Every dot is in its first family's colour, and `?family=<slug>`
 * brings one family forward (`lib/volatility/families.ts`). The chart is
 * never embedded on a material page: that page's fingerprint covers its own
 * data only (lib/db/volatility.ts).
 */

// Without this Next prerenders the page and queries the database at build
// time, which CI has none of — the same reason as /materials.
export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Volatility map',
  description:
    'Every published material with a known structure, plotted by molecular weight against computed logP: a rough guide to which lift first and which linger.',
}

type RawSearchParams = Record<string, string | string[] | undefined>

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value
}

const LINK_CLASSNAME =
  'text-brand underline underline-offset-4 hover:no-underline'

const PICKER_CLASSNAME = cn(
  'inline-flex h-9 items-center gap-2 rounded-lg border border-border bg-background px-3 text-sm transition-colors outline-none',
  'hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring aria-[current=true]:border-brand aria-[current=true]:bg-brand-subtle'
)

export default async function VolatilityPage({
  searchParams,
}: {
  searchParams: Promise<RawSearchParams>
}) {
  const params = await searchParams
  const requested = first(params.highlight)?.trim() || null
  const { points, publishedCount } = await getVolatilityMap()
  const families = familiesOnMap(points)
  const family = pickedFamily(first(params.family), families) ?? null

  // Only a slug that is actually plotted is honoured. Anything else (a
  // natural, an unpublished or mistyped slug) gets a note that names
  // nothing, so the page never confirms what an unpublished slug is.
  const highlighted =
    requested === null
      ? undefined
      : points.find((point) => point.slug === requested)
  const notPlotted = publishedCount - points.length
  const rdkitVersions = [...new Set(points.map((point) => point.rdkitVersion))]

  return (
    <div className="mx-auto w-full max-w-page px-gutter py-section md:px-gutter-lg">
      <MapSwitch current="volatility" highlight={highlighted?.slug ?? null} />
      {highlighted === undefined ? null : (
        <p className="mt-6 text-sm text-muted-foreground">
          Marked on the map:{' '}
          <Link
            href={`/materials/${highlighted.slug}`}
            className={LINK_CLASSNAME}
          >
            {highlighted.canonicalName}
          </Link>
        </p>
      )}
      <h1
        className={cn('text-3xl', highlighted === undefined ? 'mt-6' : 'mt-4')}
      >
        Volatility map
      </h1>
      {/* "A proxy, not a measurement" limits what the figure claims, so it
          stays in view (AGENTS.md, Folded context). How to read the axes and
          where the numbers come from are folded. */}
      <p className="mt-3 max-w-measure text-muted-foreground">
        Published materials by molecular weight and computed logP: a rough guide
        to which lift first and which linger. A proxy, not a measurement.
      </p>
      <About label="How to read it" className="mt-2">
        <p>
          Lighter molecules tend to evaporate sooner, so the left of the map
          leans toward top notes and the right toward base notes. Height is
          logP, how strongly a molecule prefers oil to water: each step of 1 up
          is ten times more oil-loving.{' '}
          <Link href="/about/reading#logp" className={LINK_CLASSNAME}>
            What logP means
          </Link>
        </p>
        <p>
          Drag to move once zoomed in; pinch, or hold Ctrl or ⌘ and scroll, to
          zoom.
        </p>
        <p>
          Vapour pressure, odour threshold and the rest of the formula decide
          how long a material actually lasts on a blotter or on skin, and polar
          molecules that hydrogen-bond can linger far longer than their weight
          suggests.
        </p>
        <p>
          Molecular weight comes from each material&rsquo;s cited identity
          record; logP is calculated from the structure
          {rdkitVersions.length === 0 ? null : (
            <> with RDKit {rdkitVersions.join(', ')}</>
          )}
          , so it is context rather than a cited fact.
        </p>
      </About>

      {requested !== null && highlighted === undefined ? (
        <p
          role="status"
          className="mt-6 max-w-measure border-l-2 border-border-strong pl-3 text-sm text-muted-foreground"
        >
          That material isn&rsquo;t on the map. Only published materials with a
          single structure and a computed logP are plotted; naturals are
          mixtures and have neither.
        </p>
      ) : null}

      {points.length === 0 ? (
        <EmptyState
          className="mt-10"
          icon={ScatterChart}
          title="Nothing to plot yet"
          description="The map shows published materials with a known structure, and none has been published yet. Every entry is reviewed by hand first."
        />
      ) : (
        <>
          {families.length === 0 ? null : (
            <nav aria-label="Bring one family forward" className="mt-10">
              <p className="mb-2 text-sm text-muted-foreground">
                Each material is in the colour of its first family. Select one
                to bring it forward.
              </p>
              <ul className="flex flex-wrap gap-2">
                <li>
                  <Link
                    href={volatilityHref({ highlight: highlighted?.slug })}
                    aria-current={family === null ? 'true' : undefined}
                    scroll={false}
                    className={PICKER_CLASSNAME}
                  >
                    All
                  </Link>
                </li>
                {families.map((option) => (
                  <li key={option.slug}>
                    <Link
                      href={volatilityHref({
                        family: option.slug,
                        highlight: highlighted?.slug,
                      })}
                      aria-current={
                        option.slug === family?.slug ? 'true' : undefined
                      }
                      scroll={false}
                      className={PICKER_CLASSNAME}
                    >
                      <span
                        aria-hidden="true"
                        className="family-dot inline-block size-2.5 rounded-full ring-1 ring-foreground"
                        style={fieldStyle(option.slug)}
                      />
                      {option.name}
                      <span className="font-mono text-xs text-muted-foreground">
                        {option.count}
                        <span className="sr-only"> materials</span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          )}

          <figure className={families.length === 0 ? 'mt-10' : 'mt-6'}>
            <VolatilityChart
              points={points}
              highlight={highlighted?.slug ?? null}
              family={family}
            />
            <figcaption className="mt-4 max-w-measure text-sm text-muted-foreground">
              {points.length} {points.length === 1 ? 'material' : 'materials'}{' '}
              plotted. Select a point to open its page, or use the table below,
              which lists them all.
              {notPlotted > 0 ? (
                <>
                  {' '}
                  {notPlotted} published{' '}
                  {notPlotted === 1 ? 'material is' : 'materials are'} not
                  shown: a natural has no single structure, so it has no logP.
                </>
              ) : null}
            </figcaption>
          </figure>

          <section aria-labelledby="volatility-table-heading" className="mt-12">
            <h2 id="volatility-table-heading" className="text-xl">
              Every plotted material
            </h2>
            <table className="mt-4 w-full max-w-2xl border-collapse text-left">
              <caption className="sr-only">
                First family, molecular weight and computed logP for each
                plotted material, lightest first
              </caption>
              <thead>
                <tr className="border-b border-border text-xs text-muted-foreground">
                  <th scope="col" className="py-2 pr-4 font-medium">
                    Material
                  </th>
                  <th scope="col" className="py-2 pr-4 text-right font-medium">
                    Mol. weight (g/mol)
                  </th>
                  <th scope="col" className="py-2 text-right font-medium">
                    logP
                  </th>
                </tr>
              </thead>
              <tbody>
                {points.map((point) => {
                  const isHighlight = point.slug === highlighted?.slug
                  const first = firstFamily(point)
                  return (
                    <tr
                      key={point.slug}
                      aria-current={isHighlight ? 'true' : undefined}
                      className={
                        isHighlight
                          ? 'border-b border-border/60 bg-brand-subtle'
                          : 'border-b border-border/60'
                      }
                    >
                      <th
                        scope="row"
                        className={
                          isHighlight
                            ? 'py-2.5 pr-4 pl-2 font-medium shadow-[inset_3px_0_0_var(--brand)]'
                            : 'py-2.5 pr-4 pl-2 font-normal'
                        }
                      >
                        <Link
                          href={`/materials/${point.slug}`}
                          className={LINK_CLASSNAME}
                        >
                          {point.canonicalName}
                        </Link>
                        {first === undefined ? null : (
                          <span className="ml-2 inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                            <span
                              aria-hidden="true"
                              className="family-dot inline-block size-2 rounded-full ring-1 ring-foreground"
                              style={fieldStyle(first.slug)}
                            />
                            {first.name}
                          </span>
                        )}
                      </th>
                      <td className="py-2.5 pr-4 text-right font-mono text-sm tabular-nums">
                        {point.molecularWeight}
                      </td>
                      <td className="py-2.5 text-right font-mono text-sm tabular-nums">
                        {formatLogP(point.logp)}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </section>
        </>
      )}
    </div>
  )
}
