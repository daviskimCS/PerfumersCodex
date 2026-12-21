import { and, asc, count, eq, inArray, isNotNull } from 'drizzle-orm'

import {
  families,
  materialComputedProperties,
  materialFamilies,
  materials,
} from '@/db/schema'
import { db } from '@/lib/db'
import { materialIsPublished } from '@/lib/db/published'
import type { ComputedProperties, FamilyRef, MaterialDetail } from '@/lib/types'

/**
 * The volatility map's one read (`app/volatility/page.tsx`).
 *
 * Every plotted value is already part of its own material's reviewed record:
 * `molecularWeight` is an identity scalar, `logp` a computed property and
 * `families` the material's families in its own order, all inside
 * `MaterialDetail` and so inside the fingerprint. The map adds no
 * field and needs no review of its own, which holds only while it reads
 * nothing else and only published rows (`materialIsPublished`, the stored
 * `content_hash` check every list uses). It must never be embedded on a
 * material page, where it would show other materials' data outside that
 * page's fingerprint.
 */

export type VolatilityPoint = Pick<MaterialDetail, 'slug' | 'canonicalName'> & {
  molecularWeight: number
  logp: number
  rdkitVersion: ComputedProperties['rdkitVersion']
  /** In the material's own order, as its page lists them (for the family picker). */
  families: FamilyRef[]
}

export interface VolatilityMap {
  /** Ordered by molecular weight, lightest first, then name. */
  points: VolatilityPoint[]
  /** Every published material, plotted or not, so the page can say how many it left out. */
  publishedCount: number
}

export async function getVolatilityMap(): Promise<VolatilityMap> {
  const [rows, published] = await Promise.all([
    db
      .select({
        id: materials.id,
        slug: materials.slug,
        canonicalName: materials.canonicalName,
        molecularWeight: materials.molecularWeight,
        logp: materialComputedProperties.logp,
        rdkitVersion: materialComputedProperties.rdkitVersion,
      })
      .from(materials)
      .innerJoin(
        materialComputedProperties,
        eq(materialComputedProperties.materialId, materials.id)
      )
      .where(
        and(
          materialIsPublished(),
          isNotNull(materials.smiles),
          isNotNull(materials.molecularWeight),
          isNotNull(materialComputedProperties.logp)
        )
      )
      .orderBy(asc(materials.molecularWeight), asc(materials.canonicalName)),
    db.select({ value: count() }).from(materials).where(materialIsPublished()),
  ])

  const ids = rows.map((row) => row.id)
  const familyRows =
    ids.length === 0
      ? []
      : await db
          .select({
            materialId: materialFamilies.materialId,
            slug: families.slug,
            name: families.name,
          })
          .from(materialFamilies)
          .innerJoin(families, eq(materialFamilies.familyId, families.id))
          .where(inArray(materialFamilies.materialId, ids))
          .orderBy(asc(materialFamilies.position), asc(families.name))
  const familiesOf = new Map<string, FamilyRef[]>()
  for (const { materialId, slug, name } of familyRows) {
    const list = familiesOf.get(materialId) ?? []
    list.push({ slug, name })
    familiesOf.set(materialId, list)
  }

  return {
    points: rows.flatMap((row) =>
      // Unreachable nulls — the WHERE above excludes them. The guard narrows
      // the types without an assertion.
      row.molecularWeight === null || row.logp === null
        ? []
        : [
            {
              slug: row.slug,
              canonicalName: row.canonicalName,
              molecularWeight: Number(row.molecularWeight),
              logp: Number(row.logp),
              rdkitVersion: row.rdkitVersion,
              families: familiesOf.get(row.id) ?? [],
            },
          ]
    ),
    publishedCount: published[0]?.value ?? 0,
  }
}
