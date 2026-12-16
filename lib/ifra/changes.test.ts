import { describe, expect, it } from 'vitest'

import type { IfraAbsence, RestrictionType, UsageLimit } from '@/lib/types'

import {
  amendmentNumber,
  compareLimits,
  isAffected,
  limitHistory,
  outcomeOf,
  type Amendment,
  type IfraRecord,
} from './changes'

/** Made-up figures throughout: no real Standard says any of this. */
function limit(
  categoryId: string,
  maxPct: number | null,
  version: string,
  overrides: Partial<UsageLimit> = {}
): UsageLimit {
  return {
    categoryId,
    categoryName: `Test Category ${categoryId}`,
    restrictionType: 'restriction',
    maxPct,
    notes: null,
    ifraAmendmentVersion: version,
    verifiedAt: '2001-06-01T00:00:00.000Z',
    sourceId: `source-${version}`,
    ...overrides,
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

const record = (
  usageLimits: UsageLimit[] = [],
  ifraAbsences: IfraAbsence[] = []
): IfraRecord => ({ usageLimits, ifraAbsences })

const SECOND: Amendment = {
  version: '2nd',
  number: 2,
  notifiedAt: '2002-01-15',
}
const SINCE = { verifiedAt: '2002-01-15T09:00:00.000Z' }

describe('amendmentNumber', () => {
  it.each([
    ['51st', 51],
    ['9th', 9],
    ['test-amendment', null],
    ['', null],
  ])('reads %j as %j', (version, number) => {
    expect(amendmentNumber(version)).toBe(number)
  })
})

describe('compareLimits', () => {
  const pair = (
    from: [RestrictionType, number | null],
    to: [RestrictionType, number | null]
  ) =>
    compareLimits(
      [limit('4', from[1], '1st', { restrictionType: from[0] })],
      [limit('4', to[1], '2nd', { restrictionType: to[0] })]
    )[0].direction

  it.each([
    [['restriction', 2], ['restriction', 1], 'tighter'],
    [['restriction', 1], ['restriction', 2], 'looser'],
    [['restriction', 1], ['restriction', 1], 'same'],
    [['restriction', 0], ['prohibition', null], 'tighter'],
    [['prohibition', null], ['restriction', 0.1], 'looser'],
    [['no_restriction', null], ['restriction', 50], 'tighter'],
    [['restriction', 50], ['no_restriction', null], 'looser'],
    [['no_restriction', null], ['no_restriction', null], 'same'],
    [['prohibition', null], ['prohibition', null], 'same'],
    // Same figure under a different kind of rule is still a change.
    [['restriction', 1], ['specification', 1], 'changed'],
    // No figure on one side: a change whose direction is not known.
    [['restriction', 1], ['specification', null], 'changed'],
    [['specification', null], ['prohibition', null], 'changed'],
  ] as const)('%j to %j is %s', (from, to, direction) => {
    expect(pair([...from], [...to])).toBe(direction)
  })

  it('lists a category only one side has', () => {
    const changes = compareLimits(
      [limit('1', 1, '1st'), limit('2', 1, '1st')],
      [limit('2', 1, '2nd'), limit('3', 1, '2nd')]
    )
    expect(changes.map((c) => [c.categoryId, c.direction])).toEqual([
      ['2', 'same'],
      ['3', 'added'],
      ['1', 'removed'],
    ])
  })
})

describe('outcomeOf', () => {
  it('compares a revised Standard with the one it replaced', () => {
    const outcome = outcomeOf(
      record([limit('4', 2, '1st'), limit('4', 1, '2nd')]),
      SECOND
    )
    expect(outcome).toMatchObject({
      kind: 'revised',
      beforeVersion: '1st',
      changes: [{ categoryId: '4', direction: 'tighter' }],
    })
    expect(isAffected(outcome)).toBe(true)
  })

  it('does not call a re-issue with the same limits a change', () => {
    const outcome = outcomeOf(
      record([limit('4', 2, '1st'), limit('4', 2, '2nd')]),
      SECOND
    )
    expect(outcome.kind).toBe('revised')
    expect(isAffected(outcome)).toBe(false)
  })

  it('tells a new Standard from one with no known past', () => {
    const limits = [limit('4', 1, '2nd')]
    const fresh = outcomeOf(record(limits, [absence('1st')]), SECOND)
    expect(fresh).toMatchObject({ kind: 'new', beforeVersion: '1st' })
    expect(isAffected(fresh)).toBe(true)

    const unknownPast = outcomeOf(record(limits), SECOND)
    expect(unknownPast.kind).toBe('issued')
    expect(isAffected(unknownPast)).toBe(false)
  })

  it('reports a withdrawn Standard', () => {
    const outcome = outcomeOf(
      record([limit('4', 1, '1st')], [absence('2nd')]),
      SECOND
    )
    expect(outcome).toMatchObject({ kind: 'withdrawn', beforeVersion: '1st' })
    expect(isAffected(outcome)).toBe(true)
  })

  it('reports a verified absence', () => {
    expect(outcomeOf(record([], [absence('2nd')]), SECOND).kind).toBe(
      'no-standard'
    )
  })

  describe('never mistakes "not checked" for "unchanged"', () => {
    it('carries an older Standard verified on or after the notice', () => {
      expect(
        outcomeOf(record([limit('4', 1, '1st', SINCE)]), SECOND)
      ).toMatchObject({ kind: 'unchanged', standardVersion: '1st' })
    })

    it('does not carry one verified before it', () => {
      expect(outcomeOf(record([limit('4', 1, '1st')]), SECOND)).toEqual({
        kind: 'unchecked',
        lastVersion: '1st',
        hadStandard: true,
      })
    })

    it('does not carry one when only some of its limits were re-verified', () => {
      expect(
        outcomeOf(
          record([limit('3', 1, '1st', SINCE), limit('4', 1, '1st')]),
          SECOND
        ).kind
      ).toBe('unchecked')
    })

    it('does not carry one into an amendment with no known date', () => {
      expect(
        outcomeOf(record([limit('4', 1, '1st', SINCE)]), {
          ...SECOND,
          notifiedAt: null,
        }).kind
      ).toBe('unchecked')
    })

    it('never carries an absence: the newer index was not read', () => {
      expect(
        outcomeOf(record([], [{ ...absence('1st'), ...SINCE }]), SECOND).kind
      ).toBe('unchecked')
    })
  })

  it('looks no further than the amendment asked about', () => {
    expect(outcomeOf(record([limit('4', 1, '3rd')]), SECOND).kind).toBe(
      'unrecorded'
    )
    expect(outcomeOf(record(), SECOND).kind).toBe('unrecorded')
  })

  it('orders amendments by number, not by label', () => {
    const outcome = outcomeOf(
      record([limit('4', 1, '10th'), limit('4', 2, '9th')]),
      { version: '10th', number: 10, notifiedAt: null }
    )
    expect(outcome).toMatchObject({ kind: 'revised', beforeVersion: '9th' })
  })
})

describe('limitHistory', () => {
  it('has no history for one amendment', () => {
    const limits = [limit('3', 1, '1st'), limit('4', 2, '1st')]
    expect(limitHistory(limits)).toEqual({ current: limits, revisions: [] })
  })

  it('keeps the newest Standard and each change that led to it', () => {
    const { current, revisions } = limitHistory([
      limit('4', 3, '1st'),
      limit('4', 2, '2nd'),
      limit('4', 1, '3rd'),
    ])
    expect(current.map((row) => row.maxPct)).toEqual([1])
    expect(revisions.map(({ from, to }) => [from, to])).toEqual([
      ['2nd', '3rd'],
      ['1st', '2nd'],
    ])
  })

  it('sets nothing aside when a label cannot be ordered', () => {
    const limits = [limit('4', 1, 'test-amendment'), limit('4', 2, '1st')]
    expect(limitHistory(limits)).toEqual({ current: limits, revisions: [] })
  })
})
