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
