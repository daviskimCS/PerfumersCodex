import type { IfraAbsence, UsageLimit } from '@/lib/types'

import type { IfraRecord } from './changes'
import { divisibleLimit, ifraStanding, limitFor } from './product'

/**
 * Materials in the order of their IFRA limit for one product category
 * (`/materials?sort=limit`). Pure and database-free, like `product.ts`.
 *
 * Only a percentage can be put in an order, and most materials have none. "No
 * Standard" is not a very high limit, a prohibition is not a limit of zero,
 * and a blank is not either of them, so nothing here turns one into a number:
 * each reason for having no percentage is a group of its own, after the ones
 * that have one.
 */

/** Where a material goes for one category, and the row that puts it there. */
export type LimitPlace =
  /** A restriction with a figure: the only kind that is ordered. */
  | { kind: 'percentage'; limit: UsageLimit; pct: number }
  | { kind: 'prohibited'; limit: UsageLimit }
  /** A restriction whose figure is not recorded. */
  | { kind: 'no-figure'; limit: UsageLimit }
  /**
   * A condition on the material itself. It can carry a percentage, of an
   * impurity for one, but never a share of the finished product.
   */
  | { kind: 'specification'; limit: UsageLimit }
  /** A Standard is in force, and sets no limit for this category. */
  | { kind: 'no-restriction'; limit: UsageLimit }
  /** A Standard is in force with no row for this category, or two. */
  | { kind: 'no-single-limit' }
  /** The newest check found no Standard. */
  | { kind: 'no-standard'; absence: IfraAbsence }
  /** Nobody has looked yet. */
  | { kind: 'unrecorded' }

export type LimitPlaceKind = LimitPlace['kind']

/**
 * The order of the groups: what a Standard limits or forbids, then what it
 * leaves open, then where there is no Standard to read.
 */
const GROUP_ORDER: readonly LimitPlaceKind[] = [
  'percentage',
  'prohibited',
  'no-figure',
  'specification',
  'no-restriction',
  'no-single-limit',
  'no-standard',
  'unrecorded',
]

export function limitPlace(record: IfraRecord, categoryId: string): LimitPlace {
  const standing = ifraStanding(record.usageLimits, record.ifraAbsences)
  if (standing.kind !== 'standard') return standing

  const limit = limitFor(standing.limits, categoryId)
  if (limit === null) return { kind: 'no-single-limit' }
  switch (limit.restrictionType) {
    case 'restriction': {
      const pct = divisibleLimit(limit)
      return pct === null
        ? { kind: 'no-figure', limit }
        : { kind: 'percentage', limit, pct }
    }
    case 'prohibition':
      return { kind: 'prohibited', limit }
    case 'specification':
      return { kind: 'specification', limit }
    case 'no_restriction':
      return { kind: 'no-restriction', limit }
  }
}

export interface LimitEntry<M> {
  material: M
  place: LimitPlace
}

export interface LimitGroup<M> {
  kind: LimitPlaceKind
  /** How many materials the whole group has, on this page or not. */
  count: number
  entries: LimitEntry<M>[]
}

/** Two percentages, the lower first. Anything else keeps the order given. */
function byPercentage(
  { place: a }: LimitEntry<unknown>,
  { place: b }: LimitEntry<unknown>
): number {
  return a.kind === 'percentage' && b.kind === 'percentage' ? a.pct - b.pct : 0
}

/**
 * Every material under its group, with the groups nothing falls in left out.
 * Equal percentages, and every other group, keep the order given.
 */
export function orderByLimit<M extends IfraRecord>(
  materials: readonly M[],
  categoryId: string
): LimitGroup<M>[] {
  const placed = materials.map((material) => ({
    material,
    place: limitPlace(material, categoryId),
  }))
  return GROUP_ORDER.flatMap((kind) => {
    const entries = placed
      .filter(({ place }) => place.kind === kind)
      .sort(byPercentage)
    return entries.length === 0
      ? []
      : [{ kind, count: entries.length, entries }]
  })
}

/**
 * One page of that order, still under its groups. A group that a page break
 * cuts is named again on the next page, with its whole count.
 */
export function pageOfGroups<M>(
  groups: readonly LimitGroup<M>[],
  page: number,
  pageSize: number
): LimitGroup<M>[] {
  let start = (page - 1) * pageSize
  return groups.flatMap((group) => {
    const from = Math.max(start, 0)
    const to = Math.max(start + pageSize, 0)
    start -= group.entries.length
    const entries = group.entries.slice(from, to)
    return entries.length === 0 ? [] : [{ ...group, entries }]
  })
}
