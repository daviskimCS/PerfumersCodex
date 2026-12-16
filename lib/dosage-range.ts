import type { UsageGuidance } from '@/lib/types'

/**
 * The typical-use range as one phrase, tolerating either bound being absent.
 *
 * Pure and database-free, like `lib/cited-odors.ts`: the material page and
 * `db:review show` both call it, so the maker reviews the range exactly as
 * the page prints it.
 *
 * Never says what the percentage is a share of. The phrase carries the
 * source's citation, producers often do not state a base, and the row does
 * not record one (docs/database-schema.md), so adding "of the concentrate"
 * would cite the source for something it does not say.
 */
export function dosageRange(
  guidance: Pick<UsageGuidance, 'typicalPctMin' | 'typicalPctMax'>
): string | null {
  const { typicalPctMin: min, typicalPctMax: max } = guidance
  if (min !== null && max !== null) return `${min}–${max}%`
  if (min !== null) return `from ${min}%`
  if (max !== null) return `up to ${max}%`
  return null
}
