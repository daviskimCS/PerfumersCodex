import { describe, expect, it } from 'vitest'

import {
  browseHref,
  NO_STANDARD_NO_CODES,
  readBrowseQuery,
  splitByCount,
  wordHref,
} from './browse'

/** What Next hands the page for an address. */
function paramsOf(href: string): Record<string, string> {
  return Object.fromEntries(new URL(href, 'https://example.test').searchParams)
}
const PLAIN = readBrowseQuery({})

describe('readBrowseQuery', () => {
  it('reads nothing as every material by name', () => {
    expect(PLAIN).toEqual({
      word: null,
      sort: 'name',
      category: '4',
      recorded: null,
      family: null,
      class: null,
      page: 1,
    })
  })

  it('reads every control at once', () => {
    expect(
      readBrowseQuery({
        word: 'musk',
        sort: 'limit',
        category: '5A',
        recorded: 'no-standard-no-codes',
        family: 'woody',
        class: 'ketone',
        page: '3',
      })
    ).toEqual({
      word: 'musk',
      sort: 'limit',
      category: '5A',
      recorded: NO_STANDARD_NO_CODES,
      family: 'woody',
      class: 'ketone',
      page: 3,
    })
  })

  it.each([
    ['Musky', 'musk'],
    ['  CEDAR   WOOD ', 'cedar wood'],
    ['intensely green', 'green'],
    // In no line of the maker's list, so nothing but itself.
    ['rose petals', 'rose petals'],
    ['not-a-word', 'not-a-word'],
    // Names every JavaScript object has.
    ['__proto__', '__proto__'],
    ['constructor', 'constructor'],
    ['', null],
    ['   ', null],
  ])('reads the word %j as %j', (typed, word) => {
    expect(readBrowseQuery({ word: typed }).word).toBe(word)
  })

  it('cuts a word longer than any a source line can hold', () => {
    const word = readBrowseQuery({ word: '🌹'.repeat(5000) }).word
    expect(word).toBe(`${'🌹'.repeat(60)}…`)
  })

  it.each([
    ['9', '9'],
    ['10b', '10B'],
    [' 5a ', '5A'],
    ['fine fragrance', '4'],
    ['"><script>', '4'],
    ['', '4'],
  ])('reads the category %j as %j', (typed, category) => {
    expect(readBrowseQuery({ sort: 'limit', category: typed }).category).toBe(
      category
    )
  })

  it.each([
    [{ sort: 'price' }, { sort: 'name' }],
    [{ sort: ['limit', 'name'] }, { sort: 'limit' }],
    [{ page: '0' }, { page: 1 }],
    [{ page: '1.5' }, { page: 1 }],
    [{ page: 'two' }, { page: 1 }],
    [{ family: ' ' }, { family: null }],
    // Unknown, but kept: it has to reach the empty state.
    [{ family: 'no-such-family' }, { family: 'no-such-family' }],
    [{ recorded: 'nothing-at-all' }, { recorded: 'nothing-at-all' }],
    [{ recorded: ' ' }, { recorded: null }],
  ])('reads %j as %j', (params, expected) => {
    expect(readBrowseQuery(params)).toMatchObject(expected)
  })
})

describe('browseHref', () => {
  it.each([
    [{}, '/materials'],
    [{ sort: 'recently-updated' }, '/materials?sort=recently-updated'],
    // The limit sort names its category, fine fragrance too.
    [{ sort: 'limit' }, '/materials?sort=limit&category=4'],
    [{ sort: 'limit', category: '9' }, '/materials?sort=limit&category=9'],
    // No other sort reads the category, so no other address carries it.
    [{ category: '9' }, '/materials'],
    [{ word: 'cedar wood' }, '/materials?word=cedar+wood'],
    [{ page: 2, family: 'woody' }, '/materials?family=woody&page=2'],
    [
      { recorded: NO_STANDARD_NO_CODES },
      '/materials?recorded=no-standard-no-codes',
    ],
  ] as const)('%j is %s', (changes, href) => {
    expect(browseHref({ ...PLAIN, ...changes })).toBe(href)
  })

  // app/robots.ts depends on this order.
  it('puts the word, the limit sort and the records before the rest', () => {
    expect(
      browseHref({
        word: 'musk',
        sort: 'limit',
        category: '4',
        recorded: NO_STANDARD_NO_CODES,
        family: 'musk',
        class: 'ester',
        page: 2,
      })
    ).toBe(
      '/materials?word=musk&sort=limit&category=4&recorded=no-standard-no-codes&family=musk&class=ester&page=2'
    )
  })

  it('writes an address that reads back as the same view', () => {
    const views = [
      PLAIN,
      { ...PLAIN, word: 'a&b=c #d+e%', page: 4 },
      { ...PLAIN, word: 'crème brûlée', class: 'ester' },
      { ...PLAIN, sort: 'limit' as const, category: '11B', family: 'green' },
      { ...PLAIN, recorded: NO_STANDARD_NO_CODES, class: 'lactone', page: 2 },
    ]
    for (const view of views) {
      expect(readBrowseQuery(paramsOf(browseHref(view)))).toEqual(view)
    }
  })
})

describe('wordHref', () => {
  it('gives every form of a word one address', () => {
    expect(wordHref('musk')).toBe('/materials?word=musk')
    expect(wordHref('Musky')).toBe('/materials?word=musk')
    expect(wordHref('slightly musk')).toBe('/materials?word=musk')
  })

  it('keeps words apart that the list does not join', () => {
    expect(wordHref('ambergris')).toBe('/materials?word=ambergris')
    expect(wordHref('ambery')).toBe('/materials?word=amber')
  })
})

describe('splitByCount', () => {
  const choice = (word: string, count: number) => ({ word, count })
  const words = (choices: { word: string }[]) => choices.map(({ word }) => word)

  it('leaves a menu whole that is short enough to show', () => {
    const menu = [choice('amber', 1), choice('musk', 5), choice('rose', 2)]
    expect(splitByCount(menu, 3)).toEqual({ first: menu, rest: [] })
  })

  it('puts the choices that list the most first, and keeps the rest in order', () => {
    const menu = [
      choice('amber', 2),
      choice('dry', 1),
      choice('musk', 7),
      choice('rose', 2),
      choice('woody', 9),
      choice('zesty', 1),
    ]
    const { first, rest } = splitByCount(menu, 4)
    expect(words(first)).toEqual(['woody', 'musk', 'amber', 'rose'])
    expect(words(rest)).toEqual(['dry', 'zesty'])
  })

  it('never cuts between two choices that list as many', () => {
    const menu = [
      choice('amber', 2),
      choice('dry', 2),
      choice('musk', 7),
      choice('rose', 2),
      choice('woody', 9),
    ]
    // Three would fit, but the third place is a three-way tie.
    const { first, rest } = splitByCount(menu, 3)
    expect(words(first)).toEqual(['woody', 'musk'])
    expect(words(rest)).toEqual(['amber', 'dry', 'rose'])
  })

  it('does not cut a menu whose top count too many share', () => {
    const menu = [choice('amber', 1), choice('dry', 1), choice('musk', 1)]
    expect(splitByCount(menu, 2)).toEqual({ first: menu, rest: [] })
  })

  it('keeps a choice that lists nothing, such as an active one, in the rest', () => {
    const menu = [choice('amber', 3), choice('gone', 0), choice('musk', 4)]
    const { first, rest } = splitByCount(menu, 2)
    expect(words(first)).toEqual(['musk', 'amber'])
    expect(words(rest)).toEqual(['gone'])
  })
})
