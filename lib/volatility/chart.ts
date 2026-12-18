/**
 * Geometry for the volatility map (`components/volatility-chart.tsx`): axis
 * ticks, scales and label placement. Pure and database-free, so the layout
 * rules are tested without rendering.
 *
 * The site sets every face in JetBrains Mono (globals.css), so a label's
 * width is its character count times 0.6 em. That is what lets the server
 * place labels without measuring text in a browser.
 */

export interface Ticks {
  min: number
  max: number
  values: number[]
}

/**
 * "Nice" ticks: the step of 1, 2 or 5 times a power of ten nearest to an
 * even split into `target` parts, with the domain widened to whole steps so
 * the outermost gridlines frame the data.
 * `minSpan` stops a corpus of one or two close points from zooming in until
 * a hair's difference fills the plot.
 */
export function niceTicks(
  dataMin: number,
  dataMax: number,
  target: number,
  minSpan: number
): Ticks {
  let low = Math.min(dataMin, dataMax)
  let high = Math.max(dataMin, dataMax)
  if (high - low < minSpan) {
    const middle = (low + high) / 2
    low = middle - minSpan / 2
    high = middle + minSpan / 2
  }
  // A little air so no point sits on the frame.
  const pad = (high - low) * 0.06
  low -= pad
  high += pad

  const rough = (high - low) / Math.max(target, 1)
  const power = 10 ** Math.floor(Math.log10(rough))
  const fraction = rough / power
  const step =
    (fraction < 1.5 ? 1 : fraction < 3 ? 2 : fraction < 7 ? 5 : 10) * power

  const min = Math.floor(low / step) * step
  const max = Math.ceil(high / step) * step
  const values: number[] = []
  // Integer counting avoids 0.1 + 0.2 drift in the labels.
  const count = Math.round((max - min) / step)
  for (let index = 0; index <= count; index += 1) {
    values.push(Number((min + index * step).toFixed(10)))
  }
  return { min, max, values }
}

/** Maps a domain value onto a pixel range. `range` may run backwards (y). */
export function scale(
  value: number,
  domain: readonly [number, number],
  range: readonly [number, number]
): number {
  const [d0, d1] = domain
  const [r0, r1] = range
  if (d1 === d0) return (r0 + r1) / 2
  return r0 + ((value - d0) / (d1 - d0)) * (r1 - r0)
}

/**
 * A computed logP as the page prints it: two decimals. The stored value has
 * four, a precision a calculated partition coefficient does not have.
 */
export function formatLogp(value: number): string {
  const fixed = value.toFixed(2)
  // A value that rounds to zero from below is zero, not "-0.00".
  return fixed === '-0.00' ? '0.00' : fixed
}

export interface Box {
  x0: number
  y0: number
  x1: number
  y1: number
}

function overlaps(a: Box, b: Box): boolean {
  return a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1
}

function inflate(box: Box, by: number): Box {
  return by === 0
    ? box
    : { x0: box.x0 - by, y0: box.y0 - by, x1: box.x1 + by, y1: box.y1 + by }
}

export interface LabelInput {
  /** Point centre, in pixels. */
  x: number
  y: number
  /** Dot radius, so a label never sits on its own mark. */
  r: number
  text: string
  /** A short stand-in (a key number), placed when `text` fits nowhere. */
  shortText?: string
}

export interface PlacedLabel {
  x: number
  /** Baseline. */
  y: number
  anchor: 'start' | 'middle' | 'end'
  /** False when every position collided: the label shows on hover only. */
  visible: boolean
  /** Where `shortText` went, when the full text did not fit and it did. */
  short?: { x: number; y: number; anchor: 'start' | 'middle' | 'end' }
}

export interface PlaceLabelOptions {
  /**
   * How far a label should keep from any other point's dot, where it can.
   * Zero (the default) only keeps it off the dots themselves.
   */
  clearance?: number
  /**
   * Also try above and below the dot with the label slid sideways into
   * `bounds`, still spanning the dot: a point by the edge of the plot then
   * keeps its name centred near it instead of trailing over a neighbour.
   */
  shiftIntoBounds?: boolean
}

