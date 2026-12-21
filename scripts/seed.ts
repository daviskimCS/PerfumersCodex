/**
 * Seed pipeline.
 *
 * Reads the `perfumers-codex-data` JSON export from a directory named on the
 * command line, validates the ENTIRE set before opening a connection, writes
 * it into Postgres idempotently, and refreshes the search view at the end.
 *
 *   npm run db:seed -- ../perfumers-codex-data/out
 *   npm run db:seed -- ./scripts/fixtures --prune
 *
 * Re-running on unchanged input is a no-op in everything the site can observe:
 * no duplicate rows, no changed values, no bumped `materials.updated_at` (which
 * is search ranking rule 5's tie-break — bumping it every run would silently
 * reorder results).
 *
 * Write order, and why it is not negotiable:
 *
 *   1. reference tables (families, usage_categories, hazard_codes,
 *      chemical_classes) — the first family/limit/hazard/class insert FKs
 *      into them;
 *   2. every material: its sources first (`materials.identity_source_id` FKs
 *      into them, so the row cannot be written before its citations exist),
 *      then the row, then its child rows;
 *   3. `material_similarity` — its FKs point at OTHER materials, so a one-pass
 *      per-material write dies on the first forward reference;
 *   4. the cited glossary, when the directory has `glossary/odor-words.json`
 *      (what published sources say an odor word means, migration 0018);
 *   5. optional pruning, then `REFRESH MATERIALIZED VIEW CONCURRENTLY`
 *      (outside every transaction — Postgres refuses it inside one).
 *
 * Five decisions worth knowing about:
 *
 * - **The seed never publishes** (migration 0008, the review gate). After
 *   every write it re-fingerprints EVERY live material from what its page
 *   renders (`refreshFingerprints`, lib/db/review.ts) and stores that as
 *   `content_hash`; it never writes `reviewed_hash`, which only
 *   `npm run db:review publish` does. New materials arrive hidden, and any
 *   change to what a reviewed page shows (its own rows or a shared one)
 *   hides it until the maker reviews it again. It refuses to start when
 *   migration 0008 is missing, and ends with a review report.
 *
 * - **Nor does it publish a definition.** `odor_word_definitions` has a gate
 *   of its own (`lib/review/definition-fingerprint.ts`). The seed updates a
 *   row in place by its word and source, and never touches `reviewed_hash`,
 *   which only `npm run db:review publish-word` writes: an unchanged
 *   definition stays published through a re-seed, a changed one hides itself
 *   because its fingerprint no longer matches, and a new one arrives hidden.
 *   A definition the file no longer has is deleted. A directory with no
 *   glossary file leaves the table alone, and needs no migration 0018.
 *
 * - **Source identity is the input's `key`, globally** (maker decision,
 *   2026-09-02, `sources.key` + `sources_key_uniq`). The same key in two
 *   material files names the same document and resolves to ONE row — a book
 *   cited by three materials is one row, not three, which is what a
 *   citation-driven reference needs. `writeSources` resolves each source in
 *   order: a row with this key → update it; else a row with this url and no
 *   key → adopt it (the one-time backfill for rows seeded before the column
 *   existed, when url was the only identity); else insert. Before any of that
 *   runs, validateMaterialData has proved every reuse of a key across files
 *   agrees on url and title, so the update never quietly turns one document
 *   into another.
 *   Sources are never deleted: dropping a citation from the input leaves an
 *   unreferenced `sources` row behind, which is deliberate — deleting one
 *   would race the FKs of every other material that might cite it, and an
 *   orphaned citation costs nothing but a row.
 *
 * - **Child rows are replaced, not upserted** (wave-4): `material_synonyms`
 *   and `landmark_uses` have no natural key, so only delete-and-reinsert can
 *   be idempotent. The delete and the reinsert share one transaction, so a
 *   material is never briefly missing its synonyms. `material_cited_odors`
 *   (what sources say it smells like, quoted) rides along, its `position`
 *   taken from the file's order. So do `material_origin_steps` and
 *   `material_constituents`; a constituent's drawing is computed here, like a
 *   material's, and its link to a page of its own is not stored at all.
 *
 * - **`material_descriptions` is the one exception to that.** Editorial
 *   content is soft-deleted, never hard-deleted (AGENTS.md), and the schema's
 *   partial unique index is explicitly built to let a retired description
 *   coexist with its replacement. So: identical description → untouched;
 *   changed → the old row is soft-deleted and the new one inserted (history
 *   preserved); dropped from the input → soft-deleted. Hard-deleting it would
 *   both break the soft-delete rule and reset `created_at` on every run.
 *
 * - **`material_chemical_classes` is derived, never read from the input.**
 *   Structural class membership is a deterministic recomputation from
 *   `materials.smiles`, so the seed computes it with `scripts/classify.ts` and
 *   stamps the RDKit version onto every row — no data file can claim a class
 *   its structure does not support (AGENTS.md, docs/database-schema.md).
 *   Classification runs BEFORE the connection opens, alongside validation: a
 *   corpus with a SMILES RDKit cannot parse is one this seed refuses to write
 *   at all, rather than one it writes with a material silently classless.
 *   RDKit is loaded once for the whole run, and not at all when no material
 *   in the input carries a SMILES — there is nothing for 6.6 MB of
 *   WebAssembly to do.
 *
 * - **`material_structure_drawings` is derived the same way.** The 2D
 *   diagram is drawn here by `scripts/draw.ts` from the same RDKit load, in
 *   the same pre-connection pass, and stamped with the RDKit version. The page
 *   inlines the stored SVG instead of downloading 6.6 MB of WebAssembly to
 *   redraw it on every visit. A SMILES RDKit cannot draw stops the run before
 *   anything is written.
 *
 * - **`material_computed_properties` is derived the same way** (logP, TPSA,
 *   heavy atoms, `scripts/properties.ts`). A data file may still carry a
 *   `computed_properties` block from before; the seed refuses one that
 *   disagrees with what RDKit computes, and otherwise writes its own values.
 *
 * - **`material_conformers` is derived too, but after the connection
 *   opens.** `scripts/conformer.ts` computes one low-energy 3D shape per
 *   material with OpenChemLib, for the "View in 3D" model. It needs the rows
 *   already stored, because it keeps a stored conformer whose SMILES,
 *   OpenChemLib version and method are unchanged rather than recomputing it.
 *   Macrocycles and very flexible molecules are skipped by rule, and a
 *   molecule OpenChemLib cannot embed is a warning, not an abort: the model
 *   is an extra beneath the drawing, not part of the record.
 *
 * - **This file imports `db/schema.ts` directly**, which architecture D1
 *   otherwise reserves for `lib/db/`. D1 governs app code — pages and
 *   components go through `lib/db/` and receive `lib/types.ts` shapes. This is
 *   an operator tool that writes tables `lib/db/` has no write functions for,
 *   and the alternative (hand-written SQL strings) would be worse on every
 *   axis. The Drizzle client itself still comes from `lib/db/`.
 *
 * Out of scope by rule: `search_queries`, `correction_submissions`, and every
 * user-owned table. The seed never touches them.
 */

