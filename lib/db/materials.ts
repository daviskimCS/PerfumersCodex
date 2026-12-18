import {
  and,
  asc,
  count,
  desc,
  eq,
  inArray,
  isNotNull,
  isNull,
  ne,
  sql,
} from 'drizzle-orm'

import {
  chemicalClasses,
  families,
  hazardCodes,
  landmarkUses,
  materialChemicalClasses,
  materialCitedOdors,
  materialComputedProperties,
  materialConformers,
  materialConstituents,
  materialDescriptions,
  materialFamilies,
  materialHazards,
  materialIfraAbsences,
  materialOriginSteps,
  materialSimilarity,
  materialStructureDrawings,
  materialSynonyms,
  materialUsageGuidance,
  materialUsageLimits,
  materials,
  odorPredictions,
  sources,
  usageCategories,
} from '@/db/schema'
import { db } from '@/lib/db'
import { materialMatches, type MaterialFilter } from '@/lib/db/filters'
import { materialIsPublished } from '@/lib/db/published'
import { materialFingerprint } from '@/lib/review/fingerprint'
import type {
  ChemicalClassMatch,
  ChemicalClassRef,
  Citation,
  CitedOdor,
  Constituent,
  FamilyRef,
  IfraAbsence,
  MaterialDetail,
  MaterialSummary,
  OriginStep,
  StructureConformer,
  StructureDrawing,
} from '@/lib/types'

/**
 * Editorial material reads (docs/architecture.md D1).
 *
 * Drizzle only — materials are public editorial data, the correct side of the
 * RLS boundary. Raw Drizzle rows never escape this file: everything maps to
 * the contract-locked shapes in `lib/types.ts`. Only published materials
 * (`materialIsPublished`: not soft-deleted, and reviewed in their current
 * form) are ever returned, including through the similar-materials join;
 * retired descriptions are excluded by their own `deleted_at`.
 *
 * Two mapping conventions (see db/schema.ts header):
 * - `numeric` columns arrive from postgres-js as strings → `toNumber`.
 * - `timestamptz` columns arrive as `Date` → ISO strings. `date` columns
 *   (sources.published_at) already arrive as `YYYY-MM-DD` strings.
 *
 * Intra-array ordering is deterministic ON PURPOSE: the citation-ordering
 * contract (below) walks these arrays, so their order decides superscript
 * numbers. Changing any `orderBy` here renumbers citations.
 */

/** postgres-js returns `numeric` as string (exact); the contract wants number. */
function toNumber(value: string): number
function toNumber(value: string | null): number | null
function toNumber(value: string | null): number | null {
  return value === null ? null : Number(value)
}

/* -------------------------------------------------------------------------
 * Summary lists — the browse surfaces (index, family pages, /saved)
 * ---------------------------------------------------------------------- */

/**
 * The orders the browse surfaces offer. These literals travel in the URL
 * (`/materials?sort=recently-updated`), so they are part of a public contract
 * and are spelled the way a person would read them, not the way the column is
 * named.
 */
export type MaterialSort = 'name' | 'recently-updated'

export interface ListMaterialsOptions extends MaterialFilter {
  /** Defaults to `'name'`. */
  sort?: MaterialSort
  /** 1-based. Values below 1 are treated as 1. */
  page?: number
  /** Defaults to `DEFAULT_PAGE_SIZE`; clamped to `MAX_PAGE_SIZE`. */
  pageSize?: number
  /**
   * Also fetch each card's stored structure drawing, into `thumbnails`. It
   * runs in the same parallel batch as the family and class lookups, so it
   * adds no round trip.
   */
  withThumbnails?: boolean
}

export interface MaterialList {
  items: MaterialSummary[]
  /** Rows matching the filter across ALL pages — what "Page 2 of 7" needs. */
  total: number
  /**
   * Stored drawings by material id, for list-card thumbnails. Empty unless
   * `withThumbnails` was asked for; materials with no drawing (naturals, or
   * not drawn yet) are absent. Kept beside `items` rather than on
   * `MaterialSummary`, which is contract-locked in `lib/types.ts`.
   */
  thumbnails: Map<string, string>
}

/** One screenful of cards at three columns; also the family page's cap. */
export const DEFAULT_PAGE_SIZE = 24
/** A ceiling so a hand-edited `pageSize` cannot ask for the whole table. */
const MAX_PAGE_SIZE = 100

/** The row shape every summary query selects; never leaves this file. */
const summaryColumns = {
  id: materials.id,
  slug: materials.slug,
  canonicalName: materials.canonicalName,
  materialType: materials.materialType,
  casNumber: materials.casNumber,
} as const

type SummaryRow = {
  id: string
  slug: string
  canonicalName: string
  materialType: MaterialSummary['materialType']
  casNumber: string | null
}

