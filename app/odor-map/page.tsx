import type { Metadata } from 'next'
import { Fragment } from 'react'
import Link from 'next/link'
import { Waypoints } from 'lucide-react'

import { EmptyState } from '@/components/empty-state'
import { About, Fold, FoldList } from '@/components/fold'
import { MapSwitch } from '@/components/maps/map-switch'
import { OdorMapView } from '@/components/odor-map'
import { listOdorMapMaterials } from '@/lib/db/odor-map'
import {
  buildOdorMap,
  MIN_MAP_POINTS,
  type OdorMap,
  type OdorMapPoint,
} from '@/lib/odor-map/map'

/**
 * The odor map: every published material that has a quoted odor line, placed
 * by the words its sources use.
 *
 * The rows are read per request like every editorial page, so a material the
 * review gate hides leaves the map at once. `?highlight=<slug>` marks one
 * material, which is how a material page links here. The map is never
 * embedded on a material page (lib/db/odor-map.ts).
 */

// Without this Next prerenders the page and queries the database at build
// time, which CI has none of — the same reason as /materials.
export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Odor map',
  description:
    'An interactive map of perfumery materials, placed by the words published sources use for how they smell. Materials described alike sit together.',
}

type RawSearchParams = Record<string, string | string[] | undefined>

const LINK_CLASSNAME =
  'text-brand underline underline-offset-4 hover:no-underline'

export default async function OdorMapPage({
  searchParams,
}: {
  searchParams: Promise<RawSearchParams>
}) {
  const raw = (await searchParams).highlight
  const requested = (Array.isArray(raw) ? raw[0] : raw)?.trim() || null
  const materials = await listOdorMapMaterials()
  const map = buildOdorMap(materials)
  const isDrawn = map.points.length >= MIN_MAP_POINTS
  const notPlotted = materials.length - map.points.length

  // As on the volatility map: a slug that is not plotted gets a note that
  // names nothing, so the page never confirms what an unpublished slug is.
  const highlighted = isDrawn
    ? map.points.find(({ slug }) => slug === requested)
    : undefined

  return (
    <div className="mx-auto w-full max-w-page px-gutter py-section md:px-gutter-lg">
      <MapSwitch current="odor" highlight={highlighted?.slug ?? null} />
      <h1 className="mt-6 text-3xl">Odor map</h1>
      {/* Nearness is the one line that says what the map means, so it stays
          in view. How the map is made and worked is folded. */}
      <p className="mt-3 max-w-measure text-muted-foreground">
        Every published material, placed by the words its sources use for how it
        smells. Nearness is the only thing the map means.
      </p>
      <About label="How to read it" className="mt-2">
        <p>
          The more words two materials share, the closer they tend to sit. The
          words are the sources&rsquo; own, quoted and cited on each
          material&rsquo;s page; only the placing is computed here. The map has
          no axes, and up, down, left and right mean nothing. Squeezing many
          words into two dimensions always misplaces something, and two
          different words count as different even when they describe much the
          same smell, so read the words before trusting a neighbour.
        </p>
        {isDrawn ? (
          <p>
            {map.groups.length === 0
              ? 'No two materials share enough words to form a group yet. '
              : 'An outline holds materials that share words, named by the word that most sets them apart. '}
            Drag to move once zoomed in; pinch, or hold Ctrl or ⌘ and scroll, to
            zoom. Select a dot to open its page.
          </p>
        ) : null}
      </About>

      {requested === null || !isDrawn ? null : (
        <p
          role="status"
          className="mt-6 max-w-measure border-l-2 border-border-strong pl-3 text-sm text-muted-foreground"
        >
          {highlighted === undefined ? (
            <>
              That material isn&rsquo;t on the map. Only published materials
              with at least one quoted source are placed.
            </>
          ) : (
            <>
              Marked on the map:{' '}
              <Link
                href={`/materials/${highlighted.slug}`}
                className={LINK_CLASSNAME}
              >
                {highlighted.canonicalName}
              </Link>
            </>
          )}
        </p>
      )}

      {!isDrawn ? (
        <EmptyState
          className="mt-10"
          icon={Waypoints}
          title="Not enough to map yet"
          description={`A map of neighbours needs at least ${MIN_MAP_POINTS} published materials with a quoted odor line. Every entry is reviewed by hand first.`}
        />
      ) : (
        <>
          <figure className="mt-10">
            <OdorMapView map={map} highlight={highlighted?.slug ?? null} />
            <figcaption className="mt-4 max-w-measure text-sm text-muted-foreground">
              {map.points.length} materials.
              {notPlotted > 0 ? (
                <>
                  {' '}
                  {notPlotted} published{' '}
                  {notPlotted === 1 ? 'material has' : 'materials have'} no
                  quoted source yet and {notPlotted === 1 ? 'is' : 'are'} not
                  shown.
                </>
              ) : null}
            </figcaption>
          </figure>

          <FoldList className="mt-12">
            {/* Open for a reader sent here about one material: its row is
                marked, and its neighbours' words are what they came for. */}
            <Fold
              title="Every material and its words"
              headingLevel={2}
              count={map.points.length}
              open={highlighted !== undefined}
            >
              <WordTable map={map} highlight={highlighted?.slug ?? null} />
            </Fold>

            <Fold title="How it is computed" headingLevel={2}>
              <div className="max-w-measure space-y-3 text-sm text-muted-foreground">
                <p>
                  Each material becomes a list of its sources&rsquo; words, with
                  forms of one word, such as musk and musky, counted once. A
                  word weighs more when more of a material&rsquo;s sources use
                  it, and less when many materials share it. Two materials are
                  as close as the angle between their lists (cosine distance).
                </p>
                <p>
                  UMAP lays those distances out flat, keeping each
                  material&rsquo;s nearest neighbours near. Groups come from the
                  distances themselves, not from the drawing, by average-linkage
                  clustering. The map is drawn again whenever a material is
                  published or its quotes change, so positions move over time.
                </p>
              </div>
            </Fold>
          </FoldList>
        </>
      )}
    </div>
  )
}

