/**
 * Drizzle table definitions — the single place the database shape is declared.
 *
 * This file is a faithful translation of `docs/database-schema.md` (maker
 * authored, approved 2026-08-28). Tables appear in the doc's order so the two
 * can be reviewed side by side. Nothing here is a design decision; where the
 * doc is silent, this file stays silent too.
 *
 * Declarations only — no queries, no client, no connection string. `lib/db/`
 * is the only module that imports this file (docs/architecture.md D1).
 *
 * Deliberately NOT here, per the spec and the wave plan:
 * - `pg_trgm` and the `material_search_view` materialized view, including the
 *   full-text index on `material_synonyms.name` — a custom migration in W3-C
 *   (docs/database-schema.md, "Search infrastructure").
 *
 * RLS (added 2026-08-30, migration 0002 — pulled forward from Wave 5):
 * every public table enables RLS. Supabase grants anon/authenticated full DML
 * on the public schema by default and serves it over PostgREST with the
 * publishable key, so a table without RLS is world-writable the moment the
 * site is live — which it now is. Editorial tables carry NO policies:
 * deny-by-default closes the Data API while the app keeps reading them
 * through Drizzle (the `postgres` role bypasses RLS). The two user tables
 * carry owner-scoped policies for the Supabase client (Wave 5 verifies them
 * with two real accounts before bookmarks/notes ship). `auth.uid()` is
 * wrapped in a subselect on purpose — Postgres caches it as an InitPlan
 * instead of re-evaluating per row.
 *
 * Two mapping notes for `lib/db/`: `numeric` columns arrive from postgres.js
 * as strings and must be converted to the `number | null` shapes in
 * `lib/types.ts`; enum columns arrive as the exact literals below, which match
 * the string-literal unions in `lib/types.ts` one for one.
 */

