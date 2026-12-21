import { describe, expect, it } from 'vitest'

import {
  combineCitedOdors,
  foldOdorTerm,
  headWord,
  indexOdorWords,
  linesPrinting,
  markDescriptors,
  type MaterialWords,
} from '@/lib/cited-odors'
import { STRENGTH_FORMS, WORD_FORMS } from '@/lib/odor-words'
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

describe('headWord', () => {
  it.each([
    ['musk', 'musk'],
    [' Musky ', 'musk'],
    ['SLIGHTLY  MUSK', 'musk'],
    ['musk mallow', 'musk mallow'],
    ['', ''],
  ])('%j is a form of %j', (term, word) => {
    expect(headWord(term)).toBe(word)
  })
})

describe('linesPrinting', () => {
  const lines = [
    line('s1', ['Musky', 'dry']),
    line('s2', ['musk mallow', 'sweet']),
    line('s3', ['slightly musk']),
  ]

  it('finds the lines that print a word in any of its forms', () => {
    expect(linesPrinting(lines, 'musk')).toEqual([lines[0], lines[2]])
    expect(linesPrinting(lines, 'musky')).toEqual([lines[0], lines[2]])
  })

  it('takes whole descriptors, never a piece of one', () => {
    expect(linesPrinting(lines, 'mallow')).toEqual([])
    expect(linesPrinting(lines, 'musk mallow')).toEqual([lines[1]])
  })

  it('names the same sources as the combined list does', () => {
    for (const { term, sourceIds } of combineCitedOdors(lines)) {
      expect(linesPrinting(lines, term).map((found) => found.sourceId)).toEqual(
        sourceIds
      )
    }
  })
})

describe('indexOdorWords', () => {
  const about = (
    materialId: string,
    ...descriptors: string[]
  ): MaterialWords => ({
    materialId,
    descriptors,
  })
  /** The index as a lookup: which materials a word finds. */
  const found = (lines: MaterialWords[], typed: string) =>
    indexOdorWords(lines).find(({ word }) => word === headWord(typed))
      ?.materialIds ?? []

  it('finds every material whose sources print a listed form', () => {
    const lines = [
      about('m1', 'Musk', 'test-clean'),
      about('m2', 'musky'),
      about('m3', 'slightly musk'),
      about('m4', 'test-clean'),
    ]
    for (const typed of ['musk', 'musky', 'MUSKY ', 'slightly musk']) {
      expect(found(lines, typed), typed).toEqual(['m1', 'm2', 'm3'])
    }
  })

  // Joining words the maker's list keeps apart would be describing the smell.
  it('never joins words the list does not join', () => {
    const lines = [
      about('m1', 'amber'),
      about('m2', 'ambery'),
      about('m3', 'ambergris'),
      about('m4', 'amber woody'),
      about('m5', 'woody'),
      about('m6', 'rose petals'),
      about('m7', 'unlisted'),
      about('m8', 'unlisted-like'),
    ]
    expect(found(lines, 'amber')).toEqual(['m1', 'm2'])
    expect(found(lines, 'ambergris')).toEqual(['m3'])
    expect(found(lines, 'woody')).toEqual(['m5'])
    expect(found(lines, 'rose')).toEqual([])
    expect(found(lines, 'unlisted')).toEqual(['m7'])
  })

  it('matches a whole descriptor, never a piece of one', () => {
    const lines = [about('m1', 'burnt wood', 'dry amber/vanillic')]
    for (const typed of ['burnt', 'wood', 'amber', 'dry', 'burnt woo', 't w']) {
      expect(found(lines, typed), typed).toEqual([])
    }
    expect(found(lines, 'Burnt  Wood')).toEqual(['m1'])
  })

  it('makes one word of each line of the list, and one only', () => {
    const forms = [
      ...WORD_FORMS.flat(),
      ...Object.keys(STRENGTH_FORMS),
      ...Object.values(STRENGTH_FORMS),
    ]
    // One material per form, named after it.
    const index = indexOdorWords(
      [...new Set(forms)].map((form) => about(form, form))
    )
    for (const { forms: printed, materialIds } of index) {
      expect([...materialIds].sort()).toEqual([...printed].sort())
    }
    for (const line of WORD_FORMS) {
      const entry = index.find(({ word }) => word === line[0])
      expect(entry?.forms, line[0]).toEqual(expect.arrayContaining([...line]))
    }
  })

  it('lists words A to Z, with every form, the head word first', () => {
    expect(
      indexOdorWords([
        about('m1', 'wood', 'test-clean'),
        about('m2', 'musky', 'wood'),
        about('m3', 'musky', 'Woody'),
        about('m4', 'musk'),
      ])
    ).toEqual([
      {
        word: 'musk',
        // One material against two, but it is the maker's word for both.
        forms: ['musk', 'musky'],
        materialIds: ['m2', 'm3', 'm4'],
      },
      { word: 'test-clean', forms: ['test-clean'], materialIds: ['m1'] },
      {
        word: 'woody',
        forms: ['woody', 'wood'],
        materialIds: ['m1', 'm2', 'm3'],
      },
    ])
  })

  // The head word of this line is "jasmine", and nobody here wrote that.
  it('names a word by a form that sources printed, the commonest first', () => {
    expect(
      indexOdorWords([
        about('m1', 'jasmin-like'),
        about('m2', 'jasmin'),
        about('m3', 'Jasmin'),
      ])
    ).toEqual([
      {
        word: 'jasmine',
        forms: ['jasmin', 'jasmin-like'],
        materialIds: ['m1', 'm2', 'm3'],
      },
    ])
  })

  it('prints a strength only after the plain word', () => {
    const [entry] = indexOdorWords([
      about('m1', 'intensely green'),
      about('m2', 'intensely green'),
      about('m3', 'green'),
    ])
    expect(entry.forms).toEqual(['green', 'intensely green'])
  })

  it('counts a material once, however many of its lines print the word', () => {
    const lines = [
      about('m1', 'musk', 'musky'),
      about('m1', 'MUSK'),
      about('m2', 'musk'),
    ]
    expect(found(lines, 'musk')).toEqual(['m1', 'm2'])
  })

  // Adversarial: names every JavaScript object has, and blank descriptors.
  it('treats any text as text', () => {
    const lines = [about('m1', 'constructor', '   ')]
    expect(found(lines, '__proto__')).toEqual([])
    expect(found(lines, 'toString')).toEqual([])
    expect(found(lines, 'constructor')).toEqual(['m1'])
    expect(indexOdorWords(lines)).toHaveLength(1)
    expect(indexOdorWords([])).toEqual([])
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