/**
 * Greedy placement in input order, so the caller decides priority (the
 * highlighted material first). Each label tries right, left, above and
 * below its dot, then above and below flush to either side, and takes the
 * first spot that stays inside `bounds` and clears every dot and every label
 * already placed. One that fits nowhere keeps the right-hand position but is
 * marked not visible: the chart shows it only on hover, and the table under
 * the chart names every point anyway.
 *
 * A point with a `shortText` then gets a second try with that, after every
 * full label has its place: touch has no hover, so on a phone a dot without
 * any label would have no name at all.
 *
 * With `clearance`, every label first looks for a spot that also keeps that
 * far from every other dot and a little apart from other labels: a name
 * printed hard by a neighbour's dot reads as the neighbour's. Only the labels
 * that find no such spot are then placed as without it, so the margin is a
 * preference, not a reason to hide a name.
 */
export function placeLabels(
  points: readonly LabelInput[],
  fontSize: number,
  bounds: Box,
  /** Anything else drawn there that a label must not cover. */
  obstacles: readonly Box[] = [],
  options: PlaceLabelOptions = {}
): PlacedLabel[] {
  const { clearance = 0, shiftIntoBounds = false } = options
  const charWidth = fontSize * 0.6
  const gap = 4
  // Cap height and descender, near enough for a monospaced face.
  const ascent = fontSize * 0.75
  const descent = fontSize * 0.25

  const dots: Box[] = points.map((point) => ({
    x0: point.x - point.r,
    y0: point.y - point.r,
    x1: point.x + point.r,
    y1: point.y + point.r,
  }))
  const taken: Box[] = [...obstacles]

  const candidatesFor = (
    point: LabelInput,
    text: string
  ): Array<PlacedLabel & { box: Box }> => {
    const width = text.length * charWidth
    return [
      {
        x: point.x + point.r + gap,
        y: point.y + ascent / 2,
        anchor: 'start',
        visible: true,
        box: {
          x0: point.x + point.r + gap,
          y0: point.y - ascent / 2,
          x1: point.x + point.r + gap + width,
          y1: point.y + ascent / 2 + descent,
        },
      },
      {
        x: point.x - point.r - gap,
        y: point.y + ascent / 2,
        anchor: 'end',
        visible: true,
        box: {
          x0: point.x - point.r - gap - width,
          y0: point.y - ascent / 2,
          x1: point.x - point.r - gap,
          y1: point.y + ascent / 2 + descent,
        },
      },
      {
        x: point.x,
        y: point.y - point.r - gap - descent,
        anchor: 'middle',
        visible: true,
        box: {
          x0: point.x - width / 2,
          y0: point.y - point.r - gap - descent - ascent,
          x1: point.x + width / 2,
          y1: point.y - point.r - gap,
        },
      },
      {
        x: point.x,
        y: point.y + point.r + gap + ascent,
        anchor: 'middle',
        visible: true,
        box: {
          x0: point.x - width / 2,
          y0: point.y + point.r + gap,
          x1: point.x + width / 2,
          y1: point.y + point.r + gap + ascent + descent,
        },
      },
      ...(shiftIntoBounds
        ? (['above', 'below'] as const).flatMap((side) => {
            const baseline =
              side === 'above'
                ? point.y - point.r - gap - descent
                : point.y + point.r + gap + ascent
            const x0 = Math.max(
              bounds.x0,
              Math.min(bounds.x1 - width, point.x - width / 2)
            )
            // Centred already, or slid so far that it no longer spans the dot.
            if (x0 === point.x - width / 2) return []
            if (x0 > point.x || x0 + width < point.x) return []
            return [
              {
                x: x0,
                y: baseline,
                anchor: 'start' as const,
                visible: true,
                box: {
                  x0,
                  y0: baseline - ascent,
                  x1: x0 + width,
                  y1: baseline + descent,
                },
              },
            ]
          })
        : []),
      // Above and below again, flush to one side of the dot instead of
      // centred: what lets a point near the plot's edge keep its label.
      ...(['above', 'below'] as const).flatMap((side) => {
        const baseline =
          side === 'above'
            ? point.y - point.r - gap - descent
            : point.y + point.r + gap + ascent
        const y0 = baseline - ascent
        const y1 = baseline + descent
        return [
          {
            x: point.x + point.r,
            y: baseline,
            anchor: 'end' as const,
            visible: true,
            box: {
              x0: point.x + point.r - width,
              y0,
              x1: point.x + point.r,
              y1,
            },
          },
          {
            x: point.x - point.r,
            y: baseline,
            anchor: 'start' as const,
            visible: true,
            box: {
              x0: point.x - point.r,
              y0,
              x1: point.x - point.r + width,
              y1,
            },
          },
        ]
      }),
    ]
  }

  // A digit or two is small enough to sit at any angle around its dot, which
  // is what a tight cluster needs: one free side is rarely a compass point.
  const ringFor = (
    point: LabelInput,
    text: string
  ): Array<PlacedLabel & { box: Box }> => {
    const width = text.length * charWidth
    return [1, 4].flatMap((space) =>
      Array.from({ length: 16 }, (_, step) => {
        const angle = (step * Math.PI) / 8
        const x = point.x + Math.cos(angle) * (point.r + space + width / 2)
        const middle =
          point.y + Math.sin(angle) * (point.r + space + ascent / 2)
        return {
          x,
          y: middle + ascent / 2,
          anchor: 'middle' as const,
          visible: true,
          // Digits have no descender.
          box: {
            x0: x - width / 2,
            y0: middle - ascent / 2,
            x1: x + width / 2,
            y1: middle + ascent / 2,
          },
        }
      })
    )
  }

  const firstFit = (
    candidates: Array<PlacedLabel & { box: Box }>,
    index: number,
    /** Kept from other dots. */
    margin = 0,
    /** Kept from labels already placed. */
    spacing = 0
  ) =>
    candidates.find(
      (candidate) =>
        candidate.box.x0 >= bounds.x0 &&
        candidate.box.x1 <= bounds.x1 &&
        candidate.box.y0 >= bounds.y0 &&
        candidate.box.y1 <= bounds.y1 &&
        !taken.some((box) => overlaps(box, inflate(candidate.box, spacing))) &&
        !dots.some(
          (dot, other) =>
            other !== index && overlaps(dot, inflate(candidate.box, margin))
        )
    )

  // With a clearance, first every label that fits with it, in order; then
  // the rest as they would fit without it.
  const passes = clearance > 0 ? [clearance, 0] : [0]
  const found: Array<(PlacedLabel & { box: Box }) | undefined> = points.map(
    () => undefined
  )
  for (const margin of passes) {
    points.forEach((point, index) => {
      if (found[index] !== undefined) return
      const fits = firstFit(
        candidatesFor(point, point.text),
        index,
        margin,
        margin > 0 ? gap / 2 : 0
      )
      if (fits === undefined) return
      found[index] = fits
      taken.push(fits.box)
    })
  }

  const placed = points.map((point, index): PlacedLabel => {
    const fits = found[index]
    if (fits !== undefined) {
      return { x: fits.x, y: fits.y, anchor: fits.anchor, visible: true }
    }
    const candidates = candidatesFor(point, point.text)

    // Hover-only. Keep it inside the frame: flip left when it would run off.
    const right = candidates[0]!
    const left = candidates[1]!
    const fallback = right.box.x1 <= bounds.x1 ? right : left
    return {
      x: fallback.x,
      y: fallback.y,
      anchor: fallback.anchor,
      visible: false,
    }
  })

  return placed.map((label, index) => {
    const point = points[index]!
    if (label.visible || point.shortText === undefined) return label
    const fits = firstFit(ringFor(point, point.shortText), index)
    if (fits === undefined) return label
    taken.push(fits.box)
    return { ...label, short: { x: fits.x, y: fits.y, anchor: fits.anchor } }
  })
}

/**
 * How far from its centre each point answers a press: up to `max`, but never
 * past half way to its nearest neighbour. Circles that overlap would let the
 * one drawn last take a press on the other's centre and open the wrong page.
 */
export function hitRadii(
  points: readonly { x: number; y: number }[],
  max: number
): number[] {
  return points.map((point, index) =>
    points.reduce(
      (radius, other, at) =>
        at === index
          ? radius
          : Math.min(
              radius,
              Math.hypot(point.x - other.x, point.y - other.y) / 2
            ),
      max
    )
  )
}
