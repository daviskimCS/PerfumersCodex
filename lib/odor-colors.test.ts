import { describe, expect, it } from 'vitest'

import { foldOdorTerm } from '@/lib/cited-odors'
import { STRENGTH_FORMS, WORD_FORMS, wordOf } from '@/lib/odor-words'
import {
  COLORED_FAMILIES,
  COLORED_TERMS,
  contrast,
  familyField,
  termSwatch,
} from '@/lib/odor-colors'

describe('contrast', () => {
  it('matches the WCAG extremes', () => {
    expect(contrast('#000000', '#ffffff')).toBeCloseTo(21, 5)
    expect(contrast('#777777', '#777777')).toBeCloseTo(1, 5)
  })
})

describe('termSwatch', () => {
  it('keeps every word readable on its band, in both themes', () => {
    for (const term of [...COLORED_TERMS, 'a word in no group']) {
      const { light, dark } = termSwatch(term)
      expect(contrast(light.fill, light.ink), `${term} light`).toBeGreaterThan(
        4.5
      )
      expect(contrast(dark.fill, dark.ink), `${term} dark`).toBeGreaterThan(4.5)
    }
  })

  it('lists each word once, spelled the way the page combines them', () => {
    expect(new Set(COLORED_TERMS).size).toBe(COLORED_TERMS.length)
    for (const term of COLORED_TERMS) expect(foldOdorTerm(term)).toBe(term)
  })

  it('gives one word one colour, however its source capitalizes it', () => {
    expect(termSwatch('  CEDAR  Wood ')).toEqual(termSwatch('cedar wood'))
  })

  it('gives every form of one word the colour of its band', () => {
    for (const [first, ...others] of WORD_FORMS) {
      expect(COLORED_TERMS).toContain(first)
      for (const form of others) {
        expect(COLORED_TERMS).not.toContain(form)
        expect(termSwatch(form), form).toEqual(termSwatch(first))
      }
    }
    for (const [form, word] of Object.entries(STRENGTH_FORMS)) {
      expect(COLORED_TERMS).toContain(word)
      expect(COLORED_TERMS).not.toContain(form)
      expect(termSwatch(form), form).toEqual(termSwatch(word))
    }
  })

  it('tells different words apart, since the page never merges them', () => {
    expect(termSwatch('lemon').light.fill).not.toBe(
      termSwatch('lemon peel').light.fill
    )
  })

  it('falls back to grey for a word it does not know', () => {
    const fallback = termSwatch('a word in no group')
    expect(termSwatch('another unknown word')).toEqual(fallback)
    expect(fallback.light.fill).toMatch(/^#[0-9a-f]{6}$/)
  })
})

describe('WORD_FORMS', () => {
  it('lists each form once, folded, so no word belongs to two bands', () => {
    const forms = [...WORD_FORMS.flat(), ...Object.keys(STRENGTH_FORMS)]
    expect(new Set(forms).size).toBe(forms.length)
    for (const form of forms) expect(foldOdorTerm(form)).toBe(form)
    expect(wordOf('a word in no line')).toBe('a word in no line')
  })
})

describe('familyField', () => {
  it('keeps text and molecule readable on every field, in both themes', () => {
    for (const slug of [...COLORED_FAMILIES, 'no-such-family', undefined]) {
      const { light, dark } = familyField(slug)
      for (const swatch of [light, dark]) {
        expect(contrast(swatch.fill, swatch.ink), slug).toBeGreaterThan(4.5)
        expect(contrast(swatch.fill, swatch.line), slug).toBeGreaterThan(3)
      }
    }
  })
})
