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
} from '@/components/maps/map-marks'
import { formatLogP } from '@/components/material/format'
import { fieldStyle } from '@/components/material/odor-styles'
import type { VolatilityPoint } from '@/lib/db/volatility'
import { hitRadii, namingOrder, placeLabels, TAG_PAD } from '@/lib/maps/labels'
import { WHOLE, type Box, type Size, type View } from '@/lib/maps/view'
import type { FamilyRef } from '@/lib/types'
import { niceTicks, scale, ticksInView } from '@/lib/volatility/chart'
import { firstFamily } from '@/lib/volatility/families'

/**
 * The volatility map's scatter plot: molecular weight across, computed logP
 * up. An SVG and no chart library; it arrives drawn from the server, and the
 * browser adds pan, zoom and the hover card (`components/maps/map-frame.tsx`).
 *
 * Two layouts are rendered and CSS shows one: a wide one for tablets and up,
 * and a narrow one drawn at phone size so its text is not scaled down to
 * nothing. Only one is ever displayed, so assistive tech meets one. Zooming
 * moves the dots apart and leaves dots, names and axes their size.
 *
 * Colour (maker's decision 2026-12-28): every dot and name is in the colour
 * of its material's first family. Identity never rests on it: the legend
 * above and the table below print the family's name, the hover card prints
 * every family, and a marked material also gets a ring and a bold name.
 *
 * A name with no room is hidden and counted under the map: it shows once the
 * reader zooms in or picks its family.
 */

interface Layout extends Size {
  margin: { top: number; right: number; bottom: number; left: number }
  xTicks: number
  yTicks: number
  tickFont: number
  labelFont: number
  /** Room kept free of names for the zoom buttons, in the plot's corner. */
  buttons: Size
  hint: { left: string; right: string }
}

const WIDE: Layout = {
  width: 900,
  height: 560,
  margin: { top: 16, right: 24, bottom: 72, left: 60 },
  xTicks: 7,
  yTicks: 6,
  tickFont: 12,
  labelFont: 12,
  buttons: { width: 180, height: 68 },
  hint: {
    left: '← lighter: tends to lift sooner',
    right: 'heavier: tends to linger →',
  },
}

const NARROW: Layout = {
  width: 340,
  height: 420,
  margin: { top: 12, right: 12, bottom: 68, left: 50 },
  xTicks: 4,
  yTicks: 5,
  tickFont: 11,
  labelFont: 11,
  buttons: { width: 140, height: 50 },
  hint: { left: '← lifts sooner', right: 'lingers →' },
}

/** Reach of a dot beyond its drawn size, where no neighbour is nearer. */
const HIT_R = 14
/** How far the zoom buttons stand off the plot's corner. */
const BUTTON_GAP = 8

interface ChartProps {
  points: VolatilityPoint[]
  /** The slug to emphasise, already known to be among `points`, or null. */
  highlight: string | null
  /** The family to bring forward, already known to be on the map, or null. */
  family: FamilyRef | null
}

export function VolatilityChart(props: ChartProps) {
  return (
    <>
      <Scatter
        layout={WIDE}
        clipId="volatility-wide-plot"
        className="hidden sm:block"
        {...props}
      />
      <Scatter
        layout={NARROW}
        clipId="volatility-narrow-plot"
        className="sm:hidden"
        {...props}
      />
    </>
  )
}