import { sql } from 'drizzle-orm'
import { authUid, authenticatedRole } from 'drizzle-orm/supabase'
import {
  check,
  date,
  index,
  integer,
  numeric,
  pgEnum,
  pgPolicy,
  pgSchema,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  type AnyPgColumn,
  unique,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core'

/* -------------------------------------------------------------------------
 * Enums
 *
 * Values are the contract shared with `lib/types.ts` (MaterialType,
 * SourceType, SynonymType, RestrictionType, Tenacity, Projection) and with the
 * seed-input enums in `lib/validation/material-data.ts`. tsc cannot see across
 * the snake/camel boundary, so these three lists stay in lockstep by review.
 * ---------------------------------------------------------------------- */

export const materialTypeEnum = pgEnum('material_type', [
  'synthetic',
  'natural',
  'isolate',
])

/** In the order the page draws the steps; `material_origin_steps` sorts by it. */
export const originKindEnum = pgEnum('origin_kind', [
  'plant',
  'part',
  'product',
  'carrier',
])

export const synonymTypeEnum = pgEnum('synonym_type', [
  'trade_name',
  'iupac',
  'common_name',
  'abbreviation',
  'supplier_name',
])

export const sourceTypeEnum = pgEnum('source_type', [
  'ifra',
  'sds',
  'pubchem',
  'gsc',
  'perfumer_blog',
  'book',
  'interview',
  'other',
])

/**
 * IFRA standards come in three kinds. Without this column a NULL `max_pct`
 * ambiguously means both "unrestricted" and "prohibited" — a safety-data
 * ambiguity the schema must not permit.
 */
export const restrictionTypeEnum = pgEnum('restriction_type', [
  'restriction',
  'prohibition',
  'specification',
  'no_restriction',
])

export const tenacityEnum = pgEnum('tenacity', [
  'low',
  'medium',
  'high',
  'very_high',
])

export const projectionEnum = pgEnum('projection', ['low', 'medium', 'high'])

export const correctionStatusEnum = pgEnum('correction_status', [
  'new',
  'accepted',
  'rejected',
])

/**
 * `auth.users` belongs to Supabase Auth — "schema is theirs"
 * (docs/database-schema.md, "User tables"). This stub is not a project table
 * and is deliberately unexported: it exists only so the two user-owned tables
 * can declare a real FK with ON DELETE CASCADE, which is what makes account
 * deletion actually delete data (GDPR, AGENTS.md).
 *
 * drizzle-kit's `schemaFilter` defaults to `["public"]`, so neither the `auth`
 * schema nor this table is emitted into a generated migration — only the
 * referencing FK on the tables below. Never read or write through this stub;
 * `supabase.auth.getUser()` is the only source of the caller's identity.
 */
const authUsers = pgSchema('auth').table('users', {
  // No default: Supabase Auth mints these ids; this stub only mirrors them.
  id: uuid('id').primaryKey(),
})

/* -------------------------------------------------------------------------
 * Core tables
 *
 * FK deletion policy (deliberate): no ON DELETE action on any FK below.
 * Editorial content is soft-deleted (`deleted_at`), never hard-deleted, so a
 * blocked hard delete is a feature — it makes an accidental destructive
 * delete loud instead of silently cascading through cited data. The two
 * `auth.users` CASCADEs in the user tables are the only exception, because
 * account deletion must actually delete (GDPR).
 * ---------------------------------------------------------------------- */

/** The central table — one row per aromachemical or natural material. */
export const materials = pgTable(
  'materials',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    /** URL identifier ("iso-e-super"). URLs use slugs, never ids. */
    slug: text('slug').notNull().unique(),
    canonicalName: text('canonical_name').notNull(),
    /** Drives the browse filters; the starter list mixes all three. */
    materialType: materialTypeEnum('material_type').notNull(),
    /** Nullable: some naturals carry no CAS. Indexed below. */
    casNumber: text('cas_number'),
    iupacName: text('iupac_name'),
    /**
     * Canonical SMILES from PubChem; NULL for naturals and mixtures, which
     * have no single structure. Every cheminformatics feature (2D render,
     * similarity, substructure, computed properties) skips NULL-SMILES
     * materials rather than erroring.
     */
    smiles: text('smiles'),
    molecularFormula: text('molecular_formula'),
    /**
     * All `numeric` columns in this schema are deliberately unconstrained
     * (no precision/scale): a fixed scale would silently round regulatory
     * values — IFRA limits go to ppm-scale decimals — while unconstrained
     * numeric is exact and never clips. Range CHECKs bound the values where
     * the spec calls for it, and `lib/db/` converts the driver's string to
     * the `number` shapes in `lib/types.ts`.
     */
    molecularWeight: numeric('molecular_weight'),
    /**
     * The record the identity scalars above come from — one source per
     * material, cited once (docs/database-schema.md). Added nullable in
     * migration 0004, NOT NULL since 0005.
     */
    identitySourceId: uuid('identity_source_id')
      .notNull()
      .references(() => sources.id),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    /** Soft delete — editorial content keeps its history for audit/recovery. */
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    /**
     * The review gate (migration 0008). Readers see a material only when the
     * maker has reviewed it IN ITS CURRENT FORM:
     *
     *   deleted_at IS NULL AND reviewed_hash = content_hash
     *
     * Both hold a fingerprint of what the material's page RENDERS, its own
     * rows plus the shared ones it shows (lib/review/fingerprint.ts).
     * `content_hash` is the stored current value, refreshed by the seed for
     * every live material after every run. `reviewed_hash` is written ONLY
     * by `npm run db:review publish`, and only when the maker passes the
     * fingerprint they were shown. Any later change to what the page shows
     * makes the two differ and the page hides itself; the detail page also
     * recomputes the fingerprint on every request, so a writer that skips
     * the refresh cannot keep stale-reviewed facts live. NULL on either side
     * means unreviewed. The list predicate lives in one place,
     * `materialIsPublished` (lib/db/published.ts).
     */
    contentHash: text('content_hash'),
    reviewedHash: text('reviewed_hash'),
    reviewedAt: timestamp('reviewed_at', { withTimezone: true }),
  },
  (t) => [
    // Search rule 0 short-circuits on an exact CAS match, so this lookup sits
    // in front of every query that starts with a CAS-shaped string.
    index('materials_cas_number_idx').on(t.casNumber),
    // One live material per CAS number (DATA-DECISIONS D6: a grade with the
    // same CAS and molecule is a synonym, not a second material). Naturals
    // are exempt: an absolute and a CO2 extract of one plant share a CAS
    // and are different materials.
    uniqueIndex('materials_cas_number_live_uniq')
      .on(t.casNumber)
      .where(
        sql`${t.casNumber} IS NOT NULL AND ${t.deletedAt} IS NULL AND ${t.materialType} <> 'natural'`
      ),
    // A review is a hash AND a moment; one without the other is a bug.
    check(
      'materials_review_stamp_check',
      sql`(${t.reviewedHash} IS NULL) = (${t.reviewedAt} IS NULL)`
    ),
  ]
).enableRLS()

/** Many synonyms per material — the substrate for search rules 2 and 3. */
export const materialSynonyms = pgTable(
  'material_synonyms',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    materialId: uuid('material_id')
      .notNull()
      .references(() => materials.id),
    name: text('name').notNull(),
    synonymType: synonymTypeEnum('synonym_type').notNull(),
    /**
     * Per row, not per material: synonyms come from different documents.
     * Added nullable in migration 0004, NOT NULL since 0005.
     */
    sourceId: uuid('source_id')
      .notNull()
      .references(() => sources.id),
  },
  (t) => [
    // Every material detail page and every search hit fans out to this table
    // by material_id.
    index('material_synonyms_material_id_idx').on(t.materialId),
  ]
).enableRLS()

/** Olfactive families and sub-families. */
export const families = pgTable('families', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull().unique(),
  slug: text('slug').notNull().unique(),
  /** Self-referential: sub-families hang off a parent, top level is NULL. */
  parentFamilyId: uuid('parent_family_id').references(
    (): AnyPgColumn => families.id
  ),
}).enableRLS()

