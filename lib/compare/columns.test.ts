import { describe, expect, it } from 'vitest'

import { combineCitedOdors } from '@/lib/cited-odors'
import type {
  Citation,
  IfraAbsence,
  MaterialDetail,
  UsageLimit,
} from '@/lib/types'

import {
  categoriesIn,
  citedSources,
  materialColumn,
  splitWords,
  type WordSplit,
} from './columns'

/** Made-up materials: one line per source, each a list of words. */
function quoted(
  name: string,
  ...lines: string[][]
): Pick<MaterialDetail, 'citedOdors'> {
  return {
    citedOdors: lines.map((descriptors, index) => ({
      attribution: `Test House ${name}${index + 1}`,
      quote: descriptors.join(', '),
      descriptors,
      context: null,
      sourceId: `${name}${index + 1}`,
    })),
  }
}

/** "word a1,a2 | form b1 | -", one line per shared row, to read at a glance. */
function shared({ shared: rows }: WordSplit): string[] {
  return rows.map((row) =>
    row
      .map((use) =>
        use === null ? '-' : `${use.term} ${use.sourceIds.join(',')}`
      )
      .join(' | ')
  )
}

const alone = ({ alone: columns }: WordSplit) =>
  columns.map((uses) => uses.map(({ term }) => term))

describe('materialColumn', () => {
  it('letters the columns in order and links to each page', () => {
    const at = (index: number) =>
      materialColumn({ slug: 'test-x', canonicalName: 'Test X' }, index)
    expect(at(0)).toEqual({
      letter: 'A',
      name: 'Test X',
      href: '/materials/test-x',
    })
    expect([1, 2, 3].map((index) => at(index).letter)).toEqual(['B', 'C', 'D'])
  })
})

describe('splitWords', () => {
  it('splits two materials into the shared words and the rest', () => {
    const split = splitWords([
      quoted('a', ['test-dry', 'test-round'], ['test-round']),
      quoted('b', ['test-round', 'test-flat']),
    ])
    expect(shared(split)).toEqual(['test-round a1,a2 | test-round b1'])
    expect(alone(split)).toEqual([['test-dry'], ['test-flat']])
  })

  it('matches forms of one word, and leaves each column its own form', () => {
    const split = splitWords([
      quoted('a', ['ambery', 'musky']),
      quoted('b', ['amber', 'musk']),
    ])
    expect(shared(split)).toEqual([
      'ambery a1 | amber b1',
      'musky a1 | musk b1',
    ])
    expect(alone(split)).toEqual([[], []])
  })

  it('never drops the strength a source gave a word', () => {
    const split = splitWords([
      quoted('a', ['slightly musk']),
      quoted('b', ['musk']),
    ])
    expect(shared(split)).toEqual(['slightly musk a1 | musk b1'])
  })

  it('keeps two different words apart, however alike they may smell', () => {
    const split = splitWords([
      quoted('a', ['amber', 'sandalwood', 'lemon']),
      quoted('b', ['ambergris', 'woody', 'lemon peel']),
    ])
    expect(split.shared).toEqual([])
    expect(alone(split)).toEqual([
      ['amber', 'sandalwood', 'lemon'],
      ['ambergris', 'woody', 'lemon peel'],
    ])
  })

  it('leaves a gap where a third material has no source for a shared word', () => {
    const split = splitWords([
      quoted('a', ['test-one', 'test-two', 'test-only-a']),
      quoted('b', ['test-two']),
      quoted('c', ['test-one', 'test-two']),
    ])
    expect(shared(split)).toEqual([
      'test-two a1 | test-two b1 | test-two c1',
      'test-one a1 | - | test-one c1',
    ])
    expect(alone(split)).toEqual([['test-only-a'], [], []])
  })

  it('puts words in more columns first, then those more sources print', () => {
    const split = splitWords([
      quoted('a', ['test-few', 'test-many', 'test-all'], ['test-many']),
      quoted('b', ['test-few', 'test-many', 'test-all']),
      quoted('c', ['test-all']),
    ])
    expect(split.shared.map((row) => row[0]?.term)).toEqual([
      'test-all',
      'test-many',
      'test-few',
    ])
  })

  it('shares nothing with a material that no source is quoted for', () => {
    const split = splitWords([quoted('a', ['test-dry']), quoted('b')])
    expect(split.shared).toEqual([])
    expect(alone(split)).toEqual([['test-dry'], []])
  })

  it('shows every word of every material once, and nothing else', () => {
    const materials = [
      quoted('a', ['musky', 'woody', 'test-dry'], ['musk', 'green']),
      quoted('b', ['wood', 'intensely green'], ['test-flat']),
      quoted('c', ['test-dry', 'musk'], ['test-sharp', 'woody']),
      quoted('d'),
    ]
    const split = splitWords(materials)
    materials.forEach((material, column) => {
      const printed = [
        ...split.shared.flatMap((row) => row[column] ?? []),
        ...split.alone[column],
      ]
      const own = combineCitedOdors(material.citedOdors)
      expect(printed).toHaveLength(own.length)
      expect(printed).toEqual(expect.arrayContaining(own))
    })
    for (const row of split.shared) expect(row).toHaveLength(materials.length)
  })

  it('does not depend on which material stands first', () => {
    const a = quoted('a', ['ambery', 'test-dry'])
    const b = quoted('b', ['amber', 'test-flat'])
    const forward = splitWords([a, b])
    const backward = splitWords([b, a])
    expect(backward.shared).toEqual(
      forward.shared.map((row) => [...row].reverse())
    )
    expect(backward.alone).toEqual([...forward.alone].reverse())
  })
})

