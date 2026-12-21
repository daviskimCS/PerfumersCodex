import { z } from 'zod'

import { headWord } from '@/lib/cited-odors'

/**
 * Seed-pipeline input format — the contract between `perfumers-codex-data`
 * (which produces these JSON files) and `scripts/seed.ts` (which consumes
 * them). Wave-4 W4-A defines the format here; the data repo conforms.
 *
 * Field names are snake_case mirrors of the docs/database-schema.md column
 * names, on purpose: the data repo is Python, and the seed script's mapping
 * onto Drizzle stays trivial. App code never sees these shapes — it uses the
 * camelCase contracts in lib/types.ts.
 *
 * The input set is one JSON file per material plus four reference files:
 *
 *   families.json          [{ slug, name, parent_slug }]
 *   usage-categories.json  [{ id (IFRA code: "4", "5A"), name, description }]
 *   hazard-codes.json      [{ code, description, category }]
 *   chemical-classes.json  [{ slug, name, smarts, description, sort_order }]
 *   glossary/odor-words.json   optional: { sources[], definitions[] }, what
 *                          published sources say an odor word means
 *   <material>.json        { slug, canonical_name, material_type,
 *                            cas_number, iupac_name, smiles,
 *                            molecular_formula, molecular_weight,
 *                            identity_source_key,
 *                            synonyms[], families[], sources[],
 *                            usage_limits[], ifra_absences[], hazards[],
 *                            description, cited_odors[], usage_guidance,
 *                            landmark_uses[],
 *                            computed_properties, similarity[],
 *                            odor_predictions[] }
 *
 * Identity is cited like every other fact (2026-09-05, docs/database-schema.md
 * `materials.identity_source_id`, `material_synonyms.source_id`): every file
 * names `identity_source_key`, the one record its identity scalars come from
 * (a natural cites whatever established its identity), and every synonym
 * carries its own `source_key`. `ifra_absences[]` records a verified absence
 * of an IFRA Standard, one row per amendment whose index was searched — so a
 * material with no Standard is distinguishable from one nobody has researched
 * (no limits and no absence). A file may not carry both a usage limit and an
 * absence for the same amendment.
 *
 * Two deliberate departures from a 1:1 column mirror (both wave-4 decisions):
 *
 * - Fact rows carry `source_key`, not `source_id`: a per-file reference into
 *   the material's own `sources` array, each source carrying a maker-chosen
 *   stable `key`. `sources.url` is nullable, so url-less sources (books,
 *   interviews) have no natural identity for idempotent seeding without it.
 *   Keys are unique within a file and *global* across the set (`sources.key`
 *   is UNIQUE): the same key in two files names the same document and seeds
 *   as one row, so the two declarations must agree on `url` and `title` —
 *   a key naming two different documents is a data error, not a merge. The
 *   converse holds too (`sources.url` is UNIQUE): one url under two keys is
 *   rejected, because the second key would collide with the first's row.
 * - Cross-row references use slugs (`families`, `similar_slug`,
 *   `parent_slug`), never UUIDs — the input set predates any database ids.
 *
 * `validateMaterialData` is the whole-set entry point: it validates every
 * file structurally, then runs the cross-file referential checks, and only
 * returns a bundle when the entire set is clean — the seed script must not
 * open a database connection before that (wave-4: validate everything first).
 */

/**
 * The four reference filenames, fixed by this format.
 *
 * They live here rather than in `scripts/seed.ts` because the input format is
 * this module's contract: the seed script discovers material files by
 * elimination (every other `.json` in the directory), so a name that drifted
 * out of sync would not fail — it would quietly seed `families.json` as if it
 * were a material.
 */
export const FAMILIES_FILE = 'families.json'
export const USAGE_CATEGORIES_FILE = 'usage-categories.json'
export const HAZARD_CODES_FILE = 'hazard-codes.json'
export const CHEMICAL_CLASSES_FILE = 'chemical-classes.json'

export const REFERENCE_FILES: readonly string[] = [
  FAMILIES_FILE,
  USAGE_CATEGORIES_FILE,
  HAZARD_CODES_FILE,
  CHEMICAL_CLASSES_FILE,
]

/**
 * The cited glossary's file, relative to the data directory. In a folder of
 * its own on purpose: the seed takes every other `.json` at the top level for
 * a material, so a seed from before this file existed walks past it instead
 * of refusing the whole set. Optional: a set without it leaves the stored
 * definitions alone.
 */
export const GLOSSARY_FILE = 'glossary/odor-words.json'

/**
 * A definition is one to three sentences, not an article. IFRA's longest
 * entry is 334 characters (Fragrance Ingredient Glossary, April 2020).
 */
export const DEFINITION_QUOTE_MAX = 400

/** One voice, or two to compare: never a wall of quotations over a list. */
export const DEFINITIONS_PER_WORD = 2

/**
 * Slug form shared by material slugs, family slugs, and source keys — the
 * same shape AGENTS.md mandates for URLs (`/materials/iso-e-super`).
 */
const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

const slugSchema = z
  .string()
  .regex(SLUG_PATTERN, 'must be a lowercase hyphenated slug (a-z, 0-9)')

/** Nonempty after trimming; the parsed output is the trimmed string. */
const textSchema = z.string().trim().min(1, 'must be a nonempty string')

/** Nullable free text (notes, authors) — absent and null both mean "none". */
const optionalTextSchema = textSchema.nullable().default(null)

/**
 * CAS registry form: 2–7 digits, 2 digits, 1 check digit. Twin of
 * CAS_PATTERN in lib/search/normalize.ts, duplicated rather than imported so
 * this module stays standalone for the pipeline and lib/search stays pure
 * for the gold set. Same semantics as the twin: form only, no check-digit
 * arithmetic — a supplier-sheet oddity must remain enterable.
 */
const CAS_PATTERN = /^\d{2,7}-\d{2}-\d$/

const casNumberSchema = z
  .string()
  .regex(CAS_PATTERN, 'must have CAS form: 2-7 digits, 2 digits, 1 digit')

/**
 * GHS hazard statement form: H317, H360FD, EUH208. Form check only,
 * mirroring the CAS stance — hazard-codes.json is the authority on which
 * codes actually exist (checked in validateMaterialData).
 */
const GHS_CODE_PATTERN = /^(?:EU)?H\d{3}[A-Za-z]{0,2}$/

const ghsCodeSchema = z
  .string()
  .regex(GHS_CODE_PATTERN, 'must be a GHS hazard code (e.g. "H317")')

/** timestamptz columns: ISO 8601 with an explicit zone (Z or offset). */
const timestampSchema = z.iso.datetime({
  offset: true,
  error: 'must be an ISO 8601 timestamp with a timezone',
})

/** date columns: calendar date only. */
const dateSchema = z.iso.date({
  error: 'must be an ISO 8601 date (YYYY-MM-DD)',
})

/** CHECK 0 ≤ x ≤ 100 on every percentage column (docs/database-schema.md). */
const pctSchema = z.number().min(0).max(100)

/** CHECK 0–1 on `tanimoto` and `probability` (docs/database-schema.md). */
const unitIntervalSchema = z.number().min(0).max(1)