/**
 * Many-to-many join, in the order of the material's data file.
 *
 * `position` is the family's index in the file's `families` list (migration
 * 0017). The first is the lead family: the producer's own (data decision
 * D20), and the one a material page takes its color from. Read a material's
 * families by `position`, then by name.
 *
 * It has a default, and no UNIQUE (material_id, position) like the other
 * position columns, on purpose. The migration goes live before the code that
 * writes the column, and a seed run from an older checkout inserts no
 * position: its rows all get 0 and read alphabetically, as every row did
 * before, instead of the seed failing on a material with two families.
 */
export const materialFamilies = pgTable(
  'material_families',
  {
    materialId: uuid('material_id')
      .notNull()
      .references(() => materials.id),
    familyId: uuid('family_id')
      .notNull()
      .references(() => families.id),
    position: smallint('position').notNull().default(0),
  },
  (t) => [
    primaryKey({
      name: 'material_families_pk',
      columns: [t.materialId, t.familyId],
    }),
    check('material_families_position_check', sql`${t.position} >= 0`),
  ]
).enableRLS()

/**
 * IFRA's categories as the Standards print them since the 49th Amendment:
 * 1–12, with 5, 7, 10 and 11 split into lettered subcategories that carry
 * their own limits ("5A", "10B"). The code is the key, not a generated id,
 * so limits stay readable against the published Standards. Static reference
 * data seeded from usage-categories.json.
 */
export const usageCategories = pgTable(
  'usage_categories',
  {
    id: text('id').primaryKey(),
    name: text('name').notNull(),
    description: text('description'),
    /** Display order: text codes sort "10A" before "2". Set by the seed. */
    sortOrder: smallint('sort_order').notNull(),
  },
  (t) => [
    // A number from 1 to 12, optionally one subcategory letter. Anything
    // else is a typo the seed should not be able to smuggle in.
    check(
      'usage_categories_id_code_check',
      sql`${t.id} ~ '^([1-9]|1[0-2])[A-D]?$'`
    ),
  ]
).enableRLS()

/** Per-material, per-category IFRA limits. */
export const materialUsageLimits = pgTable(
  'material_usage_limits',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    materialId: uuid('material_id')
      .notNull()
      .references(() => materials.id),
    /** IFRA's code, e.g. "4" or "5A" (`usage_categories.id`). */
    categoryId: text('category_id')
      .notNull()
      .references(() => usageCategories.id),
    restrictionType: restrictionTypeEnum('restriction_type')
      .notNull()
      .default('restriction'),
    /**
     * NULL means "no numeric limit" and must be read together with
     * `restriction_type` — a prohibition is NULL max_pct plus
     * restriction_type = 'prohibition'.
     */
    maxPct: numeric('max_pct'),
    notes: text('notes'),
    /** Safety data is citation-mandatory: NOT NULL by rule, not by habit. */
    sourceId: uuid('source_id')
      .notNull()
      .references(() => sources.id),
    /** e.g. "51st" — standards change per amendment and old ones stay queryable. */
    ifraAmendmentVersion: text('ifra_amendment_version').notNull(),
    verifiedAt: timestamp('verified_at', { withTimezone: true }).notNull(),
  },
  (t) => [
    // Amendments are versioned, never overwritten: one row per material per
    // category per amendment.
    unique('material_usage_limits_material_category_amendment_uniq').on(
      t.materialId,
      t.categoryId,
      t.ifraAmendmentVersion
    ),
    check(
      'material_usage_limits_max_pct_range_check',
      sql`${t.maxPct} BETWEEN 0 AND 100`
    ),
    // IFRA's "No Restriction" has no number. Compared as text so the check
    // does not use the enum value in the migration that adds it.
    check(
      'material_usage_limits_no_restriction_check',
      sql`${t.restrictionType}::text <> 'no_restriction' OR ${t.maxPct} IS NULL`
    ),
  ]
).enableRLS()

/**
 * Structural classes a molecule can belong to — "ester", "macrocyclic ketone".
 * Reference data seeded from chemical-classes.json, like usage_categories and
 * hazard_codes.
 *
 * A STRUCTURAL axis, deliberately separate from `families`, which stays the
 * olfactive one: nothing about a lactone ring predicts how a material smells,
 * and conflating the two would imply it does.
 */
export const chemicalClasses = pgTable('chemical_classes', {
  slug: text('slug').primaryKey(),
  name: text('name').notNull(),
  /**
   * The SMARTS pattern membership is computed from. Validated by compiling it
   * before any write — and an empty pattern is rejected, because RDKit parses
   * it as valid and it would match every molecule in the corpus.
   */
  smarts: text('smarts').notNull(),
  description: text('description').notNull(),
  sortOrder: smallint('sort_order').notNull(),
}).enableRLS()

/**
 * Which materials belong to which class.
 *
 * Not a cited fact, so no `source_id`: membership is a deterministic
 * recomputation from `materials.smiles` and the class's SMARTS, stamped with
 * the RDKit version that produced it — the same rule as computed properties
 * and similarity (AGENTS.md). The seed derives these rows rather than reading
 * them from a data file, so nothing can claim a class its structure does not
 * support. A NULL-SMILES material has no rows here at all.
 */
