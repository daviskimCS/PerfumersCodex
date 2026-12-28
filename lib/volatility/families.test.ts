import { describe, expect, it } from 'vitest'

import {
  familiesOnMap,
  firstFamily,
  pickedFamily,
  volatilityHref,
} from '@/lib/volatility/families'

const woody = { slug: 'woody', name: 'Woody' }
const amber = { slug: 'amber', name: 'Amber' }
const musk = { slug: 'musk', name: 'Musk' }

describe('familiesOnMap', () => {
  it('lists first families only, by name, so the counts are the dots', () => {
    expect(
      familiesOnMap([
        { families: [woody, amber] },
        { families: [woody] },
        { families: [] },
        { families: [musk, woody] },
      ])
    ).toEqual([
      { ...musk, count: 1 },
      { ...woody, count: 2 },
    ])
  })

  it('is empty when no plotted material lists a family', () => {
    expect(familiesOnMap([{ families: [] }])).toEqual([])
  })
})

describe('pickedFamily', () => {
  const families = familiesOnMap([
    { families: [woody, musk] },
    { families: [amber] },
  ])

  it('honours a family some plotted material lists first', () => {
    expect(pickedFamily('woody', families)?.name).toBe('Woody')
    expect(pickedFamily('  amber ', families)?.name).toBe('Amber')
  })

  it('picks nothing for an unknown, empty or missing slug', () => {
    expect(pickedFamily('citrus', families)).toBeUndefined()
    expect(pickedFamily('', families)).toBeUndefined()
    expect(pickedFamily(undefined, families)).toBeUndefined()
  })

  it('picks nothing for a family no material has first', () => {
    expect(pickedFamily('musk', families)).toBeUndefined()
  })

  it('does not read an injected value as a slug', () => {
    expect(pickedFamily('woody&highlight=x', families)).toBeUndefined()
  })
})

describe('firstFamily', () => {
  it('is the one the material’s page lists first', () => {
    expect(firstFamily({ families: [musk, amber] })).toBe(musk)
    expect(firstFamily({ families: [] })).toBeUndefined()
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