/*
 * Enum literal values match both the enum columns in docs/database-schema.md
 * and the string-literal unions in lib/types.ts (MaterialType, SourceType,
 * SynonymType, RestrictionType, Tenacity, Projection). tsc cannot see across
 * the snake/camel boundary, so keeping these in lockstep is a review
 * obligation, not a compiler-enforced one.
 */
export const materialTypeSchema = z.enum(['synthetic', 'natural', 'isolate'])
export const sourceTypeSchema = z.enum([
  'ifra',
  'sds',
  'pubchem',
  'gsc',
  'perfumer_blog',
  'book',
  'interview',
  'other',
])
export const synonymTypeSchema = z.enum([
  'trade_name',
  'iupac',
  'common_name',
  'abbreviation',
  'supplier_name',
])
export const restrictionTypeSchema = z.enum([
  'restriction',
  'prohibition',
  'specification',
  'no_restriction',
])
export const tenacitySchema = z.enum(['low', 'medium', 'high', 'very_high'])
export const projectionSchema = z.enum(['low', 'medium', 'high'])

/** families.json — the `families` table; the parent reference is a slug. */
export const familyRecordSchema = z.strictObject({
  slug: slugSchema,
  name: textSchema,
  parent_slug: slugSchema.nullable().default(null),
})

export const familiesFileSchema = z.array(familyRecordSchema)

/**
 * IFRA's categories as the Standards print them since the 49th Amendment, in
 * display order: 1–12, with 5, 7, 10 and 11 split into the subcategories
 * that carry their own limits. usage-categories.json must list exactly
 * these; a limit row names one of them. The seed stores each code's index
 * here as `usage_categories.sort_order`.
 */
export const IFRA_CATEGORY_CODES = [
  '1',
  '2',
  '3',
  '4',
  '5A',
  '5B',
  '5C',
  '5D',
  '6',
  '7A',
  '7B',
  '8',
  '9',
  '10A',
  '10B',
  '11A',
  '11B',
  '12',
] as const

const ifraCategoryCodeSchema = z.enum(IFRA_CATEGORY_CODES, {
  error: `not an IFRA category code; use one of ${IFRA_CATEGORY_CODES.join(', ')}`,
})

/**
 * usage-categories.json — the `usage_categories` table. IFRA's code is the
 * primary key. validateMaterialData additionally requires the file to cover
 * every code: `material_usage_limits` FKs into this table, so a partial
 * reference file turns valid limits into insert-time FK failures.
 */
export const usageCategoryRecordSchema = z.strictObject({
  id: ifraCategoryCodeSchema,
  name: textSchema,
  description: optionalTextSchema,
})

export const usageCategoriesFileSchema = z.array(usageCategoryRecordSchema)

/** hazard-codes.json — the `hazard_codes` table (GHS reference data). */
export const hazardCodeRecordSchema = z.strictObject({
  code: ghsCodeSchema,
  description: textSchema,
  // The three GHS hazard classes, verbatim from docs/database-schema.md.
  category: z.enum([
    'Health hazard',
    'Physical hazard',
    'Environmental hazard',
  ]),
})

export const hazardCodesFileSchema = z.array(hazardCodeRecordSchema)

/**
 * chemical-classes.json — the `chemical_classes` table (migration 0006).
 *
 * `smarts` is the pattern `scripts/classify.ts` computes membership from, so
 * the trimmed-nonempty rule is load-bearing rather than tidiness: RDKit
 * compiles `""` into a perfectly valid query molecule with no atoms, which
 * never errors and never matches — an empty pattern would quietly define a
 * class no material can ever join. Whether RDKit can compile the pattern at
 * all is checked in validateMaterialData, which needs RDKit and so takes the
 * compiler from its caller (see MaterialDataOptions).
 */
export const chemicalClassRecordSchema = z.strictObject({
  slug: slugSchema,
  name: textSchema,
  smarts: z
    .string()
    .trim()
    .min(1, 'SMARTS pattern cannot be empty — an empty query matches nothing'),
  description: textSchema,
  // smallint, and the list is curated rather than alphabetical.
  sort_order: z.number().int().min(0).max(32767),
})

export const chemicalClassesFileSchema = z.array(chemicalClassRecordSchema)

/**
 * A `material_synonyms` row. `source_key` is per row, not per material:
 * synonyms come from different documents (a PubChem list, a supplier sheet,
 * the IFRA Standard's commercial names).
 */
export const materialSynonymSchema = z.strictObject({
  name: textSchema,
  synonym_type: synonymTypeSchema,
  source_key: slugSchema,
})

/**
 * A citation, declared inline in the material file that cites it. `key` is
 * the maker-chosen stable identity fact rows point at via `source_key` — see
 * the header on why `sources.url` cannot serve as that identity.
 */
export const materialSourceSchema = z.strictObject({
  key: slugSchema,
  type: sourceTypeSchema,
  title: textSchema,
  // http(s) only. The sources panel renders this as a link, and a
  // `javascript:` or `data:` URL in a data file would otherwise reach an href.
  url: z
    .url({ protocol: /^https?$/, error: 'must be an absolute http(s) URL' })
    .nullable()
    .default(null),
  author: optionalTextSchema,
  published_at: dateSchema.nullable().default(null),
  accessed_at: timestampSchema,
  notes: optionalTextSchema,
})

/**
 * A `material_usage_limits` row. `max_pct` is required-but-nullable rather
 * than defaulted: this is safety data, and "no numeric limit" must be an
 * authored decision, never an omission. UNIQUE (category_id,
 * ifra_amendment_version) is checked set-wide in validateMaterialData.
 */
export const usageLimitRecordSchema = z
  .strictObject({
    category_id: ifraCategoryCodeSchema,
    restriction_type: restrictionTypeSchema,
    max_pct: pctSchema.nullable(),
    notes: optionalTextSchema,
    ifra_amendment_version: textSchema,
    verified_at: timestampSchema,
    source_key: slugSchema,
  })
  .refine(
    (limit) =>
      limit.restriction_type !== 'prohibition' || limit.max_pct === null,
    {
      error:
        'prohibitions carry max_pct: null — a numeric limit contradicts restriction_type (docs/database-schema.md)',
      path: ['max_pct'],
    }
  )
  .refine(
    (limit) =>
      limit.restriction_type !== 'no_restriction' || limit.max_pct === null,
    {
      error:
        'no_restriction carries max_pct: null — IFRA prints "No Restriction" without a figure',
      path: ['max_pct'],
    }
  )

/**
 * A `material_ifra_absences` row: a verified absence of an IFRA Standard,
 * checked against one amendment's complete index (`source_key` is that index
 * document). PRIMARY KEY (material_id, ifra_amendment_version) and the
 * limit-versus-absence contradiction are checked in validateMaterialData.
 */
export const ifraAbsenceRecordSchema = z.strictObject({
  ifra_amendment_version: textSchema,
  verified_at: timestampSchema,
  notes: optionalTextSchema,
  source_key: slugSchema,
})

export const materialHazardRecordSchema = z.strictObject({
  hazard_code: ghsCodeSchema,
  source_key: slugSchema,
})

/**
 * A `material_descriptions` row. At most one per material, encoded
 * structurally as a single nullable object — the schema's partial unique
 * index allows one *active* description. `source_key: null` means written
 * purely from the maker's own experience (docs/database-schema.md).
 */
