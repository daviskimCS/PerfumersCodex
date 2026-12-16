import { describe, expect, it } from 'vitest'

import {
  combineCitedOdors,
  foldOdorTerm,
  markDescriptors,
} from '@/lib/cited-odors'
import type { CitedOdor } from '@/lib/types'

/** Loudly synthetic lines: no real source, no real material. */
function line(
  sourceId: string,
  descriptors: string[],
  quote = descriptors.join(', ')
): CitedOdor {
  return {
    attribution: `Test House ${sourceId}`,
    quote,
    descriptors,
    context: null,
    sourceId,
  }
}

describe('combineCitedOdors', () => {
  it('lists every term once, with every source that prints it', () => {
    expect(
      combineCitedOdors([
        line('s1', ['Test-Musky', 'Test-Powdery']),
        line('s2', ['test-clean', 'test-musky']),
      ])
    ).toEqual([
      { term: 'test-musky', sourceIds: ['s1', 's2'] },
      { term: 'test-powdery', sourceIds: ['s1'] },
      { term: 'test-clean', sourceIds: ['s2'] },
    ])
  })

  it('puts the terms most sources share first, then keeps first-mention order', () => {
    const combined = combineCitedOdors([
      line('s1', ['alpha-note', 'beta-note']),
      line('s2', ['gamma-note', 'beta-note']),
      line('s3', ['gamma-note', 'beta-note', 'delta-note']),
    ])
    expect(combined.map((entry) => entry.term)).toEqual([
      'beta-note',
      'gamma-note',
      'alpha-note',
      'delta-note',
    ])
    expect(combined[0].sourceIds).toEqual(['s1', 's2', 's3'])
  })

  // Merging different words would be writing a description, not combining.
  it('never merges different words, however close', () => {
    const terms = combineCitedOdors([
      line('s1', ['musk', 'animal']),
      line('s2', ['musky', 'animalic']),
    ]).map((entry) => entry.term)
    expect(terms).toEqual(['musk', 'animal', 'musky', 'animalic'])
  })

  it('treats case, spacing and Unicode width as typography', () => {
    expect(
      combineCitedOdors([
        line('s1', ['OLD  WOOD']),
        line('s2', ['old wood']),
        line('s3', ['ｏｌｄ wood']),
      ])
    ).toEqual([{ term: 'old wood', sourceIds: ['s1', 's2', 's3'] }])
  })

  it('cites a source once per term, even when two of its lines print it', () => {
    expect(
      combineCitedOdors([
        line('s1', ['test-floral']),
        line('s1', ['Test-Floral', 'test-green']),
      ])
    ).toEqual([
      { term: 'test-floral', sourceIds: ['s1'] },
      { term: 'test-green', sourceIds: ['s1'] },
    ])
  })

  it('returns nothing for no lines', () => {
    expect(combineCitedOdors([])).toEqual([])
  })
})

describe('foldOdorTerm', () => {
  it.each([
    ['  Musky ', 'musky'],
    ['WOODY,\nFLORAL', 'woody, floral'],
    ['Crème Brûlée', 'crème brûlée'],
  ])('folds %j to %j', (input, output) => {
    expect(foldOdorTerm(input)).toBe(output)
  })
})

describe('markDescriptors', () => {
  const marked = (quote: string, descriptors: string[]) =>
    markDescriptors({ quote, descriptors })
      .filter((segment) => segment.isTerm)
      .map((segment) => segment.text)

  it('cuts the quote without changing a character of it', () => {
    const quote = 'Zesty  Alpha, beta-note; reminiscent of (gamma) peel.'
    const segments = markDescriptors({
      quote,
      descriptors: ['Zesty Alpha', 'beta-note', 'gamma'],
    })
    expect(segments.map((segment) => segment.text).join('')).toBe(quote)
    expect(
      segments.filter((segment) => segment.isTerm).map(({ text }) => text)
    ).toEqual(['Zesty  Alpha', 'beta-note', 'gamma'])
  })

  it('marks whole words only, in order', () => {
    expect(marked('musky, musk', ['musk'])).toEqual(['musk'])
    expect(marked('woody dry wood', ['woody', 'wood'])).toEqual([
      'woody',
      'wood',
    ])
  })

  it('leaves a descriptor the quote does not print unmarked', () => {
    expect(markDescriptors({ quote: 'alpha', descriptors: ['beta'] })).toEqual([
      { text: 'alpha', isTerm: false },
    ])
  })

  it('treats pattern characters in a descriptor as text', () => {
    expect(marked('amber/vanillic (c++)', ['amber/vanillic'])).toEqual([
      'amber/vanillic',
    ])
  })
})
