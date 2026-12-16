import { combineCitedOdors } from '@/lib/cited-odors'
import { wordOf } from '@/lib/odor-words'
import type { CitedOdor } from '@/lib/types'

import { umap, type Point } from './umap'

/**
 * The odor map: published materials laid out so that those whose sources use
 * the same words sit together. Pure and database-free.
 *
 * What it may say is bounded by AGENTS.md. A position is computed from the
 * words sources print, combined exactly as a material page combines them
 * (`combineCitedOdors`, and the maker's list of word forms), and nothing
 * else: no two different words are treated as alike, however alike they
 * smell, and a group is named only by a word its members' sources print.
 */

export interface OdorMapInput {
  slug: string
  canonicalName: string
  citedOdors: CitedOdor[]
}

export interface OdorMapPoint {
  slug: string
  canonicalName: string
  /** 0–1 across the wider side of the map, the other side to scale. */
  x: number
  y: number
  /** Index into `groups`, or null when nothing is close enough. */
  group: number | null
  /** Its words as its page prints them, the most shared by its sources first. */
  terms: string[]
}

export interface OdorMapGroup {
  /** The word that most sets the group apart, as its members' sources print it. */
  label: string
  /** How many members' sources use that word. */
  labelCount: number
  /** Indexes into `points`. */
  members: number[]
}

export interface OdorMap {
  points: OdorMapPoint[]
  /** Largest first. */
  groups: OdorMapGroup[]
  /** Width over height of the laid-out points' bounding box. */
  aspect: number
}

/** Below this a layout of neighbourhoods has no neighbourhoods to show. */
export const MIN_MAP_POINTS = 4

/**
 * Two groups join while the average distance between their members is under
 * this. 1 means no word in common, so a group's members share words, on
 * average, well beyond one common one. Chosen on the real corpus of fifty:
 * 0.75 leaves twenty materials alone, 0.9 starts merging musks with ambers.
 */
const GROUP_DISTANCE = 0.85

interface Word {
  /** The maker's head word, which is what materials are compared by. */
  key: string
  /** The form this material's page prints. */
  term: string
  sources: number
}

/** One minus the cosine of the angle between two unit vectors. */
function distance(a: Map<string, number>, b: Map<string, number>): number {
  let dot = 0
  for (const [key, value] of a) dot += value * (b.get(key) ?? 0)
  return Math.min(1, Math.max(0, 1 - dot))
}

/**
 * Each material as a unit vector over words. A word counts for more when
 * more of the material's sources use it, and for less the more materials
 * carry it: "sweet", on a third of the corpus, says little about nearness.
 */
function vectorsOf(materials: Word[][]): Map<string, number>[] {
  const carriers = new Map<string, number>()
  for (const words of materials) {
    for (const { key } of words) carriers.set(key, (carriers.get(key) ?? 0) + 1)
  }
  return materials.map((words) => {
    const weights = words.map(({ key, sources }): [string, number] => [
      key,
      (1 + Math.log(sources)) *
        Math.log((1 + materials.length) / carriers.get(key)!),
    ])
    const length = Math.hypot(...weights.map(([, weight]) => weight)) || 1
    return new Map(weights.map(([key, weight]) => [key, weight / length]))
  })
}

/**
 * Average-linkage clustering of the distances themselves, not of the drawn
 * positions, so a group is a fact about words and not about the layout.
 * Returns only groups of two or more.
 */
function groupsOf(distances: number[][]): number[][] {
  const groups = distances.map((_, index) => [index])
  for (;;) {
    let best = GROUP_DISTANCE
    let pair: [number, number] | null = null
    for (let i = 0; i < groups.length; i += 1) {
      for (let j = i + 1; j < groups.length; j += 1) {
        let total = 0
        for (const a of groups[i]!) {
          for (const b of groups[j]!) total += distances[a]![b]!
        }
        const average = total / (groups[i]!.length * groups[j]!.length)
        if (average < best) {
          best = average
          pair = [i, j]
        }
      }
    }
    if (pair === null) break
    groups[pair[0]]!.push(...groups[pair[1]]!)
    groups.splice(pair[1], 1)
  }
  return groups
    .filter((members) => members.length > 1)
    .map((members) => members.sort((a, b) => a - b))
    .sort((a, b) => b.length - a.length || a[0]! - b[0]!)
}

