import { asc, eq, inArray } from 'drizzle-orm'

import {
  materialIfraAbsences,
  materials,
  materialUsageLimits,
  sources,
  usageCategories,
} from '@/db/schema'
import { db } from '@/lib/db'
import { materialIsPublished } from '@/lib/db/published'
import {
  amendmentNumber,
  type Amendment,
  type IfraRecord,
} from '@/lib/ifra/changes'
import type { Citation, MaterialDetail } from '@/lib/types'

/**
 * The IFRA amendments page's one read (`app/ifra/page.tsx`).
 *
 * Like the volatility map, it shows only values that are already part of
 * each material's reviewed record (`usageLimits`, `ifraAbsences` and their
 * sources are all in `MaterialDetail`), and only for published materials. It
 * must never be embedded on a material page, where it would show other
 * materials' data outside that page's fingerprint.
 */

export type IfraMaterial = Pick<
  MaterialDetail,
  'id' | 'slug' | 'canonicalName'
> &
  IfraRecord

export interface IfraOverview {
  /** Every amendment a published material has a row for, newest first. */
  amendments: Amendment[]
  /** Every published material, by name, with or without IFRA rows. */
  materials: IfraMaterial[]
  /** Every source the rows cite, by id. */
  sources: Map<string, Citation>
}

export async function getIfraOverview(): Promise<IfraOverview> {
  const [materialRows, limitRows, absenceRows] = await Promise.all([
    db
      .select({
        id: materials.id,
        slug: materials.slug,
        canonicalName: materials.canonicalName,
      })
      .from(materials)
      .where(materialIsPublished())
      .orderBy(asc(materials.canonicalName)),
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
      .where(materialIsPublished())
      .orderBy(asc(usageCategories.sortOrder)),
    db
      .select({ absence: materialIfraAbsences })
      .from(materialIfraAbsences)
      .innerJoin(materials, eq(materialIfraAbsences.materialId, materials.id))
      .where(materialIsPublished()),
  ])

  const byId = new Map<string, IfraMaterial>(
    materialRows.map((row) => [
      row.id,
      { ...row, usageLimits: [], ifraAbsences: [] },
    ])
  )
  const sourceIds = new Set<string>()

  for (const { limit, categoryName } of limitRows) {
    sourceIds.add(limit.sourceId)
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
    sourceIds.add(absence.sourceId)
    byId.get(absence.materialId)?.ifraAbsences.push({
      ifraAmendmentVersion: absence.ifraAmendmentVersion,
      verifiedAt: absence.verifiedAt.toISOString(),
      notes: absence.notes,
      sourceId: absence.sourceId,
    })
  }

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

  const result = [...byId.values()]
  return {
    amendments: amendmentsIn(result, citations),
    materials: result,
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