/** Bucket `{ materialId, ...ref }` rows by material, preserving row order. */
function bucketByMaterial<Row extends { materialId: string }, Ref>(
  rows: Row[],
  toRef: (row: Row) => Ref
): Map<string, Ref[]> {
  const byMaterial = new Map<string, Ref[]>()
  for (const row of rows) {
    const bucket = byMaterial.get(row.materialId)
    const ref = toRef(row)
    if (bucket) {
      bucket.push(ref)
    } else {
      byMaterial.set(row.materialId, [ref])
    }
  }
  return byMaterial
}

/**
 * Attach each row's two taxonomies — olfactive families and structural
 * classes — in ONE extra round-trip each, bucketed in TS.
 *
 * Every summary list goes through here, which is what keeps the index, the
 * family pages and `/saved` from drifting apart — and what keeps the fan-out
 * to `material_families` and `material_chemical_classes` at one query per
 * page instead of one per row. The two queries run in parallel, so a page of
 * 24 cards costs the same two round-trips as a page of one.
 *
 * (Was `withFamilies` until the structural axis landed. Renamed rather than
 * paired with a second helper: a summary is only ever complete with both, and
 * two helpers would let a caller build one with half its axes filled.)
 */
async function withRefs(
  rows: SummaryRow[],
  { thumbnails = false }: { thumbnails?: boolean } = {}
): Promise<{ summaries: MaterialSummary[]; thumbnails: Map<string, string> }> {
  if (rows.length === 0) return { summaries: [], thumbnails: new Map() }

  const ids = rows.map((row) => row.id)

  const [familyRows, classRows, originRows, drawingRows] = await Promise.all([
    db
      .select({
        materialId: materialFamilies.materialId,
        slug: families.slug,
        name: families.name,
      })
      .from(materialFamilies)
      .innerJoin(families, eq(materialFamilies.familyId, families.id))
      .where(inArray(materialFamilies.materialId, ids))
      // The order of the material's data file, as on its own page.
      .orderBy(asc(materialFamilies.position), asc(families.name)),
    // Curated order, matching the filter row and `listChemicalClasses` — the
    // reader meets these classes in one order everywhere or in none.
    db
      .select({
        materialId: materialChemicalClasses.materialId,
        slug: chemicalClasses.slug,
        name: chemicalClasses.name,
      })
      .from(materialChemicalClasses)
      .innerJoin(
        chemicalClasses,
        eq(materialChemicalClasses.classSlug, chemicalClasses.slug)
      )
      .where(inArray(materialChemicalClasses.materialId, ids))
      .orderBy(asc(chemicalClasses.sortOrder), asc(chemicalClasses.slug)),
    // What a mixture's card shows where a molecule's shows its structure. The
    // enum sorts as declared, which is the order of the steps.
    db
      .select({
        materialId: materialOriginSteps.materialId,
        kind: materialOriginSteps.kind,
        value: materialOriginSteps.value,
        sourceId: materialOriginSteps.sourceId,
      })
      .from(materialOriginSteps)
      .where(inArray(materialOriginSteps.materialId, ids))
      .orderBy(asc(materialOriginSteps.kind)),
    // The cards' structure thumbnails, in the same batch so they cost no
    // extra round trip. `rows` already passed the review gate, and the
    // stored `content_hash` covers the drawing (through the fingerprint), so
    // it vouches for the thumbnail the way it vouches for the card's name.
    thumbnails
      ? db
          .select({
            materialId: materialStructureDrawings.materialId,
            svg: materialStructureDrawings.svg,
          })
          .from(materialStructureDrawings)
          .where(inArray(materialStructureDrawings.materialId, ids))
      : Promise.resolve([]),
  ])

  const familiesByMaterial = bucketByMaterial(familyRows, (row): FamilyRef => ({
    slug: row.slug,
    name: row.name,
  }))
  const classesByMaterial = bucketByMaterial(
    classRows,
    (row): ChemicalClassRef => ({ slug: row.slug, name: row.name })
  )
  const originByMaterial = bucketByMaterial(originRows, (row): OriginStep => ({
    kind: row.kind,
    value: row.value,
    sourceId: row.sourceId,
  }))

  const summaries = rows.map((row) => ({
    id: row.id,
    slug: row.slug,
    canonicalName: row.canonicalName,
    materialType: row.materialType,
    casNumber: row.casNumber,
    families: familiesByMaterial.get(row.id) ?? [],
    // Empty for a NULL-SMILES material by construction: a mixture has no
    // single structure, so the seed derives no membership rows for it.
    chemicalClasses: classesByMaterial.get(row.id) ?? [],
    origin: originByMaterial.get(row.id) ?? [],
  }))

  return {
    summaries,
    thumbnails: new Map(drawingRows.map((row) => [row.materialId, row.svg])),
  }
}