export const descriptionRecordSchema = z.strictObject({
  description: textSchema,
  tenacity: tenacitySchema.nullable().default(null),
  projection: projectionSchema.nullable().default(null),
  key_facets: z.array(textSchema).default([]),
  source_key: slugSchema.nullable().default(null),
})

/** How `quote` and its descriptors are compared: case, width and spacing aside. */
function foldForMatch(text: string): string {
  return text.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim()
}

/**
 * Where `term` is printed in `text` as a whole word or phrase, at or after
 * `from` (an index into the folded text), as the index just past it; -1 when
 * it is not. Whole means no letter or digit touches either end, so "musk" is
 * not found in "musky" and "animal" is not found in "animalic": a descriptor
 * is the source's word, never a cut-down form of it.
 *
 * Exported for tests only.
 */
export function findTerm(text: string, term: string, from = 0): number {
  const needle = foldForMatch(term)
  if (needle === '') return -1
  const escaped = needle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const pattern = new RegExp(
    `(?<![\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}])`,
    'gu'
  )
  pattern.lastIndex = from
  const hit = pattern.exec(foldForMatch(text))
  return hit === null ? -1 : hit.index + hit[0].length
}

/**
 * A `material_cited_odors` row: what one published source says the material
 * smells like, in its own words (AGENTS.md; D21 in the data repo). Never the
 * maker's description and never model output.
 *
 * "Never reworded" holds by construction: every descriptor must be printed
 * in `quote`, whole, in the quote's order, so a term cannot be paraphrased,
 * shortened or invented on the way to the page. Whether `quote` itself is
 * on the cited page is the data repo's check (`tools/check-citations.py`),
 * since it needs the page. The lengths keep a line to a list of terms,
 * not a paragraph of marketing copy.
 */
export const citedOdorRecordSchema = z
  .strictObject({
    attribution: textSchema.max(80, 'must be at most 80 characters'),
    quote: textSchema.max(200, 'must be at most 200 characters'),
    descriptors: z
      .array(textSchema.max(60, 'must be at most 60 characters'))
      .min(1, 'must name at least one term from the quote'),
    context: textSchema
      .max(120, 'must be at most 120 characters')
      .nullable()
      .default(null),
    source_key: slugSchema,
  })
  .superRefine((line, ctx) => {
    const seen = new Set<string>()
    let from = 0
    line.descriptors.forEach((descriptor, index) => {
      const folded = foldForMatch(descriptor)
      if (seen.has(folded)) {
        ctx.addIssue({
          code: 'custom',
          message: `"${descriptor}" is listed twice in this line`,
          path: ['descriptors', index],
        })
        return
      }
      seen.add(folded)
      const end = findTerm(line.quote, descriptor, from)
      if (end !== -1) {
        from = end
      } else if (findTerm(line.quote, descriptor) !== -1) {
        ctx.addIssue({
          code: 'custom',
          message: `"${descriptor}" is out of order: list the terms in the order the quote prints them`,
          path: ['descriptors', index],
        })
      } else {
        ctx.addIssue({
          code: 'custom',
          message: `"${descriptor}" is not printed in the quote as a whole term: copy each descriptor from the quote exactly`,
          path: ['descriptors', index],
        })
      }
    })
  })

/**
 * An `odor_word_definitions` row: what one published source says an odor
 * word means, in its own words (migration 0018; the data repo's
 * `method/glossary.md`). Never this site's wording, and never a description
 * of a material.
 *
 * `word` is the head word a band and `/materials?word=` call it by, and
 * `term` is the heading the source prints over the entry. The entry serves
 * the word only when the maker's list (`lib/odor-words.ts`) makes `term` a
 * form of it, so nobody on the way to the page decides that a definition of
 * one word will do for another: "Animal-like" reaches "animal" because that
 * line of the list says so, and for no other reason.
 *
 * `quote` is the whole entry, or its opening whole sentences. An ellipsis
 * means something was cut out of the middle, which would be this site
 * editing the source. Whether the quote is on the cited page is the data
 * repo's check, since it needs the page.
 */
export const odorDefinitionRecordSchema = z
  .strictObject({
    word: textSchema.max(60, 'must be at most 60 characters'),
    term: textSchema.max(60, 'must be at most 60 characters'),
    quote: textSchema
      .max(
        DEFINITION_QUOTE_MAX,
        `must be at most ${DEFINITION_QUOTE_MAX} characters`
      )
      .refine((quote) => !/…|\.\.\./.test(quote), {
        error:
          'is cut with an ellipsis: quote the whole entry, or its opening whole sentences, exactly as printed',
      }),
    attribution: textSchema.max(80, 'must be at most 80 characters'),
    credit: textSchema
      .max(200, 'must be at most 200 characters')
      .nullable()
      .default(null),
    source_key: slugSchema,
  })
  .superRefine((definition, ctx) => {
    const head = headWord(definition.word)
    if (head !== definition.word) {
      ctx.addIssue({
        code: 'custom',
        message: `"${definition.word}" is not a head word: write the first form of its line in lib/odor-words.ts, in lower case ("${head}")`,
        path: ['word'],
      })
      return
    }
    if (headWord(definition.term) !== definition.word) {
      ctx.addIssue({
        code: 'custom',
        message: `the entry is headed "${definition.term}", which lib/odor-words.ts does not list as a form of "${definition.word}": an entry defines only the word it is headed by, and adding a form is the maker's decision`,
        path: ['term'],
      })
    }
  })

export const glossaryFileSchema = z.strictObject({
  sources: z.array(materialSourceSchema).default([]),
  definitions: z.array(odorDefinitionRecordSchema).default([]),
})

export const usageGuidanceRecordSchema = z
  .strictObject({
    typical_pct_min: pctSchema.nullable().default(null),
    typical_pct_max: pctSchema.nullable().default(null),
    threshold_note: optionalTextSchema,
    dilution_note: optionalTextSchema,
    source_key: slugSchema.nullable().default(null),
  })
  .refine(
    (guidance) =>
      guidance.typical_pct_min === null ||
      guidance.typical_pct_max === null ||
      guidance.typical_pct_min <= guidance.typical_pct_max,
    {
      error:
        'typical_pct_max must be >= typical_pct_min (docs/database-schema.md CHECK)',
      path: ['typical_pct_max'],
    }
  )

export const landmarkUseRecordSchema = z.strictObject({
  perfume_name: textSchema,
  house: optionalTextSchema,
  year: z.number().int().nullable().default(null),
  notes: optionalTextSchema,
  source_key: slugSchema,
})

/**
 * A `material_computed_properties` row. Provenance is `rdkit_version`, not a
 * source key — these are deterministic recomputations, not cited facts
 * (AGENTS.md). `computed_at` is stamped by the seed script at insert time.
 */
export const computedPropertiesRecordSchema = z.strictObject({
  logp: z.number().nullable().default(null),
  tpsa: z.number().nullable().default(null),
  heavy_atom_count: z.number().int().nullable().default(null),
  rdkit_version: textSchema,
})

/** A `material_similarity` row; the target is referenced by slug. */
export const similarityRecordSchema = z.strictObject({
  similar_slug: slugSchema,
  tanimoto: unitIntervalSchema,
  rdkit_version: textSchema,
})

