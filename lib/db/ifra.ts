import { and, asc, eq, inArray, ne, notInArray } from 'drizzle-orm'

import {
  materialHazards,
  materialIfraAbsences,
  materials,
  materialUsageLimits,
  sources,
  usageCategories,
} from '@/db/schema'
import { db } from '@/lib/db'
import { materialMatches, type MaterialFilter } from '@/lib/db/filters'
import {
  DEFAULT_PAGE_SIZE,
  listMaterialsByIds,
  listStructureThumbnails,
  type MaterialList,
} from '@/lib/db/materials'
import { materialIsPublished } from '@/lib/db/published'
import type { IfraCategory } from '@/lib/ifra/categories'
import {
  amendmentNumber,
  type Amendment,
  type IfraRecord,
} from '@/lib/ifra/changes'
import {
  orderByLimit,
  pageOfGroups,
  type LimitGroup,
} from '@/lib/ifra/limit-order'
import { FINE_FRAGRANCE_CATEGORY, noStandardInForce } from '@/lib/ifra/product'
import type { Citation, MaterialDetail, MaterialSummary } from '@/lib/types'

/**
 * IFRA rows read across materials: the amendments page (`app/ifra/page.tsx`)
 * and the materials index, sorted by limit or narrowed to what the records
 * hold (`app/materials/page.tsx`).
 *
 * Like the volatility map, both show only values that are already part of
 * each material's reviewed record (`usageLimits`, `ifraAbsences` and their
 * sources are all in `MaterialDetail`), and only for published materials.
 * Neither may be embedded on a material page, where it would show other
 * materials' data outside that page's fingerprint.
 */

export type IfraMaterial = Pick<
  MaterialDetail,
  'id' | 'slug' | 'canonicalName'
> &
  IfraRecord

/**
 * Every published material the filter matches, by name, with its dated IFRA
 * rows, or with none.
 */
async function listIfraMaterials(
  filter: MaterialFilter = {}
): Promise<IfraMaterial[]> {
  const shown = and(materialIsPublished(), materialMatches(filter))
  const [materialRows, limitRows, absenceRows] = await Promise.all([
    db
      .select({
        id: materials.id,
        slug: materials.slug,
        canonicalName: materials.canonicalName,
      })
      .from(materials)
      .where(shown)
      .orderBy(asc(materials.canonicalName), asc(materials.slug)),
    db
      .select({
        limit: materialUsageLimits,
        categoryName: usageCategories.name,
      })
      .from(materialUsageLimits)
      .innerJoin(materials, eq(materialUsageLimits.materialId, materials.id))
      .innerJoin(
        usageCategories,
        eq(materialUsageLimits.categoryId, usageCategories.id)
      )
      .where(shown)
      .orderBy(asc(usageCategories.sortOrder)),
    db
      .select({ absence: materialIfraAbsences })
      .from(materialIfraAbsences)
      .innerJoin(materials, eq(materialIfraAbsences.materialId, materials.id))
      .where(shown),
  ])

  const byId = new Map<string, IfraMaterial>(
    materialRows.map((row) => [
      row.id,
      { ...row, usageLimits: [], ifraAbsences: [] },
    ])
  )
  for (const { limit, categoryName } of limitRows) {
    byId.get(limit.materialId)?.usageLimits.push({
      categoryId: limit.categoryId,
      categoryName,
      restrictionType: limit.restrictionType,
      // numeric arrives as a string (db/schema.ts).
      maxPct: limit.maxPct === null ? null : Number(limit.maxPct),
      notes: limit.notes,
      ifraAmendmentVersion: limit.ifraAmendmentVersion,
      verifiedAt: limit.verifiedAt.toISOString(),
      sourceId: limit.sourceId,
    })
  }
  for (const { absence } of absenceRows) {
    byId.get(absence.materialId)?.ifraAbsences.push({
      ifraAmendmentVersion: absence.ifraAmendmentVersion,
      verifiedAt: absence.verifiedAt.toISOString(),
      notes: absence.notes,
      sourceId: absence.sourceId,
    })
  }
  return [...byId.values()]
}

