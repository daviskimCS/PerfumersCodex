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

/** A hex colour's OKLCH lightness, chroma and hue: what the eye is shown. */
function oklch(hex: string): [number, number, number] {
  const [r, g, b] = [1, 3, 5].map((at) => {
    const v = parseInt(hex.slice(at, at + 2), 16) / 255
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
  })
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
  const lightness = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s
  const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s
  const bb = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s
  const hue = (Math.atan2(bb, a) * 180) / Math.PI
  return [lightness, Math.hypot(a, bb), (hue + 360) % 360]
}

/**
 * A yellow darkened is olive, khaki or mustard: Citral's page was, when a
 * dark page darkened its field. A yellow must stay nearly as light in dark
 * mode as in light.
 */
function expectNoMustard(
  { light, dark }: { light: { fill: string }; dark: { fill: string } },
  name: string
) {
  const [lightness, chroma, hue] = oklch(light.fill)
  if (hue < 80 || hue > 125 || chroma < 0.06) return
  expect(oklch(dark.fill)[0], name).toBeGreaterThan(lightness * 0.88)
}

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

  it('keeps every word readable beside every field, in both themes', () => {
    for (const family of COLORED_FAMILIES) {
      for (const term of COLORED_TERMS) {
        const { light, dark } = termSwatch(term, family)
        const name = `${term} on ${family}`
        expect(contrast(light.fill, light.ink), name).toBeGreaterThan(4.5)
        expect(contrast(dark.fill, dark.ink), name).toBeGreaterThan(4.5)
      }
    }
  })

  it('quiets a word far in hue from the field, and no other', () => {
    // Brick red on a lemon page; lemon on a lemon page; a grey anywhere.
    expect(oklch(termSwatch('spicy', 'citrus').light.fill)[1]).toBeLessThan(
      oklch(termSwatch('spicy').light.fill)[1]
    )
    expect(termSwatch('lemon', 'citrus')).toEqual(termSwatch('lemon'))
    expect(termSwatch('clean', 'citrus')).toEqual(termSwatch('clean'))
    // A family with no colour has no hue to be far from.
    expect(termSwatch('spicy', 'no-such-family')).toEqual(termSwatch('spicy'))
  })

  it('never turns a yellow to mustard on a dark page', () => {
    for (const term of COLORED_TERMS) {
      expectNoMustard(termSwatch(term), term)
      for (const family of COLORED_FAMILIES) {
        expectNoMustard(termSwatch(term, family), `${term} on ${family}`)
      }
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

  it('never turns a yellow field to mustard on a dark page', () => {
    for (const slug of COLORED_FAMILIES) {
      expectNoMustard(familyField(slug), slug)
    }
    expect(oklch(familyField('citrus').dark.fill)[0]).toBeGreaterThan(0.8)
  })

  it('keeps text and molecule readable at every level a reader can choose', () => {
    for (const slug of [...COLORED_FAMILIES, 'no-such-family', undefined]) {
      const { day, night } = familyField(slug)
      for (const swatch of [...Object.values(day), ...Object.values(night)]) {
        expect(contrast(swatch.fill, swatch.ink), slug).toBeGreaterThan(4.5)
        expect(contrast(swatch.fill, swatch.line), slug).toBeGreaterThan(3)
      }
    }
  })

  it('makes a quieter day field paler, never darker', () => {
    for (const slug of COLORED_FAMILIES) {
      const { light, day } = familyField(slug)
      const [lightness, chroma] = oklch(light.fill)
      for (const level of [day.soft, day.low]) {
        expect(oklch(level.fill)[0], slug).toBeGreaterThanOrEqual(
          lightness - 0.01
        )
        expect(oklch(level.fill)[1], slug).toBeLessThan(chroma)
      }
    }
  })

  it('makes each night level dimmer than the one before', () => {
    for (const slug of COLORED_FAMILIES) {
      const { dark, night } = familyField(slug)
      // Lightness only falls where the ink stays the same: a field that
      // changes ink moves away from the middle to keep its text readable.
      if (night.soft.ink === dark.ink) {
        expect(oklch(night.soft.fill)[0], slug).toBeLessThan(
          oklch(dark.fill)[0] + 0.005
        )
      }
      expect(oklch(night.tint.fill)[0], slug).toBeLessThan(0.4)
    }
  })

  it('gives a field the same ink in both themes', () => {
    for (const slug of COLORED_FAMILIES) {
      const { light, dark } = familyField(slug)
      expect(dark.ink, slug).toBe(light.ink)
    }
  })
})