/** An `odor_predictions` row — experimental model output, never editorial. */
export const odorPredictionRecordSchema = z.strictObject({
  descriptor: textSchema,
  probability: unitIntervalSchema,
  model_version: textSchema,
})

/** `material_origin_steps.kind`, in the order the page draws the steps. */
export const originKindSchema = z.enum(['plant', 'part', 'product', 'carrier'])

/**
 * A `material_origin_steps` row: one step of where a mixture comes from. Short
 * by rule, because the same words go on a list card.
 */
export const originStepRecordSchema = z.strictObject({
  kind: originKindSchema,
  value: textSchema.max(40, 'must be at most 40 characters'),
  source_key: slugSchema,
})

/**
 * A `material_constituents` row: a molecule IFRA restricts, at the share its
 * annex assumes. `smiles` is required-but-nullable: the author writes the
 * null for a name that covers several molecules, so "nothing to draw" is a
 * recorded decision. A reported maximum is only worth printing when it is
 * higher than IFRA's figure.
 */
export const constituentRecordSchema = z
  .strictObject({
    name: textSchema.max(80, 'must be at most 80 characters'),
    cas_number: casNumberSchema,
    share_pct: pctSchema.positive('must be above 0: leave out a zero share'),
    source_key: slugSchema,
    reported_max_pct: pctSchema.nullable().default(null),
    reported_max_source_key: slugSchema.nullable().default(null),
    smiles: z
      .string()
      .regex(/^\S+$/, 'SMILES cannot contain whitespace')
      .nullable(),
    structure_source_key: slugSchema.nullable().default(null),
  })
  .refine(
    (row) =>
      (row.reported_max_pct === null) ===
      (row.reported_max_source_key === null),
    {
      message: 'a reported maximum and its source go together',
      path: ['reported_max_source_key'],
    }
  )
  .refine(
    (row) =>
      row.reported_max_pct === null || row.reported_max_pct > row.share_pct,
    {
      message: 'must be higher than share_pct, or left out',
      path: ['reported_max_pct'],
    }
  )
  .refine(
    (row) => (row.smiles === null) === (row.structure_source_key === null),
    {
      message: 'a structure and its source go together',
      path: ['structure_source_key'],
    }
  )

/**
 * One material JSON file.
 *
 * Identity scalars the database allows to be NULL (cas_number, iupac_name,
 * smiles, molecular_formula, molecular_weight) are required-but-nullable:
 * the author writes the null, so "this natural has no CAS" is a recorded
 * decision rather than a possible omission. Child collections and singletons
 * default to empty/null — there, absence simply means absence.
 */
export const materialFileSchema = z
  .strictObject({
    slug: slugSchema,
    canonical_name: textSchema,
    material_type: materialTypeSchema,
    cas_number: casNumberSchema.nullable(),
    iupac_name: textSchema.nullable(),
    smiles: z
      .string()
      .regex(/^\S+$/, 'SMILES cannot contain whitespace')
      .nullable(),
    molecular_formula: textSchema.nullable(),
    molecular_weight: z.number().positive().nullable(),
    // Required, never defaulted: identity is a cited fact, and a material
    // whose identity came from nowhere is not a material this reference
    // publishes (docs/database-schema.md `identity_source_id` NOT NULL).
    identity_source_key: slugSchema,
    origin: z.array(originStepRecordSchema).default([]),
    constituents: z.array(constituentRecordSchema).default([]),
    synonyms: z.array(materialSynonymSchema).default([]),
    families: z.array(slugSchema).default([]),
    sources: z.array(materialSourceSchema).default([]),
    usage_limits: z.array(usageLimitRecordSchema).default([]),
    ifra_absences: z.array(ifraAbsenceRecordSchema).default([]),
    hazards: z.array(materialHazardRecordSchema).default([]),
    description: descriptionRecordSchema.nullable().default(null),
    cited_odors: z.array(citedOdorRecordSchema).default([]),
    usage_guidance: usageGuidanceRecordSchema.nullable().default(null),
    landmark_uses: z.array(landmarkUseRecordSchema).default([]),
    computed_properties: computedPropertiesRecordSchema
      .nullable()
      .default(null),
    similarity: z.array(similarityRecordSchema).default([]),
    odor_predictions: z.array(odorPredictionRecordSchema).default([]),
  })
  .superRefine((material, ctx) => {
    // CHECK material_id <> similar_material_id (docs/database-schema.md).
    material.similarity.forEach((entry, index) => {
      if (entry.similar_slug === material.slug) {
        ctx.addIssue({
          code: 'custom',
          message: `material cannot list itself as similar ("${material.slug}")`,
          path: ['similarity', index, 'similar_slug'],
        })
      }
    })
    // NULL smiles means natural/mixture, and every cheminformatics artifact
    // is computed FROM the structure — RDKit output attached to a
    // structureless material can only be a pipeline bug (AGENTS.md: skip
    // NULL-SMILES materials, never produce for them).
    if (material.smiles === null) {
      if (material.computed_properties !== null) {
        ctx.addIssue({
          code: 'custom',
          message:
            'computed_properties requires smiles — a NULL-SMILES material has no structure to compute from',
          path: ['computed_properties'],
        })
      }
      if (material.similarity.length > 0) {
        ctx.addIssue({
          code: 'custom',
          message:
            'similarity requires smiles — fingerprints come from the structure',
          path: ['similarity'],
        })
      }
    } else {
      // The other way round: a single molecule shows its structure, and has
      // neither a makeup nor an origin line to put in its place.
      for (const field of ['origin', 'constituents'] as const) {
        if (material[field].length > 0) {
          ctx.addIssue({
            code: 'custom',
            message: `${field} is for mixtures — this material has a SMILES`,
            path: [field],
          })
        }
      }
    }

    // PRIMARY KEY (material_id, kind), and a line with no plant or no product
    // would say nothing a reader could use.
    const kinds = material.origin.map((step) => step.kind)
    kinds.forEach((kind, index) => {
      if (kinds.indexOf(kind) !== index) {
        ctx.addIssue({
          code: 'custom',
          message: `duplicate origin step "${kind}"`,
          path: ['origin', index, 'kind'],
        })
      }
    })
    if (
      kinds.length > 0 &&
      !(kinds.includes('plant') && kinds.includes('product'))
    ) {
      ctx.addIssue({
        code: 'custom',
        message: 'origin needs at least a plant and a product',
        path: ['origin'],
      })
    }

    // UNIQUE (material_id, cas_number).
    const casNumbers = material.constituents.map((row) => row.cas_number)
    casNumbers.forEach((cas, index) => {
      if (casNumbers.indexOf(cas) !== index) {
        ctx.addIssue({
          code: 'custom',
          message: `duplicate constituent CAS ${cas}`,
          path: ['constituents', index, 'cas_number'],
        })
      }
    })
    const total = material.constituents.reduce(
      (sum, row) => sum + row.share_pct,
      0
    )
    if (total > 100) {
      ctx.addIssue({
        code: 'custom',
        message: `constituent shares add up to ${total}, over 100`,
        path: ['constituents'],
      })
    }
  })

