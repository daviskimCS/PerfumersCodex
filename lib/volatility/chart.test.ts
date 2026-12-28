import { describe, expect, it } from 'vitest'

import { niceTicks, scale } from '@/lib/volatility/chart'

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