export const materialChemicalClasses = pgTable(
  'material_chemical_classes',
  {
    materialId: uuid('material_id')
      .notNull()
      .references(() => materials.id),
    classSlug: text('class_slug')
      .notNull()
      .references(() => chemicalClasses.slug),
    /**
     * The atoms the class SMARTS matched, every match unioned, as RDKit atom
     * indices into `materials.smiles` (migration 0013). They are the indices
     * the stored drawing tags its paths with (`atom-N`), so the material page
     * can tint the part of the structure a class names. Computed by the same
     * RDKit pass as the row itself; the default only covers rows written
     * before 0013, which the next seed replaces.
     */
    matchedAtoms: smallint('matched_atoms')
      .array()
      .notNull()
      .default(sql`'{}'::smallint[]`),
    rdkitVersion: text('rdkit_version').notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.materialId, t.classSlug] }),
    index('material_chemical_classes_class_slug_idx').on(t.classSlug),
  ]
).enableRLS()

/**
 * A verified absence of an IFRA Standard, checked against one amendment's
 * complete index (migration 0004). Without it a material with no Standard was
 * indistinguishable from one nobody had researched: zero usage-limit rows
 * either way, and the safety panel said "none entered yet" to both. Never
 * overwritten — one row per material per amendment, like the limits.
 * Editorial table: RLS enabled, no policies; the app reads it through Drizzle.
 */
export const materialIfraAbsences = pgTable(
  'material_ifra_absences',
  {
    materialId: uuid('material_id')
      .notNull()
      .references(() => materials.id),
    ifraAmendmentVersion: text('ifra_amendment_version').notNull(),
    sourceId: uuid('source_id')
      .notNull()
      .references(() => sources.id),
    verifiedAt: timestamp('verified_at', { withTimezone: true }).notNull(),
    notes: text('notes'),
  },
  (t) => [
    primaryKey({ columns: [t.materialId, t.ifraAmendmentVersion] }),
    index('material_ifra_absences_material_id_idx').on(t.materialId),
  ]
).enableRLS()

/** GHS reference data, static, seeded once. The code itself is the identity. */
export const hazardCodes = pgTable('hazard_codes', {
  code: text('code').primaryKey(),
  description: text('description').notNull(),
  /** "Health hazard" / "Physical hazard" / "Environmental hazard". */
  category: text('category').notNull(),
}).enableRLS()

/** Join table. */
export const materialHazards = pgTable(
  'material_hazards',
  {
    materialId: uuid('material_id')
      .notNull()
      .references(() => materials.id),
    hazardCode: text('hazard_code')
      .notNull()
      .references(() => hazardCodes.code),
    /** Fact-bearing safety row — citation-mandatory. */
    sourceId: uuid('source_id')
      .notNull()
      .references(() => sources.id),
  },
  (t) => [
    primaryKey({
      name: 'material_hazards_pk',
      columns: [t.materialId, t.hazardCode],
    }),
  ]
).enableRLS()

/** Citations. Every superscript on the site resolves to a row here. */
export const sources = pgTable(
  'sources',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    /**
     * The seed input's maker-chosen stable identity for a source (see
     * `materialSourceSchema` in lib/validation/material-data.ts). Global, not
     * per-material: the same key in two material files names the same
     * document and resolves to this one row. The seed pipeline is the only
     * writer. Nullable because rows seeded before the column existed
     * (2026-09-02) carry none until the seed backfills them by url.
     */
    key: text('key'),
    type: sourceTypeEnum('type').notNull(),
    /** Nullable — books and interviews have no URL. */
    url: text('url'),
    title: text('title').notNull(),
    author: text('author'),
    publishedAt: date('published_at'),
    /**
     * Deliberately NO default: this is data — when the maker actually
     * accessed the source — supplied by input, not a row timestamp.
     */
    accessedAt: timestamp('accessed_at', { withTimezone: true }).notNull(),
    notes: text('notes'),
  },
  (t) => [
    // Plain, not partial: Postgres treats NULLs as distinct, so the legacy
    // null-key rows never collide with each other.
    uniqueIndex('sources_key_uniq').on(t.key),
    // Partial, not plain: url is nullable, and a plain UNIQUE would still let
    // the seed pipeline accumulate a duplicate source row on every run for the
    // sources that do have URLs.
    uniqueIndex('sources_url_uniq')
      .on(t.url)
      .where(sql`${t.url} IS NOT NULL`),
  ]
).enableRLS()

/** Editorial olfactive descriptions, hand-written by the maker. */
export const materialDescriptions = pgTable(
  'material_descriptions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    materialId: uuid('material_id')
      .notNull()
      .references(() => materials.id),
    /** 3–6 sentences. */
    description: text('description').notNull(),
    tenacity: tenacityEnum('tenacity'),
    projection: projectionEnum('projection'),
    /** Tags, not entities — an array, so they need no lifecycle of their own. */
    keyFacets: text('key_facets').array().notNull().default([]),
    /**
     * Nullable by design: NULL means written purely from personal experience.
     * The citation-mandatory rule binds cited facts (limits, hazards, landmark
     * uses), not the maker's own bench notes.
     */
    sourceId: uuid('source_id').references(() => sources.id),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
  },
  (t) => [
    // One *active* description per material. Without the partial index the
    // search view silently emits duplicate rows per material and the detail
    // page has to arbitrarily pick one; a plain UNIQUE would instead block
    // soft-deleted history from coexisting with its replacement.
    uniqueIndex('material_descriptions_active_material_uniq')
      .on(t.materialId)
      .where(sql`${t.deletedAt} IS NULL`),
  ]
).enableRLS()