/**
 * One page of the corpus: sorted, optionally filtered, and counted so the
 * caller can render "Page 2 of 7" without a second call.
 *
 * Offset pagination, deliberately. A curated reference is a few thousand rows
 * at its largest and the browse surface wants *addressable pages* — a URL a
 * reader can share and a crawler can follow — which keyset pagination does not
 * give without leaking row cursors into the URL.
 *
 * What narrows the list, and why no filter can double a row or the count, is
 * in `materialMatches`.
 */
export async function listMaterials({
  sort = 'name',
  page = 1,
  pageSize = DEFAULT_PAGE_SIZE,
  withThumbnails = false,
  ...filter
}: ListMaterialsOptions = {}): Promise<MaterialList> {
  const size = Math.min(Math.max(Math.trunc(pageSize), 1), MAX_PAGE_SIZE)
  const offset = (Math.max(Math.trunc(page), 1) - 1) * size
  const where = and(materialIsPublished(), materialMatches(filter))

  // Slug is the tie-break in both orders: two materials can share a name, and
  // a whole seed run can share a second of `updated_at`. Without it the same
  // row could appear on two pages and another on none.
  const order =
    sort === 'recently-updated'
      ? [desc(materials.updatedAt), asc(materials.slug)]
      : [asc(materials.canonicalName), asc(materials.slug)]

  const [rows, totalRows] = await Promise.all([
    db
      .select(summaryColumns)
      .from(materials)
      .where(where)
      .orderBy(...order)
      .limit(size)
      .offset(offset),
    db.select({ value: count() }).from(materials).where(where),
  ])

  const { summaries, thumbnails } = await withRefs(rows, {
    thumbnails: withThumbnails,
  })
  return {
    items: summaries,
    total: totalRows[0]?.value ?? 0,
    thumbnails,
  }
}

/**
 * The ids alone of every published material the filter matches, for counting
 * in TypeScript what SQL cannot: how many of them an odor word describes.
 */
export async function listMaterialIds(
  filter: MaterialFilter
): Promise<string[]> {
  const rows = await db
    .select({ id: materials.id })
    .from(materials)
    .where(and(materialIsPublished(), materialMatches(filter)))

  return rows.map((row) => row.id)
}

/**
 * Summaries for a known set of ids, **in the order the ids were given**.
 *
 * `/saved` (W5-B) holds an ordered list of ids from `user_saved_materials`
 * and needs the editorial half of each; the ordering promise is what lets the
 * caller decide the order (most-recently-saved first) without this file
 * knowing anything about bookmarks. Ids that match nothing — or that match a
 * row that is not published — are dropped rather than returned as holes.
 */
export async function listMaterialsByIds(
  ids: string[]
): Promise<MaterialSummary[]> {
  const wanted = [...new Set(ids)]
  if (wanted.length === 0) return []

  const rows = await db
    .select(summaryColumns)
    .from(materials)
    .where(and(inArray(materials.id, wanted), materialIsPublished()))

  const { summaries } = await withRefs(rows)
  const byId = new Map(summaries.map((summary) => [summary.id, summary]))

  return wanted
    .map((id) => byId.get(id))
    .filter((summary): summary is MaterialSummary => summary !== undefined)
}

/**
 * Every published material's slug and name, by name: the choices of /compare's
 * pickers. Unpaginated on purpose, because a picker that stopped at one page
 * of names would hide the rest without saying so.
 */
export async function listMaterialNames(): Promise<
  Pick<MaterialSummary, 'slug' | 'canonicalName'>[]
> {
  return db
    .select({ slug: materials.slug, canonicalName: materials.canonicalName })
    .from(materials)
    .where(materialIsPublished())
    .orderBy(asc(materials.canonicalName), asc(materials.slug))
}

/**
 * The stored structure drawings for a known set of ids, keyed by material
 * id, for list-card thumbnails where the ids come from elsewhere (`/saved`,
 * whose ids are the reader's bookmarks). Run it beside `listMaterialsByIds`,
 * not after it, and it adds no round trip. `listMaterials` has its own
 * `withThumbnails` instead. Materials with no drawing (naturals, or not
 * drawn yet) are absent from the map.
 *
 * Gated like every list read: a drawing comes back only for a published
 * material, so the stored `content_hash` (which covers the drawing, through
 * the fingerprint) vouches for it the same way it vouches for the card's
 * name.
 */
export async function listStructureThumbnails(
  ids: string[]
): Promise<Map<string, string>> {
  const wanted = [...new Set(ids)]
  if (wanted.length === 0) return new Map()

  const rows = await db
    .select({
      materialId: materialStructureDrawings.materialId,
      svg: materialStructureDrawings.svg,
    })
    .from(materialStructureDrawings)
    .innerJoin(
      materials,
      eq(materials.id, materialStructureDrawings.materialId)
    )
    .where(
      and(
        inArray(materialStructureDrawings.materialId, wanted),
        materialIsPublished()
      )
    )

  return new Map(rows.map((row) => [row.materialId, row.svg]))
}

