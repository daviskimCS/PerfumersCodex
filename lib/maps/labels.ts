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
  /** A short stand-in (a key number), placed when `text` fits nowhere. */
  shortText?: string
}

export interface PlacedLabel {
  x: number
  /** Baseline. */
  y: number
  anchor: 'start' | 'middle' | 'end'
  /** What the label takes up: its text, grown by the point's `pad`. */
  box: Box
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
    { x, y, r, pad = NO_PAD }: LabelInput,
    text: string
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

  // A digit or two is small enough to sit at any angle around its dot, which
  // is what a tight cluster needs: one free side is rarely a compass point.
  const ringFor = (point: LabelInput, text: string): PlacedLabel[] => {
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
    candidates: PlacedLabel[],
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
  const found: Array<PlacedLabel | undefined> = points.map(() => undefined)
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
      return fits
    }
    const candidates = candidatesFor(point, point.text)

    // Hover-only. Keep it inside the frame: flip left when it would run off.
    const right = candidates[0]!
    const left = candidates[1]!
    const fallback = right.box.x1 <= bounds.x1 ? right : left
    return { ...fallback, visible: false }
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
