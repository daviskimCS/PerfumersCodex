import { describe, expect, it } from 'vitest'

import type { IfraAbsence, RestrictionType, UsageLimit } from '@/lib/types'

import {
  concentrateCeiling,
  divisibleLimit,
  ifraStanding,
  noStandardInForce,
  isCategoryCode,
  limitFor,
  parseLoad,
  parseStoredCategory,
  parseStoredLoads,
} from './product'

/** Made-up figures throughout: no real Standard says any of this. */
function limit(
  categoryId: string,
  maxPct: number | null,
  version: string,
  restrictionType: RestrictionType = 'restriction'
): UsageLimit {
  return {
    categoryId,
    categoryName: `Test Category ${categoryId}`,
    restrictionType,
    maxPct,
    notes: null,
    ifraAmendmentVersion: version,
    verifiedAt: '2001-06-01T00:00:00.000Z',
    sourceId: `source-${version}`,
  }
}

function absence(version: string): IfraAbsence {
  return {
    ifraAmendmentVersion: version,
    verifiedAt: '2001-06-01T00:00:00.000Z',
    notes: null,
    sourceId: `index-${version}`,
  }
}

describe('isCategoryCode', () => {
  it.each([
    ['4', true],
    ['12', true],
    ['5A', true],
    ['10B', true],
    ['', false],
    ['5a', false],
    ['123', false],
    ['4 ', false],
    ['"><script>', false],
    [4, false],
    [null, false],
  ])('%j → %j', (value, expected) => {
    expect(isCategoryCode(value)).toBe(expected)
  })
})

describe('ifraStanding', () => {
  it('is unrecorded with no rows at all', () => {
    expect(ifraStanding([], [])).toEqual({ kind: 'unrecorded' })
  })

  it('is the newest absence when there is no Standard', () => {
    expect(ifraStanding([], [absence('1st'), absence('3rd')])).toEqual({
      kind: 'no-standard',
      absence: absence('3rd'),
    })
  })

  it('is the Standard in force, not one it replaced', () => {
    const standing = ifraStanding(
      [limit('4', 2, '1st'), limit('4', 1, '2nd'), limit('9', 5, '2nd')],
      []
    )
    expect(standing).toEqual({
      kind: 'standard',
      limits: [limit('4', 1, '2nd'), limit('9', 5, '2nd')],
    })
  })

  it('keeps a Standard issued after a verified absence', () => {
    expect(ifraStanding([limit('4', 1, '2nd')], [absence('1st')])).toEqual({
      kind: 'standard',
      limits: [limit('4', 1, '2nd')],
    })
  })

  it('reports no Standard once a newer index no longer lists one', () => {
    expect(ifraStanding([limit('4', 1, '1st')], [absence('2nd')])).toEqual({
      kind: 'no-standard',
      absence: absence('2nd'),
    })
  })

  // Adversarial: a label with no number has no place in the order, and a
  // limit must not be dropped on the strength of an absence that cannot be
  // shown to be newer.
  it('keeps the limits when an amendment cannot be ordered', () => {
    const limits = [limit('4', 1, 'test-amendment')]
    expect(ifraStanding(limits, [absence('2nd')])).toEqual({
      kind: 'standard',
      limits,
    })
    expect(
      ifraStanding([limit('4', 1, '1st')], [absence('test-amendment')])
    ).toEqual({ kind: 'standard', limits: [limit('4', 1, '1st')] })
  })
})

describe('noStandardInForce', () => {
  it.each([
    ['nothing recorded', [], [], false],
    ['checked, and none found', [], ['51st'], true],
    ['checked, under a label with no number', [], ['test-amendment'], true],
    ['a Standard and no check', ['49th'], [], false],
    ['a Standard newer than the check', ['49th', '51st'], ['50th'], false],
    ['a Standard as new as the check', ['51st'], ['51st'], false],
    ['every Standard older than the check', ['9th', '49th'], ['51st'], true],
    ['a Standard that cannot be ordered', ['49th', 'test'], ['51st'], false],
    ['a check that cannot be ordered', ['49th'], ['test'], false],
  ])('%s', (_case, limits, absences, expected) => {
    expect(noStandardInForce(limits, absences)).toBe(expected)
  })
})

describe('limitFor', () => {
  const rows = [limit('4', 1, '1st'), limit('9', 5, '1st')]

  it('finds the row for a category', () => {
    expect(limitFor(rows, '9')).toBe(rows[1])
  })

  it('is null for a category the Standard does not list', () => {
    expect(limitFor(rows, '5A')).toBeNull()
  })

  // Adversarial: two rows for one category means their amendments could not
  // be ordered, so neither is known to be the one in force.
  it('is null when two rows claim the category', () => {
    expect(limitFor([...rows, limit('4', 2, 'other')], '4')).toBeNull()
  })
})

describe('divisibleLimit', () => {
  it.each<[RestrictionType, number | null, number | null]>([
    ['restriction', 4.7, 4.7],
    ['restriction', 0, 0],
    ['restriction', null, null],
    ['prohibition', null, null],
    ['no_restriction', null, null],
    // A specification's figure is a condition on the material itself.
    ['specification', 0.1, null],
  ])('%s at %j → %j', (restrictionType, maxPct, expected) => {
    expect(divisibleLimit({ restrictionType, maxPct })).toBe(expected)
  })
})