/** The word most over-represented in a group, in its commonest printed form. */
function nameGroup(
  members: number[],
  materials: Word[][]
): Pick<OdorMapGroup, 'label' | 'labelCount'> {
  const carriers = (key: string, among: Word[][]) =>
    among.filter((words) => words.some((word) => word.key === key)).length
  const inside = members.map((index) => materials[index]!)
  const [best] = [...new Set(inside.flat().map((word) => word.key))]
    .map((key) => {
      const count = carriers(key, inside)
      const share = count / inside.length
      const overall = carriers(key, materials) / materials.length
      return { key, count, lift: share - overall }
    })
    .sort(
      (a, b) => b.lift - a.lift || b.count - a.count || (a.key < b.key ? -1 : 1)
    )

  const forms = new Map<string, number>()
  for (const { key, term } of inside.flat()) {
    if (key === best!.key) forms.set(term, (forms.get(term) ?? 0) + 1)
  }
  const [[label]] = [...forms].sort(
    ([a, aCount], [b, bCount]) => bCount - aCount || (a < b ? -1 : 1)
  )
  return { label, labelCount: best!.count }
}

/** Positions onto 0–1 by the wider side, keeping the layout's proportions. */
function fit(layout: Point[]): { points: Point[]; aspect: number } {
  const xs = layout.map(([x]) => x)
  const ys = layout.map(([, y]) => y)
  const [left, top] = [Math.min(...xs), Math.min(...ys)]
  const width = Math.max(...xs) - left
  const height = Math.max(...ys) - top
  // Lie the longer side across: orientation means nothing, screens are wide.
  const turn = height > width
  const span = Math.max(width, height, 1e-9)
  return {
    points: layout.map(([x, y]) =>
      turn
        ? [(y - top) / span, (x - left) / span]
        : [(x - left) / span, (y - top) / span]
    ),
    aspect: span / Math.max(Math.min(width, height), span * 0.05),
  }
}

/**
 * The last map built and what it was built from. The work is about 70 ms for
 * fifty materials and changes only when the published set or its quotes do.
 * This is not a cache over the database, which AGENTS.md rules out: the
 * caller reads fresh rows every time, and any difference in them rebuilds.
 */
let last: { key: string; map: OdorMap } | null = null

export function buildOdorMap(materials: readonly OdorMapInput[]): OdorMap {
  const key = JSON.stringify(materials)
  if (last?.key !== key) last = { key, map: layOut(materials) }
  return last.map
}

function layOut(materials: readonly OdorMapInput[]): OdorMap {
  // Sorted so the layout depends on the set of materials, not on the order
  // a query happened to return them in.
  const plotted = materials
    .filter((material) => material.citedOdors.length > 0)
    .sort((a, b) => (a.slug < b.slug ? -1 : 1))
  const words = plotted.map((material) =>
    combineCitedOdors(material.citedOdors).map(({ term, sourceIds }): Word => ({
      key: wordOf(term),
      term,
      sources: sourceIds.length,
    }))
  )
  const vectors = vectorsOf(words)
  const distances = vectors.map((a, i) =>
    vectors.map((b, j) => (i === j ? 0 : distance(a, b)))
  )
  const groups = groupsOf(distances).map((members) => ({
    ...nameGroup(members, words),
    members,
  }))
  const { points, aspect } = fit(umap(distances))

  return {
    points: plotted.map((material, index) => {
      const group = groups.findIndex(({ members }) => members.includes(index))
      return {
        slug: material.slug,
        canonicalName: material.canonicalName,
        x: points[index]![0],
        y: points[index]![1],
        group: group === -1 ? null : group,
        terms: words[index]!.map(({ term }) => term),
      }
    }),
    groups,
    aspect,
  }
}
