/**
 * UMAP (McInnes, Healy & Melville, 2018) for a small corpus: a 2D layout in
 * which points that are close under a given distance sit close together.
 *
 * Written out here rather than taken from a package because the corpus is
 * dozens of materials, not thousands: with every pairwise distance in hand
 * the nearest-neighbour search, the part that makes the real thing large, is
 * a sort. What is left is the algorithm's core, in the paper's order.
 *
 * Deterministic: same distances in, same layout out, in any process. The
 * random choices come from a seeded generator, and nothing reads the clock.
 */

export type Point = readonly [number, number]

/** The paper's parameter: how many neighbours count as "local". */
const NEIGHBORS = 8
const EPOCHS = 300
const NEGATIVE_SAMPLES = 5
const LEARNING_RATE = 1
const SEED = 42

/**
 * The curve 1 / (1 + a·d^2b) that stands in for "connected" in the layout,
 * fitted for min_dist 0.5 and spread 1. A min_dist that large keeps dots
 * apart enough to label.
 */
const A = 0.583
const B = 1.334

/** mulberry32: a 32-bit generator, plenty for choosing samples. */
function generator(seed: number): () => number {
  let state = seed
  return () => {
    state = (state + 0x6d2b79f5) | 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/**
 * Lays `distances` (a symmetric matrix, zero on the diagonal) out in the
 * plane. Axes, orientation and scale carry no meaning.
 */
export function umap(distances: readonly (readonly number[])[]): Point[] {
  const n = distances.length
  if (n === 0) return []
  if (n === 1) return [[0, 0]]
  if (n === 2)
    return [
      [-1, 0],
      [1, 0],
    ]

  const graph = fuzzyGraph(distances, Math.min(NEIGHBORS, n - 1))
  const layout = initialLayout(distances)
  optimize(graph, layout)
  return layout.map(([x, y]) => [x, y])
}

/**
 * Step 1: each point's neighbours, weighted so the nearest counts fully and
 * the rest fade at a rate fitted to how crowded that point's surroundings
 * are; then made symmetric by "either of the two says so".
 */
function fuzzyGraph(
  distances: readonly (readonly number[])[],
  k: number
): number[][] {
  const n = distances.length
  const directed = distances.map((row, i) => {
    const neighbors = row
      .map((distance, j) => ({ distance, j }))
      .filter(({ j }) => j !== i)
      .sort((a, b) => a.distance - b.distance || a.j - b.j)
      .slice(0, k)
    const nearest = neighbors[0]!.distance
    const weightAt = (distance: number, sigma: number) =>
      Math.exp(-Math.max(0, distance - nearest) / sigma)

    // The sigma whose weights sum to log2(k), by bisection.
    const target = Math.log2(Math.max(k, 2))
    let low = 1e-4
    let high = 1e3
    for (let step = 0; step < 64; step += 1) {
      const middle = (low + high) / 2
      const total = neighbors.reduce(
        (sum, { distance }) => sum + weightAt(distance, middle),
        0
      )
      if (total > target) high = middle
      else low = middle
    }
    const weights = new Array<number>(n).fill(0)
    for (const { distance, j } of neighbors)
      weights[j] = weightAt(distance, low)
    return weights
  })
  return directed.map((row, i) =>
    row.map((w, j) => w + directed[j]![i]! - w * directed[j]![i]!)
  )
}

/**
 * Step 2: where the points start. Classical scaling of the same distances
 * (the two leading eigenvectors of the doubly centred squares), so far-apart
 * groups begin on the right sides of each other and the refinement below
 * only has to settle neighbourhoods.
 */
function initialLayout(
  distances: readonly (readonly number[])[]
): [number, number][] {
  const n = distances.length
  const squares = distances.map((row) => row.map((d) => d * d))
  const means = squares.map((row) => row.reduce((a, b) => a + b, 0) / n)
  const mean = means.reduce((a, b) => a + b, 0) / n
  const centred = squares.map((row, i) =>
    row.map((d, j) => -0.5 * (d - means[i]! - means[j]! + mean))
  )

  const random = generator(SEED)
  const axes: number[][] = []
  for (let axis = 0; axis < 2; axis += 1) {
    let vector = Array.from({ length: n }, () => random() - 0.5)
    for (let step = 0; step < 200; step += 1) {
      let next = centred.map((row) =>
        row.reduce((sum, value, j) => sum + value * vector[j]!, 0)
      )
      for (const found of axes) {
        const along = next.reduce((sum, value, i) => sum + value * found[i]!, 0)
        next = next.map((value, i) => value - along * found[i]!)
      }
      const length = Math.hypot(...next)
      if (length < 1e-9) break
      vector = next.map((value) => value / length)
    }
    axes.push(vector)
  }

  // Spread over about ten units, the scale the constants above expect, with
  // a hair of noise so two identical materials do not start on one spot.
  const largest = Math.max(1e-9, ...axes.flat().map(Math.abs))
  return Array.from({ length: n }, (_, i) => [
    (axes[0]![i]! / largest) * 5 + (random() - 0.5) * 1e-2,
    (axes[1]![i]! / largest) * 5 + (random() - 0.5) * 1e-2,
  ])
}

/**
 * Step 3: pull connected points together and push random ones apart, taking
 * smaller steps as it goes. Moves `layout` in place.
 */
function optimize(graph: number[][], layout: [number, number][]): void {
  const n = layout.length
  const random = generator(SEED + 1)
  const edges = graph.flatMap((row, i) =>
    row.flatMap((weight, j) =>
      j !== i && weight > 0 ? [{ i, j, weight }] : []
    )
  )

  const move = (i: number, j: number, rate: number, attract: boolean) => {
    const a = layout[i]!
    const b = layout[j]!
    const dx = a[0] - b[0]
    const dy = a[1] - b[1]
    const squared = dx * dx + dy * dy
    if (attract && squared === 0) return
    const power = squared ** B
    const coefficient = attract
      ? (-2 * A * B * power) / squared / (1 + A * power)
      : (2 * B) / ((0.001 + squared) * (1 + A * power))
    const clip = (value: number) => Math.max(-4, Math.min(4, value)) * rate
    const mx = clip(coefficient * dx)
    const my = clip(coefficient * dy)
    a[0] += mx
    a[1] += my
    if (attract) {
      b[0] -= mx
      b[1] -= my
    }
  }

  for (let epoch = 0; epoch < EPOCHS; epoch += 1) {
    const rate = LEARNING_RATE * (1 - epoch / EPOCHS)
    for (const { i, j, weight } of edges) {
      if (random() > weight) continue
      move(i, j, rate, true)
      for (let sample = 0; sample < NEGATIVE_SAMPLES; sample += 1) {
        const other = Math.floor(random() * n)
        if (other !== i) move(i, other, rate, false)
      }
    }
  }
}
