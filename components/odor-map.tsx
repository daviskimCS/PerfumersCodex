'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'

import {
  HiddenNames,
  MapFrame,
  type PanArea,
} from '@/components/maps/map-frame'
import { termStyle } from '@/components/material/odor-styles'
import type { OdorMap, OdorMapPoint } from '@/lib/odor-map/map'
import { hitRadii, placeLabels } from '@/lib/maps/labels'
import {
  bounds,
  viewOf,
  WHOLE,
  type Box,
  type Size,
  type View,
} from '@/lib/maps/view'
import { convexHull } from '@/lib/odor-map/outline'
import { cn } from '@/lib/utils'

/**
 * The odor map: one dot per material, an outline around each group, pan and
 * zoom. The layout arrives computed (`lib/odor-map/map.ts`); this draws it,
 * so without scripting the whole map still shows and its dots still link.
 *
 * Two sizes are rendered and CSS shows one, as on the volatility map, so
 * text is never scaled down to fit a phone. Zooming moves the dots apart but
 * leaves dots and text their size, which is what makes room for more names.
 *
 * Colour (maker's decision 2026-12-20): a group's area takes the colour its
 * word has on every material page, and the hovered material's words show in
 * their band colours. Never a claim: a group is told apart by its outline
 * and its printed word, and every coloured word in the card is printed.
 *
 * Pan, zoom, keys and buttons are the frame's (`components/maps/map-frame.tsx`).
 */

interface Layout extends Size {
  margin: number
  labelFont: number
  groupFont: number
  /** How far a group's outline stands off its dots. */
  outset: number
}

const WIDE: Layout = {
  width: 900,
  height: 640,
  margin: 64,
  labelFont: 12,
  groupFont: 15,
  outset: 18,
}

const NARROW: Layout = {
  width: 340,
  height: 440,
  margin: 34,
  labelFont: 11,
  groupFont: 13,
  outset: 13,
}

const DOT_R = 4.5
/** Reach of a dot beyond its drawn size, where no neighbour is nearer. */
const HIT_R = 14
const HIGHLIGHT_R = 6
const HIGHLIGHT_RING_R = 10

export function OdorMapView(props: { map: OdorMap; highlight: string | null }) {
  return (
    <>
      <Frame layout={WIDE} className="hidden sm:block" {...props} />
      <Frame layout={NARROW} className="sm:hidden" {...props} />
    </>
  )
}