function Scatter({
  layout,
  clipId,
  points,
  highlight,
  family,
  className,
}: ChartProps & { layout: Layout; clipId: string; className: string }) {
  const [view, setView] = useState<View>(WHOLE)
  const [hovered, setHovered] = useState<string | null>(null)

  const { width, height, margin } = layout
  const plot = useMemo<PanArea>(
    () => ({
      x: margin.left,
      y: margin.top,
      width: width - margin.left - margin.right,
      height: height - margin.top - margin.bottom,
    }),
    [width, height, margin]
  )
  const right = plot.x + plot.width
  const bottom = plot.y + plot.height

  const weights = points.map((point) => point.molecularWeight)
  const logps = points.map((point) => point.logp)
  const x = niceTicks(
    Math.min(...weights),
    Math.max(...weights),
    layout.xTicks,
    40
  )
  const y = niceTicks(Math.min(...logps), Math.max(...logps), layout.yTicks, 2)

  // Where the whole axis runs to once zoomed: past the plot on both sides.
  const xRange = [
    plot.x + view.x,
    plot.x + view.x + plot.width * view.zoom,
  ] as const
  const yRange = [
    plot.y + view.y + plot.height * view.zoom,
    plot.y + view.y,
  ] as const
  const toX = (value: number) => scale(value, [x.min, x.max], xRange)
  const toY = (value: number) => scale(value, [y.min, y.max], yRange)
  const fromX = (at: number) => scale(at, xRange, [x.min, x.max])
  const fromY = (at: number) => scale(at, yRange, [y.min, y.max])
  const xTicks = ticksInView(fromX(plot.x), fromX(right), x.step, view.zoom)
  const yTicks = ticksInView(fromY(bottom), fromY(plot.y), y.step, view.zoom)

  const at = points.map((point) => ({
    x: toX(point.molecularWeight),
    y: toY(point.logp),
  }))
  const reach = hitRadii(at, HIT_R)
  const isInPlot = (index: number) => {
    const dot = at[index]!
    return (
      dot.x >= plot.x && dot.x <= right && dot.y >= plot.y && dot.y <= bottom
    )
  }
  const isPicked = (point: VolatilityPoint) =>
    family !== null && firstFamily(point)?.slug === family.slug

  const order = namingOrder(points, highlight, isPicked).filter(isInPlot)
  const nameBounds: Box = {
    x0: plot.x + 2,
    y0: plot.y + 2,
    x1: right - 2,
    y1: bottom - 2,
  }
  const names = placeLabels(
    order.map((index) => {
      const point = points[index]!
      return {
        ...at[index]!,
        r: point.slug === highlight ? MARKED_RING_R : DOT_R + 1.5,
        text: point.canonicalName,
        pad: firstFamily(point) === undefined ? undefined : TAG_PAD,
        must: point.slug === highlight,
      }
    }),
    layout.labelFont,
    nameBounds,
    [
      {
        x0: right - layout.buttons.width,
        y0: bottom - layout.buttons.height,
        x1: right,
        y1: bottom,
      },
    ],
    { clearance: layout.labelFont / 2, shiftIntoBounds: true }
  )
  const marks = order
    .map((index, position) => {
      const point = points[index]!
      const first = firstFamily(point)
      return {
        at: at[index]!,
        reach: reach[index]!,
        label: names[position]!,
        text: point.canonicalName,
        mark: {
          href: `/materials/${point.slug}`,
          title: `${point.canonicalName}: ${figures(point)}`,
          swatch: first === undefined ? null : fieldStyle(first.slug),
          marked: point.slug === highlight,
          faded:
            family !== null && !isPicked(point) && point.slug !== highlight,
          onHover: (over: boolean) => setHovered(over ? point.slug : null),
        },
      }
    })
    // Highest priority drawn last, on top.
    .reverse()

  const hoveredIndex = order.find((index) => points[index]!.slug === hovered)
  const highlighted = points.find((point) => point.slug === highlight)
  const description = [
    `Scatter plot of molecular weight against computed logP for ${points.length} published ${points.length === 1 ? 'material' : 'materials'}.`,
    `Molecular weight in grams per mole runs from ${x.min} to ${x.max} across; computed logP runs from ${y.min} to ${y.max} up.`,
    highlighted === undefined
      ? null
      : `${highlighted.canonicalName} is highlighted at ${highlighted.molecularWeight} g/mol, logP ${formatLogP(highlighted.logp)}.`,
    'The table after the chart lists every point with its family.',
  ]
    .filter((sentence) => sentence !== null)
    .join(' ')

  return (
    <div className={className} style={{ maxWidth: width }}>
      <MapFrame
        label="Volatility map. Plus and minus zoom, the arrow keys move, 0 shows the whole map."
        description={description}
        size={layout}
        area={plot}
        view={view}
        onView={setView}
        canReset={view.zoom !== 1}
        onReset={() => setView(WHOLE)}
        buttonInset={{
          x: margin.right + BUTTON_GAP,
          y: margin.bottom + BUTTON_GAP,
        }}
        onHoverEnd={() => setHovered(null)}
        card={
          hoveredIndex === undefined
            ? null
            : {
                at: at[hoveredIndex]!,
                content: <Facts point={points[hoveredIndex]!} />,
              }
        }
      >
        <clipPath id={clipId}>
          <rect x={plot.x} y={plot.y} width={plot.width} height={plot.height} />
        </clipPath>

        {/* Grid: hairline, solid, recessive. */}
        <g
          className="fill-none stroke-border"
          strokeWidth={1}
          shapeRendering="crispEdges"
        >
          <rect x={plot.x} y={plot.y} width={plot.width} height={plot.height} />
          <g clipPath={`url(#${clipId})`}>
            {yTicks.map((value) => (
              <line
                key={`y${value}`}
                x1={plot.x}
                x2={right}
                y1={toY(value)}
                y2={toY(value)}
              />
            ))}
            {xTicks.map((value) => (
              <line
                key={`x${value}`}
                x1={toX(value)}
                x2={toX(value)}
                y1={plot.y}
                y2={bottom}
              />
            ))}
          </g>
        </g>

        {/* Tick labels and axis titles wear text tokens, never a data colour. */}
        <g className="fill-muted-foreground" fontSize={layout.tickFont}>
          {yTicks.map((value) => (
            <text
              key={`yl${value}`}
              x={plot.x - 8}
              y={toY(value)}
              textAnchor="end"
              dominantBaseline="middle"
              className="tabular-nums"
            >
              {value}
            </text>
          ))}
          {xTicks.map((value) => (
            <text
              key={`xl${value}`}
              x={toX(value)}
              y={bottom + layout.tickFont + 6}
              textAnchor="middle"
              className="tabular-nums"
            >
              {value}
            </text>
          ))}
          <text
            x={(plot.x + right) / 2}
            y={bottom + layout.tickFont * 2 + 16}
            textAnchor="middle"
            className="fill-foreground"
          >
            Molecular weight (g/mol)
          </text>
          <text x={plot.x} y={height - 10} textAnchor="start">
            {layout.hint.left}
          </text>
          <text x={right} y={height - 10} textAnchor="end">
            {layout.hint.right}
          </text>
          <text
            transform={`translate(${layout.tickFont + 3} ${(plot.y + bottom) / 2}) rotate(-90)`}
            textAnchor="middle"
            className="fill-foreground"
          >
            logP (computed)
          </text>
        </g>

        <g clipPath={`url(#${clipId})`}>
          {marks.map(({ mark, at: dot, reach: radius }) => (
            <MapDot key={mark.href} {...mark} at={dot} reach={radius} />
          ))}
          {marks.map(({ mark, label, text }) => (
            <MapName
              key={mark.href}
              {...mark}
              label={label}
              text={text}
              fontSize={layout.labelFont}
            />
          ))}
        </g>
      </MapFrame>

      <HiddenNames
        count={names.filter(({ visible }) => !visible).length}
        pick="family"
      />
    </div>
  )
}

function figures({ molecularWeight, logp }: VolatilityPoint): string {
  return `${molecularWeight} g/mol, logP ${formatLogP(logp)}`
}

/** The hover card: the dot's figures and every family the material lists. */
function Facts({ point }: { point: VolatilityPoint }) {
  return (
    <>
      <p className="font-medium">{point.canonicalName}</p>
      <p className="mt-1 text-xs text-muted-foreground">
        {point.molecularWeight} g/mol · logP {formatLogP(point.logp)}
      </p>
      {point.families.length === 0 ? null : (
        <ul className="mt-2 flex flex-wrap gap-1">
          {point.families.map(({ slug, name }) => (
            <li
              key={slug}
              style={fieldStyle(slug)}
              className="swatch rounded px-1.5 py-0.5 text-xs"
            >
              {name}
            </li>
          ))}
        </ul>
      )}
    </>
  )
}