/**
 * What published sources say a material smells like, in their own words
 * (migration 0015, the maker's choice of 2026-12-13). One row per source
 * line: `quote` exactly as the source prints it, `descriptors` the terms
 * taken whole from it (validation refuses one it cannot find there),
 * `context` how the source smelled it when it says, and `attribution` who
 * wrote the words.
 *
 * Kept apart from `material_descriptions`, the maker's own words and the only
 * olfactive description, and from `odor_predictions`, model output. The page
 * shows these under their own heading, combined but never reworded.
 */
export const materialCitedOdors = pgTable(
  'material_cited_odors',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    materialId: uuid('material_id')
      .notNull()
      .references(() => materials.id),
    /** The data file's order. The page and the fingerprint both follow it. */
    position: smallint('position').notNull(),
    attribution: text('attribution').notNull(),
    quote: text('quote').notNull(),
    descriptors: text('descriptors').array().notNull(),
    context: text('context'),
    /** A quotation — citation-mandatory. */
    sourceId: uuid('source_id')
      .notNull()
      .references(() => sources.id),
  },
  (t) => [
    // Leads with material_id, so it also serves the per-page read, and it
    // makes the order deterministic, which the review fingerprint needs.
    unique('material_cited_odors_material_position_uniq').on(
      t.materialId,
      t.position
    ),
    // The same words from the same source twice would show twice.
    unique('material_cited_odors_material_source_quote_uniq').on(
      t.materialId,
      t.sourceId,
      t.quote
    ),
    check(
      'material_cited_odors_descriptors_check',
      sql`cardinality(${t.descriptors}) > 0`
    ),
    check('material_cited_odors_position_check', sql`${t.position} >= 0`),
  ]
).enableRLS()

/**
 * What a published source says an odor word means, in its own words
 * (migration 0018, the maker's decision of 2026-12-20,
 * docs/proposals/cited-glossary.md). One row per source and word: `term` is
 * the entry's heading as the source prints it, `quote` the definition exactly
 * as printed, `attribution` who wrote it, and `credit` the line the source's
 * terms of use require beside it, when they require one.
 *
 * `word` is a head word of `lib/odor-words.ts`: the word a band and
 * `/materials?word=` call it by. Which printed forms are one word is that
 * file's list and nothing in the database, so validation, not a constraint,
 * holds `term` to `word` (`lib/validation/odor-glossary.ts`).
 *
 * A definition has a review gate of its own, apart from any material's
 * (`lib/review/definition-fingerprint.ts`): it is public only while
 * `reviewed_hash` equals the fingerprint of the row and its source as they
 * are now. There is no stored copy of that fingerprint, because the one
 * public read recomputes it (`lib/db/odor-definitions.ts`). The seed never
 * writes `reviewed_hash`; only `npm run db:review publish-word` does.
 *
 * Never the maker's wording and never a description of a material. Editorial
 * table: RLS enabled, no policies.
 */
export const odorWordDefinitions = pgTable(
  'odor_word_definitions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    word: text('word').notNull(),
    /** The data file's order among one word's definitions. */
    position: smallint('position').notNull(),
    term: text('term').notNull(),
    quote: text('quote').notNull(),
    attribution: text('attribution').notNull(),
    credit: text('credit'),
    /** A quotation — citation-mandatory. */
    sourceId: uuid('source_id')
      .notNull()
      .references(() => sources.id),
    reviewedHash: text('reviewed_hash'),
    reviewedAt: timestamp('reviewed_at', { withTimezone: true }),
  },
  (t) => [
    // One definition of a word from one document. Leads with `word`, so it
    // also serves the per-word read, and it is the seed's upsert key: a
    // re-seed updates the row in place and keeps its review.
    unique('odor_word_definitions_word_source_uniq').on(t.word, t.sourceId),
    check(
      'odor_word_definitions_word_check',
      sql`${t.word} = lower(${t.word})`
    ),
    check('odor_word_definitions_position_check', sql`${t.position} >= 0`),
    check(
      'odor_word_definitions_review_check',
      sql`(${t.reviewedHash} IS NULL) = (${t.reviewedAt} IS NULL)`
    ),
  ]
).enableRLS()

/**
 * Where a material with no single structure comes from (migration 0016): the
 * plant, the part used, what it is made into and, when it is sold diluted,
 * what it is sold in. It stands where a molecule's drawing stands, on the
 * page and on a card. One row per kind, each with its own source, because the
 * plant and the dilution are often printed in different documents. Editorial
 * table: RLS enabled, no policies.
 */