/**
 * The categories a published material has a limit for, in IFRA's own order.
 * Not the whole reference table: until a reviewed page prints a category,
 * nobody has checked its name.
 */
async function listIfraCategories(): Promise<IfraCategory[]> {
  return db
    .select({
      categoryId: usageCategories.id,
      categoryName: usageCategories.name,
    })
    .from(usageCategories)
    .where(
      inArray(
        usageCategories.id,
        db
          .select({ categoryId: materialUsageLimits.categoryId })
          .from(materialUsageLimits)
          .innerJoin(
            materials,
            eq(materialUsageLimits.materialId, materials.id)
          )
          .where(materialIsPublished())
      )
    )
    .orderBy(asc(usageCategories.sortOrder))
}

export interface MaterialsByLimit extends Pick<
  MaterialList,
  'total' | 'thumbnails'
> {
  /** The page asked for, under the groups of `lib/ifra/limit-order.ts`. */
  groups: LimitGroup<MaterialSummary>[]
  /** Every category there is to choose from; empty before the first limit. */
  categories: IfraCategory[]
  /** The one the list is ordered by, null only when there are none. */
  category: IfraCategory | null
}

/**
 * One page of the index ordered by IFRA limit. The rows are evidence and
 * `orderByLimit` decides the order (docs/architecture.md D2), so every match
 * is read and then cut to a page, which a curated corpus can afford.
 *
 * A category no published material has a limit for falls back to fine
 * fragrance, as an unknown sort falls back to the name: the page always says
 * which category it shows.
 */
export async function listMaterialsByLimit({
  categoryId,
  page,
  ...filter
}: MaterialFilter & {
  categoryId: string
  page: number
}): Promise<MaterialsByLimit> {
  const [records, categories] = await Promise.all([
    listIfraMaterials(filter),
    listIfraCategories(),
  ])
  const named = (id: string) =>
    categories.find((category) => category.categoryId === id)
  const category =
    named(categoryId) ?? named(FINE_FRAGRANCE_CATEGORY) ?? categories[0] ?? null

  const groups = pageOfGroups(
    orderByLimit(records, category?.categoryId ?? FINE_FRAGRANCE_CATEGORY),
    page,
    DEFAULT_PAGE_SIZE
  )
  const ids = groups.flatMap(({ entries }) =>
    entries.map(({ material }) => material.id)
  )
  const [summaries, thumbnails] = await Promise.all([
    listMaterialsByIds(ids),
    listStructureThumbnails(ids),
  ])
  const summaryById = new Map(summaries.map((item) => [item.id, item]))

  return {
    groups: groups.map((group) => ({
      ...group,
      // A material hidden between the two reads has no summary, and goes.
      entries: group.entries.flatMap(({ material, place }) => {
        const summary = summaryById.get(material.id)
        return summary === undefined ? [] : [{ material: summary, place }]
      }),
    })),
    total: records.length,
    thumbnails,
    categories,
    category,
  }
}

/**
 * The ids of every published material whose newest check found no IFRA
 * Standard and that has no GHS hazard code stored
 * (`/materials?recorded=no-standard-no-codes`).
 *
 * "No Standard" is `ifraStanding`'s rule, the one the hero and the limit order
 * print, so a material nobody has looked up is not in the list, and neither
 * is one whose Standard a newer index still carries. A natural is left out
 * whatever its rows say: IFRA's limits on the molecules in it still apply,
 * and its hero says so in the place of "No Standard".
 *
 * Every view of `/materials` prints how many there are, so this reads only the
 * amendments of the materials that could be in the list, never whole rows.
 *
 * This is what the records hold. It is not a finding that a material is safe,
 * and whatever lists by it has to say so.
 */
