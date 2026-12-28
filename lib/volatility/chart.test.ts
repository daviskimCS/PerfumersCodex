import { describe, expect, it } from 'vitest'

import { niceTicks, scale, ticksInView } from '@/lib/volatility/chart'

describe('niceTicks', () => {
  it('frames the data in whole steps of 1, 2 or 5 × 10^k', () => {
    // The eight structures in the corpus today span 140–278 g/mol.
    const ticks = niceTicks(140.22, 278.4, 7, 40)
    expect(ticks.min).toBeLessThanOrEqual(140.22)
    expect(ticks.max).toBeGreaterThanOrEqual(278.4)
    expect(ticks.values).toEqual([
      120, 140, 160, 180, 200, 220, 240, 260, 280, 300,
    ])
    expect(ticks.step).toBe(20)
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

describe('ticksInView', () => {
  it('keeps the whole map’s steps when it is not zoomed', () => {
    expect(ticksInView(80, 300, 20, 1)).toEqual([
      80, 100, 120, 140, 160, 180, 200, 220, 240, 260, 280, 300,
    ])
  })

  it('steps finer as the map zooms, only over what is in view', () => {
    expect(ticksInView(131, 158, 20, 4)).toEqual([135, 140, 145, 150, 155])
  })

  it('still prints several values, without drift, at the closest zoom', () => {
    expect(ticksInView(2.03, 2.78, 1, 8)).toEqual([
      2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 2.7,
    ])
  })
})
