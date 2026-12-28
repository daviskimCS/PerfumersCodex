import { describe, expect, it } from 'vitest'

import { overlaps } from '@/lib/maps/labels'

import { placeGroupLabels } from './group-labels'

describe('placeGroupLabels', () => {
  const frame = { x0: 4, y0: 4, x1: 896, y1: 636 }
  const style = { font: 15, outset: 18 }
  const at = [{ x: 200, y: 200 }]

  it('puts a word over its group', () => {
    const [word] = placeGroupLabels(
      [{ text: 'musk', dots: at }],
      style,
      frame,
      []
    )
    expect(word!.box.y1).toBeLessThanOrEqual(200 - 18)
  })

  it('goes beside the group when above and below are taken', () => {
    const [word] = placeGroupLabels(
      [{ text: 'musk', dots: at }],
      style,
      frame,
      [
        { x0: 0, y0: 150, x1: 900, y1: 180 },
        { x0: 0, y0: 220, x1: 900, y1: 250 },
      ]
    )
    expect(word!.box.y0).toBeGreaterThan(180)
    expect(word!.box.y1).toBeLessThan(220)
  })

  it('never prints one word over another, even with no spot clear of dots', () => {
    const [rose, jasmine] = placeGroupLabels(
      [
        { text: 'rose', dots: at },
        { text: 'jasmine', dots: at },
      ],
      style,
      frame,
      [{ x0: 0, y0: 0, x1: 900, y1: 640 }]
    )
    expect(overlaps(rose!.box, jasmine!.box)).toBe(false)
  })

  it('finds room for every word of a crowd on a phone', () => {
    const phone = { x0: 4, y0: 4, x1: 336, y1: 436 }
    const words = placeGroupLabels(
      Array.from({ length: 14 }, (_, index) => ({
        text: 'aldehydic',
        dots: [{ x: 250 + (index % 3) * 8, y: 200 + index * 2 }],
      })),
      { font: 13, outset: 13 },
      phone,
      []
    )
    words.forEach((a, index) => {
      expect(a.box.y0).toBeGreaterThanOrEqual(phone.y0)
      expect(a.box.y1).toBeLessThanOrEqual(phone.y1)
      words.slice(index + 1).forEach((b) => {
        expect(overlaps(a.box, b.box)).toBe(false)
      })
    })
  })

  it('never covers what must stay in view, crowded or not', () => {
    const phone = { x0: 4, y0: 4, x1: 336, y1: 436 }
    // A marked dot's ring and its name, with every group hard around them.
    const kept = [
      { x0: 158, y0: 198, x1: 178, y1: 218 },
      { x0: 182, y0: 199, x1: 260, y1: 217 },
    ]
    // Dots over the whole frame, so that no spot is clear of them.
    const crowd = Array.from({ length: 400 }, (_, index) => ({
      x0: (index % 20) * 17,
      y0: Math.floor(index / 20) * 22,
      x1: (index % 20) * 17 + 10,
      y1: Math.floor(index / 20) * 22 + 10,
    }))
    for (const count of [1, 14]) {
      const words = placeGroupLabels(
        Array.from({ length: count }, (_, index) => ({
          text: 'aldehydic',
          dots: [{ x: 160 + (index % 3) * 8, y: 225 + index * 2 }],
        })),
        { font: 13, outset: 13 },
        phone,
        crowd,
        kept
      )
      for (const { box } of words) {
        for (const other of kept) expect(overlaps(box, other)).toBe(false)
      }
    }
  })

  it('leaves the word of a group out of view out of view', () => {
    const [word] = placeGroupLabels(
      [{ text: 'musk', dots: [{ x: -500, y: -500 }] }],
      style,
      frame,
      []
    )
    expect(word!.box.y1).toBeLessThan(frame.y0)
  })
})
