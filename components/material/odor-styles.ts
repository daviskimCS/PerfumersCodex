import type { CSSProperties } from 'react'

import { familyField, termSwatch } from '@/lib/odor-colors'

/**
 * `lib/odor-colors.ts` as inline custom properties: both themes at once, for
 * the `.swatch` and `.material-field` classes (MATERIAL COLOURS in
 * globals.css) to choose from. The theme is a class on <html> that the server
 * never sees, so the choice has to be made in CSS.
 */

/** `familySlug`: the first family of the material whose page this is. */
export function termStyle(term: string, familySlug?: string): CSSProperties {
  const { light, dark } = termSwatch(term, familySlug)
  return {
    '--swatch-light': light.fill,
    '--swatch-ink-light': light.ink,
    '--swatch-dark': dark.fill,
    '--swatch-ink-dark': dark.ink,
  } as CSSProperties
}

export function fieldStyle(familySlug: string | undefined): CSSProperties {
  const { light, dark } = familyField(familySlug)
  return {
    '--swatch-light': light.fill,
    '--swatch-ink-light': light.ink,
    '--swatch-line-light': light.line,
    '--swatch-dark': dark.fill,
    '--swatch-ink-dark': dark.ink,
    '--swatch-line-dark': dark.line,
  } as CSSProperties
}
