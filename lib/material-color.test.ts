import { describe, expect, it } from 'vitest'

import { COLOR_LEVELS, parseColorLevel } from './material-color'

describe('parseColorLevel', () => {
  it('keeps a known level', () => {
    for (const level of COLOR_LEVELS) expect(parseColorLevel(level)).toBe(level)
  })

  it('reads anything else as full', () => {
    for (const stored of [null, undefined, '', 'Soft', 'edge', '{"a":1}']) {
      expect(parseColorLevel(stored)).toBe('full')
    }
  })
})
