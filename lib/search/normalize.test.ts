import { describe, expect, it } from 'vitest'
import {
  isCasNumber,
  nameKey,
  normalizeQuery,
  parseCasNumber,
} from '@/lib/search/normalize'
import { GOLD_SET } from '@/lib/search/gold-set'

describe('normalizeQuery', () => {
  it('trims, lowercases, and collapses internal whitespace', () => {
    expect(normalizeQuery('  Iso   E   Super  ')).toBe('iso e super')
  })

  it('collapses tabs and newlines, not just spaces', () => {
    expect(normalizeQuery('iso\te\n\nsuper')).toBe('iso e super')
  })

  it('returns an empty string for an empty query', () => {
    expect(normalizeQuery('')).toBe('')
  })

  it('returns an empty string for a whitespace-only query', () => {
    expect(normalizeQuery('   \t\n  ')).toBe('')
  })

  it('leaves an already-normalized query untouched', () => {
    expect(normalizeQuery('iso e super')).toBe('iso e super')
  })

  it('is idempotent', () => {
    const once = normalizeQuery('  MIXED   Case  Query ')
    expect(normalizeQuery(once)).toBe(once)
  })

  it('normalizes every gold-set query to a non-empty string', () => {
    for (const goldCase of GOLD_SET) {
      expect(normalizeQuery(goldCase.query)).not.toBe('')
    }
  })
})

describe('isCasNumber', () => {
  /**
   * The gold set's CAS case is owned by the pipeline, not by `rankCandidates`
   * (see the comment in gold-set.ts). This is the layer that actually decides
   * it, so this is where the case is covered.
   */
  it('recognizes the gold-set CAS query', () => {
    const casCases = GOLD_SET.filter((c) => c.layer === 'pipeline')
    expect(casCases).toHaveLength(1)
    for (const goldCase of casCases) {
      expect(isCasNumber(normalizeQuery(goldCase.query))).toBe(true)
    }
    expect(isCasNumber('54464-57-2')).toBe(true)
  })

  it('accepts the shortest and longest valid forms', () => {
    // Form only — no check-digit arithmetic, so these obviously-fake numbers
    // pass. Rule 0's exact lookup on `cas_number` misses them harmlessly.
    expect(isCasNumber('00-00-0')).toBe(true)
    expect(isCasNumber('0000000-00-0')).toBe(true)
  })

  it('rejects the other gold-set queries', () => {
    for (const goldCase of GOLD_SET.filter((c) => c.layer === 'rank')) {
      expect(isCasNumber(normalizeQuery(goldCase.query))).toBe(false)
    }
  })

  it.each([
    ['', 'empty query'],
    ['   ', 'whitespace-only query'],
    ['1-23-4', 'first group too short'],
    ['00000000-00-0', 'first group too long'],
    ['00-0-0', 'middle group too short'],
    ['00-000-0', 'middle group too long'],
    ['00-00-00', 'check digit too long'],
    ['00-00', 'missing check digit'],
    ['00_00_0', 'wrong separator'],
    ['aa-bb-c', 'not digits'],
  ])('rejects %j (%s)', (query) => {
    expect(isCasNumber(query)).toBe(false)
  })

  it('is anchored, so a CAS-shaped substring is not a CAS query', () => {
    // Otherwise a description search would short-circuit to a single material.
    expect(isCasNumber('cas 00-00-0')).toBe(false)
    expect(isCasNumber('00-00-0 substitute')).toBe(false)
  })

  it('expects a normalized query — normalize first, then test', () => {
    expect(isCasNumber('  00-00-0  ')).toBe(false)
    expect(isCasNumber(normalizeQuery('  00-00-0  '))).toBe(true)
  })
})

describe('parseCasNumber', () => {
  it.each([
    ['54464-57-2', 'as typed'],
    ['CAS 54464-57-2', 'labelled'],
    ['CAS No. 54464-57-2', 'labelled as on a data sheet'],
    ['CAS#: 54464-57-2', 'labelled with punctuation'],
    ['CASRN 54464-57-2', 'the registry’s own label'],
    ['0054464-57-2', 'zero-padded, as some catalogues print it'],
    ['54464–57–2', 'en dashes, as a PDF prints it'],
    ['54464 - 57 - 2', 'spaced dashes'],
  ])('reads %j (%s)', (query) => {
    expect(parseCasNumber(normalizeQuery(query))).toBe('54464-57-2')
  })

  it('does not strip a zero the number needs', () => {
    expect(parseCasNumber('00-00-0')).toBe('00-00-0')
  })

  it.each([
    'cashmeran',
    'cas',
    'cas 00-00',
    '00-00-0 substitute',
    'iso e super 54464-57-2',
    '54464572',
  ])('leaves %j to the normal search', (query) => {
    expect(parseCasNumber(query)).toBeNull()
  })
})

describe('nameKey', () => {
  it.each([
    ['AMBROX® SUPER', 'ambrox super'],
    ['Iso E Super', 'iso-e-super'],
    ['cis-3-Hexenol', 'cis 3 hexenol'],
    ['Aldehyde C-12 MNA', 'aldehyde c12 mna'],
    ['β-Ionone', 'beta ionone'],
    ['Tobacco Absolute – Virginia', 'tobacco absolute virginia'],
    ['Café', 'cafe'],
  ])('treats %j and %j as one name', (a, b) => {
    expect(nameKey(a)).toBe(nameKey(b))
    expect(nameKey(a)).not.toBe('')
  })

  it.each([
    ['1,2-Testane', '12-Testane', 'a locant break'],
    ['(+)-Testane', '(-)-Testane', 'an optical sign'],
    ['(±)-Testane', '(+)-Testane', 'a racemate'],
    ['(E)-Testane', '(Z)-Testane', 'a double-bond descriptor'],
    ['α-Testane', 'β-Testane', 'a Greek locant'],
    ['Musk', 'Musky', 'a different word'],
  ])('keeps %j and %j apart (%s)', (a, b) => {
    expect(nameKey(a)).not.toBe(nameKey(b))
  })

  it('has no key for a name with no Latin letter or digit', () => {
    expect(nameKey('—')).toBe('')
    expect(nameKey('麝香')).toBe('')
  })
})