import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import path from 'node:path'

import { config as loadEnvFile } from 'dotenv'
import { and, eq, inArray, isNull, notInArray, sql } from 'drizzle-orm'

import {
  chemicalClasses,
  families,
  hazardCodes,
  landmarkUses,
  materialChemicalClasses,
  materialCitedOdors,
  materialComputedProperties,
  materialConstituents,
  materialConformers,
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
  odorWordDefinitions,
  sources,
  usageCategories,
} from '@/db/schema'
import { headWord } from '@/lib/cited-odors'
import { closeConnections, db } from '@/lib/db'
import {
  assertGlossaryMigrated,
  assertReviewGateMigrated,
  listDefinitionStatus,
  refreshFingerprints,
  ReviewError,
  type DefinitionStatus,
} from '@/lib/db/review'
import {
  CHEMICAL_CLASSES_FILE,
  FAMILIES_FILE,
  GLOSSARY_FILE,
  HAZARD_CODES_FILE,
  REFERENCE_FILES,
  IFRA_CATEGORY_CODES,
  USAGE_CATEGORIES_FILE,
  validateMaterialData,
  type ChemicalClassRecord,
  type FamilyRecord,
  type GlossaryFile,
  type HazardCodeRecord,
  type MaterialDataBundle,
  type MaterialDataFile,
  type MaterialDataInput,
  type MaterialFile,
  type MaterialSourceRecord,
  type UsageCategoryRecord,
} from '@/lib/validation/material-data'
import {
  ClassificationError,
  classifyMaterials,
  isValidSmarts,
  loadRdkit,
  type MaterialClassification,
} from '@/scripts/classify'
import {
  conformerFor,
  OPENCHEMLIB_VERSION,
  type StoredConformer,
} from '@/scripts/conformer'
import {
  DrawingError,
  drawMaterials,
  type MaterialDrawings,
} from '@/scripts/draw'
import {
  computeProperties,
  PropertiesError,
  suppliedPropertyConflicts,
  type MaterialProperties,
} from '@/scripts/properties'

const USAGE = `usage: npm run db:seed -- <data-directory> [--prune [--force-prune]]`

/** Expected failure: printed as one plain line, no stack trace. */
class SeedAbort extends Error {}

function log(message: string): void {
  console.log(`seed: ${message}`)
}

/* -------------------------------------------------------------------------
 * Command line
 * ---------------------------------------------------------------------- */

interface SeedOptions {
  /** Absolute, resolved from the invoking cwd. Never hardcoded. */
  directory: string
  prune: boolean
  forcePrune: boolean
}

function parseArgs(argv: string[]): SeedOptions {
  let directory: string | null = null
  let prune = false
  let forcePrune = false

  for (const arg of argv) {
    if (arg === '--prune') {
      prune = true
    } else if (arg === '--force-prune') {
      forcePrune = true
    } else if (arg.startsWith('-')) {
      throw new SeedAbort(`unknown flag "${arg}"\n${USAGE}`)
    } else if (directory !== null) {
      throw new SeedAbort(
        `expected one data directory, got two ("${directory}" and "${arg}")\n${USAGE}`
      )
    } else {
      directory = arg
    }
  }

  if (directory === null) {
    throw new SeedAbort(`no data directory given\n${USAGE}`)
  }
  // --force-prune only lifts the size guard; it must never silently turn
  // pruning ON, or a stray flag would delete without anyone asking it to.
  if (forcePrune && !prune) {
    throw new SeedAbort(
      `--force-prune only lifts the size guard on --prune; pass both or neither\n${USAGE}`
    )
  }

  return { directory: path.resolve(directory), prune, forcePrune }
}

/* -------------------------------------------------------------------------
 * Reading the input set
 * ---------------------------------------------------------------------- */

function readJsonFile(directory: string, filename: string): MaterialDataFile {
  const fullPath = path.join(directory, filename)
  let raw: string
  try {
    raw = readFileSync(fullPath, 'utf8')
  } catch (cause) {
    throw new SeedAbort(
      `${filename}: cannot be read (${(cause as Error).message})`
    )
  }
  try {
    return { filename, data: JSON.parse(raw) as unknown }
  } catch (cause) {
    throw new SeedAbort(
      `${filename}: not valid JSON — ${(cause as Error).message}`
    )
  }
}

/**
 * A flat directory: the four reference files by their fixed names, and every
 * other `.json` file is one material. The glossary, when there is one, sits
 * in a folder of its own, which the listing below walks past. Sorted, so log order and the order two
 * materials contend for a shared source row are both stable across runs.
 */
function readInput(directory: string): MaterialDataInput {
  let entries: string[]
  try {
    entries = readdirSync(directory)
  } catch (cause) {
    throw new SeedAbort(
      `cannot read data directory ${directory} (${(cause as Error).message})\n${USAGE}`
    )
  }

  const materialFilenames = entries
    .filter(
      (name) =>
        name.endsWith('.json') &&
        !name.startsWith('.') &&
        !REFERENCE_FILES.includes(name) &&
        statSync(path.join(directory, name)).isFile()
    )
    .sort()

  return {
    families: readJsonFile(directory, FAMILIES_FILE),
    usageCategories: readJsonFile(directory, USAGE_CATEGORIES_FILE),
    hazardCodes: readJsonFile(directory, HAZARD_CODES_FILE),
    chemicalClasses: readJsonFile(directory, CHEMICAL_CLASSES_FILE),
    materials: materialFilenames.map((name) => readJsonFile(directory, name)),
    glossary: existsSync(path.join(directory, GLOSSARY_FILE))
      ? readJsonFile(directory, GLOSSARY_FILE)
      : null,
  }
}

/**
 * A pre-validation peek at the raw JSON: does any material file carry a
 * SMILES at all, its own or one of its constituents'?
 *
 * It decides one thing only — whether this run pays for RDKit. Deliberately
 * lenient: a `smiles` that is present but malformed is caught by
 * `validateMaterialData` and then by `classifyMaterials`, both of which run
 * with RDKit loaded. The cost of being wrong in the lenient direction is a
 * WASM load nobody needed; being wrong the other way would skip
 * classification for a corpus that wanted it, so the test is "is there a
 * string here", not "is it a valid SMILES".
 */
