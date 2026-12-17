import { and, eq, inArray, type SQL } from 'drizzle-orm'

import {
  families,
  materialChemicalClasses,
  materialFamilies,
  materials,
} from '@/db/schema'
import { db } from '@/lib/db'

/**
 * The ways a browse list narrows, written once for every read that narrows
 * with them: the materials themselves, their IFRA rows, and the counts beside
 * the families and the classes. A number in a filter row is a promise of how
 * many materials choosing it will list, which holds only while they all ask
 * the same question.
 */
export interface MaterialFilter {
  /** One olfactive family, by slug. Null or left out: every family. */
  familySlug?: string | null
  /** One structural class, by slug. Null or left out: every class. */
  classSlug?: string | null
  /**
   * Only these materials, by id, where TypeScript decided which: the odor
   * word's (`indexOdorWords`). An empty list matches nothing.
   */
  materialIds?: readonly string[] | null
}

/**
 * The filters as one condition on `materials`, or undefined when there are
 * none. They compose: each answers a different question ("what smells woody",
 * "what is an ester", "what do sources call musk"), so none may quietly
 * override another.
 *
 * Subqueries rather than joins, so a material in two families (or two
 * classes) cannot come back twice, and a count needs no DISTINCT to be right.
 *
 * This is not the review gate. Every caller still asks for
 * `materialIsPublished()` itself.
 */
export function materialMatches({
  familySlug = null,
  classSlug = null,
  materialIds = null,
}: MaterialFilter): SQL | undefined {
  return and(
    familySlug === null
      ? undefined
      : inArray(
          materials.id,
          db
            .select({ materialId: materialFamilies.materialId })
            .from(materialFamilies)
            .innerJoin(families, eq(materialFamilies.familyId, families.id))
            .where(eq(families.slug, familySlug))
        ),
    // `class_slug` IS the class's primary key, so this needs no join to
    // `chemical_classes` — and an unknown slug matches nothing, which is the
    // empty state the browse page wants rather than a silently wider list.
    classSlug === null
      ? undefined
      : inArray(
          materials.id,
          db
            .select({ materialId: materialChemicalClasses.materialId })
            .from(materialChemicalClasses)
            .where(eq(materialChemicalClasses.classSlug, classSlug))
        ),
    materialIds === null ? undefined : inArray(materials.id, [...materialIds])
  )
}