/**
 * Every material a structure query can possibly match, with its SMILES.
 *
 * The substructure page (`/structure`) runs arbitrary SMARTS through RDKit.js
 * in the browser, which is the one thing SQL cannot answer: the pattern is
 * typed by the reader, so no precomputed class covers it. That page therefore
 * needs the whole matchable corpus in one payload, not a page of it — a
 * partial list would silently under-report matches.
 *
 * NULL-SMILES materials are excluded rather than returned with a null: a
 * natural is a mixture with no single structure, so it is not a candidate for
 * *any* structural pattern, and the narrowed `smiles: string` return type is
 * what stops the caller from having to decide that again per row.
 *
 * Ordered by canonical name so the client's filtered subset is already in
 * reading order — it never re-sorts, it only hides rows.
 *
 * Deliberately unpaginated and deliberately not cached here: the corpus is a
 * few thousand rows at its largest, and the caching pass (`cacheLife`/
 * `cacheTag`) is a later, whole-app decision.
 */
export async function listStructureCandidates(): Promise<
  Array<MaterialSummary & { smiles: string }>
> {
  const rows = await db
    .select({ ...summaryColumns, smiles: materials.smiles })
    .from(materials)
    .where(and(materialIsPublished(), isNotNull(materials.smiles)))
    .orderBy(asc(materials.canonicalName), asc(materials.slug))

  const smilesById = new Map(rows.map((row) => [row.id, row.smiles] as const))
  const { summaries } = await withRefs(rows)

  return summaries.flatMap((summary) => {
    const smiles = smilesById.get(summary.id)
    // Unreachable — `isNotNull` above guarantees it. The guard is what
    // narrows `string | null` to `string` without an assertion.
    return smiles === null || smiles === undefined
      ? []
      : [{ ...summary, smiles }]
  })
}

/** How many materials are published — the homepage's one number. */
export async function countMaterials(): Promise<number> {
  const rows = await db
    .select({ value: count() })
    .from(materials)
    .where(materialIsPublished())

  return rows[0]?.value ?? 0
}

/**
 * Whether any published material is a natural, so the homepage promises
 * naturals only once the reference has one.
 */
export async function hasPublishedNatural(): Promise<boolean> {
  const rows = await db
    .select({ id: materials.id })
    .from(materials)
    .where(and(materialIsPublished(), eq(materials.materialType, 'natural')))
    .limit(1)

  return rows.length > 0
}

/**
 * The slug of one published material with a stored structure drawing, picked
 * at random, for the homepage's structure plate; null when none exists.
 *
 * Only the slug: the page loads the drawing through `getMaterialBySlug`, so
 * what the plate shows is the reviewed, fingerprint-checked drawing and
 * nothing a bare join could let through.
 */
export async function getRandomDrawnMaterialSlug(): Promise<string | null> {
  const rows = await db
    .select({ slug: materials.slug })
    .from(materials)
    .innerJoin(
      materialStructureDrawings,
      eq(materialStructureDrawings.materialId, materials.id)
    )
    .where(and(materialIsPublished(), isNotNull(materials.smiles)))
    .orderBy(sql`random()`)
    .limit(1)

  return rows[0]?.slug ?? null
}

/**
 * One material exactly as its page would render it, IGNORING the review gate
 * (soft-deleted rows are still excluded). `similar` lists every live
 * neighbor; `unpublishedLinks` names the ones readers cannot see.
 *
 * OPERATOR USE ONLY: the review tooling fingerprints and prints this, and
 * `getMaterialBySlug` verifies it. App code must call `getMaterialBySlug`,
 * never this, or it renders unreviewed data.
 */
