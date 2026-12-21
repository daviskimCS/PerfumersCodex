import type { FamilyRef } from '@/lib/types'

/**
 * The volatility map's family picker (`app/volatility/page.tsx`): which
 * families a reader can pick, which one the address picked, and the address
 * for each choice. Pure, so it is tested without a database.
 *
 * Picking a family paints its materials' dots in that family's colour and
 * leaves the rest grey (maker's decision 2026-12-20). One colour at a time,
 * so no dot has to be told apart from another by hue, and the picker prints
 * the family's name beside its colour.
 */

export interface FamilyOnMap extends FamilyRef {
  /** How many plotted materials list it. */
  count: number
}

/** Every family a plotted material lists, by name, with how many list it. */
export function familiesOnMap(
  points: readonly { families: readonly FamilyRef[] }[]
): FamilyOnMap[] {
  const bySlug = new Map<string, FamilyOnMap>()
  for (const { families } of points) {
    for (const { slug, name } of families) {
      const family = bySlug.get(slug) ?? { slug, name, count: 0 }
      family.count += 1
      bySlug.set(slug, family)
    }
  }
  return [...bySlug.values()].sort(
    (a, b) => a.name.localeCompare(b.name, 'en') || a.slug.localeCompare(b.slug)
  )
}

/**
 * The family `?family=` asks for, when some plotted material lists it.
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