export const materialOriginSteps = pgTable(
  'material_origin_steps',
  {
    materialId: uuid('material_id')
      .notNull()
      .references(() => materials.id),
    /** Postgres sorts an enum as declared, which is the order of the steps. */
    kind: originKindEnum('kind').notNull(),
    value: text('value').notNull(),
    sourceId: uuid('source_id')
      .notNull()
      .references(() => sources.id),
  },
  (t) => [
    primaryKey({
      name: 'material_origin_steps_pk',
      columns: [t.materialId, t.kind],
    }),
    check(
      'material_origin_steps_value_check',
      sql`char_length(${t.value}) BETWEEN 1 AND 40`
    ),
  ]
).enableRLS()

/**
 * The molecules IFRA restricts in a mixture, with the share its annex on
 * contributions from other sources assumes (migration 0016). Never the full
 * makeup, and the page says so. `reported_max_pct` is a higher figure another
 * source prints. `smiles` is null where the name covers several molecules
 * ("Cresol (unspecified)"); otherwise the seed draws it into `svg`. No
 * foreign key to the molecule's own page: that is matched by CAS number when
 * the page is read. Editorial table: RLS enabled, no policies.
 */
export const materialConstituents = pgTable(
  'material_constituents',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    materialId: uuid('material_id')
      .notNull()
      .references(() => materials.id),
    /** The data file's order. The page and the fingerprint both follow it. */
    position: smallint('position').notNull(),
    name: text('name').notNull(),
    casNumber: text('cas_number').notNull(),
    sharePct: numeric('share_pct').notNull(),
    sourceId: uuid('source_id')
      .notNull()
      .references(() => sources.id),
    reportedMaxPct: numeric('reported_max_pct'),
    reportedMaxSourceId: uuid('reported_max_source_id').references(
      () => sources.id
    ),
    smiles: text('smiles'),
    structureSourceId: uuid('structure_source_id').references(() => sources.id),
    /** Drawn by the seed from `smiles`, like `material_structure_drawings`. */
    svg: text('svg'),
    rdkitVersion: text('rdkit_version'),
  },
  (t) => [
    unique('material_constituents_material_position_uniq').on(
      t.materialId,
      t.position
    ),
    unique('material_constituents_material_cas_uniq').on(
      t.materialId,
      t.casNumber
    ),
    check('material_constituents_position_check', sql`${t.position} >= 0`),
    check(
      'material_constituents_share_check',
      sql`${t.sharePct} > 0 AND ${t.sharePct} <= 100`
    ),
    check(
      'material_constituents_reported_check',
      sql`(${t.reportedMaxPct} IS NULL) = (${t.reportedMaxSourceId} IS NULL) AND (${t.reportedMaxPct} IS NULL OR (${t.reportedMaxPct} > ${t.sharePct} AND ${t.reportedMaxPct} <= 100))`
    ),
    check(
      'material_constituents_structure_check',
      sql`(${t.smiles} IS NULL) = (${t.structureSourceId} IS NULL) AND (${t.smiles} IS NULL) = (${t.svg} IS NULL) AND (${t.svg} IS NULL) = (${t.rdkitVersion} IS NULL)`
    ),
    check(
      'material_constituents_svg_check',
      sql`${t.svg} LIKE '<svg %' AND ${t.svg} LIKE '%</svg>'`
    ),
  ]
).enableRLS()

/** Practical usage guidance — backs the "Usage" tab beyond IFRA limits. */
export const materialUsageGuidance = pgTable(
  'material_usage_guidance',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    /** One guidance row per material. */
    materialId: uuid('material_id')
      .notNull()
      .unique()
      .references(() => materials.id),
    /**
     * Typical use range as the cited source states it; what it is a share of
     * is not recorded here.
     */
    typicalPctMin: numeric('typical_pct_min'),
    typicalPctMax: numeric('typical_pct_max'),
    thresholdNote: text('threshold_note'),
    dilutionNote: text('dilution_note'),
    /** Nullable: NULL when it comes from the maker's own bench practice. */
    sourceId: uuid('source_id').references(() => sources.id),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    check(
      'material_usage_guidance_typical_pct_min_range_check',
      sql`${t.typicalPctMin} BETWEEN 0 AND 100`
    ),
    check(
      'material_usage_guidance_typical_pct_max_range_check',
      sql`${t.typicalPctMax} BETWEEN 0 AND 100`
    ),
    // An inverted range would render as "use at 5–0.5%" — nonsense the UI has
    // no way to detect. NULL on either side passes: a one-sided range is legal.
    check(
      'material_usage_guidance_typical_pct_order_check',
      sql`${t.typicalPctMax} >= ${t.typicalPctMin}`
    ),
  ]
).enableRLS()

/** "Material X in Perfume Y" cited references. */
export const landmarkUses = pgTable(
  'landmark_uses',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    materialId: uuid('material_id')
      .notNull()
      .references(() => materials.id),
    perfumeName: text('perfume_name').notNull(),
    house: text('house'),
    year: smallint('year'),
    notes: text('notes'),
    /** A claim about a real perfume — citation-mandatory. */
    sourceId: uuid('source_id')
      .notNull()
      .references(() => sources.id),
  },
  (t) => [
    // Read by material on every page load and every fingerprint, like the
    // other child tables.
    index('landmark_uses_material_id_idx').on(t.materialId),
  ]
).enableRLS()

