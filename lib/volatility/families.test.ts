import { describe, expect, it } from 'vitest'

import {
  familiesOnMap,
  pickedFamily,
  volatilityHref,
} from '@/lib/volatility/families'

const woody = { slug: 'woody', name: 'Woody' }
const amber = { slug: 'amber', name: 'Amber' }
const musk = { slug: 'musk', name: 'Musk' }

describe('familiesOnMap', () => {
  it('lists every family once, by name, with how many materials list it', () => {
    expect(
      familiesOnMap([
        { families: [woody, amber] },
        { families: [woody] },
        { families: [] },
        { families: [musk, woody] },
      ])
    ).toEqual([
      { ...amber, count: 1 },
      { ...musk, count: 1 },
      { ...woody, count: 3 },
    ])
  })

  it('is empty when no plotted material lists a family', () => {
    expect(familiesOnMap([{ families: [] }])).toEqual([])
  })
})

describe('pickedFamily', () => {
  const families = familiesOnMap([{ families: [woody, amber] }])

  it('honours a family some plotted material lists', () => {
    expect(pickedFamily('woody', families)?.name).toBe('Woody')
    expect(pickedFamily('  amber ', families)?.name).toBe('Amber')
  })

  it('picks nothing for an unknown, empty or missing slug', () => {
    expect(pickedFamily('citrus', families)).toBeUndefined()
    expect(pickedFamily('', families)).toBeUndefined()
    expect(pickedFamily(undefined, families)).toBeUndefined()
  })

  it('does not read an injected value as a slug', () => {
    expect(pickedFamily('woody&highlight=x', families)).toBeUndefined()
  })
})

describe('volatilityHref', () => {
  it('writes family before highlight, for robots.txt', () => {
    expect(volatilityHref({ family: 'woody', highlight: 'iso-e-super' })).toBe(
      '/volatility?family=woody&highlight=iso-e-super'
    )
  })

  it('leaves out what is not set', () => {
    expect(volatilityHref({})).toBe('/volatility')
    expect(volatilityHref({ family: null, highlight: 'ambroxan' })).toBe(
      '/volatility?highlight=ambroxan'
    )
    expect(volatilityHref({ family: 'musk' })).toBe('/volatility?family=musk')
  })
})
