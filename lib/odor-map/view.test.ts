import { describe, expect, it } from 'vitest'

import { clampView, convexHull, MAX_ZOOM, viewOf, WHOLE, zoomAt } from './view'

const SIZE = { width: 900, height: 600 }

describe('zoomAt', () => {
  it('keeps the point under the pointer where it is', () => {
    const view = zoomAt(WHOLE, 2, 300, 200, SIZE)
    expect(view.zoom).toBe(2)
    expect(300 * view.zoom + view.x).toBeCloseTo(300)
    expect(200 * view.zoom + view.y).toBeCloseTo(200)
  })

  it('stops at the whole map and at the closest zoom', () => {
    expect(zoomAt(WHOLE, 0.1, 300, 200, SIZE)).toEqual(WHOLE)
    expect(zoomAt(WHOLE, 1000, 300, 200, SIZE).zoom).toBe(MAX_ZOOM)
  })
})

describe('clampView', () => {
  it('never pans the map off its frame', () => {
    expect(clampView({ zoom: 2, x: 50, y: -5000 }, SIZE)).toEqual({
      zoom: 2,
      x: 0,
      y: -600,
    })
  })
})

describe('viewOf', () => {
  it('centres a box and fits it with its margin', () => {
    const view = viewOf({ x0: 400, y0: 250, x1: 600, y1: 350 }, SIZE, 50)
    expect(500 * view.zoom + view.x).toBeCloseTo(450)
    expect(300 * view.zoom + view.y).toBeCloseTo(300)
    expect(200 * view.zoom).toBeLessThanOrEqual(800)
  })

  it('does not zoom without limit into a single point', () => {
    const view = viewOf({ x0: 5, y0: 5, x1: 5, y1: 5 }, SIZE, 50)
    expect(view.zoom).toBeLessThanOrEqual(MAX_ZOOM)
  })
})

describe('convexHull', () => {
  it('drops the points inside', () => {
    const corners = [
      { x: 0, y: 0 },
      { x: 4, y: 0 },
      { x: 4, y: 4 },
      { x: 0, y: 4 },
    ]
    const hull = convexHull([...corners, { x: 2, y: 2 }, { x: 2, y: 0 }])
    expect(hull).toHaveLength(4)
    expect(hull).toEqual(expect.arrayContaining(corners))
  })

  it('returns a pair as it is', () => {
    expect(
      convexHull([
        { x: 3, y: 1 },
        { x: 1, y: 2 },
      ])
    ).toHaveLength(2)
  })
})
