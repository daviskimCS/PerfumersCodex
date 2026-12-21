import { describe, expect, it } from 'vitest'

import {
  definitionFingerprint,
  definitionState,
} from '@/lib/review/definition-fingerprint'
import { shortFingerprint } from '@/lib/review/fingerprint'
import type { OdorWordDefinition } from '@/lib/types'

/** Loudly synthetic, like every fixture: no real word is defined here. */
const definition: OdorWordDefinition = {
  word: 'synthetic-note',
  term: 'SYNTHETIC-NOTE',
  quote: 'Test definition one. A made-up sentence that defines nothing.',
  attribution: 'Test Glossary Body',
  credit: 'Test credit line',
  source: {
    id: '00000000-0000-4000-8000-000000000001',
    type: 'other',
    title: 'Test Glossary',
    url: 'https://example.com/test-glossary',
    author: 'Test Glossary Body',
    publishedAt: '2026-01-01',
    accessedAt: '2026-12-20T00:00:00.000Z',
  },
}

describe('definitionFingerprint', () => {
  it('is stable, versioned, and independent of key order', () => {
    const reordered: OdorWordDefinition = {
      source: { ...definition.source },
      credit: definition.credit,
      attribution: definition.attribution,
      quote: definition.quote,
      term: definition.term,
      word: definition.word,
    }

    expect(definitionFingerprint(definition)).toMatch(
      /^d1:sha256:[0-9a-f]{64}$/
    )
    expect(definitionFingerprint(reordered)).toBe(
      definitionFingerprint(definition)
    )
    expect(shortFingerprint(definitionFingerprint(definition))).toHaveLength(16)
  })

  // Everything the word's list prints of a definition: a change to any of it
  // must hide the definition until the maker has read it again.
  it.each<[string, OdorWordDefinition]>([
    ['the quote', { ...definition, quote: `${definition.quote} More.` }],
    [
      'one character of the quote',
      { ...definition, quote: definition.quote.replace('one.', 'one') },
    ],
    [
      'the heading the source prints',
      { ...definition, term: 'Synthetic-note' },
    ],
    ['who wrote it', { ...definition, attribution: 'Test House' }],
    ['the credit line', { ...definition, credit: 'Another credit line' }],
    ['a credit line removed', { ...definition, credit: null }],
    [
      'the word it is filed under',
      { ...definition, word: 'placeholder-accord' },
    ],
    [
      "its source's title, rewritten by another file",
      { ...definition, source: { ...definition.source, title: 'Renamed' } },
    ],
    [
      "its source's address",
      {
        ...definition,
        source: { ...definition.source, url: 'https://example.com/moved' },
      },
    ],
    [
      'the day its source was read',
      {
        ...definition,
        source: {
          ...definition.source,
          accessedAt: '2027-01-01T00:00:00.000Z',
        },
      },
    ],
  ])('changes with %s', (_what, changed) => {
    expect(definitionFingerprint(changed)).not.toBe(
      definitionFingerprint(definition)
    )
  })
})

describe('definitionState', () => {
  const fingerprint = definitionFingerprint(definition)

  it('is published only when the stored hash is the present fingerprint', () => {
    expect(definitionState(fingerprint, fingerprint)).toBe('published')
  })

  it('awaits review until the maker publishes it', () => {
    expect(definitionState(fingerprint, null)).toBe('awaiting review')
  })

  it('says a published definition changed when the hashes part', () => {
    expect(
      definitionState(
        definitionFingerprint({ ...definition, quote: 'Rewritten.' }),
        fingerprint
      )
    ).toBe('changed since review')
  })
})