export async function listNoStandardNoCodeIds(): Promise<string[]> {
  const candidate = and(
    materialIsPublished(),
    ne(materials.materialType, 'natural'),
    notInArray(
      materials.id,
      db
        .select({ materialId: materialHazards.materialId })
        .from(materialHazards)
    )
  )
  const [absences, limits] = await Promise.all([
    db
      .selectDistinct({
        materialId: materialIfraAbsences.materialId,
        version: materialIfraAbsences.ifraAmendmentVersion,
      })
      .from(materialIfraAbsences)
      .innerJoin(materials, eq(materialIfraAbsences.materialId, materials.id))
      .where(candidate),
    db
      .selectDistinct({
        materialId: materialUsageLimits.materialId,
        version: materialUsageLimits.ifraAmendmentVersion,
      })
      .from(materialUsageLimits)
      .innerJoin(materials, eq(materialUsageLimits.materialId, materials.id))
      .where(candidate),
  ])
  const versionsOf = (rows: typeof limits, id: string) =>
    rows
      .filter(({ materialId }) => materialId === id)
      .map(({ version }) => version)

  // A material nobody has looked up has no absence, so it is never asked about.
  return [...new Set(absences.map(({ materialId }) => materialId))].filter(
    (id) => noStandardInForce(versionsOf(limits, id), versionsOf(absences, id))
  )
}

export interface IfraOverview {
  /** Every amendment a published material has a row for, newest first. */
  amendments: Amendment[]
  /** Every published material, by name, with or without IFRA rows. */
  materials: IfraMaterial[]
  /** Every source the rows cite, by id. */
  sources: Map<string, Citation>
}

export async function getIfraOverview(): Promise<IfraOverview> {
  const ifraMaterials = await listIfraMaterials()
  const sourceIds = new Set(
    ifraMaterials.flatMap(({ usageLimits, ifraAbsences }) =>
      [...usageLimits, ...ifraAbsences].map(({ sourceId }) => sourceId)
    )
  )

  const sourceRows =
    sourceIds.size === 0
      ? []
      : await db
          .select()
          .from(sources)
          .where(inArray(sources.id, [...sourceIds]))
  const citations = new Map(
    sourceRows.map((row): [string, Citation] => [
      row.id,
      {
        id: row.id,
        type: row.type,
        title: row.title,
        url: row.url,
        author: row.author,
        publishedAt: row.publishedAt,
        accessedAt: row.accessedAt.toISOString(),
      },
    ])
  )

  return {
    amendments: amendmentsIn(ifraMaterials, citations),
    materials: ifraMaterials,
    sources: citations,
  }
}

/**
 * The amendments the rows name. An absence cites the index of the amendment
 * it was checked against, and that index is published on the day IFRA
 * notifies the amendment, so its publication date is the notice date. A
 * limit's own source is one Standard, which IFRA dates only by year, so it
 * supplies none.
 */
function amendmentsIn(
  records: IfraMaterial[],
  citations: Map<string, Citation>
): Amendment[] {
  const byNumber = new Map<number, Amendment>()
  const note = (version: string, notifiedAt: string | null) => {
    const number = amendmentNumber(version)
    if (number === null) return
    const known = byNumber.get(number)?.notifiedAt ?? null
    // Two indexes of one amendment: the later date is the stricter test of
    // whether a limit was checked since.
    const latest =
      known === null || (notifiedAt !== null && notifiedAt > known)
        ? notifiedAt
        : known
    byNumber.set(number, { version, number, notifiedAt: latest })
  }
  for (const record of records) {
    for (const limit of record.usageLimits) {
      note(limit.ifraAmendmentVersion, null)
    }
    for (const absence of record.ifraAbsences) {
      note(
        absence.ifraAmendmentVersion,
        citations.get(absence.sourceId)?.publishedAt ?? null
      )
    }
  }
  return [...byNumber.values()].sort((a, b) => b.number - a.number)
}