export async function loadMaterialForReview(
  slug: string
): Promise<MaterialForReview | null> {
  // The drawing and the conformer ride on the first round trip as left joins
  // rather than joining the parallel fan-out below, which already outnumbers
  // the pool. Both are one-to-one with the material.
  const materialRows = await db
    .select({
      material: materials,
      structureSvg: materialStructureDrawings.svg,
      structureRdkitVersion: materialStructureDrawings.rdkitVersion,
      conformerMolfile: materialConformers.molfile,
      conformerOpenchemlibVersion: materialConformers.openchemlibVersion,
    })
    .from(materials)
    .leftJoin(
      materialStructureDrawings,
      eq(materialStructureDrawings.materialId, materials.id)
    )
    .leftJoin(
      materialConformers,
      eq(materialConformers.materialId, materials.id)
    )
    .where(and(eq(materials.slug, slug), isNull(materials.deletedAt)))
    .limit(1)
  const row = materialRows[0]
  if (!row) return null
  const material = row.material
  const structure: StructureDrawing | null =
    row.structureSvg !== null && row.structureRdkitVersion !== null
      ? { svg: row.structureSvg, rdkitVersion: row.structureRdkitVersion }
      : null
  const conformer: StructureConformer | null =
    row.conformerMolfile !== null && row.conformerOpenchemlibVersion !== null
      ? {
          molfile: row.conformerMolfile,
          openchemlibVersion: row.conformerOpenchemlibVersion,
        }
      : null

  const [
    familyRows,
    originRows,
    constituentRows,
    classRows,
    synonymRows,
    usageLimitRows,
    ifraAbsenceRows,
    hazardRows,
    descriptionRows,
    citedOdorRows,
    guidanceRows,
    landmarkRows,
    computedRows,
    similarRows,
    predictionRows,
  ] = await Promise.all([
    db
      .select({ slug: families.slug, name: families.name })
      .from(materialFamilies)
      .innerJoin(families, eq(materialFamilies.familyId, families.id))
      .where(eq(materialFamilies.materialId, material.id))
      // The order of the material's data file: the first family leads the
      // page and gives it its color. Rows written before migration 0017 all
      // sit at 0 and fall back to the name.
      .orderBy(asc(materialFamilies.position), asc(families.name)),
    db
      .select({
        kind: materialOriginSteps.kind,
        value: materialOriginSteps.value,
        sourceId: materialOriginSteps.sourceId,
      })
      .from(materialOriginSteps)
      .where(eq(materialOriginSteps.materialId, material.id))
      .orderBy(asc(materialOriginSteps.kind)),
    // Each with its own page, if the corpus has one: matched by CAS, which is
    // unique among live materials that are not naturals (migration 0011), so
    // the join never doubles a row. Published or not, as for `similar` below.
    db
      .select({
        name: materialConstituents.name,
        casNumber: materialConstituents.casNumber,
        sharePct: materialConstituents.sharePct,
        sourceId: materialConstituents.sourceId,
        reportedMaxPct: materialConstituents.reportedMaxPct,
        reportedMaxSourceId: materialConstituents.reportedMaxSourceId,
        structureSourceId: materialConstituents.structureSourceId,
        svg: materialConstituents.svg,
        rdkitVersion: materialConstituents.rdkitVersion,
        slug: materials.slug,
        published: sql<boolean>`${materialIsPublished()}`,
      })
      .from(materialConstituents)
      .leftJoin(
        materials,
        and(
          eq(materials.casNumber, materialConstituents.casNumber),
          ne(materials.materialType, 'natural'),
          isNull(materials.deletedAt)
        )
      )
      .where(eq(materialConstituents.materialId, material.id))
      .orderBy(asc(materialConstituents.position)),
    // Structural classes — the same shape the summary lists carry, in the
    // same curated order. Membership is computed, so nothing here is cited
    // and nothing here joins the citation walk below.
    db
      .select({
        slug: chemicalClasses.slug,
        name: chemicalClasses.name,
        matchedAtoms: materialChemicalClasses.matchedAtoms,
        rdkitVersion: materialChemicalClasses.rdkitVersion,
      })
      .from(materialChemicalClasses)
      .innerJoin(
        chemicalClasses,
        eq(materialChemicalClasses.classSlug, chemicalClasses.slug)
      )
      .where(eq(materialChemicalClasses.materialId, material.id))
      .orderBy(asc(chemicalClasses.sortOrder), asc(chemicalClasses.slug)),
    db
      .select({
        name: materialSynonyms.name,
        type: materialSynonyms.synonymType,
        sourceId: materialSynonyms.sourceId,
      })
      .from(materialSynonyms)
      .where(eq(materialSynonyms.materialId, material.id))
      .orderBy(asc(materialSynonyms.name)),
    db
      .select({
        categoryId: materialUsageLimits.categoryId,
        categoryName: usageCategories.name,
        restrictionType: materialUsageLimits.restrictionType,
        maxPct: materialUsageLimits.maxPct,
        notes: materialUsageLimits.notes,
        ifraAmendmentVersion: materialUsageLimits.ifraAmendmentVersion,
        verifiedAt: materialUsageLimits.verifiedAt,
        sourceId: materialUsageLimits.sourceId,
      })
      .from(materialUsageLimits)
      .innerJoin(
        usageCategories,
        eq(materialUsageLimits.categoryId, usageCategories.id)
      )
      .where(eq(materialUsageLimits.materialId, material.id))
      // Category order, then oldest amendment first — verified_at is a real
      // timeline; the amendment label ("51st") is not lexically sortable.
      .orderBy(
        asc(usageCategories.sortOrder),
        asc(materialUsageLimits.verifiedAt)
      ),
    db
      .select({
        ifraAmendmentVersion: materialIfraAbsences.ifraAmendmentVersion,
        verifiedAt: materialIfraAbsences.verifiedAt,
        notes: materialIfraAbsences.notes,
        sourceId: materialIfraAbsences.sourceId,
      })
      .from(materialIfraAbsences)
      .where(eq(materialIfraAbsences.materialId, material.id))
      // One row per amendment (the PK), so this is effectively a single key;
      // verified_at is the tie-break for a deterministic citation walk.
      .orderBy(
        asc(materialIfraAbsences.ifraAmendmentVersion),
        asc(materialIfraAbsences.verifiedAt)
      ),
    db
      .select({
        code: materialHazards.hazardCode,
        description: hazardCodes.description,
        category: hazardCodes.category,
        sourceId: materialHazards.sourceId,
      })
      .from(materialHazards)
      .innerJoin(hazardCodes, eq(materialHazards.hazardCode, hazardCodes.code))
      .where(eq(materialHazards.materialId, material.id))
      .orderBy(asc(materialHazards.hazardCode)),
    // The partial unique index guarantees at most one active description.
    db
      .select({
        description: materialDescriptions.description,
        tenacity: materialDescriptions.tenacity,
        projection: materialDescriptions.projection,
        keyFacets: materialDescriptions.keyFacets,
        sourceId: materialDescriptions.sourceId,
      })
      .from(materialDescriptions)
      .where(
        and(
          eq(materialDescriptions.materialId, material.id),
          isNull(materialDescriptions.deletedAt)
        )
      )
      .limit(1),
    // What sources say it smells like, quoted: the file's order, which the
    // page lists and the fingerprint hashes.
    db
      .select({
        attribution: materialCitedOdors.attribution,
        quote: materialCitedOdors.quote,
        descriptors: materialCitedOdors.descriptors,
        context: materialCitedOdors.context,
        sourceId: materialCitedOdors.sourceId,
      })
      .from(materialCitedOdors)
      .where(eq(materialCitedOdors.materialId, material.id))
      .orderBy(asc(materialCitedOdors.position)),
    db
      .select({
        typicalPctMin: materialUsageGuidance.typicalPctMin,
        typicalPctMax: materialUsageGuidance.typicalPctMax,
        thresholdNote: materialUsageGuidance.thresholdNote,
        dilutionNote: materialUsageGuidance.dilutionNote,
        sourceId: materialUsageGuidance.sourceId,
      })
      .from(materialUsageGuidance)
      .where(eq(materialUsageGuidance.materialId, material.id))
      .limit(1),
    db
      .select({
        perfumeName: landmarkUses.perfumeName,
        house: landmarkUses.house,
        year: landmarkUses.year,
        notes: landmarkUses.notes,
        sourceId: landmarkUses.sourceId,
      })
      .from(landmarkUses)
      .where(eq(landmarkUses.materialId, material.id))
      // Postgres ASC puts NULL years last, which is what a timeline wants.
      .orderBy(asc(landmarkUses.year), asc(landmarkUses.perfumeName)),
    db
      .select({
        logp: materialComputedProperties.logp,
        tpsa: materialComputedProperties.tpsa,
        heavyAtomCount: materialComputedProperties.heavyAtomCount,
        rdkitVersion: materialComputedProperties.rdkitVersion,
      })
      .from(materialComputedProperties)
      .where(eq(materialComputedProperties.materialId, material.id))
      .limit(1),
    db
      .select({
        slug: materials.slug,
        canonicalName: materials.canonicalName,
        tanimoto: materialSimilarity.tanimoto,
        rdkitVersion: materialSimilarity.rdkitVersion,
        published: sql<boolean>`${materialIsPublished()}`,
      })
      .from(materialSimilarity)
      .innerJoin(
        materials,
        eq(materialSimilarity.similarMaterialId, materials.id)
      )
      // Every live neighbor, published or not: the fingerprint must not
      // depend on whether OTHER materials are published, or publishing one
      // would silently un-publish its neighbors. getMaterialBySlug drops
      // the unpublished ones before render, or their links would 404.
      .where(
        and(
          eq(materialSimilarity.materialId, material.id),
          isNull(materials.deletedAt)
        )
      )
      .orderBy(desc(materialSimilarity.tanimoto), asc(materials.slug)),
    db
      .select({
        descriptor: odorPredictions.descriptor,
        probability: odorPredictions.probability,
        modelVersion: odorPredictions.modelVersion,
      })
      .from(odorPredictions)
      .where(eq(odorPredictions.materialId, material.id))
      .orderBy(
        desc(odorPredictions.probability),
        asc(odorPredictions.descriptor)
      ),
  ])

  const description = descriptionRows[0] ?? null
  const guidance = guidanceRows[0] ?? null
  const computed = computedRows[0] ?? null

  /**
   * Identity citations are mandatory (lib/types.ts: `identitySourceId` and
   * `synonyms[].sourceId` are plain strings). The columns are nullable only
   * between migrations 0004 and 0005, so a NULL here is a half-migrated
   * database, not a material with nothing to cite. Fail loudly and name the
   * column: passing it through as "no citation" would silently drop a source
   * from the walk below and renumber every superscript on the page.
   */
  const identitySourceId = material.identitySourceId
  if (identitySourceId === null) {
    throw new Error(
      `materials: ${material.slug} has NULL materials.identity_source_id — identity facts must cite a record (migration 0005 makes this NOT NULL)`
    )
  }
  const synonyms = synonymRows.map((row) => {
    if (row.sourceId === null) {
      throw new Error(
        `materials: ${material.slug} synonym "${row.name}" has NULL material_synonyms.source_id — every synonym must cite a record (migration 0005 makes this NOT NULL)`
      )
    }
    return { name: row.name, type: row.type, sourceId: row.sourceId }
  })

  /**
   * Citation ordering — the app-wide rule pinned by wave-3.md W3-B:
   * `sources` is ordered by FIRST REFERENCE, walking `MaterialDetail`'s
   * fields in declaration order, deduped by source id. The superscript
   * number is index-in-`sources` + 1. Fields with no sourceId (computed,
   * similar, odorPredictions) contribute nothing; sources referenced by no
   * surviving row never appear.
   *
   * Walk order = declaration order of the sourceId-bearing fields, which is
   * also the page's visual order:
   * identity → origin → constituents → synonyms → usageLimits →
   * ifraAbsences → hazards → olfactive → citedOdors → usageGuidance →
   * landmarkUses.
   */
  const orderedSourceIds: string[] = []
  const seen = new Set<string>()
  const reference = (sourceId: string | null) => {
    if (sourceId !== null && !seen.has(sourceId)) {
      seen.add(sourceId)
      orderedSourceIds.push(sourceId)
    }
  }
  reference(identitySourceId)
  for (const row of originRows) reference(row.sourceId)
  for (const row of constituentRows) {
    reference(row.sourceId)
    reference(row.structureSourceId)
    reference(row.reportedMaxSourceId)
  }
  for (const row of synonyms) reference(row.sourceId)
  for (const row of usageLimitRows) reference(row.sourceId)
  for (const row of ifraAbsenceRows) reference(row.sourceId)
  for (const row of hazardRows) reference(row.sourceId)
  reference(description?.sourceId ?? null)
  for (const row of citedOdorRows) reference(row.sourceId)
  reference(guidance?.sourceId ?? null)
  for (const row of landmarkRows) reference(row.sourceId)

  const sourceRows =
    orderedSourceIds.length > 0
      ? await db
          .select()
          .from(sources)
          .where(inArray(sources.id, orderedSourceIds))
      : []
  const sourceById = new Map(sourceRows.map((row) => [row.id, row]))
  const citations: Citation[] = orderedSourceIds.map((id) => {
    const row = sourceById.get(id)
    if (!row) {
      // FKs make this unreachable; if it ever happens, fail loudly rather
      // than silently renumbering every superscript on the page.
      throw new Error(`materials: source ${id} referenced but not found`)
    }
    return {
      id: row.id,
      type: row.type,
      title: row.title,
      url: row.url,
      author: row.author,
      publishedAt: row.publishedAt,
      accessedAt: row.accessedAt.toISOString(),
    }
  })

  const detail: MaterialDetail = {
    id: material.id,
    slug: material.slug,
    canonicalName: material.canonicalName,
    materialType: material.materialType,
    casNumber: material.casNumber,
    families: familyRows,
    chemicalClasses: classRows.map((row): ChemicalClassRef => ({
      slug: row.slug,
      name: row.name,
    })),
    origin: originRows,
    iupacName: material.iupacName,
    smiles: material.smiles,
    molecularFormula: material.molecularFormula,
    molecularWeight: toNumber(material.molecularWeight),
    identitySourceId,
    constituents: constituentRows.map((row): Constituent => ({
      name: row.name,
      casNumber: row.casNumber,
      sharePct: toNumber(row.sharePct),
      sourceId: row.sourceId,
      reportedMax:
        row.reportedMaxPct !== null && row.reportedMaxSourceId !== null
          ? {
              pct: toNumber(row.reportedMaxPct),
              sourceId: row.reportedMaxSourceId,
            }
          : null,
      structure:
        row.svg !== null && row.rdkitVersion !== null
          ? { svg: row.svg, rdkitVersion: row.rdkitVersion }
          : null,
      structureSourceId: row.structureSourceId,
      slug: row.slug,
    })),
    synonyms,
    usageLimits: usageLimitRows.map((row) => ({
      categoryId: row.categoryId,
      categoryName: row.categoryName,
      restrictionType: row.restrictionType,
      maxPct: toNumber(row.maxPct),
      notes: row.notes,
      ifraAmendmentVersion: row.ifraAmendmentVersion,
      verifiedAt: row.verifiedAt.toISOString(),
      sourceId: row.sourceId,
    })),
    ifraAbsences: ifraAbsenceRows.map((row): IfraAbsence => ({
      ifraAmendmentVersion: row.ifraAmendmentVersion,
      verifiedAt: row.verifiedAt.toISOString(),
      notes: row.notes,
      sourceId: row.sourceId,
    })),
    hazards: hazardRows,
    olfactive: description
      ? {
          description: description.description,
          tenacity: description.tenacity,
          projection: description.projection,
          keyFacets: description.keyFacets,
          sourceId: description.sourceId,
        }
      : null,
    citedOdors: citedOdorRows.map((row): CitedOdor => ({
      attribution: row.attribution,
      quote: row.quote,
      descriptors: row.descriptors,
      context: row.context,
      sourceId: row.sourceId,
    })),
    usageGuidance: guidance
      ? {
          typicalPctMin: toNumber(guidance.typicalPctMin),
          typicalPctMax: toNumber(guidance.typicalPctMax),
          thresholdNote: guidance.thresholdNote,
          dilutionNote: guidance.dilutionNote,
          sourceId: guidance.sourceId,
        }
      : null,
    landmarkUses: landmarkRows,
    computed: computed
      ? {
          logp: toNumber(computed.logp),
          tpsa: toNumber(computed.tpsa),
          heavyAtomCount: computed.heavyAtomCount,
          rdkitVersion: computed.rdkitVersion,
        }
      : null,
    structure,
    conformer,
    // Rows seeded before migration 0013 carry no atoms; they stay plain
    // chips until the next seed fills them.
    classMatches: classRows
      .filter((row) => row.matchedAtoms.length > 0)
      .map((row): ChemicalClassMatch => ({
        slug: row.slug,
        atoms: row.matchedAtoms,
        rdkitVersion: row.rdkitVersion,
      })),
    similar: similarRows.map((row) => ({
      slug: row.slug,
      canonicalName: row.canonicalName,
      tanimoto: toNumber(row.tanimoto),
      rdkitVersion: row.rdkitVersion,
    })),
    odorPredictions: predictionRows.map((row) => ({
      descriptor: row.descriptor,
      probability: toNumber(row.probability),
      modelVersion: row.modelVersion,
    })),
    sources: citations,
  }

  return {
    detail,
    unpublishedLinks: new Set(
      [...similarRows, ...constituentRows].flatMap((row) =>
        row.slug !== null && !row.published ? [row.slug] : []
      )
    ),
    contentHash: material.contentHash,
    reviewedHash: material.reviewedHash,
    reviewedAt: material.reviewedAt,
  }
}