function inputHasSmiles(input: MaterialDataInput): boolean {
  return input.materials.some((file) => {
    const data = file.data as {
      smiles?: unknown
      constituents?: unknown
    } | null
    return (
      typeof data?.smiles === 'string' ||
      (Array.isArray(data?.constituents) &&
        data.constituents.some((row) => typeof row?.smiles === 'string'))
    )
  })
}

/* -------------------------------------------------------------------------
 * Small helpers
 * ---------------------------------------------------------------------- */

/** Drizzle maps `numeric` to string (exact, never rounded — db/schema.ts). */
function numericValue(value: number | null): string | null {
  return value === null ? null : String(value)
}

/**
 * A constituent's name in `drawMaterials`' map, and in its error messages: a
 * molecule drawn for two materials is two drawings. The space keeps it apart
 * from every material slug.
 */
function constituentKey(materialSlug: string, casNumber: string): string {
  return `${materialSlug} constituent ${casNumber}`
}

/** Compares a stored `numeric` (string) against an input number. */
function sameNumeric(stored: string | null, input: number | null): boolean {
  if (stored === null || input === null)
    return stored === null && input === null
  return Number(stored) === input
}

function sameStringArray(a: string[], b: string[]): boolean {
  return a.length === b.length && a.every((value, index) => value === b[index])
}

function firstRow<T>(rows: T[], what: string): T {
  const row = rows[0]
  if (row === undefined) {
    throw new Error(`seed: ${what} returned no row (unreachable)`)
  }
  return row
}

/** `plural(2, 'row')` → "2 rows"; the third argument covers "classes". */
function plural(count: number, noun: string, pluralForm?: string): string {
  if (count === 1) return `${count} ${noun}`
  return `${count} ${pluralForm ?? `${noun}s`}`
}

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0]

/* -------------------------------------------------------------------------
 * Reference tables
 * ---------------------------------------------------------------------- */

/**
 * Families in two passes: every row first, then the parent links. The
 * hierarchy is a self-FK, so a child written before its parent would fail —
 * and the input orders families by taxonomy, not by dependency.
 * Returns slug → id for the material pass.
 */
async function writeFamilies(
  records: FamilyRecord[]
): Promise<Map<string, string>> {
  return db.transaction(async (tx) => {
    if (records.length > 0) {
      await tx
        .insert(families)
        .values(
          records.map((record) => ({ slug: record.slug, name: record.name }))
        )
        .onConflictDoUpdate({
          target: families.slug,
          set: { name: sql`excluded.name` },
        })
    }

    const rows = await tx
      .select({
        id: families.id,
        slug: families.slug,
        parentFamilyId: families.parentFamilyId,
      })
      .from(families)
    const idBySlug = new Map(rows.map((row) => [row.slug, row.id]))
    const parentById = new Map(rows.map((row) => [row.id, row.parentFamilyId]))

    for (const record of records) {
      const id = idBySlug.get(record.slug)
      if (id === undefined) {
        throw new Error(`seed: family "${record.slug}" vanished after upsert`)
      }
      const parentId =
        record.parent_slug === null
          ? null
          : (idBySlug.get(record.parent_slug) ?? null)
      if (parentById.get(id) !== parentId) {
        await tx
          .update(families)
          .set({ parentFamilyId: parentId })
          .where(eq(families.id, id))
      }
    }

    return idBySlug
  })
}

async function writeUsageCategories(
  records: UsageCategoryRecord[]
): Promise<void> {
  if (records.length === 0) return
  await db
    .insert(usageCategories)
    .values(
      records.map((record) => ({
        ...record,
        sortOrder: IFRA_CATEGORY_CODES.indexOf(record.id),
      }))
    )
    .onConflictDoUpdate({
      target: usageCategories.id,
      set: {
        name: sql`excluded.name`,
        description: sql`excluded.description`,
        sortOrder: sql`excluded.sort_order`,
      },
    })
}

/**
 * Upserted on the slug, like the other reference tables — never deleted. A
 * class dropped from the input keeps its row, because `material_chemical_classes`
 * FKs into it and deleting one would take a live corpus's rows with it; a
 * retired class costs one row and stops appearing the moment nothing matches it.
 */
async function writeChemicalClasses(
  records: ChemicalClassRecord[]
): Promise<void> {
  if (records.length === 0) return
  await db
    .insert(chemicalClasses)
    .values(
      records.map((record) => ({
        slug: record.slug,
        name: record.name,
        smarts: record.smarts,
        description: record.description,
        sortOrder: record.sort_order,
      }))
    )
    .onConflictDoUpdate({
      target: chemicalClasses.slug,
      set: {
        name: sql`excluded.name`,
        smarts: sql`excluded.smarts`,
        description: sql`excluded.description`,
        sortOrder: sql`excluded.sort_order`,
      },
    })
}

async function writeHazardCodes(records: HazardCodeRecord[]): Promise<void> {
  if (records.length === 0) return
  await db
    .insert(hazardCodes)
    .values(records)
    .onConflictDoUpdate({
      target: hazardCodes.code,
      set: {
        description: sql`excluded.description`,
        category: sql`excluded.category`,
      },
    })
}

/* -------------------------------------------------------------------------
 * Sources
 * ---------------------------------------------------------------------- */

/**
 * key → source id, for the material's fact rows to point at.
 *
 * Keys are global (see the header): a key another material already seeded
 * resolves to that material's row, so a shared document is one row however
 * many materials cite it. Three branches, tried in order:
 *
 *   (a) a row with this key exists → update its mutable fields, use it;
 *   (b) else, if the source has a url and a row with that url has no key →
 *       adopt it: set the key, update the fields, use it. This is the
 *       one-time backfill for rows seeded before `sources.key` existed;
 *       once every legacy row has been adopted it never fires again;
 *   (c) else insert, with the key.
 *
 * (b) is the only branch that can pair a key with a pre-existing row, and it
 * refuses rows that already carry a key — a url that has moved under another
 * key surfaces as a `sources_url_uniq` violation, loudly, not as a merge.
 */
