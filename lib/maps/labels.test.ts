import { describe, expect, it } from 'vitest'

import { hitRadii, overlaps, placeLabels, TAG_PAD } from './labels'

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

describe('placeLabels with a tag', () => {
  const bounds = { x0: 0, y0: 0, x1: 500, y1: 300 }

  it('gives the tag its padding, clear of its own dot', () => {
    const [label] = placeLabels(
      [{ x: 100, y: 100, r: 5, text: 'Coumarin', pad: TAG_PAD }],
      12,
      bounds
    )
    // The dot ends at 105, the gap is 4, and the text starts 5 inside the tag.
    expect(label!.box.x0).toBeCloseTo(109)
    expect(label!.box.x1).toBeCloseTo(109 + 8 * 7.2 + 10)
    expect(label!.box.y1 - label!.box.y0).toBeCloseTo(12 + 6)
    expect(label!.x).toBeCloseTo(114)
  })

  it('hides a tag where the plain name would just fit', () => {
    const tight = { x0: 0, y0: 0, x1: 62, y1: 100 }
    const point = { x: 31, y: 50, r: 5, text: 'Coumarin' }
    expect(placeLabels([point], 12, tight)[0]!.visible).toBe(true)
    expect(
      placeLabels([{ ...point, pad: TAG_PAD }], 12, tight)[0]!.visible
    ).toBe(false)
  })

  it('hides a name wider than the map instead of running off it', () => {
    const phone = { x0: 44, y0: 12, x1: 328, y1: 352 }
    const [label] = placeLabels(
      [{ x: 186, y: 180, r: 7, text: 'x'.repeat(60), pad: TAG_PAD }],
      11,
      phone,
      [],
      { clearance: 5.5, shiftIntoBounds: true }
    )
    expect(label!.visible).toBe(false)
  })

  it('never lets two tags touch', () => {
    const placed = placeLabels(
      Array.from({ length: 8 }, (_, index) => ({
        x: 200 + index * 12,
        y: 150 + (index % 3) * 14,
        r: 6.5,
        text: `Material ${index}`,
        pad: TAG_PAD,
      })),
      12,
      bounds
    ).filter(({ visible }) => visible)
    expect(placed.length).toBeGreaterThan(1)
    placed.forEach((a, index) =>
      placed.slice(index + 1).forEach((b) => {
        expect(overlaps(a.box, b.box)).toBe(false)
      })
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