/** What the review tooling sees of one material. */
export interface MaterialForReview {
  /** Exactly what the page renders, before unpublished neighbors are dropped. */
  detail: MaterialDetail
  /** Slugs in `detail.similar` and `detail.constituents` readers cannot see. */
  unpublishedLinks: Set<string>
  contentHash: string | null
  reviewedHash: string | null
  reviewedAt: Date | null
}

/**
 * One published material with every satellite the detail page renders, or
 * null when the slug matches nothing a reader may see (the route turns null
 * into `notFound()`).
 *
 * The review gate is checked TWICE here, and the second check is the one
 * that matters. `reviewed_hash` must be set, and the fingerprint of what is
 * about to render (lib/review/fingerprint.ts) must equal it. So any change
 * to anything this page shows — the material's rows, a shared source, a
 * family or IFRA category name, a hazard statement, a class — hides the page
 * the moment it lands, whoever wrote it: this seed, an older checkout's seed,
 * the SQL editor. Lists rely on the stored `content_hash` instead (too
 * costly to recompute per row), which the seed refreshes after every run.
 */
export async function getMaterialBySlug(
  slug: string
): Promise<MaterialDetail | null> {
  const loaded = await loadMaterialForReview(slug)
  if (loaded === null || loaded.reviewedHash === null) return null
  if (materialFingerprint(loaded.detail) !== loaded.reviewedHash) return null
  return {
    ...loaded.detail,
    similar: loaded.detail.similar.filter(
      (neighbor) => !loaded.unpublishedLinks.has(neighbor.slug)
    ),
    // The constituent stays: it is this material's own cited fact. Only the
    // link to a page readers cannot open goes.
    constituents: loaded.detail.constituents.map((constituent) =>
      constituent.slug !== null && loaded.unpublishedLinks.has(constituent.slug)
        ? { ...constituent, slug: null }
        : constituent
    ),
  }
}