async function writeSources(
  tx: Transaction,
  records: MaterialSourceRecord[]
): Promise<Map<string, string>> {
  const idByKey = new Map<string, string>()

  for (const record of records) {
    const values = {
      type: record.type,
      url: record.url,
      title: record.title,
      author: record.author,
      publishedAt: record.published_at,
      accessedAt: new Date(record.accessed_at),
      notes: record.notes,
    }

    // (a) The key is the identity. `sources_key_uniq` guarantees at most one.
    const byKey = (
      await tx
        .update(sources)
        .set(values)
        .where(eq(sources.key, record.key))
        .returning({ id: sources.id })
    )[0]
    if (byKey !== undefined) {
      idByKey.set(record.key, byKey.id)
      continue
    }

    // (b) Backfill: a legacy row seeded by url before the key column existed.
    if (record.url !== null) {
      const adopted = (
        await tx
          .update(sources)
          .set({ key: record.key, ...values })
          .where(and(eq(sources.url, record.url), isNull(sources.key)))
          .returning({ id: sources.id })
      )[0]
      if (adopted !== undefined) {
        idByKey.set(record.key, adopted.id)
        continue
      }
    }

    // (c) New document.
    const inserted = await tx
      .insert(sources)
      .values({ key: record.key, ...values })
      .returning({ id: sources.id })
    idByKey.set(record.key, firstRow(inserted, `source "${record.key}"`).id)
  }

  return idByKey
}

/* -------------------------------------------------------------------------
 * Materials
 * ---------------------------------------------------------------------- */

type RowOutcome = 'created' | 'updated' | 'unchanged'

/**
 * The material row itself, change-detected: an unchanged material keeps its
 * `updated_at`, so re-running the seed cannot reshuffle search results.
 * A soft-deleted material that reappears in the input is resurrected.
 * `identitySourceId` is already resolved: the caller writes the material's
 * sources first, because this row FKs into them.
 */
async function writeMaterialRow(
  tx: Transaction,
  material: MaterialFile,
  identitySourceId: string
): Promise<{ id: string; outcome: RowOutcome }> {
  const next = {
    canonicalName: material.canonical_name,
    materialType: material.material_type,
    casNumber: material.cas_number,
    iupacName: material.iupac_name,
    smiles: material.smiles,
    molecularFormula: material.molecular_formula,
    molecularWeight: numericValue(material.molecular_weight),
    identitySourceId,
  }

  const existing = (
    await tx
      .select()
      .from(materials)
      .where(eq(materials.slug, material.slug))
      .limit(1)
  )[0]

  if (existing === undefined) {
    const row = firstRow(
      await tx
        .insert(materials)
        .values({ slug: material.slug, ...next })
        .returning({ id: materials.id }),
      `material "${material.slug}"`
    )
    return { id: row.id, outcome: 'created' }
  }

  const unchanged =
    existing.deletedAt === null &&
    existing.canonicalName === next.canonicalName &&
    existing.materialType === next.materialType &&
    existing.casNumber === next.casNumber &&
    existing.iupacName === next.iupacName &&
    existing.smiles === next.smiles &&
    existing.molecularFormula === next.molecularFormula &&
    sameNumeric(existing.molecularWeight, material.molecular_weight) &&
    existing.identitySourceId === next.identitySourceId

  if (unchanged) return { id: existing.id, outcome: 'unchanged' }

  await tx
    .update(materials)
    .set({ ...next, deletedAt: null, updatedAt: new Date() })
    .where(eq(materials.id, existing.id))
  return { id: existing.id, outcome: 'updated' }
}

/**
 * The olfactive description — the one child table that is NOT hard-deleted.
 * See the header: editorial content soft-deletes, and the partial unique index
 * is built to let the retired row sit beside its replacement.
 */
async function writeDescription(
  tx: Transaction,
  materialId: string,
  material: MaterialFile,
  sourceIdByKey: Map<string, string>
): Promise<'inserted' | 'replaced' | 'retired' | 'unchanged' | 'absent'> {
  const active = (
    await tx
      .select()
      .from(materialDescriptions)
      .where(
        and(
          eq(materialDescriptions.materialId, materialId),
          isNull(materialDescriptions.deletedAt)
        )
      )
      .limit(1)
  )[0]

  const record = material.description
  const retire = async (id: string): Promise<void> => {
    const now = new Date()
    await tx
      .update(materialDescriptions)
      .set({ deletedAt: now, updatedAt: now })
      .where(eq(materialDescriptions.id, id))
  }

  if (record === null) {
    if (active === undefined) return 'absent'
    await retire(active.id)
    return 'retired'
  }

  const sourceId =
    record.source_key === null
      ? null
      : resolveSource(sourceIdByKey, record.source_key, material.slug)

  if (
    active !== undefined &&
    active.description === record.description &&
    active.tenacity === record.tenacity &&
    active.projection === record.projection &&
    active.sourceId === sourceId &&
    sameStringArray(active.keyFacets, record.key_facets)
  ) {
    return 'unchanged'
  }

  if (active !== undefined) await retire(active.id)
  await tx.insert(materialDescriptions).values({
    materialId,
    description: record.description,
    tenacity: record.tenacity,
    projection: record.projection,
    keyFacets: record.key_facets,
    sourceId,
  })
  return active === undefined ? 'inserted' : 'replaced'
}

function resolveSource(
  sourceIdByKey: Map<string, string>,
  key: string,
  materialSlug: string
): string {
  const id = sourceIdByKey.get(key)
  if (id === undefined) {
    // validateMaterialData already proved every key resolves; reaching here
    // means the two halves disagree, which must be loud, not silently NULL.
    throw new Error(
      `seed: ${materialSlug}: source key "${key}" did not resolve`
    )
  }
  return id
}

interface MaterialWriteReport {
  slug: string
  /** The material's row id — the similarity pass resolves slugs through it. */
  id: string
  outcome: RowOutcome
  description: Awaited<ReturnType<typeof writeDescription>>
  childRows: number
}

/**
 * Material slug → the 3D conformer to store (`scripts/conformer.ts`). Reads
 * the conformers already stored, so one whose inputs are unchanged is kept as
 * it is; computes the rest. Skipped and failed molecules are absent from the
 * map, and their pages show no "View in 3D" button.
 */
