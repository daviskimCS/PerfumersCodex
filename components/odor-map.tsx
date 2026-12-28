'use client'

import { useMemo, useState } from 'react'

import {
  HiddenNames,
  MapFrame,
  type PanArea,
} from '@/components/maps/map-frame'
import {
  DOT_R,
  MapDot,
  MapName,
  MARKED_RING_R,
  PLAIN_DOT_R,
} from '@/components/maps/map-marks'
import { termStyle } from '@/components/material/odor-styles'
import { hitRadii, namingOrder, placeLabels, TAG_PAD } from '@/lib/maps/labels'
import {
  bounds,
  viewOf,
  WHOLE,
  type Box,
  type Size,
  type View,
  type XY,
} from '@/lib/maps/view'
import { placeGroupLabels } from '@/lib/odor-map/group-labels'
import type { OdorMap, OdorMapPoint } from '@/lib/odor-map/map'
import { convexHull } from '@/lib/odor-map/outline'
import { cn } from '@/lib/utils'

/**
 * The odor map: one dot per material, an outline around each group, pan and
 * zoom. The layout arrives computed (`lib/odor-map/map.ts`) and the map
 * arrives drawn from the server; the browser adds pan, zoom and the hover
 * card (`components/maps/map-frame.tsx`).
 *
 * Two sizes are rendered and CSS shows one, as on the volatility map, so
 * text is never scaled down to fit a phone. Zooming moves the dots apart but
 * leaves dots and text their size, which is what makes room for more names.
 *
 * Colour (maker's decision 2026-12-28): a group's area, its word, its dots
 * and their names take the colour the word has on every material page, and a
 * material in no group stays grey with a plain name. The hover card prints a
 * material's words in their band colours. Never a claim: a group is told
 * apart by its outline and its printed word, and every coloured word in the
 * card is printed.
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

/** Reach of a dot beyond its drawn size, where no neighbour is nearer. */
const HIT_R = 14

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
  const order = namingOrder(
    map.points,
    highlight,
    ({ group }) => focused !== null && group === focused
  ).filter((index) => isInside(at[index]!, frame))
  const placeNames = (obstacles: readonly Box[]) =>
    placeLabels(
      order.map((index) => {
        const point = map.points[index]!
        return {
          ...at[index]!,
          r:
            point.slug === highlight
              ? MARKED_RING_R
              : (point.group === null ? PLAIN_DOT_R : DOT_R) + 2,
          text: point.canonicalName,
          pad: point.group === null ? undefined : TAG_PAD,
          must: point.slug === highlight,
        }
      }),
      layout.labelFont,
      frame,
      obstacles,
      // A name hard by a neighbour's dot reads as the neighbour's, which on a
      // phone put Iso E Super's name under Ambroxan's dot (review of 17 Dec
      // 2026). Clear of other dots where there is room, and slid in from the
      // frame's edge rather than trailing past the next dot.
      { clearance: layout.labelFont * 0.75, shiftIntoBounds: true }
    )

  // The marked material goes first in `order`. Its name is placed as if there
  // were no group words, and the words then keep off it and off its dot, so
  // it lands in the same place again among the other names.
  const marked = order[0]
  const kept: Box[] = []
  if (marked !== undefined && map.points[marked]!.slug === highlight) {
    kept.push(boxAround(at[marked]!, MARKED_RING_R))
    const [name] = placeNames([])
    if (name!.visible) kept.push(name!.box)
  }
  const groupLabels = placeGroupLabels(
    map.groups.map(({ label, members }) => ({
      text: label,
      dots: members.map((member) => at[member]!),
    })),
    { font: layout.groupFont, outset: layout.outset },
    frame,
    at.map((dot) => boxAround(dot, DOT_R)),
    kept
  )
  const names = placeNames(groupLabels.map(({ box }) => box))
  const hiddenNames = names.filter(({ visible }) => !visible).length
  const hoveredIndex = order.find(
    (index) => map.points[index]!.slug === hovered
  )
  const isDimmed = (group: number | null) =>
    focused !== null && group !== focused

  const marks = order
    .map((index, position) => {
      const point = map.points[index]!
      return {
        at: at[index]!,
        reach: reach[index]!,
        label: names[position]!,
        mark: {
          href: `/materials/${point.slug}`,
          title: point.canonicalName,
          swatch:
            point.group === null
              ? null
              : termStyle(map.groups[point.group]!.label),
          marked: point.slug === highlight,
          faded: isDimmed(point.group) && point.slug !== highlight,
          onHover: (over: boolean) => setHovered(over ? point.slug : null),
        },
      }
    })
    // Highest priority drawn last, on top.
    .reverse()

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
        onHoverEnd={() => setHovered(null)}
        card={
          hoveredIndex === undefined
            ? null
            : {
                at: at[hoveredIndex]!,
                content: <Words point={map.points[hoveredIndex]!} />,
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

        {marks.map(({ mark, at: dot, reach: radius }) => (
          <MapDot key={mark.href} {...mark} at={dot} reach={radius} />
        ))}
        {marks.map(({ mark, label }) => (
          <MapName
            key={mark.href}
            {...mark}
            label={label}
            text={mark.title}
            fontSize={layout.labelFont}
          />
        ))}

        {/* Above the dots. A word takes a press on it and does nothing: the
            dot it may cover is one the reader cannot see. */}
        <g fontSize={layout.groupFont}>
          {groupLabels.map(({ text, box }, index) => (
            <g
              key={text}
              style={termStyle(text)}
              className={cn('name-tag', isDimmed(index) && 'opacity-40')}
            >
              <rect
                x={box.x0}
                y={box.y0}
                width={box.x1 - box.x0}
                height={box.y1 - box.y0}
                rx={4}
              />
              <text
                x={(box.x0 + box.x1) / 2}
                // The baseline: three quarters of the type size down.
                y={box.y0 + TAG_PAD.y + layout.groupFont * 0.75}
                textAnchor="middle"
                fontWeight={700}
              >
                {text}
              </text>
            </g>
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

/** The square around a dot of radius `r`. */
function boxAround({ x, y }: XY, r: number): Box {
  return { x0: x - r, y0: y - r, x1: x + r, y1: y + r }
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