/* -------------------------------------------------------------------------
 * Cheminformatics tables (added August 2026)
 *
 * Provenance for these rows is the tool version, not a `source_id`: the values
 * are deterministic recomputations, not cited facts, so `rdkit_version` (or
 * `model_version`) records exactly what produced them.
 * ---------------------------------------------------------------------- */

/** One row per material with SMILES; the material id is the whole key. */
export const materialComputedProperties = pgTable(
  'material_computed_properties',
  {
    materialId: uuid('material_id')
      .primaryKey()
      .references(() => materials.id),
    /** Crippen logP. */
    logp: numeric('logp'),
    /** Topological polar surface area. */
    tpsa: numeric('tpsa'),
    heavyAtomCount: integer('heavy_atom_count'),
    rdkitVersion: text('rdkit_version').notNull(),
    /** Insert time equals pipeline write time in our flow, so default it. */
    computedAt: timestamp('computed_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  }
).enableRLS()

/**
 * The 2D structure diagram, drawn once by the seed (`scripts/draw.ts`) from
 * `materials.smiles` and inlined by the material page (migration 0009). It
 * replaced drawing it in every reader's browser with the 6.6 MB RDKit WASM.
 * Derived, never authored: no data file supplies it. One row per material with
 * SMILES; a mixture has none. `svg` is already narrowed to the allowlist in
 * `lib/structure/svg.ts`; the CHECKs only guard the shape. Editorial table:
 * RLS enabled, no policies; the app reads it through Drizzle.
 */
export const materialStructureDrawings = pgTable(
  'material_structure_drawings',
  {
    materialId: uuid('material_id')
      .primaryKey()
      .references(() => materials.id),
    svg: text('svg').notNull(),
    rdkitVersion: text('rdkit_version').notNull(),
    drawnAt: timestamp('drawn_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    check(
      'material_structure_drawings_svg_check',
      sql`${t.svg} LIKE '<svg %' AND ${t.svg} LIKE '%</svg>'`
    ),
  ]
).enableRLS()

/**
 * One computed low-energy 3D conformer per material, for the "View in 3D"
 * model (migration 0014). Computed by the seed (`scripts/conformer.ts`) with
 * OpenChemLib from `materials.smiles`: never authored, never cited. `smiles`
 * and `method` record the inputs, so a later seed can keep this row instead
 * of recomputing it while they and `openchemlib_version` are unchanged. A
 * mixture, a macrocycle and a very flexible molecule have no row. Editorial
 * table: RLS enabled, no policies; the app reads it through Drizzle.
 */
export const materialConformers = pgTable(
  'material_conformers',
  {
    materialId: uuid('material_id')
      .primaryKey()
      .references(() => materials.id),
    /** V2000 molfile with explicit hydrogens, coordinates in ångströms. */
    molfile: text('molfile').notNull(),
    smiles: text('smiles').notNull(),
    openchemlibVersion: text('openchemlib_version').notNull(),
    method: text('method').notNull(),
    computedAt: timestamp('computed_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    check(
      'material_conformers_molfile_check',
      sql`${t.molfile} LIKE '%V2000%' AND ${t.molfile} LIKE '%M  END%'`
    ),
  ]
).enableRLS()

/** Precomputed top-N (N≈10) Tanimoto neighbors, refreshed by the seed pipeline. */
export const materialSimilarity = pgTable(
  'material_similarity',
  {
    materialId: uuid('material_id')
      .notNull()
      .references(() => materials.id),
    similarMaterialId: uuid('similar_material_id')
      .notNull()
      .references(() => materials.id),
    /** Morgan/ECFP4 fingerprints. */
    tanimoto: numeric('tanimoto').notNull(),
    rdkitVersion: text('rdkit_version').notNull(),
  },
  (t) => [
    primaryKey({
      name: 'material_similarity_pk',
      columns: [t.materialId, t.similarMaterialId],
    }),
    // A material is trivially its own nearest neighbor; letting that row exist
    // would burn a slot in every top-N list.
    check(
      'material_similarity_not_self_check',
      sql`${t.materialId} <> ${t.similarMaterialId}`
    ),
    check(
      'material_similarity_tanimoto_range_check',
      sql`${t.tanimoto} BETWEEN 0 AND 1`
    ),
  ]
).enableRLS()

/**
 * Output of the structure–odor experiment. Experimental, clearly labeled in
 * the UI, regenerable wholesale — and structurally separate from
 * `material_descriptions` so model output can never be mistaken for the
 * human-written editorial layer.
 */
export const odorPredictions = pgTable(
  'odor_predictions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    materialId: uuid('material_id')
      .notNull()
      .references(() => materials.id),
    /** The model's label space, e.g. "woody", "musky". */
    descriptor: text('descriptor').notNull(),
    probability: numeric('probability').notNull(),
    /** e.g. "sor-v0.1" — always displayed alongside the prediction. */
    modelVersion: text('model_version').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    // Re-running a model version must overwrite its own rows, not stack a
    // second copy of every descriptor beside the first.
    unique('odor_predictions_material_descriptor_model_uniq').on(
      t.materialId,
      t.descriptor,
      t.modelVersion
    ),
    check(
      'odor_predictions_probability_range_check',
      sql`${t.probability} BETWEEN 0 AND 1`
    ),
  ]
).enableRLS()

/* -------------------------------------------------------------------------
 * User tables
 *
 * User-owned rows: hard delete only, never `deleted_at` (GDPR). Read and
 * written through the Supabase client so RLS applies — Drizzle connects as
 * `postgres` and would silently bypass it (AGENTS.md).
 * ---------------------------------------------------------------------- */

/** Bookmarks. RLS-protected. */
export const userSavedMaterials = pgTable(
  'user_saved_materials',
  {
    /** CASCADE is what makes Supabase account deletion actually delete data. */
    userId: uuid('user_id')
      .notNull()
      .references(() => authUsers.id, { onDelete: 'cascade' }),
    materialId: uuid('material_id')
      .notNull()
      .references(() => materials.id),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    primaryKey({
      name: 'user_saved_materials_pk',
      columns: [t.userId, t.materialId],
    }),
    // Owner-scoped. No UPDATE policy: a bookmark is its composite key plus a
    // timestamp — there is nothing to update, so updates stay denied.
    pgPolicy('user_saved_materials_select_own', {
      for: 'select',
      to: authenticatedRole,
      using: sql`${authUid} = ${t.userId}`,
    }),
    pgPolicy('user_saved_materials_insert_own', {
      for: 'insert',
      to: authenticatedRole,
      withCheck: sql`${authUid} = ${t.userId}`,
    }),
    pgPolicy('user_saved_materials_delete_own', {
      for: 'delete',
      to: authenticatedRole,
      using: sql`${authUid} = ${t.userId}`,
    }),
  ]
)

/** Free-text private notes per material. RLS-protected. */
export const userNotes = pgTable(
  'user_notes',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => authUsers.id, { onDelete: 'cascade' }),
    materialId: uuid('material_id')
      .notNull()
      .references(() => materials.id),
    body: text('body').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    // One note per user per material — the editor upserts against this.
    unique('user_notes_user_material_uniq').on(t.userId, t.materialId),
    // The Zod cap (NOTE_MAX_LENGTH, lib/validation/notes.ts) only binds the
    // server action. A signed-in reader can also write this table straight
    // through the Data API with their own token, so the database holds the
    // same ceiling. char_length counts code points, never more than the
    // UTF-16 units Zod counts, so nothing the form accepts is refused here.
    check('user_notes_body_length_check', sql`char_length(${t.body}) <= 4000`),
    pgPolicy('user_notes_select_own', {
      for: 'select',
      to: authenticatedRole,
      using: sql`${authUid} = ${t.userId}`,
    }),
    pgPolicy('user_notes_insert_own', {
      for: 'insert',
      to: authenticatedRole,
      withCheck: sql`${authUid} = ${t.userId}`,
    }),
    // UPDATE needs both barrels: `using` gates which rows are visible to the
    // update, `withCheck` stops re-pointing a row at another user.
    pgPolicy('user_notes_update_own', {
      for: 'update',
      to: authenticatedRole,
      using: sql`${authUid} = ${t.userId}`,
      withCheck: sql`${authUid} = ${t.userId}`,
    }),
    pgPolicy('user_notes_delete_own', {
      for: 'delete',
      to: authenticatedRole,
      using: sql`${authUid} = ${t.userId}`,
    }),
  ]
)

