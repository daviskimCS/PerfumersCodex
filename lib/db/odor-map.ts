import { asc, eq } from 'drizzle-orm'

import { materialCitedOdors, materials } from '@/db/schema'
import { db } from '@/lib/db'
import { materialIsPublished } from '@/lib/db/published'
import type { OdorMapInput } from '@/lib/odor-map/map'

/**
 * The odor map's one read (`app/odor-map/page.tsx`): every published
 * material with the lines its page quotes, in the page's order.
 *
 * As on the volatility map, everything shown is already part of each
 * material's reviewed record (`MaterialDetail.citedOdors`), so the map needs
 * no review of its own while it reads nothing else. It must never be
 * embedded on a material page, whose fingerprint covers only its own data.
 */
export async function listOdorMapMaterials(): Promise<OdorMapInput[]> {
  const rows = await db
    .select({
      slug: materials.slug,
      canonicalName: materials.canonicalName,
      attribution: materialCitedOdors.attribution,
      quote: materialCitedOdors.quote,
      descriptors: materialCitedOdors.descriptors,
      context: materialCitedOdors.context,
      sourceId: materialCitedOdors.sourceId,
    })
    .from(materials)
    // Left, so the page can say how many materials have no quoted line.
    .leftJoin(
      materialCitedOdors,
      eq(materialCitedOdors.materialId, materials.id)
    )
    .where(materialIsPublished())
    .orderBy(asc(materials.slug), asc(materialCitedOdors.position))

  const bySlug = new Map<string, OdorMapInput>()
  for (const { slug, canonicalName, ...line } of rows) {
    const material = bySlug.get(slug) ?? { slug, canonicalName, citedOdors: [] }
    bySlug.set(slug, material)
    // Null together: the row is a material with no line joined to it.
    if (
      line.attribution === null ||
      line.quote === null ||
      line.descriptors === null ||
      line.sourceId === null
    ) {
      continue
    }
    material.citedOdors.push({
      attribution: line.attribution,
      quote: line.quote,
      descriptors: line.descriptors,
      context: line.context,
      sourceId: line.sourceId,
    })
  }
  return [...bySlug.values()]
}