async function computeConformers(
  list: readonly MaterialFile[]
): Promise<Map<string, StoredConformer>> {
  const result = new Map<string, StoredConformer>()
  if (!list.some((material) => material.smiles !== null)) return result

  const storedRows = await db
    .select({
      slug: materials.slug,
      smiles: materialConformers.smiles,
      molfile: materialConformers.molfile,
      openchemlibVersion: materialConformers.openchemlibVersion,
      method: materialConformers.method,
    })
    .from(materialConformers)
    .innerJoin(materials, eq(materials.id, materialConformers.materialId))
    .where(isNull(materials.deletedAt))
  const stored = new Map(storedRows.map(({ slug, ...row }) => [slug, row]))

  let computed = 0
  let reused = 0
  const notes: string[] = []
  for (const material of list) {
    const outcome = conformerFor(material, stored.get(material.slug))
    if (outcome === null) continue
    switch (outcome.kind) {
      case 'computed':
      case 'reused':
        result.set(material.slug, outcome.conformer)
        if (outcome.kind === 'computed') computed += 1
        else reused += 1
        break
      case 'skipped':
        notes.push(`  no 3D model for ${material.slug}: ${outcome.reason}`)
        break
      case 'failed':
        notes.push(
          `  WARNING: no 3D model for ${material.slug}: ${outcome.reason}`
        )
        break
    }
  }
  log(
    `3D conformers with OpenChemLib ${OPENCHEMLIB_VERSION}: ` +
      `${computed} computed, ${reused} kept unchanged`
  )
  for (const note of notes) log(note)
  return result
}

/**
 * One material, one transaction: its sources, the material row, and a
 * wholesale replacement of every child collection. Sources go first because
 * the row itself now cites one of them (`identity_source_id`) — the only
 * write here whose FK points at a row written in the same call. Nothing here
 * touches another material's rows — `material_similarity` is the separate
 * pass below.
 */
async function writeMaterial(
  material: MaterialFile,
  familyIdBySlug: Map<string, string>,
  classification: MaterialClassification | null,
  drawings: MaterialDrawings | null,
  constituentDrawings: MaterialDrawings | null,
  properties: MaterialProperties | null,
  conformers: ReadonlyMap<string, StoredConformer>
): Promise<MaterialWriteReport> {
  return db.transaction(async (tx) => {
    const sourceIdByKey = await writeSources(tx, material.sources)
    const source = (key: string): string =>
      resolveSource(sourceIdByKey, key, material.slug)
    const { id, outcome } = await writeMaterialRow(
      tx,
      material,
      source(material.identity_source_key)
    )

    // Delete-and-reinsert, inside the transaction: synonyms and landmark uses
    // have no natural key, so replacement is the only idempotent write. The
    // rest ride along for one uniform rule (wave-4 W4-A).
    await tx.delete(materialSynonyms).where(eq(materialSynonyms.materialId, id))
    await tx.delete(materialFamilies).where(eq(materialFamilies.materialId, id))
    await tx
      .delete(materialUsageLimits)
      .where(eq(materialUsageLimits.materialId, id))
    await tx
      .delete(materialIfraAbsences)
      .where(eq(materialIfraAbsences.materialId, id))
    await tx.delete(materialHazards).where(eq(materialHazards.materialId, id))
    await tx.delete(landmarkUses).where(eq(landmarkUses.materialId, id))
    await tx
      .delete(materialOriginSteps)
      .where(eq(materialOriginSteps.materialId, id))
    await tx
      .delete(materialConstituents)
      .where(eq(materialConstituents.materialId, id))
    await tx
      .delete(materialCitedOdors)
      .where(eq(materialCitedOdors.materialId, id))
    await tx
      .delete(materialUsageGuidance)
      .where(eq(materialUsageGuidance.materialId, id))
    await tx
      .delete(materialComputedProperties)
      .where(eq(materialComputedProperties.materialId, id))
    await tx.delete(odorPredictions).where(eq(odorPredictions.materialId, id))
    // Unconditional, even when this run classified nothing: a material whose
    // SMILES was withdrawn must lose its class rows, not keep the ones a
    // previous run derived from a structure the corpus no longer claims.
    await tx
      .delete(materialChemicalClasses)
      .where(eq(materialChemicalClasses.materialId, id))
    // Unconditional for the same reason: a withdrawn SMILES loses its drawing.
    await tx
      .delete(materialStructureDrawings)
      .where(eq(materialStructureDrawings.materialId, id))
    // And a withdrawn SMILES, or one that became a macrocycle, loses its model.
    await tx
      .delete(materialConformers)
      .where(eq(materialConformers.materialId, id))

    let childRows = 0

    if (material.synonyms.length > 0) {
      await tx.insert(materialSynonyms).values(
        material.synonyms.map((synonym) => ({
          materialId: id,
          name: synonym.name,
          synonymType: synonym.synonym_type,
          sourceId: source(synonym.source_key),
        }))
      )
      childRows += material.synonyms.length
    }

    if (material.families.length > 0) {
      await tx.insert(materialFamilies).values(
        // The file's order is data: the first family leads the page and
        // gives it its color (migration 0017).
        material.families.map((slug, position) => {
          const familyId = familyIdBySlug.get(slug)
          if (familyId === undefined) {
            throw new Error(
              `seed: ${material.slug}: family "${slug}" did not resolve`
            )
          }
          return { materialId: id, familyId, position }
        })
      )
      childRows += material.families.length
    }

    if (material.usage_limits.length > 0) {
      await tx.insert(materialUsageLimits).values(
        material.usage_limits.map((limit) => ({
          materialId: id,
          categoryId: limit.category_id,
          restrictionType: limit.restriction_type,
          maxPct: numericValue(limit.max_pct),
          notes: limit.notes,
          sourceId: source(limit.source_key),
          ifraAmendmentVersion: limit.ifra_amendment_version,
          verifiedAt: new Date(limit.verified_at),
        }))
      )
      childRows += material.usage_limits.length
    }

    if (material.ifra_absences.length > 0) {
      await tx.insert(materialIfraAbsences).values(
        material.ifra_absences.map((absence) => ({
          materialId: id,
          ifraAmendmentVersion: absence.ifra_amendment_version,
          sourceId: source(absence.source_key),
          verifiedAt: new Date(absence.verified_at),
          notes: absence.notes,
        }))
      )
      childRows += material.ifra_absences.length
    }

    if (material.hazards.length > 0) {
      await tx.insert(materialHazards).values(
        material.hazards.map((hazard) => ({
          materialId: id,
          hazardCode: hazard.hazard_code,
          sourceId: source(hazard.source_key),
        }))
      )
      childRows += material.hazards.length
    }

    if (material.landmark_uses.length > 0) {
      await tx.insert(landmarkUses).values(
        material.landmark_uses.map((use) => ({
          materialId: id,
          perfumeName: use.perfume_name,
          house: use.house,
          year: use.year,
          notes: use.notes,
          sourceId: source(use.source_key),
        }))
      )
      childRows += material.landmark_uses.length
    }

    if (material.origin.length > 0) {
      await tx.insert(materialOriginSteps).values(
        material.origin.map((step) => ({
          materialId: id,
          kind: step.kind,
          value: step.value,
          sourceId: source(step.source_key),
        }))
      )
      childRows += material.origin.length
    }

    if (material.constituents.length > 0) {
      await tx.insert(materialConstituents).values(
        material.constituents.map((row, position) => {
          const svg = constituentDrawings?.svgByMaterial.get(
            constituentKey(material.slug, row.cas_number)
          )
          return {
            materialId: id,
            position,
            name: row.name,
            casNumber: row.cas_number,
            sharePct: String(row.share_pct),
            sourceId: source(row.source_key),
            reportedMaxPct: numericValue(row.reported_max_pct),
            reportedMaxSourceId:
              row.reported_max_source_key === null
                ? null
                : source(row.reported_max_source_key),
            smiles: row.smiles,
            structureSourceId:
              row.structure_source_key === null
                ? null
                : source(row.structure_source_key),
            svg: svg ?? null,
            rdkitVersion:
              svg === undefined
                ? null
                : (constituentDrawings?.rdkitVersion ?? null),
          }
        })
      )
      childRows += material.constituents.length
    }

    // Quoted, not written: validation has proved every descriptor is printed
    // in its quote. `position` keeps the file's order, which the page and the
    // review fingerprint both follow.
    if (material.cited_odors.length > 0) {
      await tx.insert(materialCitedOdors).values(
        material.cited_odors.map((line, position) => ({
          materialId: id,
          position,
          attribution: line.attribution,
          quote: line.quote,
          descriptors: line.descriptors,
          context: line.context,
          sourceId: source(line.source_key),
        }))
      )
      childRows += material.cited_odors.length
    }

    if (material.usage_guidance !== null) {
      const guidance = material.usage_guidance
      await tx.insert(materialUsageGuidance).values({
        materialId: id,
        typicalPctMin: numericValue(guidance.typical_pct_min),
        typicalPctMax: numericValue(guidance.typical_pct_max),
        thresholdNote: guidance.threshold_note,
        dilutionNote: guidance.dilution_note,
        sourceId:
          guidance.source_key === null ? null : source(guidance.source_key),
      })
      childRows += 1
    }

    // Derived, not read from the file (`scripts/properties.ts`); a file's
    // own block was already checked against these values before the
    // connection opened. A NULL-SMILES material has no entry and no row.
    const computed = properties?.valuesByMaterial.get(material.slug)
    if (properties !== null && computed !== undefined) {
      await tx.insert(materialComputedProperties).values({
        materialId: id,
        logp: numericValue(computed.logp),
        tpsa: numericValue(computed.tpsa),
        heavyAtomCount: computed.heavyAtomCount,
        rdkitVersion: properties.rdkitVersion,
      })
      childRows += 1
    }

    if (material.odor_predictions.length > 0) {
      await tx.insert(odorPredictions).values(
        material.odor_predictions.map((prediction) => ({
          materialId: id,
          descriptor: prediction.descriptor,
          probability: String(prediction.probability),
          modelVersion: prediction.model_version,
        }))
      )
      childRows += material.odor_predictions.length
    }

    // Derived, not read from the file: `classification` came from the
    // material's own SMILES via RDKit. A NULL-SMILES material has an empty
    // list here, which is the correct answer for a mixture, not a gap.
    if (classification !== null) {
      const classSlugs =
        classification.classesByMaterial.get(material.slug) ?? []
      const atomsByClass = classification.atomsByMaterial.get(material.slug)
      if (classSlugs.length > 0) {
        await tx.insert(materialChemicalClasses).values(
          classSlugs.map((classSlug) => ({
            materialId: id,
            classSlug,
            // The atoms that earned the class, for the page's highlight
            // toggles. Never empty for a class the material belongs to.
            matchedAtoms: atomsByClass?.get(classSlug) ?? [],
            rdkitVersion: classification.rdkitVersion,
          }))
        )
        childRows += classSlugs.length
      }
    }

    // Derived like the classes: drawn from the material's own SMILES. A
    // NULL-SMILES material has no entry, and no row is the right answer.
    const svg = drawings?.svgByMaterial.get(material.slug)
    if (drawings !== null && svg !== undefined) {
      await tx.insert(materialStructureDrawings).values({
        materialId: id,
        svg,
        rdkitVersion: drawings.rdkitVersion,
      })
      childRows += 1
    }

    const conformer = conformers.get(material.slug)
    if (conformer !== undefined) {
      await tx
        .insert(materialConformers)
        .values({ materialId: id, ...conformer })
      childRows += 1
    }

    const description = await writeDescription(tx, id, material, sourceIdByKey)

    return { slug: material.slug, id, outcome, description, childRows }
  })
}