/* -------------------------------------------------------------------------
 * Operational tables
 * ---------------------------------------------------------------------- */

/** The "submit a correction" form. Public insert (rate-limited), maker-only read. */
export const correctionSubmissions = pgTable('correction_submissions', {
  id: uuid('id').primaryKey().defaultRandom(),
  /** Nullable: NULL for general/site-wide corrections. */
  materialId: uuid('material_id').references(() => materials.id),
  /** Optional contact for follow-up. */
  email: text('email'),
  body: text('body').notNull(),
  status: correctionStatusEnum('status').notNull().default('new'),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
}).enableRLS()

/**
 * Drives the admin dashboard's "search count" and "top searches".
 * Privacy-deliberate: no user_id, no IP, no session key — just the query.
 * Retention: rows are kept INDEFINITELY today. A ~90-day purge is intended
 * but not built — checked 2026-09-05 against the live database: no pg_cron
 * extension, no cron schema, no job, and the oldest row still present. This
 * comment previously asserted the purge as fact, which the privacy policy
 * would have repeated to readers as a promise. Until the job exists, say so
 * (docs/maker-todo.md).
 */
export const searchQueries = pgTable('search_queries', {
  id: uuid('id').primaryKey().defaultRandom(),
  /** Normalized (lowercased, trimmed) — see lib/search/normalize.ts. */
  query: text('query').notNull(),
  /** 0 = a miss, the most useful signal for synonym-table gaps. */
  resultCount: integer('result_count').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
}).enableRLS()