/**
 * The map as text: the same groups, links and words, in reading order. Its
 * heading is the fold it sits in.
 */
function WordTable({
  map,
  highlight,
}: {
  map: OdorMap
  highlight: string | null
}) {
  const byName = (a: OdorMapPoint, b: OdorMapPoint) =>
    a.canonicalName.localeCompare(b.canonicalName, 'en')
  const sections = [
    ...map.groups.map(({ label, labelCount, members }) => ({
      title: label,
      note: `${labelCount} of ${members.length} share this word`,
      points: members.map((index) => map.points[index]!).sort(byName),
    })),
    {
      title: 'In no group',
      note: 'not enough words shared with any other',
      points: map.points.filter(({ group }) => group === null).sort(byName),
    },
  ].filter(({ points }) => points.length > 0)

  return (
    <table className="w-full border-collapse text-left">
      <caption className="sr-only">
        Each material on the map with the words its sources use, by group
      </caption>
      <thead className="max-sm:sr-only">
        <tr className="border-b border-border text-xs text-muted-foreground">
          <th scope="col" className="py-2 pr-4 pl-2 font-medium">
            Material
          </th>
          <th scope="col" className="py-2 font-medium">
            Words its sources use
          </th>
        </tr>
      </thead>
      <tbody>
        {sections.map(({ title, note, points }) => (
          <Fragment key={title}>
            <tr className="border-b border-border">
              <th
                scope="colgroup"
                colSpan={2}
                className="pt-8 pb-2 pl-2 font-semibold"
              >
                {title}{' '}
                <span className="text-sm font-normal text-muted-foreground">
                  {note}
                </span>
              </th>
            </tr>
            {points.map((point) => {
              const isHighlight = point.slug === highlight
              return (
                <tr
                  key={point.slug}
                  aria-current={isHighlight ? 'true' : undefined}
                  className={
                    isHighlight
                      ? 'border-b border-border/60 bg-brand-subtle align-top max-sm:block'
                      : 'border-b border-border/60 align-top max-sm:block'
                  }
                >
                  <th
                    scope="row"
                    className={
                      isHighlight
                        ? 'py-2.5 pr-4 pl-2 font-medium shadow-[inset_3px_0_0_var(--brand)] max-sm:block sm:w-64'
                        : 'py-2.5 pr-4 pl-2 font-normal max-sm:block sm:w-64'
                    }
                  >
                    <Link
                      href={`/materials/${point.slug}`}
                      className={LINK_CLASSNAME}
                    >
                      {point.canonicalName}
                    </Link>
                  </th>
                  <td className="py-2.5 text-sm text-muted-foreground max-sm:block max-sm:pt-0 max-sm:pl-2">
                    {point.terms.join(', ')}
                  </td>
                </tr>
              )
            })}
          </Fragment>
        ))}
      </tbody>
    </table>
  )
}
