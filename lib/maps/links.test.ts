import { describe, expect, it } from 'vitest'

import { mapLinks } from './links'

describe('mapLinks', () => {
  it('leads to both maps, volatility first', () => {
    expect(mapLinks(null)).toEqual([
      { map: 'volatility', label: 'Volatility', href: '/volatility' },
      { map: 'odor', label: 'Odor', href: '/odor-map' },
    ])
  })

  it('carries a marked material to the other map', () => {
    expect(mapLinks('iso-e-super').map(({ href }) => href)).toEqual([
      '/volatility?highlight=iso-e-super',
      '/odor-map?highlight=iso-e-super',
    ])
  })
})