export type FamilyRecord = z.infer<typeof familyRecordSchema>
export type UsageCategoryRecord = z.infer<typeof usageCategoryRecordSchema>
export type HazardCodeRecord = z.infer<typeof hazardCodeRecordSchema>
export type ChemicalClassRecord = z.infer<typeof chemicalClassRecordSchema>
export type MaterialSynonymRecord = z.infer<typeof materialSynonymSchema>
export type MaterialSourceRecord = z.infer<typeof materialSourceSchema>
export type UsageLimitRecord = z.infer<typeof usageLimitRecordSchema>
export type IfraAbsenceRecord = z.infer<typeof ifraAbsenceRecordSchema>
export type MaterialHazardRecord = z.infer<typeof materialHazardRecordSchema>
export type DescriptionRecord = z.infer<typeof descriptionRecordSchema>
export type CitedOdorRecord = z.infer<typeof citedOdorRecordSchema>
export type UsageGuidanceRecord = z.infer<typeof usageGuidanceRecordSchema>
export type OriginStepRecord = z.infer<typeof originStepRecordSchema>
export type ConstituentRecord = z.infer<typeof constituentRecordSchema>
export type LandmarkUseRecord = z.infer<typeof landmarkUseRecordSchema>
export type ComputedPropertiesRecord = z.infer<
  typeof computedPropertiesRecordSchema
>
export type SimilarityRecord = z.infer<typeof similarityRecordSchema>
export type OdorPredictionRecord = z.infer<typeof odorPredictionRecordSchema>
export type MaterialFile = z.infer<typeof materialFileSchema>
export type OdorDefinitionRecord = z.infer<typeof odorDefinitionRecordSchema>
export type GlossaryFile = z.infer<typeof glossaryFileSchema>

/** A file's declared sources, for the checks that span the whole set. */
interface CitingFile {
  filename: string
  sources: MaterialSourceRecord[]
}

/** One parsed JSON file, tagged with the name every error will carry. */
export interface MaterialDataFile {
  filename: string
  data: unknown
}

export interface MaterialDataInput {
  families: MaterialDataFile
  usageCategories: MaterialDataFile
  hazardCodes: MaterialDataFile
  chemicalClasses: MaterialDataFile
  materials: MaterialDataFile[]
  /** `GLOSSARY_FILE`, when the set has one. */
  glossary?: MaterialDataFile | null
}

/**
 * Checks this module cannot perform itself.
 *
 * `smartsIsValid` compiles a SMARTS pattern and says whether RDKit accepts it.
 * It is injected rather than imported because compiling needs RDKit.js — a
 * 6.6 MB WebAssembly module loaded asynchronously — and this module is
 * synchronous, dependency-free, and imported by tests that must not pay for
 * it. `scripts/seed.ts` supplies it from the same RDKit instance it classifies
 * with. Omitted, the structural checks on `smarts` still run (nonempty after
 * trimming) and only the compile check is skipped; the seed says so in its log
 * when it skips, and it only skips for a corpus that has nothing to classify.
 */
export interface MaterialDataOptions {
  smartsIsValid?: (smarts: string) => boolean
}

/** Every error names the offending file and the field path within it. */
export interface MaterialDataError {
  file: string
  path: string
  message: string
}

export interface MaterialDataBundle {
  families: FamilyRecord[]
  usageCategories: UsageCategoryRecord[]
  hazardCodes: HazardCodeRecord[]
  /** In `sort_order`, so the seed and the filter row agree on the order. */
  chemicalClasses: ChemicalClassRecord[]
  /** In input order; slugs are unique across the set. */
  materials: MaterialFile[]
  /** Null when the set has no glossary file: stored definitions stay as they are. */
  glossary: GlossaryFile | null
}

export type MaterialDataResult =
  | { ok: true; bundle: MaterialDataBundle }
  | { ok: false; errors: MaterialDataError[] }

/** `['usage_limits', 0, 'max_pct']` → `usage_limits[0].max_pct`. */
function formatPath(path: PropertyKey[]): string {
  let out = ''
  for (const segment of path) {
    if (typeof segment === 'number') out += `[${segment}]`
    else out += out === '' ? String(segment) : `.${String(segment)}`
  }
  return out === '' ? '(root)' : out
}

function parseFile<S extends z.ZodType>(
  file: MaterialDataFile,
  schema: S,
  errors: MaterialDataError[]
): z.output<S> | null {
  const result = schema.safeParse(file.data)
  if (result.success) return result.data
  for (const issue of result.error.issues) {
    errors.push({
      file: file.filename,
      path: formatPath(issue.path),
      message: issue.message,
    })
  }
  return null
}

/**
 * The whole-set validation the seed script calls before touching the
 * database. Structural parses and relational checks all accumulate into one
 * error list — a failure in one file must not hide problems in another, so
 * the maker sees the whole picture in a single run. The only suppression:
 * checks that need a file's contents are skipped when that file itself
 * failed to parse, so cascades don't bury the root cause.
 */
export function validateMaterialData(
  input: MaterialDataInput,
  options: MaterialDataOptions = {}
): MaterialDataResult {
  const errors: MaterialDataError[] = []

  const families = parseFile(input.families, familiesFileSchema, errors)
  const categories = parseFile(
    input.usageCategories,
    usageCategoriesFileSchema,
    errors
  )
  const hazardCodes = parseFile(
    input.hazardCodes,
    hazardCodesFileSchema,
    errors
  )
  const chemicalClasses = parseFile(
    input.chemicalClasses,
    chemicalClassesFileSchema,
    errors
  )

  const materials: { filename: string; material: MaterialFile }[] = []
  let allMaterialsParsed = true
  for (const file of input.materials) {
    const material = parseFile(file, materialFileSchema, errors)
    if (material === null) allMaterialsParsed = false
    else materials.push({ filename: file.filename, material })
  }

  if (families !== null) {
    checkFamilies(input.families.filename, families, errors)
  }
  if (categories !== null) {
    checkCategories(input.usageCategories.filename, categories, errors)
  }
  if (hazardCodes !== null) {
    checkHazardCodes(input.hazardCodes.filename, hazardCodes, errors)
  }
  if (chemicalClasses !== null) {
    checkChemicalClasses(
      input.chemicalClasses.filename,
      chemicalClasses,
      options.smartsIsValid,
      errors
    )
  }

  const glossaryFile = input.glossary ?? null
  const glossary =
    glossaryFile === null
      ? null
      : parseFile(glossaryFile, glossaryFileSchema, errors)
  if (glossaryFile !== null && glossary !== null) {
    checkGlossary(glossaryFile.filename, glossary, errors)
  }

  const refs: ReferenceSets = {
    familySlugs:
      families === null ? null : new Set(families.map((f) => f.slug)),
    categoryIds:
      categories === null ? null : new Set(categories.map((c) => c.id)),
    hazardCodes:
      hazardCodes === null ? null : new Set(hazardCodes.map((h) => h.code)),
  }

  // materials.slug is UNIQUE — and it is also this format's cross-file
  // identity, so a collision would make two files silently fight over one row.
  const slugToFile = new Map<string, string>()
  for (const { filename, material } of materials) {
    const priorFile = slugToFile.get(material.slug)
    if (priorFile !== undefined) {
      errors.push({
        file: filename,
        path: 'slug',
        message: `duplicate material slug "${material.slug}" — already declared in ${priorFile}`,
      })
    } else {
      slugToFile.set(material.slug, filename)
    }
    checkMaterial(filename, material, refs, errors)
  }

  // sources.key is UNIQUE across the whole table, so a key reused across
  // files seeds as ONE row — which is only right when both files mean the
  // same document. Disagreement on url or title means one file's citation
  // would silently be rewritten into the other's, so it fails here, by name.
  // The glossary cites documents too, and comes last because the seed writes
  // it last: a key it shares with a material file is held to that file's.
  const citing = [
    ...materials.map(({ filename, material }) => ({
      filename,
      sources: material.sources,
    })),
    ...(glossaryFile !== null && glossary !== null
      ? [{ filename: glossaryFile.filename, sources: glossary.sources }]
      : []),
  ]
  checkSharedSourceKeys(citing, errors)
  // And the converse: sources.url is UNIQUE too, so one document must carry
  // one key, or the seed aborts mid-transaction on the second key.
  checkSharedSourceUrls(citing, errors)

  // similar_slug resolution needs the full slug universe. When any material
  // file failed to parse, its slug is unknown, and flagging every reference
  // to it as dangling would bury the real (structural) error.
  if (allMaterialsParsed) {
    for (const { filename, material } of materials) {
      material.similarity.forEach((entry, index) => {
        if (!slugToFile.has(entry.similar_slug)) {
          errors.push({
            file: filename,
            path: `similarity[${index}].similar_slug`,
            message: `similar_slug "${entry.similar_slug}" matches no material in the input set`,
          })
        }
      })
    }
  }

  if (
    errors.length > 0 ||
    families === null ||
    categories === null ||
    hazardCodes === null ||
    chemicalClasses === null ||
    (glossaryFile !== null && glossary === null)
  ) {
    return { ok: false, errors }
  }
  return {
    ok: true,
    bundle: {
      families,
      usageCategories: categories,
      hazardCodes,
      // Sorted here, once, so neither the seed nor the filter row has to
      // remember to: `sort_order` exists precisely because the list is
      // curated, and a file written out of order should still display in it.
      chemicalClasses: [...chemicalClasses].sort(
        (a, b) => a.sort_order - b.sort_order
      ),
      materials: materials.map((entry) => entry.material),
      glossary,
    },
  }
}

