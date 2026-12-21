/**
 * Class highlights on the stored 2D structure: which parts of the drawing a
 * chemical class tints when its chip is pressed on a material page.
 *
 * RDKit tags every path it draws with the atoms it belongs to. A bond is
 * `class='bond-3 atom-3 atom-4'` (one path per stroke, so a double bond is
 * two), and a heteroatom label is `class='atom-11'` (one path per glyph, so
 * an OH is two). Carbons in a skeletal drawing have no glyph: a carbon shows
 * only through its bonds. So a class is drawn as the bonds whose two atoms
 * both matched, plus the labels of the matched atoms that have one. That
 * also covers a one-atom pattern such as "any ring of twelve atoms or more",
 * whose matches carry no bonds of their own but whose atoms together are the
 * whole ring.
 *
 * The class is drawn as bold copies of those paths, laid over the drawing
 * (`components/material/class-highlights.tsx`). A bold stroke is wider and
 * its round end reaches further than the stroke RDKit drew, so the copy of a
 * bond that stops at a letter is pulled back from it (`clearOfLabels`).
 *
 * Pure and DOM-free, so Vitest checks it against real RDKit drawings; the
 * client component applies it to the inlined SVG. The stored drawing, and
 * so the review fingerprint, never changes.
 */

import type { ChemicalClassMatch, StructureDrawing } from '@/lib/types'

/**
 * True when the drawing element with this `class` attribute belongs to the
 * highlighted part of the molecule. Anything that is neither a bond nor a
 * single atom's label (a stereo note, an unknown RDKit addition) is never
 * highlighted, which leaves it dimmed with the rest of the drawing.
 */
export function isHighlighted(
  classAttribute: string,
  atoms: ReadonlySet<number>
): boolean {
  const tokens = classAttribute.trim().split(/\s+/)
  const atomIndices: number[] = []
  let isBond = false
  for (const token of tokens) {
    if (/^bond-\d+$/.test(token)) isBond = true
    else {
      const atom = /^atom-(\d+)$/.exec(token)
      if (atom === null) return false
      atomIndices.push(Number(atom[1]))
    }
  }
  if (isBond) {
    return (
      atomIndices.length === 2 && atomIndices.every((atom) => atoms.has(atom))
    )
  }
  return atomIndices.length === 1 && atoms.has(atomIndices[0])
}

/**
 * The matches a page may draw on this drawing: only those computed by the
 * RDKit that drew it, because atom numbering is RDKit's own and the seed
 * writes both in one pass. A drawing and a classification from different
 * runs (a partial re-seed, an RDKit upgrade half applied) give the page no
 * toggles at all, never a tint on the wrong atoms.
 */
export function drawableMatches(
  structure: StructureDrawing | null,
  matches: readonly ChemicalClassMatch[]
): ChemicalClassMatch[] {
  if (structure === null) return []
  return matches.filter(
    (match) =>
      match.rdkitVersion === structure.rdkitVersion && match.atoms.length > 0
  )
}

/**
 * The width of a highlighted bond, in the drawing's own units (a 640 by 480
 * viewBox). The component hands it to the CSS as `--highlight-stroke`, and
 * `clearOfLabels` pulls a bond back by half of it, so the two cannot drift.
 */
export const HIGHLIGHT_STROKE = 10

/** One element of the drawing, as read off the inlined SVG. */
export interface DrawnPath {
  /** Its `class` attribute. */
  classAttribute: string
  /** Its `d` attribute; empty for an element that is not a path. */
  d: string
}

interface Box {
  minX: number
  minY: number
  maxX: number
  maxY: number
}

/**
 * Where each labelled atom's letters sit: atom index → the box around every
 * glyph tagged with that atom alone. RDKit writes a glyph with absolute
 * coordinates only (M, L, Q, Z), so the box around its points and control
 * points holds the glyph. A carbon in a skeletal drawing has no entry.
 */
export function labelBoxes(paths: readonly DrawnPath[]): Map<number, Box> {
  const boxes = new Map<number, Box>()
  for (const { classAttribute, d } of paths) {
    const atom = /^atom-(\d+)$/.exec(classAttribute.trim())
    if (atom === null) continue
    const numbers = (d.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number)
    if (numbers.length === 0 || numbers.length % 2 !== 0) continue
    const index = Number(atom[1])
    const box = boxes.get(index) ?? {
      minX: Infinity,
      minY: Infinity,
      maxX: -Infinity,
      maxY: -Infinity,
    }
    for (let i = 0; i < numbers.length; i += 2) {
      box.minX = Math.min(box.minX, numbers[i])
      box.maxX = Math.max(box.maxX, numbers[i])
      box.minY = Math.min(box.minY, numbers[i + 1])
      box.maxY = Math.max(box.maxY, numbers[i + 1])
    }
    boxes.set(index, box)
  }
  return boxes
}

const LINE =
  /^\s*M\s*(-?\d+(?:\.\d+)?)[\s,]+(-?\d+(?:\.\d+)?)\s*L\s*(-?\d+(?:\.\d+)?)[\s,]+(-?\d+(?:\.\d+)?)\s*$/

/**
 * The `d` of a bond's bold copy: the bond's own line, with each end that
 * stops at a letter pulled back by `pull`, the distance a round end of the
 * bold stroke reaches past the line. The bold copy then ends where RDKit
 * ended the bond, and keeps the gap RDKit left before the letter.
 *
 * An end stops at a letter when it is nearer to the box of one of the
 * bond's own labelled atoms than half the line's length. RDKit draws a bond
 * to a heteroatom as two halves, one per colour; the half on the carbon's
 * side ends at the middle of the bond, a whole half-bond from the letter, so
 * it is left alone and the two halves still meet. An end at a carbon is
 * left alone too: there the round ends of neighbouring bonds make the joint.
 *
 * Anything that is not one straight line (a filled wedge, a wavy bond) is
 * returned as it is.
 */
export function clearOfLabels(
  path: DrawnPath,
  boxes: ReadonlyMap<number, Box>,
  pull: number = HIGHLIGHT_STROKE / 2
): string {
  const line = LINE.exec(path.d)
  if (line === null) return path.d
  const labels = [
    ...path.classAttribute.matchAll(/(?:^|\s)atom-(\d+)(?=\s|$)/g),
  ]
    .map((found) => boxes.get(Number(found[1])))
    .filter((box) => box !== undefined)
  if (labels.length === 0) return path.d

  const ends = [
    [Number(line[1]), Number(line[2])],
    [Number(line[3]), Number(line[4])],
  ]
  const length = Math.hypot(ends[1][0] - ends[0][0], ends[1][1] - ends[0][1])
  if (length === 0) return path.d
  // Never more than a third from each end: a short bond keeps a body.
  const step = Math.min(pull, length / 3) / length

  const pulled = ends.map((point, end) => {
    const [x, y] = point
    const atLabel = labels.some(
      (box) =>
        Math.hypot(
          Math.max(box.minX - x, 0, x - box.maxX),
          Math.max(box.minY - y, 0, y - box.maxY)
        ) <
        length / 2
    )
    if (!atLabel) return point
    const [otherX, otherY] = ends[1 - end]
    return [x + (otherX - x) * step, y + (otherY - y) * step]
  })
  if (pulled.every((point, end) => point === ends[end])) return path.d

  const [[x1, y1], [x2, y2]] = pulled
  return `M ${round(x1)},${round(y1)} L ${round(x2)},${round(y2)}`
}

/** One decimal place, as RDKit writes its own coordinates. */
function round(value: number): string {
  return (Math.round(value * 10) / 10).toFixed(1)
}
