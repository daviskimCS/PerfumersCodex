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

  it('combines forms of one word, citing every source that prints one', () => {
    expect(
      combineCitedOdors([
        line('s1', ['Musky', 'animal']),
        line('s2', ['test-clean', 'musk', 'musky']),
        line('s3', ['musk', 'animalic']),
        line('s4', ['musk']),
      ])
    ).toEqual([
      // Three sources print "musk" and two "musky".
      { term: 'musk', sourceIds: ['s1', 's2', 's3', 's4'] },
      // One each: the first printed names the band.
      { term: 'animal', sourceIds: ['s1', 's3'] },
      { term: 'test-clean', sourceIds: ['s2'] },
    ])
  })

  it('names a word only by a form that a source printed', () => {
    expect(combineCitedOdors([line('s1', ['leathery'])])).toEqual([
      { term: 'leathery', sourceIds: ['s1'] },
    ])
  })

  it('names a band by the plain word, not by a strength', () => {
    expect(
      combineCitedOdors([
        line('s1', ['intensely green']),
        line('s2', ['Intensely Green']),
        line('s3', ['green', 'slightly animalic']),
      ])
    ).toEqual([
      { term: 'green', sourceIds: ['s1', 's2', 's3'] },
      // No source here prints the plain word, so the band cannot either.
      { term: 'slightly animalic', sourceIds: ['s3'] },
    ])
  })

  // Merging different words would be writing a description, not combining.
  it('never merges different words, however close', () => {
    const words = ['lemon', 'lemon peel', 'amber', 'ambergris', 'woody']
    const close = ['old wood', 'rose', 'red rose', 'unlisted']
    const descriptors = [...words, ...close, 'unlisted-like']
    expect(
      combineCitedOdors([line('s1', descriptors)]).map((entry) => entry.term)
    ).toEqual(descriptors)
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

  it('cuts the quote without changing anything but its capitals', () => {
    const quote = 'Zesty  Alpha, beta-note; reminiscent of (gamma) peel.'
    const segments = markDescriptors({
      quote,
      descriptors: ['Zesty Alpha', 'beta-note', 'gamma'],
    })
    expect(segments.map((segment) => segment.text).join('')).toBe(
      quote.toLowerCase()
    )
    expect(
      segments.filter((segment) => segment.isTerm).map(({ text }) => text)
    ).toEqual(['zesty  alpha', 'beta-note', 'gamma'])
  })

  it('prints one case, however the sources capitalize', () => {
    const texts = ['ALPHA, BETA', 'Alpha, Beta', 'alpha, beta'].map((quote) =>
      markDescriptors({ quote, descriptors: quote.split(', ') })
    )
    expect(texts[0]).toEqual(texts[2])
    expect(texts[1]).toEqual(texts[2])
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