function checkFamilies(
  file: string,
  families: FamilyRecord[],
  errors: MaterialDataError[]
): void {
  const bySlug = new Map<string, FamilyRecord>()
  const namesSeen = new Set<string>()
  families.forEach((family, index) => {
    if (bySlug.has(family.slug)) {
      errors.push({
        file,
        path: `[${index}].slug`,
        message: `duplicate family slug "${family.slug}"`,
      })
    } else {
      bySlug.set(family.slug, family)
    }
    // `name` is UNIQUE too (docs/database-schema.md).
    const nameKey = family.name.toLowerCase()
    if (namesSeen.has(nameKey)) {
      errors.push({
        file,
        path: `[${index}].name`,
        message: `duplicate family name "${family.name}"`,
      })
    } else {
      namesSeen.add(nameKey)
    }
  })

  families.forEach((family, index) => {
    if (family.parent_slug !== null && !bySlug.has(family.parent_slug)) {
      errors.push({
        file,
        path: `[${index}].parent_slug`,
        message: `parent_slug "${family.parent_slug}" matches no family in this file`,
      })
    }
  })

  // parent_family_id is a self-FK with no CHECK against cycles, and a cycle
  // would hang any recursive hierarchy walk downstream — catch it here.
  const inReportedCycle = new Set<string>()
  families.forEach((family, index) => {
    if (inReportedCycle.has(family.slug)) return
    const chain: string[] = []
    const seen = new Set<string>()
    let current: FamilyRecord | undefined = family
    while (current !== undefined) {
      if (inReportedCycle.has(current.slug)) return // tail into a known cycle
      if (seen.has(current.slug)) {
        const members = chain.slice(chain.indexOf(current.slug))
        for (const slug of members) inReportedCycle.add(slug)
        errors.push({
          file,
          path: `[${index}].parent_slug`,
          message: `family hierarchy cycle: ${[...members, current.slug].join(' -> ')}`,
        })
        return
      }
      seen.add(current.slug)
      chain.push(current.slug)
      current =
        current.parent_slug === null
          ? undefined
          : bySlug.get(current.parent_slug)
    }
  })
}

function checkCategories(
  file: string,
  categories: UsageCategoryRecord[],
  errors: MaterialDataError[]
): void {
  const idsSeen = new Set<string>()
  categories.forEach((category, index) => {
    if (idsSeen.has(category.id)) {
      errors.push({
        file,
        path: `[${index}].id`,
        message: `duplicate category id ${category.id}`,
      })
    } else {
      idsSeen.add(category.id)
    }
  })
  // Every code required: material_usage_limits FKs into this table, so a
  // partial reference file turns valid limits into insert-time FK failures.
  for (const code of IFRA_CATEGORY_CODES) {
    if (!idsSeen.has(code)) {
      errors.push({
        file,
        path: '(root)',
        message: `missing IFRA category ${code} — the file must cover all ${IFRA_CATEGORY_CODES.length} codes`,
      })
    }
  }
}

function checkHazardCodes(
  file: string,
  hazardCodes: HazardCodeRecord[],
  errors: MaterialDataError[]
): void {
  const codesSeen = new Set<string>()
  hazardCodes.forEach((hazard, index) => {
    if (codesSeen.has(hazard.code)) {
      errors.push({
        file,
        path: `[${index}].code`,
        message: `duplicate hazard code "${hazard.code}"`,
      })
    } else {
      codesSeen.add(hazard.code)
    }
  })
}

/**
 * `chemical_classes` is the one reference table whose contents are executable:
 * every pattern is run against every structure in the corpus, so a bad row
 * does not fail loudly at insert time the way a bad hazard code does — it
 * quietly mislabels materials. Hence three checks:
 *
 * - duplicate `slug` — the primary key, and the class's URL identity;
 * - duplicate `sort_order` — not a database constraint, but two classes
 *   sharing a position makes the filter row's order depend on how Postgres
 *   feels about ties, which is a display bug nobody will trace back to here;
 * - a SMARTS RDKit refuses — the pattern is the whole definition of the class,
 *   so an uncompilable one defines nothing. Skipped when the caller supplied
 *   no compiler (see MaterialDataOptions); the emptiness check above it is
 *   structural and always runs.
 */
function checkChemicalClasses(
  file: string,
  classes: ChemicalClassRecord[],
  smartsIsValid: ((smarts: string) => boolean) | undefined,
  errors: MaterialDataError[]
): void {
  const slugsSeen = new Set<string>()
  const sortOrdersSeen = new Set<number>()
  classes.forEach((chemicalClass, index) => {
    if (slugsSeen.has(chemicalClass.slug)) {
      errors.push({
        file,
        path: `[${index}].slug`,
        message: `duplicate chemical class slug "${chemicalClass.slug}"`,
      })
    } else {
      slugsSeen.add(chemicalClass.slug)
    }

    if (sortOrdersSeen.has(chemicalClass.sort_order)) {
      errors.push({
        file,
        path: `[${index}].sort_order`,
        message: `duplicate sort_order ${chemicalClass.sort_order} — the display order would be arbitrary between the two`,
      })
    } else {
      sortOrdersSeen.add(chemicalClass.sort_order)
    }

    if (smartsIsValid !== undefined && !smartsIsValid(chemicalClass.smarts)) {
      errors.push({
        file,
        path: `[${index}].smarts`,
        message: `RDKit cannot compile the SMARTS pattern ${JSON.stringify(chemicalClass.smarts)}`,
      })
    }
  })
}

