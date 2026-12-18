import { describe, expect, it } from 'vitest'

import journal from '@/db/migrations/meta/_journal.json'

import { pendingMigrations } from './pending'

const JOURNAL = [
  { tag: '0000_first', when: 100 },
  { tag: '0001_second', when: 200 },
  { tag: '0002_third', when: 300 },
]

describe('pendingMigrations', () => {
  it.each([
    ['everything is applied', 300, []],
    ['the newest is missing', 200, ['0002_third']],
    ['the newest two are missing', 100, ['0001_second', '0002_third']],
    ['the database is ahead of this checkout', 400, []],
    [
      'the database has no migration at all',
      null,
      ['0000_first', '0001_second', '0002_third'],
    ],
  ])('%s', (_case, lastAppliedAt, expected) => {
    expect(pendingMigrations(JOURNAL, lastAppliedAt)).toEqual(expected)
  })

  it('has nothing to say about an empty journal', () => {
    expect(pendingMigrations([], null)).toEqual([])
  })

  // The rule compares each `when` with the newest applied one, so a journal
  // out of order would call an applied migration pending, or hide one.
  it('reads a journal whose entries are in the order they were made', () => {
    const times = journal.entries.map((entry) => entry.when)
    expect(times).toEqual([...times].sort((a, b) => a - b))
    expect(new Set(times).size).toBe(times.length)
  })
})