/**
 * `material_similarity` last, in its own transaction: every row's
 * `similar_material_id` FKs into another material, so this can only run once
 * the whole corpus exists.
 */
async function writeSimilarity(
  bundle: MaterialDataBundle,
  materialIdBySlug: Map<string, string>
): Promise<number> {
  let written = 0
  await db.transaction(async (tx) => {
    for (const material of bundle.materials) {
      const id = materialIdBySlug.get(material.slug)
      if (id === undefined) {
        throw new Error(`seed: ${material.slug}: material id did not resolve`)
      }
      await tx
        .delete(materialSimilarity)
        .where(eq(materialSimilarity.materialId, id))
      if (material.similarity.length === 0) continue
      await tx.insert(materialSimilarity).values(
        material.similarity.map((entry) => {
          const similarId = materialIdBySlug.get(entry.similar_slug)
          if (similarId === undefined) {
            throw new Error(
              `seed: ${material.slug}: similar_slug "${entry.similar_slug}" did not resolve`
            )
          }
          return {
            materialId: id,
            similarMaterialId: similarId,
            tanimoto: String(entry.tanimoto),
            rdkitVersion: entry.rdkit_version,
          }
        })
      )
      written += material.similarity.length
    }
  })
  return written
}

/* -------------------------------------------------------------------------
 * The cited glossary
 * ---------------------------------------------------------------------- */

/**
 * What published sources say an odor word means: the file's sources, then
 * every definition, in one transaction.
 *
 * Upserted by (word, source), not replaced like a material's child rows: the
 * row carries the maker's review (`reviewed_hash`), and delete-and-reinsert
 * would take every definition down on every run. The update leaves that
 * column alone; whether the review still stands is decided when the row is
 * read, by its fingerprint. `position` is the file's order among one word's
 * definitions. A row the file no longer has is deleted, review and all.
 */
