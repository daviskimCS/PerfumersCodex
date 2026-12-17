import { describe, expect, it } from 'vitest'

import { compareHref, MAX_COMPARED, readCompared } from './address'

describe('readCompared', () => {
  it.each([
    ['nothing', undefined, []],
    ['an empty value', '', []],
    ['one slug', 'test-a', ['test-a']],
    ['a list, in its own order', 'test-b,test-a', ['test-b', 'test-a']],
    ['a repeated key', ['test-a', 'test-b'], ['test-a', 'test-b']],
    [
      'both at once',
      ['test-a,test-b', 'test-c'],
      ['test-a', 'test-b', 'test-c'],
    ],
    ['stray commas and spaces', ',test-a, ,test-b,,', ['test-a', 'test-b']],
    ['the same slug twice', 'test-a,test-b,test-a', ['test-a', 'test-b']],
  ])('reads %s', (_, raw, slugs) => {
    expect(readCompared(raw)).toEqual({ slugs, tooMany: false })
  })

  it('keeps the first four and says there were more', () => {
    expect(readCompared('a,b,c,d,e')).toEqual({
      slugs: ['a', 'b', 'c', 'd'],
      tooMany: true,
    })
  })

  it('does not count a repeat or a blank towards the four', () => {
    const asked = readCompared(['a,b,a', '', 'c', 'b,d'])
    expect(asked.slugs).toHaveLength(MAX_COMPARED)
    expect(asked.tooMany).toBe(false)
  })
})

describe('compareHref', () => {
  it('has one address for no choice', () => {
    expect(compareHref([])).toBe('/compare')
  })

  it('keeps the order and leaves the commas readable', () => {
    expect(compareHref(['iso-e-super', 'ambroxan'])).toBe(
      '/compare?m=iso-e-super,ambroxan'
    )
  })

  it('cannot be broken out of by a slug', () => {
    const href = compareHref(['a&b=c', 'd,e#f'])
    expect(href).toBe('/compare?m=a%26b%3Dc,d%2Ce%23f')
    expect([
      ...new URL(href, 'https://example.test').searchParams.keys(),
    ]).toEqual(['m'])
  })

  it('reads back as it was written', () => {
    const slugs = ['test-d', 'test-a', 'test-c', 'test-b']
    const { searchParams } = new URL(compareHref(slugs), 'https://example.test')
    expect(readCompared(searchParams.getAll('m')).slugs).toEqual(slugs)
  })
})
