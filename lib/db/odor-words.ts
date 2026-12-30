import { asc, eq, sql } from 'drizzle-orm'

import { materialCitedOdors, materials } from '@/db/schema'
import type { MaterialWords } from '@/lib/cited-odors'
import { db } from '@/lib/db'
import { materialIsPublished } from '@/lib/db/published'

/** ASCII's unit separator, which no printed word contains. */
const SEPARATOR = '\u001f'

/**
 * The words of every line a published material quotes, for the odor-word
 * filter on `/materials`. Like the odor map's read, it shows nothing that is
 * not already in a material's reviewed record (`MaterialDetail.citedOdors`).
 *
 * Evidence only: which words are forms of one word is the maker's list, and
 * `indexOdorWords` applies it (`lib/cited-odors.ts`). A match in SQL would
 * need a second copy of that list, and of how a term is folded.
 *
 * One row for each material, with the words of all its lines in their order:
 * every view of `/materials` reads this, and a row for each line would send
 * the material's id again with each.
 *
 * The order is fixed because it breaks ties over which form names a word.
 */
export async function listQuotedWords(): Promise<MaterialWords[]> {
  const rows = await db
    .select({
      materialId: materials.id,
      words: sql<string>`string_agg(array_to_string(${materialCitedOdors.descriptors}, ${SEPARATOR}::text), ${SEPARATOR}::text ORDER BY ${materialCitedOdors.position})`,
    })
    .from(materialCitedOdors)
    .innerJoin(materials, eq(materialCitedOdors.materialId, materials.id))
    .where(materialIsPublished())
    .groupBy(materials.id)
    .orderBy(asc(materials.canonicalName), asc(materials.slug))

  return rows.map(({ materialId, words }) => ({
    materialId,
    descriptors: words.split(SEPARATOR),
  }))
}