function Frame({
  map,
  highlight,
  layout,
  className,
}: {
  map: OdorMap
  /** The slug to emphasise, already known to be on the map, or null. */
  highlight: string | null
  layout: Layout
  className: string
}) {
  const [view, setView] = useState<View>(WHOLE)
  const [focused, setFocused] = useState<number | null>(null)
  const [hovered, setHovered] = useState<string | null>(null)
  const area = useMemo<PanArea>(
    () => ({ x: 0, y: 0, width: layout.width, height: layout.height }),
    [layout]
  )

  /** Unzoomed positions: the layout centred in the frame, to scale. */
  const placed = useMemo(() => {
    const inner = {
      width: layout.width - layout.margin * 2,
      height: layout.height - layout.margin * 2,
    }
    const scale = Math.min(inner.width, inner.height * map.aspect)
    const left = (layout.width - scale) / 2
    const top = (layout.height - scale / map.aspect) / 2
    return map.points.map((point) => ({
      x: left + point.x * scale,
      y: top + point.y * scale,
    }))
  }, [map, layout])

  const reset = () => {
    setView(WHOLE)
    setFocused(null)
  }
  const focusGroup = (index: number) => {
    if (focused === index) return reset()
    setFocused(index)
    const members = map.groups[index]!.members.map((member) => placed[member]!)
    setView(viewOf(bounds(members), layout, layout.margin * 1.6))
  }

  const frame: Box = {
    x0: 4,
    y0: 4,
    x1: layout.width - 4,
    y1: layout.height - 4,
  }
  const at = placed.map(({ x, y }) => ({
    x: x * view.zoom + view.x,
    y: y * view.zoom + view.y,
  }))
  const reach = hitRadii(at, HIT_R)
  const groupLabels = placeGroupLabels(
    map.groups.map(({ label, members }) => ({
      text: label,
      dots: members.map((member) => at[member]!),
    })),
    layout,
    frame,
    at.map(({ x, y }) => ({
      x0: x - DOT_R,
      y0: y - DOT_R,
      x1: x + DOT_R,
      y1: y + DOT_R,
    }))
  )
  // Priority for a name: the highlighted material, then the focused group.
  const order = map.points
    .map((_, index) => index)
    .filter((index) => isInside(at[index]!, frame))
    .sort(
      (a, b) =>
        Number(map.points[b]!.slug === highlight) -
          Number(map.points[a]!.slug === highlight) ||
        Number(map.points[b]!.group === focused) -
          Number(map.points[a]!.group === focused)
    )
  const names = placeLabels(
    order.map((index) => ({
      ...at[index]!,
      r: map.points[index]!.slug === highlight ? HIGHLIGHT_RING_R : DOT_R + 2,
      text: map.points[index]!.canonicalName,
    })),
    layout.labelFont,
    frame,
    groupLabels.map(({ box }) => box),
    // A name hard by a neighbour's dot reads as the neighbour's, which on a
    // phone put Iso E Super's name under Ambroxan's dot (review of 17 Dec
    // 2026). Clear of other dots where there is room, and slid in from the
    // frame's edge rather than trailing past the next dot.
    { clearance: layout.labelFont * 0.75, shiftIntoBounds: true }
  )
  const hiddenNames = names.filter(({ visible }) => !visible).length
  const hoveredIndex = map.points.findIndex(({ slug }) => slug === hovered)
  const hoveredPoint = map.points[hoveredIndex]
  const isDimmed = (group: number | null) =>
    focused !== null && group !== focused

  return (
    <div className={className} style={{ maxWidth: layout.width }}>
      {map.groups.length === 0 ? null : (
        <ul aria-label="Zoom to a group" className="mb-3 flex flex-wrap gap-2">
          {map.groups.map(({ label, members }, index) => (
            <li key={label}>
              <button
                type="button"
                aria-pressed={focused === index}
                onClick={() => focusGroup(index)}
                className="inline-flex h-9 items-center gap-2 rounded-lg border border-border bg-background px-3 text-sm transition-colors outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring aria-pressed:border-brand aria-pressed:bg-brand-subtle"
              >
                <span
                  aria-hidden="true"
                  style={termStyle(label)}
                  className="odor-group inline-block size-2.5 rounded-full bg-(--swatch) ring-1 ring-foreground"
                />
                {label}
                <span className="font-mono text-xs text-muted-foreground">
                  {members.length}
                  <span className="sr-only"> materials</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}

      <MapFrame
        label="Odor map. Plus and minus zoom, the arrow keys move, 0 shows the whole map."
        description={`Map of ${map.points.length} materials in ${map.groups.length} groups. The table after it lists every material with its words and its group.`}
        size={layout}
        area={area}
        view={view}
        onView={setView}
        canReset={view.zoom !== 1 || focused !== null}
        onReset={reset}
        card={
          hoveredPoint === undefined
            ? null
            : {
                at: at[hoveredIndex]!,
                content: <Words point={hoveredPoint} />,
              }
        }
      >
        {map.groups.map(({ label, members }, index) => {
          const d = outline(convexHull(members.map((member) => at[member]!)))
          return (
            <g
              key={label}
              strokeLinejoin="round"
              strokeLinecap="round"
              style={termStyle(label)}
              className={cn('odor-group', isDimmed(index) && 'opacity-40')}
            >
              {/* An edge in the word's colour, so two outlines that overlap
                    stay two. */}
              <path
                d={d}
                strokeWidth={layout.outset * 2 + 2}
                className="group-edge"
              />
              <path
                d={d}
                strokeWidth={layout.outset * 2}
                className="group-area"
              />
            </g>
          )
        })}

        {order
          .map((index, position) => ({ index, name: names[position]! }))
          // Highest priority drawn last, on top.
          .reverse()
          .map(({ index, name }) => {
            const point = map.points[index]!
            const { x, y } = at[index]!
            const isHighlight = point.slug === highlight
            return (
              <Link
                key={point.slug}
                href={`/materials/${point.slug}`}
                prefetch={false}
                draggable={false}
                tabIndex={-1}
                aria-hidden="true"
                onPointerEnter={() => setHovered(point.slug)}
                onPointerLeave={() => setHovered(null)}
                className={cn(
                  'group',
                  isDimmed(point.group) && !isHighlight && 'opacity-40'
                )}
              >
                {/* The name on hover, also where no label had room. */}
                <title>{point.canonicalName}</title>
                {/* Hit target larger than the mark, never over another's. */}
                <circle
                  cx={x}
                  cy={y}
                  r={reach[index]}
                  className="fill-transparent"
                />
                {isHighlight ? (
                  <circle
                    cx={x}
                    cy={y}
                    r={HIGHLIGHT_RING_R}
                    strokeWidth={1.5}
                    className="fill-none stroke-brand"
                  />
                ) : null}
                <circle
                  cx={x}
                  cy={y}
                  r={isHighlight ? HIGHLIGHT_R : DOT_R}
                  strokeWidth={2}
                  className={cn(
                    'stroke-card group-hover:stroke-foreground',
                    isHighlight ? 'fill-brand' : 'fill-muted-foreground'
                  )}
                />
                <text
                  x={name.x}
                  y={name.y}
                  textAnchor={name.anchor}
                  fontSize={layout.labelFont}
                  fontWeight={isHighlight ? 600 : undefined}
                  strokeWidth={3}
                  strokeLinejoin="round"
                  className={cn(
                    'fill-foreground stroke-card [paint-order:stroke]',
                    name.visible ? null : 'hidden'
                  )}
                >
                  {point.canonicalName}
                </text>
              </Link>
            )
          })}

        {/* Above the dots, and never in the way of one. */}
        <g className="pointer-events-none" fontSize={layout.groupFont}>
          {groupLabels.map(({ text, x, y }, index) => (
            <text
              key={text}
              x={x}
              y={y}
              textAnchor="middle"
              fontWeight={600}
              strokeWidth={4}
              strokeLinejoin="round"
              className={cn(
                'fill-brand stroke-card [paint-order:stroke]',
                isDimmed(index) && 'opacity-40'
              )}
            >
              {text}
            </text>
          ))}
        </g>
      </MapFrame>

      <HiddenNames count={hiddenNames} pick="group" />
    </div>
  )
}

function isInside({ x, y }: { x: number; y: number }, box: Box): boolean {
  return x >= box.x0 && x <= box.x1 && y >= box.y0 && y <= box.y1
}

function outline(points: { x: number; y: number }[]): string {
  return `M${points.map(({ x, y }) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L')}Z`
}

/**
 * Each group's word over its topmost dot, else under its lowest, else centred
 * above or below: the first spot that is in the frame and clear of every dot
 * and of the words already placed. A group out of view keeps its word out of
 * view with it.
 */
function placeGroupLabels(
  groups: { text: string; dots: { x: number; y: number }[] }[],
  { groupFont, outset }: Layout,
  frame: Box,
  obstacles: readonly Box[]
): { text: string; x: number; y: number; box: Box }[] {
  const taken: Box[] = [...obstacles]
  return groups.map(({ text, dots: members }) => {
    // The dots in view, so a group half off the frame is named where it shows.
    const shown = members.filter((dot) => isInside(dot, frame))
    const inView = shown.length > 0
    const dots = inView ? shown : members
    const around = bounds(dots)
    const half = (text.length * groupFont * 0.6) / 2
    const spotAt = (centre: number, y: number) => {
      const x = inView
        ? Math.min(frame.x1 - half, Math.max(frame.x0 + half, centre))
        : centre
      const box = {
        x0: x - half,
        y0: y - groupFont,
        x1: x + half,
        y1: y + groupFont * 0.3,
      }
      return { text, x, y, box }
    }
    const top = dots.find(({ y }) => y === around.y0)!
    const bottom = dots.find(({ y }) => y === around.y1)!
    const middle = (around.x0 + around.x1) / 2
    const over = around.y0 - outset - 4
    const under = around.y1 + outset + groupFont
    const spots = [
      spotAt(top.x, over),
      spotAt(bottom.x, under),
      spotAt(middle, over),
      spotAt(middle, under),
    ]
    const spot =
      spots.find(
        ({ box: a }) =>
          a.y0 >= frame.y0 &&
          a.y1 <= frame.y1 &&
          !taken.some(
            (b) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1
          )
      ) ?? spots[0]!
    taken.push(spot.box)
    return spot
  })
}

/** The hover card: each word in its band colour, as on the material's page. */
function Words({ point }: { point: OdorMapPoint }) {
  return (
    <>
      <p className="font-medium">{point.canonicalName}</p>
      <ul className="mt-2 flex flex-wrap gap-1">
        {point.terms.map((term) => (
          <li
            key={term}
            style={termStyle(term)}
            className="swatch rounded px-1.5 py-0.5 text-xs"
          >
            {term}
          </li>
        ))}
      </ul>
    </>
  )
}