interface ReferenceSets {
  /** null = that reference file failed to parse; skip resolution against it. */
  familySlugs: Set<string> | null
  categoryIds: Set<string> | null
  hazardCodes: Set<string> | null
}

/**
 * One document, one key — the converse of `checkSharedSourceKeys`.
 *
 * `sources_url_uniq` lets a url belong to at most one row, and the seed finds
 * rows by key. So one url declared under two different keys, in two files or
 * twice in one, passes every per-key check and then fails as a unique-index
 * violation inside the second material's transaction, aborting that material
 * and every later seed run. That happened on 2026-09-13: each research entry
 * cited IFRA's 51st-Amendment index under its own key and six entries failed
 * to seed (ceee802). Caught here instead, before any write, naming the key to
 * reuse.
 *
 * Matching is exact, like the index: two spellings of one url (a trailing
 * slash, a fragment) are two rows to Postgres and pass here too. url-less
 * sources never collide, because the index is partial (`url IS NOT NULL`).
 *
 * The key it names is always a valid one. Declarations the other checks
 * already reject — a duplicate key within a file, or a key whose url differs
 * from that key's first declaration — are skipped here, so a correct file is
 * never told to adopt a broken key. First-declared wins, in input order, which
 * is the seed's write order: the key named is the one already in the database.
 *
 * The check sees only the input set. A url already seeded under a key that no
 * file in this set declares still surfaces at write time, as before.
 */
function checkSharedSourceUrls(
  files: CitingFile[],
  errors: MaterialDataError[]
): void {
  // Each key's first declaration — the one checkSharedSourceKeys holds every
  // later declaration of that key to.
  const keyFirst = new Map<string, { url: string | null; title: string }>()
  for (const { sources } of files) {
    for (const source of sources) {
      if (!keyFirst.has(source.key)) {
        keyFirst.set(source.key, { url: source.url, title: source.title })
      }
    }
  }

  const urlFirst = new Map<
    string,
    { file: string; key: string; title: string }
  >()
  for (const { filename, sources } of files) {
    const keysInFile = new Set<string>()
    sources.forEach((source, index) => {
      const repeatInFile = keysInFile.has(source.key)
      keysInFile.add(source.key)
      if (source.url === null || repeatInFile) return
      const canonical = keyFirst.get(source.key)
      if (canonical === undefined || canonical.url !== source.url) return

      const prior = urlFirst.get(source.url)
      if (prior === undefined) {
        urlFirst.set(source.url, {
          file: filename,
          key: source.key,
          title: canonical.title,
        })
        return
      }
      // Same key across files is a shared document, which is the point.
      if (prior.key === source.key) return

      const fix =
        prior.file === filename
          ? `remove this entry and point its source_key references at "${prior.key}"`
          : `cite it as "${prior.key}" from ${prior.file}, with its title ${JSON.stringify(prior.title)}, and point this file's "${source.key}" references at it`
      errors.push({
        file: filename,
        path: `sources[${index}].url`,
        message: `url ${JSON.stringify(source.url)} is already declared under source key "${prior.key}" — one document has one key; ${fix}`,
      })
    })
  }
}

/**
 * A source key reused across files must name the same document: `url` and
 * `title` must match the first declaration exactly. Only those two — they are
 * what identifies a document; `accessed_at`, `author`, `notes` may legitimately
 * differ between the files' declarations (the seed keeps the last-written).
 * The error lands on the later file, and names the earlier one.
 */
function checkSharedSourceKeys(
  files: CitingFile[],
  errors: MaterialDataError[]
): void {
  const first = new Map<
    string,
    { file: string; url: string | null; title: string }
  >()
  for (const { filename, sources } of files) {
    sources.forEach((source, index) => {
      const prior = first.get(source.key)
      if (prior === undefined) {
        first.set(source.key, {
          file: filename,
          url: source.url,
          title: source.title,
        })
        return
      }
      // Same file: checkMaterial or checkGlossary has already reported the
      // duplicate.
      if (prior.file === filename) return
      if (prior.url !== source.url) {
        errors.push({
          file: filename,
          path: `sources[${index}].url`,
          message: `source key "${source.key}" is shared with ${prior.file} but the url differs (${JSON.stringify(prior.url)} there) — one key names one document; use a different key for a different source`,
        })
      }
      if (prior.title !== source.title) {
        errors.push({
          file: filename,
          path: `sources[${index}].title`,
          message: `source key "${source.key}" is shared with ${prior.file} but the title differs (${JSON.stringify(prior.title)} there) — one key names one document; use a different key for a different source`,
        })
      }
    })
  }
}

/**
 * The glossary's own rules, beyond one definition's shape: every definition
 * cites a source the file declares, one document defines a word once
 * (`odor_word_definitions_word_source_uniq`), and a word carries at most
 * `DEFINITIONS_PER_WORD`.
 */
function checkGlossary(
  file: string,
  glossary: GlossaryFile,
  errors: MaterialDataError[]
): void {
  const sourceKeys = new Set<string>()
  glossary.sources.forEach((source, index) => {
    if (sourceKeys.has(source.key)) {
      errors.push({
        file,
        path: `sources[${index}].key`,
        message: `duplicate source key "${source.key}"`,
      })
    } else {
      sourceKeys.add(source.key)
    }
  })

  const seen = new Set<string>()
  const perWord = new Map<string, number>()
  glossary.definitions.forEach((definition, index) => {
    const at = `definitions[${index}]`
    if (!sourceKeys.has(definition.source_key)) {
      errors.push({
        file,
        path: `${at}.source_key`,
        message: `source_key "${definition.source_key}" matches no source declared in this file`,
      })
    }
    const pair = `${definition.word}\n${definition.source_key}`
    if (seen.has(pair)) {
      errors.push({
        file,
        path: `${at}.source_key`,
        message: `"${definition.word}" already has a definition from "${definition.source_key}": one document defines a word once`,
      })
      return
    }
    seen.add(pair)
    const count = (perWord.get(definition.word) ?? 0) + 1
    perWord.set(definition.word, count)
    if (count > DEFINITIONS_PER_WORD) {
      errors.push({
        file,
        path: `${at}.word`,
        message: `"${definition.word}" already has ${DEFINITIONS_PER_WORD} definitions, the most a word carries`,
      })
    }
  })
}

