import { describe, expect, it } from 'vitest'

import { dosageRange } from '@/lib/dosage-range'

describe('dosageRange', () => {
  it.each([
    ['both bounds', 1, 15, '1–15%'],
    ['only a minimum', 1, null, 'from 1%'],
    ['only a maximum', null, 20, 'up to 20%'],
    ['a minimum of zero, which is a bound', 0, 0.5, '0–0.5%'],
    ['neither bound', null, null, null],
  ])('prints %s', (_case, typicalPctMin, typicalPctMax, expected) => {
    // Whole-string matches: the phrase must never name a base the source
    // does not state.
    expect(dosageRange({ typicalPctMin, typicalPctMax })).toBe(expected)
  })
})
