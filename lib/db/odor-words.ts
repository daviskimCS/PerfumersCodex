import { asc, eq } from 'drizzle-orm'

import { materialCitedOdors, materials } from '@/db/schema'
import type { MaterialWords } from '@/lib/cited-odors'
import { db } from '@/lib/db'
import { materialIsPublished } from '@/lib/db/published'

/**
 * The words of every line a published material quotes, for the odor-word
 * filter on `/materials`. Like the odor map's read, it shows nothing that is
 * not already in a material's reviewed record (`MaterialDetail.citedOdors`).
 *
 * Evidence only: which words are forms of one word is the maker's list, and
 * `indexOdorWords` applies it (`lib/cited-odors.ts`). A match in SQL would
 * need a second copy of that list, and of how a term is folded.
 *
 * The order is fixed because it breaks ties over which form names a word.
 */
export async function listQuotedWords(): Promise<MaterialWords[]> {
  return db
    .select({
      materialId: materialCitedOdors.materialId,
      descriptors: materialCitedOdors.descriptors,
    })
    .from(materialCitedOdors)
    .innerJoin(materials, eq(materialCitedOdors.materialId, materials.id))
    .where(materialIsPublished())
    .orderBy(
      asc(materials.canonicalName),
      asc(materials.slug),
      asc(materialCitedOdors.position)
    )
}
