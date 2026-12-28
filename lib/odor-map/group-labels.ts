import { overlaps, TAG_PAD } from '@/lib/maps/labels'
import { bounds, type Box, type Size, type XY } from '@/lib/maps/view'

/**
 * Where each group's word goes on the odor map (`components/odor-map.tsx`).
 * Pure, so it is tested without rendering.
 */

/** How far a word stands off its group's outline. */
const GAP = 4
/** How finely the frame is searched for a word every nearer spot refused. */
const SEARCH_STEP = 6

export interface GroupLabel {
  text: string
  /** The word's tag, padding included. */
  box: Box
}

/**
 * Over the group's topmost dot, else under its lowest, else around it: the
 * first spot that is in the frame and clear of every dot and of the words
 * already placed. A tag hides what is under it, so when no spot is clear the
 * word may cover a dot, which zooming brings out, but goes further off
 * rather than cover another word or the marked material. A group out of view keeps its word out of view
 * with it.
 */
export function placeGroupLabels(
  groups: readonly { text: string; dots: readonly XY[] }[],
  { font, outset }: { font: number; outset: number },
  frame: Box,
  obstacles: readonly Box[],
  /** What no word may cover: the marked material's dot and its name. */
  kept: readonly Box[] = []
): GroupLabel[] {
  const taken: Box[] = [...kept]
  const height = font + TAG_PAD.y * 2
  const isInFrame = (box: Box) => box.y0 >= frame.y0 && box.y1 <= frame.y1
  const isClearOf = (others: readonly Box[], box: Box) =>
    !others.some((other) => overlaps(box, other))

  return groups.map(({ text, dots: members }) => {
    // The dots in view, so a group half off the frame is named where it shows.
    const shown = members.filter(
      ({ x, y }) =>
        x >= frame.x0 && x <= frame.x1 && y >= frame.y0 && y <= frame.y1
    )
    const inView = shown.length > 0
    const dots = inView ? shown : members
    const around = bounds(dots)
    const half = (text.length * font * 0.6) / 2 + TAG_PAD.x
    const spotAt = (centre: number, y0: number): Box => {
      const x = inView
        ? Math.min(frame.x1 - half, Math.max(frame.x0 + half, centre))
        : centre
      return { x0: x - half, y0, x1: x + half, y1: y0 + height }
    }
    const top = dots.find(({ y }) => y === around.y0)!
    const bottom = dots.find(({ y }) => y === around.y1)!
    const middle = (around.x0 + around.x1) / 2
    const over = around.y0 - outset - GAP - height
    const under = around.y1 + outset + GAP
    const beside = (around.y0 + around.y1 - height) / 2
    const spots = [
      spotAt(top.x, over),
      spotAt(bottom.x, under),
      spotAt(middle, over),
      spotAt(middle, under),
      spotAt(around.x0 - outset - GAP - half, beside),
      spotAt(around.x1 + outset + GAP + half, beside),
      spotAt(around.x0, over),
      spotAt(around.x1, over),
      spotAt(around.x0, under),
      spotAt(around.x1, under),
    ].filter((box) => !inView || isInFrame(box))
    const box =
      spots.find(
        (spot) => isClearOf(taken, spot) && isClearOf(obstacles, spot)
      ) ??
      spots.find((spot) => isClearOf(taken, spot)) ??
      // Crowded on every side, as on a phone: the free place nearest to it.
      (inView
        ? nearestFree(
            { x: middle, y: (around.y0 + around.y1) / 2 },
            { width: half * 2, height },
            frame,
            taken
          )
        : undefined) ??
      spots[0] ??
      spotAt(top.x, over)
    taken.push(box)
    return { text, box }
  })
}

/** The box of `size` in the frame, clear of `taken`, centred nearest to `at`. */
function nearestFree(
  at: XY,
  { width, height }: Size,
  frame: Box,
  taken: readonly Box[]
): Box | undefined {
  let nearest: Box | undefined
  let least = Infinity
  for (let y0 = frame.y0; y0 + height <= frame.y1; y0 += SEARCH_STEP) {
    for (let x0 = frame.x0; x0 + width <= frame.x1; x0 += SEARCH_STEP) {
      const distance = Math.hypot(x0 + width / 2 - at.x, y0 + height / 2 - at.y)
      if (distance >= least) continue
      const box = { x0, y0, x1: x0 + width, y1: y0 + height }
      if (taken.some((other) => overlaps(box, other))) continue
      nearest = box
      least = distance
    }
  }
  return nearest
}