/** Made-up figures throughout: no real Standard says any of this. */
function limit(
  categoryId: string,
  version: string,
  sourceId = `standard-${version}`
): UsageLimit {
  return {
    categoryId,
    categoryName: `Test Category ${categoryId}`,
    restrictionType: 'restriction',
    maxPct: 50,
    notes: null,
    ifraAmendmentVersion: version,
    verifiedAt: '2001-06-01T00:00:00.000Z',
    sourceId,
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

describe('categoriesIn', () => {
  const codes = (...args: Parameters<typeof categoriesIn>) =>
    categoriesIn(...args).map(({ categoryId }) => categoryId)

  it('lists each category of any Standard once, in IFRA order', () => {
    expect(
      codes([
        {
          usageLimits: ['4', '10A', '12'].map((id) => limit(id, '2nd')),
          ifraAbsences: [],
        },
        {
          usageLimits: ['1', '4', '5B', '5A'].map((id) => limit(id, '3rd')),
          ifraAbsences: [],
        },
      ])
    ).toEqual(['1', '4', '5A', '5B', '10A', '12'])
  })

  it('counts only a Standard in force', () => {
    expect(
      codes([
        // Withdrawn: a later check found no Standard.
        { usageLimits: [limit('7A', '2nd')], ifraAbsences: [absence('3rd')] },
        // Replaced: the old Standard's extra category is gone.
        {
          usageLimits: [limit('9', '1st'), limit('4', '2nd')],
          ifraAbsences: [],
        },
      ])
    ).toEqual(['4'])
  })

  it('is empty when no material has a Standard', () => {
    expect(
      codes([
        { usageLimits: [], ifraAbsences: [absence('3rd')] },
        { usageLimits: [], ifraAbsences: [] },
      ])
    ).toEqual([])
  })
})

describe('citedSources', () => {
  function source(id: string): Citation {
    return {
      id,
      type: 'other',
      title: `Test source ${id}`,
      url: null,
      author: null,
      publishedAt: null,
      accessedAt: '2001-06-01T00:00:00.000Z',
    }
  }

  function material(changes: Partial<MaterialDetail>): MaterialDetail {
    return {
      id: '00000000-0000-0000-0000-00000000000a',
      slug: 'test-material',
      canonicalName: 'Test Material',
      materialType: 'synthetic',
      casNumber: '00-00-0',
      families: [],
      chemicalClasses: [],
      origin: [],
      iupacName: null,
      smiles: null,
      molecularFormula: null,
      molecularWeight: null,
      identitySourceId: 'identity',
      constituents: [],
      synonyms: [],
      usageLimits: [],
      ifraAbsences: [],
      hazards: [],
      olfactive: null,
      citedOdors: [],
      usageGuidance: null,
      landmarkUses: [],
      computed: null,
      structure: null,
      conformer: null,
      classMatches: [],
      similar: [],
      odorPredictions: [],
      sources: [],
      ...changes,
    }
  }

  const numbered = (detail: MaterialDetail) =>
    citedSources(detail).map(({ number, source: { id } }) => `${number} ${id}`)

  it('keeps the numbers of the material’s own page, gaps and all', () => {
    expect(
      numbered(
        material({
          molecularWeight: 100,
          synonyms: [
            { name: 'Test Name', type: 'trade_name', sourceId: 'names' },
          ],
          usageLimits: [limit('4', '2nd'), limit('5A', '2nd', 'annex')],
          hazards: [
            {
              code: 'H000',
              description: 'Test hazard statement',
              category: 'Test hazard',
              sourceId: 'sds',
            },
          ],
          ...quoted('a', ['test-dry']),
          usageGuidance: {
            typicalPctMin: null,
            typicalPctMax: 50,
            thresholdNote: null,
            dilutionNote: null,
            sourceId: 'use',
          },
          landmarkUses: [
            {
              perfumeName: 'Test Perfume',
              house: null,
              year: null,
              notes: null,
              sourceId: 'interview',
            },
          ],
          sources: [
            'identity',
            'names',
            'standard-2nd',
            'annex',
            'sds',
            'a1',
            'use',
            'interview',
          ].map(source),
        })
      )
      // Not the synonyms' source or the landmark use's: neither is compared.
    ).toEqual([
      '1 identity',
      '3 standard-2nd',
      '4 annex',
      '5 sds',
      '6 a1',
      '7 use',
    ])
  })

  it('leaves out what the column has no mark for', () => {
    expect(
      numbered(
        material({
          // No weight to cite the identity record for, and guidance that is
          // only a note, which the column links to instead of citing.
          usageGuidance: {
            typicalPctMin: null,
            typicalPctMax: null,
            thresholdNote: 'Test note',
            dilutionNote: null,
            sourceId: 'use',
          },
          sources: ['identity', 'use'].map(source),
        })
      )
    ).toEqual([])
  })

  it('cites the index, not the old limits, for a withdrawn Standard', () => {
    expect(
      numbered(
        material({
          usageLimits: [limit('4', '2nd')],
          ifraAbsences: [absence('3rd')],
          sources: ['identity', 'standard-2nd', 'index-3rd'].map(source),
        })
      )
    ).toEqual(['3 index-3rd'])
  })
})
