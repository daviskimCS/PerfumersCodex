import type { FamilyRef } from '@/lib/types'

/**
 * The volatility map's legend (`app/volatility/page.tsx`): the families its
 * dots are coloured by, which one the address brings forward, and the
 * address for each choice. Pure, so it is tested without a database.
 *
 * Every dot is in the colour of its material's first family at once (maker's
 * decision 2026-12-28), so the legend counts first families only and its
 * numbers are the dots. No family has to be told by hue: the legend prints
 * each name beside its colour, and the table names every material's.
 */

export interface FamilyOnMap extends FamilyRef {
  /** How many plotted materials list it first. */
  count: number
}

/** The family a material's dot is coloured by: the first its page lists. */
export function firstFamily(point: {
  families: readonly FamilyRef[]
}): FamilyRef | undefined {
  return point.families[0]
}

/** Every first family on the map, by name, with how many dots are in it. */
export function familiesOnMap(
  points: readonly { families: readonly FamilyRef[] }[]
): FamilyOnMap[] {
  const bySlug = new Map<string, FamilyOnMap>()
  for (const point of points) {
    const first = firstFamily(point)
    if (first === undefined) continue
    const { slug, name } = first
    const family = bySlug.get(slug) ?? { slug, name, count: 0 }
    family.count += 1
    bySlug.set(slug, family)
  }
  return [...bySlug.values()].sort(
    (a, b) => a.name.localeCompare(b.name, 'en') || a.slug.localeCompare(b.slug)
  )
}

/**
 * The family `?family=` asks for, when some plotted material lists it first.
 * Anything else picks nothing, so the page never names an unknown slug.
 */
export function pickedFamily(
  requested: string | undefined,
  families: readonly FamilyOnMap[]
): FamilyOnMap | undefined {
  const slug = requested?.trim()
  if (!slug) return undefined
  return families.find((family) => family.slug === slug)
}

/**
 * The map's address. `family` goes first, so `app/robots.ts` can keep
 * crawlers off its combinations with `highlight`.
 */
export function volatilityHref({
  family,
  highlight,
}: {
  family?: string | null
  highlight?: string | null
}): string {
  const params = new URLSearchParams()
  if (family) params.set('family', family)
  if (highlight) params.set('highlight', highlight)
  const query = params.toString()
  return query === '' ? '/volatility' : `/volatility?${query}`
}