async function writeGlossary(
  glossary: GlossaryFile
): Promise<{ written: number; removed: number }> {
  return db.transaction(async (tx) => {
    const sourceIdByKey = await writeSources(tx, glossary.sources)

    const nextPosition = new Map<string, number>()
    const kept: string[] = []
    for (const definition of glossary.definitions) {
      const position = nextPosition.get(definition.word) ?? 0
      nextPosition.set(definition.word, position + 1)
      const values = {
        position,
        term: definition.term,
        quote: definition.quote,
        attribution: definition.attribution,
        credit: definition.credit,
      }
      const written = await tx
        .insert(odorWordDefinitions)
        .values({
          word: definition.word,
          sourceId: resolveSource(
            sourceIdByKey,
            definition.source_key,
            GLOSSARY_FILE
          ),
          ...values,
        })
        .onConflictDoUpdate({
          target: [odorWordDefinitions.word, odorWordDefinitions.sourceId],
          set: values,
        })
        .returning({ id: odorWordDefinitions.id })
      kept.push(firstRow(written, `definition of "${definition.word}"`).id)
    }

    const removed = await tx
      .delete(odorWordDefinitions)
      .where(
        kept.length === 0 ? undefined : notInArray(odorWordDefinitions.id, kept)
      )
      .returning({ id: odorWordDefinitions.id })

    return { written: kept.length, removed: removed.length }
  })
}

/**
 * Every stored definition and where it stands, for the report at the end of
 * a run. A run with no glossary file may be writing to a database that has
 * not had migration 0018 yet; there the table is missing, and there is
 * nothing to report.
 */
async function storedDefinitions(
  required: boolean
): Promise<DefinitionStatus[]> {
  try {
    await assertGlossaryMigrated()
  } catch (cause) {
    if (cause instanceof ReviewError && !required) return []
    throw cause
  }
  return listDefinitionStatus()
}

/**
 * Words the glossary defines that no material in the input is described by:
 * their definitions would sit in the table and show nowhere, because a
 * word's list exists only for a word some source prints about a material.
 * Usually a typo, or a definition collected ahead of its materials.
 */
function unusedGlossaryWords(bundle: MaterialDataBundle): string[] {
  if (bundle.glossary === null) return []
  const printed = new Set(
    bundle.materials.flatMap((material) =>
      material.cited_odors.flatMap((line) => line.descriptors.map(headWord))
    )
  )
  return [
    ...new Set(bundle.glossary.definitions.map(({ word }) => word)),
  ].filter((word) => !printed.has(word))
}

/* -------------------------------------------------------------------------
 * Run
 * ---------------------------------------------------------------------- */

