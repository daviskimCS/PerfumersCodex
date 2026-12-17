import { describe, expect, it } from 'vitest'

import type { IfraAbsence, RestrictionType, UsageLimit } from '@/lib/types'

import type { IfraRecord } from './changes'
import { limitPlace, orderByLimit, pageOfGroups } from './limit-order'

/** Made-up figures throughout: no real Standard says any of this. */
function limit(
  categoryId: string,
  maxPct: number | null,
  version = '1st',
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

interface TestMaterial extends IfraRecord {
  name: string
}

function material(
  name: string,
  usageLimits: UsageLimit[],
  ifraAbsences: IfraAbsence[] = []
): TestMaterial {
  return { name, usageLimits, ifraAbsences }
}

/** The order as a reader sees it: each group's kind, then its names. */
function read(materials: TestMaterial[], categoryId = '4') {
  return orderByLimit(materials, categoryId).map(
    ({ kind, entries }) =>
      [kind, entries.map((entry) => entry.material.name)] as const
  )
}

describe('limitPlace', () => {
  const place = (usageLimits: UsageLimit[], absences: IfraAbsence[] = []) =>
    limitPlace({ usageLimits, ifraAbsences: absences }, '4')

  it('reads a percentage from the row for the category asked about', () => {
    const rows = [limit('3', 0.1), limit('4', 2.5), limit('12', 9)]
    expect(place(rows)).toEqual({
      kind: 'percentage',
      limit: rows[1],
      pct: 2.5,
    })
  })

  it.each<[RestrictionType, number | null, string]>([
    ['restriction', null, 'no-figure'],
    ['prohibition', null, 'prohibited'],
    ['no_restriction', null, 'no-restriction'],
    ['specification', null, 'specification'],
    // A figure that is not a share of the finished product is not a limit to
    // sort by, however much it looks like one.
    ['specification', 0.1, 'specification'],
    ['prohibition', 0, 'prohibited'],
  ])('%s at %j is %s', (restrictionType, maxPct, kind) => {
    const row = limit('4', maxPct, '1st', restrictionType)
    expect(place([row])).toEqual({ kind, limit: row })
  })

  it('keeps a limit of 0% a percentage: the Standard prints it as one', () => {
    expect(place([limit('4', 0)])).toMatchObject({ kind: 'percentage', pct: 0 })
  })

  it('has no single limit when the Standard skips the category', () => {
    expect(place([limit('9', 1)])).toEqual({ kind: 'no-single-limit' })
  })

  // Adversarial: two rows whose amendments cannot be told apart in age.
  // Neither is known to be in force, so neither may place the material.
  it('has no single limit when two rows claim the category', () => {
    expect(place([limit('4', 1, 'first'), limit('4', 2, 'second')])).toEqual({
      kind: 'no-single-limit',
    })
  })

  it('reads the Standard in force, not the one it replaced', () => {
    expect(place([limit('4', 1, '1st'), limit('4', 3, '2nd')])).toMatchObject({
      kind: 'percentage',
      pct: 3,
    })
    // The newer Standard dropped the category: the old figure is history.
    expect(place([limit('4', 1, '1st'), limit('9', 3, '2nd')])).toEqual({
      kind: 'no-single-limit',
    })
  })

  it('says no Standard once a later index no longer lists one', () => {
    expect(place([limit('4', 1, '1st')], [absence('2nd')])).toEqual({
      kind: 'no-standard',
      absence: absence('2nd'),
    })
  })

  it('tells a verified absence from a material nobody has looked up', () => {
    expect(place([], [absence('1st')])).toEqual({
      kind: 'no-standard',
      absence: absence('1st'),
    })
    expect(place([])).toEqual({ kind: 'unrecorded' })
  })
})

describe('orderByLimit', () => {
  it('runs percentages from the lowest up, as numbers', () => {
    expect(
      read([
        material('ten', [limit('4', 10)]),
        material('nine', [limit('4', 9)]),
        material('tiny', [limit('4', 0.019)]),
        material('small', [limit('4', 0.1)]),
      ])
    ).toEqual([['percentage', ['tiny', 'small', 'nine', 'ten']]])
  })

  it('keeps the order given between equal limits', () => {
    expect(
      read([
        material('a', [limit('4', 2)]),
        material('b', [limit('4', 1)]),
        material('c', [limit('4', 2)]),
        material('d', [limit('4', 1)]),
      ])
    ).toEqual([['percentage', ['b', 'd', 'a', 'c']]])
  })

  // The rule the sort exists to keep: nothing without a percentage may stand
  // among those that have one, at either end.
  it('groups every other case after the percentages, never among them', () => {
    expect(
      read([
        material('unknown', []),
        material('absent', [], [absence('1st')]),
        material('elsewhere', [limit('9', 1)]),
        material('open', [limit('4', null, '1st', 'no_restriction')]),
        material('spec', [limit('4', 0.1, '1st', 'specification')]),
        material('blank', [limit('4', null)]),
        material('banned', [limit('4', null, '1st', 'prohibition')]),
        material('high', [limit('4', 100)]),
        material('zero', [limit('4', 0)]),
      ])
    ).toEqual([
      ['percentage', ['zero', 'high']],
      ['prohibited', ['banned']],
      ['no-figure', ['blank']],
      ['specification', ['spec']],
      ['no-restriction', ['open']],
      ['no-single-limit', ['elsewhere']],
      ['no-standard', ['absent']],
      ['unrecorded', ['unknown']],
    ])
  })

  it('orders by the category asked for', () => {
    const materials = [
      material('x', [limit('4', 1), limit('12', 9)]),
      material('y', [limit('4', 5), limit('12', 3)]),
    ]
    expect(read(materials, '4')).toEqual([['percentage', ['x', 'y']]])
    expect(read(materials, '12')).toEqual([['percentage', ['y', 'x']]])
  })

  it('loses nothing and leaves the list it was given alone', () => {
    const materials = [
      material('b', [limit('4', 2)]),
      material('a', [limit('4', 1)]),
      material('c', []),
    ]
    const groups = orderByLimit(materials, '4')
    expect(groups.flatMap(({ entries }) => entries)).toHaveLength(3)
    expect(groups.map(({ count }) => count)).toEqual([2, 1])
    expect(materials.map(({ name }) => name)).toEqual(['b', 'a', 'c'])
  })

  it('is empty for no materials', () => {
    expect(orderByLimit([], '4')).toEqual([])
  })
})

describe('pageOfGroups', () => {
  // Five with a percentage, then three with none recorded.
  const groups = orderByLimit(
    [
      ...[1, 2, 3, 4, 5].map((pct) => material(`p${pct}`, [limit('4', pct)])),
      ...['u1', 'u2', 'u3'].map((name) => material(name, [])),
    ],
    '4'
  )
  const page = (number: number, size: number) =>
    pageOfGroups(groups, number, size).map(({ kind, count, entries }) => [
      kind,
      count,
      entries.map((entry) => entry.material.name),
    ])

  it('cuts a group at the page break and names it again after it', () => {
    expect(page(1, 4)).toEqual([['percentage', 5, ['p1', 'p2', 'p3', 'p4']]])
    expect(page(2, 4)).toEqual([
      ['percentage', 5, ['p5']],
      ['unrecorded', 3, ['u1', 'u2', 'u3']],
    ])
  })

  it('leaves out a group with nothing on the page', () => {
    expect(page(2, 5)).toEqual([['unrecorded', 3, ['u1', 'u2', 'u3']]])
  })

  it('shows every material once, whatever the page size', () => {
    const everyone = groups.flatMap(({ entries }) => entries)
    for (const size of [1, 2, 3, 7, 8, 50]) {
      const pages = Array.from({ length: Math.ceil(8 / size) }, (_, index) =>
        pageOfGroups(groups, index + 1, size)
      )
      expect(
        pages.flat().flatMap(({ entries }) => entries),
        `${size} a page`
      ).toEqual(everyone)
    }
  })

  it('is empty past the end', () => {
    expect(page(3, 4)).toEqual([])
  })
})
