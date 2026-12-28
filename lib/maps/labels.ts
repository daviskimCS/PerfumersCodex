import type { Box, XY } from '@/lib/maps/view'

/**
 * Where the names go on the two maps, and how far a dot answers a press. Pure
 * and database-free, so the rules are tested without rendering.
 *
 * The site sets every face in JetBrains Mono (globals.css), so a label's
 * width is its character count times 0.6 em. That is what lets the server
 * place labels without measuring text in a browser.
 */

export function overlaps(a: Box, b: Box): boolean {
  return a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1
}

function inflate(box: Box, by: number): Box {
  return by === 0
    ? box
    : { x0: box.x0 - by, y0: box.y0 - by, x1: box.x1 + by, y1: box.y1 + by }
}

/** How far a label stands off its own dot. */
const GAP = 4
/** How much further off a name that must show may stand. */
const FURTHER = [12, 20, 28]

/** The room a name tag has around its text. */
export const TAG_PAD: XY = { x: 5, y: 3 }
const NO_PAD: XY = { x: 0, y: 0 }

export interface LabelInput {
  /** Point centre, in pixels. */
  x: number
  y: number
  /** Dot radius, so a label never sits on its own mark. */
  r: number
  text: string
  /** Room around the text for the tag it sits on. None when missing. */
  pad?: XY
  /**
   * The marked material's name, which shows wherever it can: further off
   * when dots crowd it, and over as few of them as possible when no spot is
   * clear. Goes first in the input, before any name could be in its way.
   */
  must?: boolean
}

export interface PlacedLabel {
  x: number
  /** Baseline. */
  y: number
  anchor: 'start' | 'middle' | 'end'
  /** What the label takes up: its text, grown by the point's `pad`. */
  box: Box
  /** False when every position collided: the name is not drawn. */
  visible: boolean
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
 * already placed. One that fits nowhere is marked not visible: the map counts
 * it under the frame, and the table names every point anyway.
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
    { x, y, r, text, pad = NO_PAD }: LabelInput,
    gap = GAP
  ): PlacedLabel[] => {
    const textWidth = text.length * charWidth
    const width = textWidth + pad.x * 2
    /** A label whose box starts at `x0`, its text anchored as `anchor`. */
    const spot = (
      x0: number,
      baseline: number,
      anchor: PlacedLabel['anchor']
    ): PlacedLabel => ({
      x:
        x0 +
        pad.x +
        { start: 0, middle: textWidth / 2, end: textWidth }[anchor],
      y: baseline,
      anchor,
      visible: true,
      box: {
        x0,
        y0: baseline - ascent - pad.y,
        x1: x0 + width,
        y1: baseline + descent + pad.y,
      },
    })
    const beside = y + ascent / 2
    const above = y - r - gap - pad.y - descent
    const below = y + r + gap + pad.y + ascent
    const centred = x - width / 2
    const slid = Math.max(bounds.x0, Math.min(bounds.x1 - width, centred))
    // Centred already, or slid so far that it no longer spans the dot.
    const slides =
      shiftIntoBounds && slid !== centred && slid <= x && slid + width >= x
    return [
      spot(x + r + gap, beside, 'start'),
      spot(x - r - gap - width, beside, 'end'),
      spot(centred, above, 'middle'),
      spot(centred, below, 'middle'),
      ...(slides
        ? [spot(slid, above, 'start'), spot(slid, below, 'start')]
        : []),
      // Above and below again, flush to one side of the dot instead of
      // centred: what lets a point near the plot's edge keep its label.
      spot(x + r - width, above, 'end'),
      spot(x - r, above, 'start'),
      spot(x + r - width, below, 'end'),
      spot(x - r, below, 'start'),
    ]
  }

  const isInside = ({ box }: PlacedLabel) =>
    box.x0 >= bounds.x0 &&
    box.x1 <= bounds.x1 &&
    box.y0 >= bounds.y0 &&
    box.y1 <= bounds.y1
  const isFree = (
    { box }: PlacedLabel,
    /** Kept from labels already placed. */
    spacing: number
  ) => !taken.some((other) => overlaps(other, inflate(box, spacing)))
  const dotsUnder = (
    { box }: PlacedLabel,
    index: number,
    /** Kept from other dots. */
    margin: number
  ) =>
    dots.filter(
      (dot, other) => other !== index && overlaps(dot, inflate(box, margin))
    ).length

  const found: Array<PlacedLabel | undefined> = points.map(() => undefined)
  points.forEach((point, index) => {
    if (point.must !== true) return
    const spots = [GAP, ...FURTHER]
      .flatMap((gap) => candidatesFor(point, gap))
      .filter((label) => isInside(label) && isFree(label, 0))
      .map((label) => ({ label, covered: dotsUnder(label, index, 0) }))
    // The nearest of those that cover least: a sort keeps their order.
    const best = spots.sort((a, b) => a.covered - b.covered)[0]?.label
    if (best === undefined) return
    found[index] = best
    taken.push(best.box)
  })

  // With a clearance, first every label that fits with it, in order; then
  // the rest as they would fit without it.
  const passes = clearance > 0 ? [clearance, 0] : [0]
  for (const margin of passes) {
    points.forEach((point, index) => {
      if (found[index] !== undefined) return
      const fits = candidatesFor(point).find(
        (label) =>
          isInside(label) &&
          isFree(label, margin > 0 ? GAP / 2 : 0) &&
          dotsUnder(label, index, margin) === 0
      )
      if (fits === undefined) return
      found[index] = fits
      taken.push(fits.box)
    })
  }

  return points.map(
    (point, index) =>
      found[index] ?? { ...candidatesFor(point)[0]!, visible: false }
  )
}

/**
 * Whose name gets its place first: the marked material's, then the names of
 * a picked family or group, then the rest, each in the order given.
 */
export function namingOrder<T extends { slug: string }>(
  points: readonly T[],
  marked: string | null,
  isFront: (point: T) => boolean
): number[] {
  const rank = (point: T) =>
    point.slug === marked ? 0 : isFront(point) ? 1 : 2
  return points
    .map((_, index) => index)
    .sort((a, b) => rank(points[a]!) - rank(points[b]!))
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
