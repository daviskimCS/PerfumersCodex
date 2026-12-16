import type { Box } from '@/lib/volatility/chart'

/**
 * Pan and zoom arithmetic and the group outlines for the odor map
 * (`components/odor-map.tsx`). Pure, so it is tested without a browser.
 */

export interface Size {
  width: number
  height: number
}

/** On screen = position × zoom + offset. */
export interface View {
  zoom: number
  x: number
  y: number
}

export const WHOLE: View = { zoom: 1, x: 0, y: 0 }
export const MAX_ZOOM = 8

/** Keeps the zoom in range and the map covering its frame. */
export function clampView(view: View, { width, height }: Size): View {
  const zoom = Math.min(MAX_ZOOM, Math.max(1, view.zoom))
  // `+ 0` turns -0 into 0, which React would otherwise print as "-0".
  const within = (offset: number, span: number) =>
    Math.min(0, Math.max(span * (1 - zoom), offset)) + 0
  return { zoom, x: within(view.x, width), y: within(view.y, height) }
}

/** Zooms by `factor` with the frame position (x, y) staying where it is. */
export function zoomAt(
  view: View,
  factor: number,
  x: number,
  y: number,
  size: Size
): View {
  const zoom = Math.min(MAX_ZOOM, Math.max(1, view.zoom * factor))
  const ratio = zoom / view.zoom
  return clampView(
    { zoom, x: x - (x - view.x) * ratio, y: y - (y - view.y) * ratio },
    size
  )
}

/** The view that centres `box` (unzoomed positions) with room around it. */
export function viewOf(box: Box, size: Size, margin: number): View {
  const zoom = Math.min(
    (size.width - margin * 2) / Math.max(box.x1 - box.x0, 1),
    (size.height - margin * 2) / Math.max(box.y1 - box.y0, 1),
    MAX_ZOOM / 2
  )
  return clampView(
    {
      zoom,
      x: size.width / 2 - ((box.x0 + box.x1) / 2) * zoom,
      y: size.height / 2 - ((box.y0 + box.y1) / 2) * zoom,
    },
    size
  )
}

interface XY {
  x: number
  y: number
}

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

export function bounds(points: readonly XY[]): Box {
  return {
    x0: Math.min(...points.map(({ x }) => x)),
    y0: Math.min(...points.map(({ y }) => y)),
    x1: Math.max(...points.map(({ x }) => x)),
    y1: Math.max(...points.map(({ y }) => y)),
  }
}
