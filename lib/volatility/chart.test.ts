import { describe, expect, it } from 'vitest'

import {
  formatLogp,
  hitRadii,
  niceTicks,
  placeLabels,
  scale,
} from '@/lib/volatility/chart'

describe('niceTicks', () => {
  it('frames the data in whole steps of 1, 2 or 5 × 10^k', () => {
    // The eight structures in the corpus today span 140–278 g/mol.
    const ticks = niceTicks(140.22, 278.4, 7, 40)
    expect(ticks.min).toBeLessThanOrEqual(140.22)
    expect(ticks.max).toBeGreaterThanOrEqual(278.4)
    expect(ticks.values).toEqual([
      120, 140, 160, 180, 200, 220, 240, 260, 280, 300,
    ])
  })

  it('widens a single point to the minimum span instead of a zero-width axis', () => {
    const ticks = niceTicks(4.5183, 4.5183, 6, 2)
    expect(ticks.max - ticks.min).toBeGreaterThanOrEqual(2)
    expect(ticks.values.length).toBeGreaterThan(2)
  })

  it('prints decimal steps without floating-point drift', () => {
    const ticks = niceTicks(1.6, 2.2, 6, 0.5)
    for (const value of ticks.values) {
      expect(String(value)).toMatch(/^-?\d+(\.\d{1,2})?$/)
    }
  })
})

describe('scale', () => {
  it('maps the domain ends onto the range ends, including a reversed y range', () => {
    expect(scale(0, [0, 10], [400, 0])).toBe(400)
    expect(scale(10, [0, 10], [400, 0])).toBe(0)
    expect(scale(5, [0, 10], [400, 0])).toBe(200)
  })
})

describe('placeLabels', () => {
  const bounds = { x0: 0, y0: 0, x1: 500, y1: 300 }

  it('puts a lone label to the right of its dot', () => {
    const [label] = placeLabels(
      [{ x: 100, y: 100, r: 5, text: 'Coumarin' }],
      12,
      bounds
    )
    expect(label).toMatchObject({ anchor: 'start', visible: true })
    expect(label!.x).toBeGreaterThan(105)
  })

  it('flips left at the right edge rather than running off the plot', () => {
    const [label] = placeLabels(
      [{ x: 490, y: 100, r: 5, text: 'Civetone' }],
      12,
      bounds
    )
    expect(label).toMatchObject({ anchor: 'end', visible: true })
  })

  it('gives the first point priority and moves a colliding neighbour', () => {
    const [first, second] = placeLabels(
      [
        { x: 100, y: 100, r: 5, text: 'Iso E Super' },
        { x: 104, y: 102, r: 5, text: 'Javanol' },
      ],
      12,
      bounds
    )
    expect(first).toMatchObject({ anchor: 'start', visible: true })
    expect(second!.anchor).not.toBe('start')
  })

  it('hides a label that fits nowhere instead of overlapping', () => {
    // A tight cluster: five dots on top of each other cannot all be labelled.
    const cluster = Array.from({ length: 5 }, (_, index) => ({
      x: 250,
      y: 150 + index,
      r: 5,
      text: `Material ${index}`,
    }))
    const placed = placeLabels(cluster, 12, bounds)
    expect(placed[0]!.visible).toBe(true)
    expect(placed.some((label) => !label.visible)).toBe(true)
  })

  it('gives a crowded-out point its short text instead, clear of every dot', () => {
    const points = [
      {
        x: 250,
        y: 150,
        r: 5,
        text: 'A very long material name',
        shortText: '1',
      },
      {
        x: 262,
        y: 150,
        r: 5,
        text: 'Another very long name here',
        shortText: '2',
      },
      {
        x: 256,
        y: 160,
        r: 5,
        text: 'A third very long name here',
        shortText: '3',
      },
      {
        x: 256,
        y: 140,
        r: 5,
        text: 'A fourth very long name here',
        shortText: '4',
      },
      {
        x: 270,
        y: 142,
        r: 5,
        text: 'A fifth very long name here',
        shortText: '5',
      },
    ]
    const placed = placeLabels(points, 12, {
      x0: 150,
      y0: 100,
      x1: 400,
      y1: 200,
    })
    const hidden = placed.filter((label) => !label.visible)
    expect(hidden.length).toBeGreaterThan(0)
    expect(hidden.some((label) => label.short !== undefined)).toBe(true)
    // A label that fits keeps its name and needs no number.
    const [lone] = placeLabels(
      [{ x: 100, y: 100, r: 5, text: 'Coumarin', shortText: '1' }],
      12,
      bounds
    )
    expect(lone!.short).toBeUndefined()
  })
})

describe('placeLabels with a clearance', () => {
  // The odor map on a phone: Iso E Super's dot by the frame's left edge with
  // Ambroxan's 54px to its right (review of 17 Dec 2026).
  const frame = { x0: 4, y0: 4, x1: 336, y1: 436 }
  const points = [
    { x: 34, y: 200, r: 6.5, text: 'Iso E Super' },
    { x: 88, y: 200, r: 6.5, text: 'Ambroxan' },
  ]
  const charWidth = 11 * 0.6

  it('without one, leaves a name trailing under the neighbour', () => {
    const [iso] = placeLabels(points, 11, frame)
    expect(iso).toMatchObject({ anchor: 'start', visible: true })
    expect(iso!.x + 'Iso E Super'.length * charWidth).toBeGreaterThan(88)
  })

  it('slides the name in from the edge, short of the neighbour’s dot', () => {
    const [iso, ambroxan] = placeLabels(points, 11, frame, [], {
      clearance: 8,
      shiftIntoBounds: true,
    })
    expect(iso).toMatchObject({ x: 4, anchor: 'start', visible: true })
    const end = iso!.x + 'Iso E Super'.length * charWidth
    expect(end).toBeGreaterThan(34)
    expect(end).toBeLessThan(88 - 6.5)
    expect(ambroxan).toMatchObject({ visible: true })
  })

  it('does not cost a crowded row any of its labels', () => {
    const crowded = Array.from({ length: 6 }, (_, index) => ({
      x: 40 + index * 30,
      y: 40,
      r: 6.5,
      text: `Material ${index}`,
    }))
    const plain = placeLabels(crowded, 11, frame)
    const cleared = placeLabels(crowded, 11, frame, [], { clearance: 8 })
    expect(cleared.filter((label) => label.visible).length).toBe(
      plain.filter((label) => label.visible).length
    )
  })
})

describe('hitRadii', () => {
  it('uses the full radius for a point with room around it', () => {
    expect(
      hitRadii(
        [
          { x: 0, y: 0 },
          { x: 100, y: 0 },
        ],
        14
      )
    ).toEqual([14, 14])
  })

  it('stops half way to the nearest neighbour, so no two targets overlap', () => {
    const points = [
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 30, y: 0 },
    ]
    const radii = hitRadii(points, 14)
    expect(radii).toEqual([5, 5, 10])
  })
})

describe('formatLogp', () => {
  it('prints two decimals, keeping trailing zeros so the column aligns', () => {
    expect(formatLogp(4.5183)).toBe('4.52')
    expect(formatLogp(3.1)).toBe('3.10')
    expect(formatLogp(-1.256)).toBe('-1.26')
    expect(formatLogp(-0.004)).toBe('0.00')
  })
})
