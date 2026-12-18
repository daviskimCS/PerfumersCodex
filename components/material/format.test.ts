import { describe, expect, it } from 'vitest'

import type { SourceType, SynonymType } from '@/lib/types'

import {
  SOURCE_TYPE_LABELS,
  SYNONYM_TYPE_LABELS,
  formatLogP,
  humanize,
  moleculeInSentence,
  sharedProvenance,
  similarityBand,
  sourceTypeLabel,
  synonymTypeLabel,
} from './format'

/**
 * The maps are typed `Record<Enum, string>`, so the compiler already refuses a
 * missing member. These tests make that guarantee observable at runtime too —
 * an empty string or a raw key would satisfy the type and still lie on the page.
 */
const SYNONYM_TYPES: SynonymType[] = [
  'trade_name',
  'iupac',
  'common_name',
  'abbreviation',
  'supplier_name',
]

const SOURCE_TYPES: SourceType[] = [
  'ifra',
  'sds',
  'pubchem',
  'gsc',
  'perfumer_blog',
  'book',
  'interview',
  'other',
]

describe('synonymTypeLabel', () => {
  it.each(SYNONYM_TYPES)('labels %s with non-empty prose', (type) => {
    const label = synonymTypeLabel(type)
    expect(label).toBe(SYNONYM_TYPE_LABELS[type])
    expect(label.trim()).not.toBe('')
    expect(label).not.toContain('_')
  })

  it('covers every synonym type and nothing else', () => {
    expect(Object.keys(SYNONYM_TYPE_LABELS).sort()).toEqual(
      [...SYNONYM_TYPES].sort()
    )
  })

  it('renders the acronym as an acronym', () => {
    expect(synonymTypeLabel('iupac')).toBe('IUPAC')
  })
})

describe('sourceTypeLabel', () => {
  it.each(SOURCE_TYPES)('labels %s with non-empty prose', (type) => {
    const label = sourceTypeLabel(type)
    expect(label).toBe(SOURCE_TYPE_LABELS[type])
    expect(label.trim()).not.toBe('')
    expect(label).not.toContain('_')
  })

  it('covers every source type and nothing else', () => {
    expect(Object.keys(SOURCE_TYPE_LABELS).sort()).toEqual(
      [...SOURCE_TYPES].sort()
    )
  })

  it('spells out the abbreviations a perfumer would not recognise', () => {
    expect(sourceTypeLabel('gsc')).toBe('The Good Scents Company')
    expect(sourceTypeLabel('ifra')).toBe('IFRA Standard')
  })
})

describe('humanize', () => {
  it('still only replaces underscores (material_type labels depend on it)', () => {
    expect(humanize('synthetic')).toBe('synthetic')
    expect(humanize('very_high')).toBe('very high')
  })
})

describe('similarityBand', () => {
  it.each([
    [0, 'unrelated'],
    [0.11, 'unrelated'],
    [0.2999, 'unrelated'],
    [0.3, 'distant'],
    [0.49, 'distant'],
    [0.5, 'related'],
    [0.6999, 'related'],
    [0.7, 'close'],
    [1, 'close'],
  ] as const)('%d reads as %s', (tanimoto, band) => {
    expect(similarityBand(tanimoto)).toBe(band)
  })
})

describe('sharedProvenance', () => {
  const row = (ifraAmendmentVersion: string, verifiedAt: string) => ({
    ifraAmendmentVersion,
    verifiedAt,
  })

  it('folds rows that share an amendment and a verified day', () => {
    expect(
      sharedProvenance([
        row('49th', '2026-09-04T22:55:00Z'),
        row('49th', '2026-09-04T08:00:00Z'),
      ])
    ).toEqual({ verified: '2026-09-04' })
  })

  it.each([
    [
      'different amendments',
      [
        row('49th', '2026-09-04T00:00:00Z'),
        row('51st', '2026-09-04T00:00:00Z'),
      ],
    ],
    [
      'different days',
      [
        row('49th', '2026-09-04T00:00:00Z'),
        row('49th', '2026-09-05T00:00:00Z'),
      ],
    ],
    ['no rows', []],
  ])('keeps the per-row columns for %s', (_label, rows) => {
    expect(sharedProvenance(rows)).toBeNull()
  })
})

describe('moleculeInSentence', () => {
  it.each([
    ['Coumarin', 'coumarin'],
    ['p-Methoxybenzaldehyde', 'p-methoxybenzaldehyde'],
    ['2-Methyl-2-pentenal', '2-methyl-2-pentenal'],
    ['alpha-Bisabolol', 'alpha-bisabolol'],
    ['Cresol (unspecified)', 'cresol (unspecified)'],
  ])('%s reads as %s', (name, inSentence) => {
    expect(moleculeInSentence(name)).toBe(inSentence)
  })
})

describe('formatLogP', () => {
  it.each([
    [4.5183, '4.52'],
    [3.2, '3.20'],
    [0, '0.00'],
    [-0.001, '0.00'],
    [-1.2349, '-1.23'],
  ])('%d prints as %s', (logp, text) => {
    expect(formatLogP(logp)).toBe(text)
  })
})
