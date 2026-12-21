/**
 * How strong a reader wants a material's field: the colour behind its name
 * and molecule, and the pinned bar (maker's decision 2026-12-21). Chosen
 * from the theme switch, once for day and once for night, and kept in their
 * browser and nowhere else. `/privacy` lists both keys.
 *
 * The colours themselves are `familyField`'s levels in `lib/odor-colors.ts`.
 * The choice reaches the stylesheet as `data-day-color` and
 * `data-night-color` on <html> (MATERIAL COLOURS in globals.css), which the
 * inline script in `app/layout.tsx` sets before first paint.
 *
 * Pure, so the layout (a server component) can read the keys.
 */

export const COLOR_LEVELS = ['full', 'soft', 'low', 'tint'] as const
export type ColorLevel = (typeof COLOR_LEVELS)[number]

export type ColorMode = 'day' | 'night'

export const DEFAULT_COLOR_LEVEL: ColorLevel = 'full'

export const COLOR_STORAGE_KEYS: Readonly<Record<ColorMode, string>> = {
  day: 'perfumers-codex:day-color',
  night: 'perfumers-codex:night-color',
}

/** Anything but a known level is the default: storage is the reader's to edit. */
export function parseColorLevel(stored: string | null | undefined): ColorLevel {
  return COLOR_LEVELS.find((level) => level === stored) ?? DEFAULT_COLOR_LEVEL
}