function checkMaterial(
  file: string,
  material: MaterialFile,
  refs: ReferenceSets,
  errors: MaterialDataError[]
): void {
  const sourceKeys = new Set<string>()
  material.sources.forEach((source, index) => {
    if (sourceKeys.has(source.key)) {
      errors.push({
        file,
        path: `sources[${index}].key`,
        message: `duplicate source key "${source.key}"`,
      })
    } else {
      sourceKeys.add(source.key)
    }
  })

  const requireSource = (key: string | null, path: string): void => {
    if (key !== null && !sourceKeys.has(key)) {
      errors.push({
        file,
        path,
        message: `source_key "${key}" matches no source declared in this file`,
      })
    }
  }

  requireSource(material.identity_source_key, 'identity_source_key')
  material.origin.forEach((step, index) =>
    requireSource(step.source_key, `origin[${index}].source_key`)
  )
  material.constituents.forEach((row, index) => {
    const at = `constituents[${index}]`
    requireSource(row.source_key, `${at}.source_key`)
    requireSource(row.reported_max_source_key, `${at}.reported_max_source_key`)
    requireSource(row.structure_source_key, `${at}.structure_source_key`)
  })
  material.synonyms.forEach((synonym, index) =>
    requireSource(synonym.source_key, `synonyms[${index}].source_key`)
  )
  material.usage_limits.forEach((limit, index) =>
    requireSource(limit.source_key, `usage_limits[${index}].source_key`)
  )
  material.ifra_absences.forEach((absence, index) =>
    requireSource(absence.source_key, `ifra_absences[${index}].source_key`)
  )
  material.hazards.forEach((hazard, index) =>
    requireSource(hazard.source_key, `hazards[${index}].source_key`)
  )
  material.landmark_uses.forEach((use, index) =>
    requireSource(use.source_key, `landmark_uses[${index}].source_key`)
  )
  if (material.description !== null) {
    requireSource(material.description.source_key, 'description.source_key')
  }
  material.cited_odors.forEach((line, index) =>
    requireSource(line.source_key, `cited_odors[${index}].source_key`)
  )
  if (material.usage_guidance !== null) {
    requireSource(
      material.usage_guidance.source_key,
      'usage_guidance.source_key'
    )
  }

  // PRIMARY KEY (material_id, family_id) — no repeats; slugs must resolve.
  const familiesSeen = new Set<string>()
  material.families.forEach((slug, index) => {
    if (familiesSeen.has(slug)) {
      errors.push({
        file,
        path: `families[${index}]`,
        message: `duplicate family "${slug}"`,
      })
    } else {
      familiesSeen.add(slug)
    }
    if (refs.familySlugs !== null && !refs.familySlugs.has(slug)) {
      errors.push({
        file,
        path: `families[${index}]`,
        message: `family "${slug}" matches no family in families.json`,
      })
    }
  })

  // material_synonyms has no natural key (the seed replaces rows wholesale —
  // wave-4), so a duplicate here would silently double in every reseed.
  const synonymsSeen = new Set<string>()
  material.synonyms.forEach((synonym, index) => {
    const key = `${synonym.name.toLowerCase()}\u0000${synonym.synonym_type}`
    if (synonymsSeen.has(key)) {
      errors.push({
        file,
        path: `synonyms[${index}].name`,
        message: `duplicate synonym "${synonym.name}" (${synonym.synonym_type})`,
      })
    } else {
      synonymsSeen.add(key)
    }
  })

  // UNIQUE (material_id, category_id, ifra_amendment_version).
  const limitsSeen = new Set<string>()
  material.usage_limits.forEach((limit, index) => {
    const key = `${limit.category_id}\u0000${limit.ifra_amendment_version}`
    if (limitsSeen.has(key)) {
      errors.push({
        file,
        path: `usage_limits[${index}].category_id`,
        message: `duplicate usage limit for category ${limit.category_id}, amendment "${limit.ifra_amendment_version}"`,
      })
    } else {
      limitsSeen.add(key)
    }
    if (refs.categoryIds !== null && !refs.categoryIds.has(limit.category_id)) {
      errors.push({
        file,
        path: `usage_limits[${index}].category_id`,
        message: `category id ${limit.category_id} matches no entry in usage-categories.json`,
      })
    }
  })

  // PRIMARY KEY (material_id, ifra_amendment_version) — one verdict per
  // amendment. And an absence contradicts any Standard under the same
  // amendment: "the index lists no Standard" and "here is its Standard"
  // cannot both be true of one document (docs/database-schema.md). A
  // Standard in a LATER amendment is fine — that is history, kept side by side.
  const limitAmendments = new Set(
    material.usage_limits.map((limit) => limit.ifra_amendment_version)
  )
  const absencesSeen = new Set<string>()
  material.ifra_absences.forEach((absence, index) => {
    const path = `ifra_absences[${index}].ifra_amendment_version`
    if (absencesSeen.has(absence.ifra_amendment_version)) {
      errors.push({
        file,
        path,
        message: `duplicate IFRA absence for amendment "${absence.ifra_amendment_version}"`,
      })
    } else {
      absencesSeen.add(absence.ifra_amendment_version)
    }
    if (limitAmendments.has(absence.ifra_amendment_version)) {
      errors.push({
        file,
        path,
        message: `a Standard and a verified absence for the same amendment cannot both be true — usage_limits also cites amendment "${absence.ifra_amendment_version}"`,
      })
    }
  })

  // PRIMARY KEY (material_id, hazard_code); codes FK into hazard_codes.
  const hazardsSeen = new Set<string>()
  material.hazards.forEach((hazard, index) => {
    if (hazardsSeen.has(hazard.hazard_code)) {
      errors.push({
        file,
        path: `hazards[${index}].hazard_code`,
        message: `duplicate hazard code "${hazard.hazard_code}"`,
      })
    } else {
      hazardsSeen.add(hazard.hazard_code)
    }
    if (
      refs.hazardCodes !== null &&
      !refs.hazardCodes.has(hazard.hazard_code)
    ) {
      errors.push({
        file,
        path: `hazards[${index}].hazard_code`,
        message: `hazard code "${hazard.hazard_code}" matches no entry in hazard-codes.json`,
      })
    }
  })

  // PRIMARY KEY (material_id, similar_material_id).
  const similarSeen = new Set<string>()
  material.similarity.forEach((entry, index) => {
    if (similarSeen.has(entry.similar_slug)) {
      errors.push({
        file,
        path: `similarity[${index}].similar_slug`,
        message: `duplicate similarity target "${entry.similar_slug}"`,
      })
    } else {
      similarSeen.add(entry.similar_slug)
    }
  })

  // UNIQUE (material_id, source_id, quote): the same words from the same
  // source would show twice.
  const citedSeen = new Set<string>()
  material.cited_odors.forEach((line, index) => {
    const key = `${line.source_key}\u0000${line.quote}`
    if (citedSeen.has(key)) {
      errors.push({
        file,
        path: `cited_odors[${index}].quote`,
        message: `duplicate cited odour line: "${line.quote}" from ${line.source_key} is already listed`,
      })
    } else {
      citedSeen.add(key)
    }
  })

  // UNIQUE (material_id, descriptor, model_version).
  const predictionsSeen = new Set<string>()
  material.odor_predictions.forEach((prediction, index) => {
    const key = `${prediction.descriptor.toLowerCase()}\u0000${prediction.model_version}`
    if (predictionsSeen.has(key)) {
      errors.push({
        file,
        path: `odor_predictions[${index}].descriptor`,
        message: `duplicate prediction for descriptor "${prediction.descriptor}", model "${prediction.model_version}"`,
      })
    } else {
      predictionsSeen.add(key)
    }
  })
}
