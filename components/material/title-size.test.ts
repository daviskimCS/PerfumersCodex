import { describe, expect, it } from 'vitest'

import { titleSizeClass } from './title-size'

describe('titleSizeClass', () => {
  it('sets a short name at the top of the scale', () => {
    expect(titleSizeClass('Citral')).toContain('xl:text-7xl')
    expect(titleSizeClass('Iso E Super')).toContain('xl:text-7xl')
  })

  it('steps down for a name that would wrap to many lines', () => {
    expect(titleSizeClass('Birch Tar Oil Rectified')).not.toContain('text-7xl')
  })

  it('steps down again for a word too long for the column', () => {
    expect(titleSizeClass('Dihydromyrcenol')).toBe('text-4xl lg:text-5xl')
  })

  it('counts a hyphen as a place to break', () => {
    expect(titleSizeClass('gamma-Undecalactone')).toBe('text-4xl lg:text-5xl')
    expect(titleSizeClass('cis-3-Hexenol')).toContain('xl:text-7xl')
  })
})
