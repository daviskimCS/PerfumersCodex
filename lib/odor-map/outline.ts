import type { XY } from '@/lib/maps/view'

/** The smallest convex outline around `points` (Andrew's monotone chain). */
export function convexHull(points: readonly XY[]): XY[] {
  const sorted = [...points].sort((a, b) => a.x - b.x || a.y - b.y)
  if (sorted.length < 3) return sorted
  const turn = (o: XY, a: XY, b: XY) =>
    (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x)
  const half = (run: XY[]) => {
    const chain: XY[] = []
    for (const point of run) {
      while (
        chain.length > 1 &&
        turn(chain.at(-2)!, chain.at(-1)!, point) <= 0
      ) {
        chain.pop()
      }
      chain.push(point)
    }
    return chain.slice(0, -1)
  }
  return [...half(sorted), ...half(sorted.reverse())]
}