async function main(): Promise<void> {
  const options = parseArgs(process.argv.slice(2))
  const startedAt = Date.now()

  // `tsx` is not Next.js: nothing loads .env.local for us. Same two-step as
  // drizzle.config.ts. Safe here because lib/env.ts parses lazily, per key.
  loadEnvFile({ path: '.env.local', quiet: true })
  loadEnvFile({ quiet: true })

  log(`reading ${options.directory}`)
  const input = readInput(options.directory)

  // RDKit is loaded here, once for the whole run, and only when there is
  // something to classify. It has four jobs downstream: compiling every
  // class SMARTS as part of validation, matching them against every
  // structure, drawing every structure's 2D diagram, and computing its
  // logP, TPSA and heavy atoms.
  // A corpus of nothing but naturals does none, so it does not pay 6.6 MB
  // of WebAssembly to write zero rows.
  const rdkit = inputHasSmiles(input) ? await loadRdkit() : null

  // Everything is validated — structurally and referentially — before a
  // connection is opened. A bad input set must cost zero writes.
  const result = validateMaterialData(input, {
    smartsIsValid:
      rdkit === null
        ? undefined
        : (smarts: string) => isValidSmarts(rdkit, smarts),
  })
  if (!result.ok) {
    const detail = result.errors
      .map((error) => `  ${error.file}: ${error.path} — ${error.message}`)
      .join('\n')
    throw new SeedAbort(
      `${plural(result.errors.length, 'validation problem')}; nothing was written.\n${detail}`
    )
  }
  const bundle = result.bundle
  log(
    `validated ${plural(bundle.materials.length, 'material')}, ` +
      `${bundle.families.length} families, ` +
      `${bundle.usageCategories.length} usage categories, ` +
      `${plural(bundle.hazardCodes.length, 'hazard code')}, ` +
      `${plural(bundle.chemicalClasses.length, 'chemical class', 'chemical classes')}` +
      (bundle.glossary === null
        ? `; no ${GLOSSARY_FILE}, so stored definitions of odor words are left as they are`
        : `, ${plural(bundle.glossary.definitions.length, 'definition')} of odor words`)
  )
  for (const word of unusedGlossaryWords(bundle)) {
    log(
      `WARNING: ${GLOSSARY_FILE} defines "${word}", which no material in the input is described by; it will show nowhere`
    )
  }
  if (bundle.materials.length === 0) {
    log('WARNING: the input set contains no material files')
  }

  // Before the connection, for the same reason validation is: a corpus with a
  // structure RDKit cannot read is one this seed refuses to write at all.
  let classification: MaterialClassification | null = null
  let drawings: MaterialDrawings | null = null
  let constituentDrawings: MaterialDrawings | null = null
  let properties: MaterialProperties | null = null
  if (rdkit === null) {
    log(
      'no material in the input carries a SMILES: RDKit not loaded, ' +
        'no chemical-class rows, structure drawings or computed properties, ' +
        'SMARTS patterns not compiled'
    )
  } else {
    try {
      classification = classifyMaterials(
        rdkit,
        bundle.materials,
        bundle.chemicalClasses
      )
    } catch (cause) {
      if (cause instanceof ClassificationError) {
        throw new SeedAbort(`${cause.message}; nothing was written.`)
      }
      throw cause
    }
    const classified = [...classification.classesByMaterial.values()]
    log(
      `classified ${plural(classified.length, 'material')} with RDKit ` +
        `${classification.rdkitVersion} ` +
        `(${plural(
          classified.reduce((total, slugs) => total + slugs.length, 0),
          'class membership'
        )})`
    )

    try {
      drawings = drawMaterials(rdkit, bundle.materials)
      constituentDrawings = drawMaterials(
        rdkit,
        bundle.materials.flatMap((material) =>
          material.constituents.map((row) => ({
            slug: constituentKey(material.slug, row.cas_number),
            smiles: row.smiles,
          }))
        )
      )
    } catch (cause) {
      if (cause instanceof DrawingError) {
        throw new SeedAbort(`${cause.message}; nothing was written.`)
      }
      throw cause
    }
    log(
      `drew ${plural(drawings.svgByMaterial.size, 'structure diagram')} and ` +
        `${plural(constituentDrawings.svgByMaterial.size, 'constituent')} ` +
        `with RDKit ${drawings.rdkitVersion}`
    )

    try {
      properties = computeProperties(rdkit, bundle.materials)
    } catch (cause) {
      if (cause instanceof PropertiesError) {
        throw new SeedAbort(`${cause.message}; nothing was written.`)
      }
      throw cause
    }
    const conflicts = suppliedPropertyConflicts(bundle.materials, properties)
    if (conflicts.length > 0) {
      throw new SeedAbort(
        `${plural(conflicts.length, 'computed-properties conflict')}; nothing was written.\n` +
          conflicts.map((conflict) => `  ${conflict}`).join('\n')
      )
    }
    log(
      `computed properties for ${plural(properties.valuesByMaterial.size, 'material')} with RDKit ${properties.rdkitVersion}`
    )
  }

  // Before any write: a database without the review gate's columns would
  // otherwise take the reference-table writes and then fail mid-run.
  await assertReviewGateMigrated()
  // Only when there is a glossary to write: a set without one seeds a
  // database that has not had migration 0018 yet.
  if (bundle.glossary !== null) await assertGlossaryMigrated()

  // Snapshot BEFORE writing: the prune guard has to weigh the input against
  // the corpus as it stands, not against the corpus this run just topped up.
  const liveMaterials = await db
    .select({ id: materials.id, slug: materials.slug })
    .from(materials)
    .where(isNull(materials.deletedAt))
  const inputSlugs = new Set(bundle.materials.map((material) => material.slug))
  const absent = liveMaterials.filter((row) => !inputSlugs.has(row.slug))

  // The guard runs before any write: a typo'd path that happens to parse must
  // not be able to half-seed and then empty the corpus.
  if (
    options.prune &&
    !options.forcePrune &&
    bundle.materials.length * 2 < liveMaterials.length
  ) {
    throw new SeedAbort(
      `--prune refused: the input set (${plural(bundle.materials.length, 'material')}) ` +
        `is smaller than half the live corpus (${plural(liveMaterials.length, 'material')}). ` +
        `Check the data directory. If the shrink is intended, re-run with --prune --force-prune. ` +
        `Nothing was written.`
    )
  }

  const conformers = await computeConformers(bundle.materials)

  const familyIdBySlug = await writeFamilies(bundle.families)
  await writeUsageCategories(bundle.usageCategories)
  await writeHazardCodes(bundle.hazardCodes)
  // Before the materials: material_chemical_classes FKs into this table.
  await writeChemicalClasses(bundle.chemicalClasses)
  log(
    `reference tables written (families ${bundle.families.length}, ` +
      `usage categories ${bundle.usageCategories.length}, ` +
      `hazard codes ${bundle.hazardCodes.length}, ` +
      `chemical classes ${bundle.chemicalClasses.length})`
  )

  const materialIdBySlug = new Map<string, string>()
  for (const material of bundle.materials) {
    const report = await writeMaterial(
      material,
      familyIdBySlug,
      classification,
      drawings,
      constituentDrawings,
      properties,
      conformers
    )
    materialIdBySlug.set(report.slug, report.id)
    log(
      `  ${report.slug}: row ${report.outcome}, ` +
        `${plural(report.childRows, 'child row')} replaced, ` +
        `description ${report.description}`
    )
  }

  const similarityRows = await writeSimilarity(bundle, materialIdBySlug)
  log(`similarity written (${plural(similarityRows, 'row')})`)

  // After the materials, so a source row both cite ends as the glossary
  // declares it, and before the fingerprints below read it.
  if (bundle.glossary !== null) {
    const glossary = await writeGlossary(bundle.glossary)
    log(
      `glossary written (${plural(glossary.written, 'definition')}` +
        `${glossary.removed === 0 ? '' : `, ${glossary.removed} no longer in the file removed`})`
    )
  }

  if (options.prune) {
    if (absent.length === 0) {
      log('prune: no live material is absent from the input')
    } else {
      // Logged in full BEFORE the write, so the record of what was removed
      // survives even if the statement below fails.
      log(
        `prune: soft-deleting ${plural(absent.length, 'material')} absent from the input:`
      )
      for (const row of absent) log(`  - ${row.slug}`)
      const now = new Date()
      await db
        .update(materials)
        .set({ deletedAt: now, updatedAt: now })
        .where(
          inArray(
            materials.id,
            absent.map((row) => row.id)
          )
        )
    }
  } else if (absent.length > 0) {
    log(
      `${plural(absent.length, 'live material')} absent from the input, left untouched ` +
        `(re-run with --prune to soft-delete): ${absent.map((row) => row.slug).join(', ')}`
    )
  }

  // Outside every transaction — Postgres rejects CONCURRENTLY inside one.
  log('refreshing material_search_view')
  await db.execute(
    sql`REFRESH MATERIALIZED VIEW CONCURRENTLY material_search_view`
  )

  // Last, after every write: re-fingerprint EVERY live material from what
  // its page renders. A shared row this run touched (a source, a family or
  // category name, a hazard statement, a class) can change materials that
  // were not in the input at all.
  const statuses = await refreshFingerprints()
  const hidden = statuses.filter((status) => status.state !== 'published')
  log(
    `review gate: ${statuses.length - hidden.length} of ` +
      `${plural(statuses.length, 'live material')} published`
  )
  for (const status of hidden) log(`  hidden — ${status.slug}: ${status.state}`)
  if (hidden.length > 0) {
    log('  to review one: npm run db:review show <slug>')
  }

  // The glossary's own gate. Read after everything else has been written: a
  // material file that rewrote a source a definition cites has hidden it,
  // and that is worth a line even in a run that carried no glossary.
  const definitions = await storedDefinitions(bundle.glossary !== null)
  if (definitions.length > 0 || bundle.glossary !== null) {
    const unseen = definitions.filter(({ state }) => state !== 'published')
    log(
      `glossary gate: ${definitions.length - unseen.length} of ` +
        `${plural(definitions.length, 'definition')} published`
    )
    for (const { stored, state } of unseen) {
      log(
        `  hidden — ${stored.definition.word} (${stored.definition.attribution}): ${state}`
      )
    }
    if (unseen.length > 0) {
      log('  to read one: npm run db:review show-word <word>')
    }
  }

  log(`done in ${((Date.now() - startedAt) / 1000).toFixed(1)}s`)
}

main()
  .then(closeConnections)
  .catch(async (error: unknown) => {
    if (error instanceof SeedAbort || error instanceof ReviewError) {
      console.error(`seed: ${error.message}`)
    } else {
      console.error(error)
    }
    process.exitCode = 1
    await closeConnections()
  })