describe('parseLoad', () => {
  it.each([
    ['15', '15'],
    [' 15 ', '15'],
    ['12.5', '12.5'],
    ['12,5', '12.5'],
    ['12.', '12'],
    ['.5', '0.5'],
    ['0.750', '0.75'],
    ['015', '15'],
    ['100', '100'],
    ['100.000', '100'],
    ['0.001', '0.001'],
  ])('reads %j as %j', (text, expected) => {
    expect(parseLoad(text)).toBe(expected)
  })

  it.each([
    [''],
    ['0'],
    ['0.000'],
    ['100.001'],
    ['101'],
    ['-5'],
    ['1e2'],
    ['12.5.1'],
    ['1,234.5'],
    ['0.0001'],
    ['fifteen'],
    ['15%'],
    ['١٥'],
  ])('refuses %j', (text) => {
    expect(parseLoad(text)).toBeNull()
  })
})

describe('concentrateCeiling', () => {
  it.each([
    // limit, load, the most of the concentrate, whether that was rounded
    [4.7, '15', '31.3', true],
    [1, '3', '33.3', true],
    [2.4, '3', '80', false],
    [33, '100', '33', false],
    [0.043, '18', '0.238', true],
    [0.0023, '7', '0.0328', true],
    [0.0093, '0.5', '1.86', false],
    [0.0093, '100', '0.0093', false],
    [9.99, '10', '99.9', false],
    [0, '15', '0', false],
    [4.7, '12,5', '37.6', false],
  ])(
    '%j%% in a product at %j%% → %j%% (rounded: %j)',
    (limitPct, load, pct, rounded) => {
      expect(concentrateCeiling(limitPct, load)).toEqual({
        kind: 'share',
        pct,
        rounded,
      })
    }
  )

  // Binary fractions put each of these a hair under the true answer, and a
  // result that is rounded down would then lose its last figure.
  it.each([
    [0.6, '20', '3'],
    [0.3, '10', '3'],
    [0.07, '10', '0.7'],
    [1.1, '11', '10'],
  ])('is exact for %j%% at %j%%', (limitPct, load, pct) => {
    expect(concentrateCeiling(limitPct, load)).toEqual({
      kind: 'share',
      pct,
      rounded: false,
    })
  })

  // 31.36 and 0.2388…: rounding to nearest would print 31.4 and 0.239, and a
  // concentrate made to either would put the product over its limit.
  it('rounds down, never up', () => {
    // 31.36 ends, and is still cut: the figure printed is not the quotient.
    expect(concentrateCeiling(4.704, '15')).toEqual({
      kind: 'share',
      pct: '31.3',
      rounded: true,
    })
    expect(concentrateCeiling(0.043, '18')).toEqual({
      kind: 'share',
      pct: '0.238',
      rounded: true,
    })
  })

  it.each([
    [20, '15'],
    [15, '15'],
    [100, '100'],
    [0.5, '0.5'],
  ])('cannot be reached at %j%% in a product at %j%%', (limitPct, load) => {
    expect(concentrateCeiling(limitPct, load)).toEqual({ kind: 'unreachable' })
  })

  it.each([
    [4.7, ''],
    [4.7, '0'],
    [4.7, 'abc'],
    [4.7, '150'],
    [-1, '15'],
    [Number.NaN, '15'],
    [Number.POSITIVE_INFINITY, '15'],
  ])('is null for %j and %j', (limitPct, load) => {
    expect(concentrateCeiling(limitPct, load)).toBeNull()
  })

  it('does not print a very small limit in exponent form', () => {
    expect(concentrateCeiling(0.0000001, '50')).toEqual({
      kind: 'share',
      pct: '0.0000002',
      rounded: false,
    })
  })
})

describe('parseStoredCategory', () => {
  it.each([
    ['9', '9'],
    ['11B', '11B'],
    [null, null],
    ['', null],
    ['soap', null],
    ['{"category":"9"}', null],
  ])('%j → %j', (raw, expected) => {
    expect(parseStoredCategory(raw)).toBe(expected)
  })
})

describe('parseStoredLoads', () => {
  it('reads back what was stored', () => {
    expect(parseStoredLoads('{"4":"18","9":"3.5"}')).toEqual({
      '4': '18',
      '9': '3.5',
    })
  })

  it.each([[null], [''], ['not json'], ['null'], ['"18"'], ['[["4","18"]]']])(
    'is empty for %j',
    (raw) => {
      expect(parseStoredLoads(raw)).toEqual({})
    }
  )

  it('drops entries that are not a category and a load', () => {
    expect(
      parseStoredLoads(
        JSON.stringify({
          '4': '18',
          soap: '3',
          '9': 3,
          '5A': '0',
          '5B': '250',
          '10A': '12,5',
        })
      )
    ).toEqual({ '4': '18', '10A': '12.5' })
  })

  // Adversarial: JSON.parse makes "__proto__" an ordinary key, and writing
  // it onto the result would not be.
  it('does not take a key that is not a category code', () => {
    const loads = parseStoredLoads(
      '{"__proto__":"5","constructor":"5","4":"18"}'
    )
    expect(loads).toEqual({ '4': '18' })
    expect(Object.getPrototypeOf(loads)).toBe(Object.prototype)
  })

  it('stops at more categories than IFRA has', () => {
    const many = Object.fromEntries(
      Array.from({ length: 99 }, (_, index) => [String(index), '10'])
    )
    expect(Object.keys(parseStoredLoads(JSON.stringify(many)))).toHaveLength(32)
  })
})
