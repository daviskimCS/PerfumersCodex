/**
 * App-facing domain contracts.
 *
 * CONTRACT-LOCKED (docs/architecture.md D3). Subagents READ this file and
 * conform to it; they must never modify it. Changes go through the maker.
 *
 * These are hand-written view models derived from docs/database-schema.md,
 * deliberately NOT inferred from the Drizzle schema — UI work stays decoupled
 * from the schema layer so the two can be built in parallel. `lib/db/`
 * functions map Drizzle rows onto these shapes; `tsc` catches any drift.
 *
 * Conventions: camelCase mirrors of snake_case columns; DB enums become
 * string-literal unions; timestamps are ISO strings.
 */

export type MaterialType = 'synthetic' | 'natural' | 'isolate'
export type SourceType =
  | 'ifra'
  | 'sds'
  | 'pubchem'
  | 'gsc'
  | 'perfumer_blog'
  | 'book'
  | 'interview'
  | 'other'
export type SynonymType =
  'trade_name' | 'iupac' | 'common_name' | 'abbreviation' | 'supplier_name'
export type RestrictionType =
  'restriction' | 'prohibition' | 'specification' | 'no_restriction'
export type Tenacity = 'low' | 'medium' | 'high' | 'very_high'
export type Projection = 'low' | 'medium' | 'high'

export interface Citation {
  id: string
  type: SourceType
  title: string
  url: string | null
  author: string | null
  publishedAt: string | null
  accessedAt: string
}

export interface FamilyRef {
  slug: string
  name: string
}

/**
 * A family as a browse surface shows it: the reference plus what browse needs
 * to render a list of families without a second query per row.
 *
 * Separate from FamilyRef on purpose. FamilyRef is the *embedded* shape —
 * what a material carries about its families — and stays minimal so
 * MaterialSummary does not drag counts around. Added 2026-08-31 for W5-A
 * (docs/waves/wave-5.md entry criteria).
 *
 * No `description`: the schema has no family description column, so offering
 * one here would invite a UI slot that can never be filled.
 */
export interface FamilySummary {
  slug: string
  name: string
  /** Live, non-soft-deleted materials in this family. */
  materialCount: number
  /** null for a top-level family; the taxonomy is one level deep in practice. */
  parentSlug: string | null
}

/**
 * A structural class a molecule belongs to — "ester", "macrocyclic ketone".
 * Structural, not olfactive: `FamilyRef` is the olfactive axis and the two are
 * independent. Membership is computed from the structure, never authored, so
 * these carry an `rdkit_version` rather than a `sourceId`.
 */
export interface ChemicalClassRef {
  slug: string
  name: string
}

/** A class with everything the filter row needs, including its own count. */
export interface ChemicalClass extends ChemicalClassRef {
  smarts: string
  description: string
  materialCount: number
}

/** In the order the page draws them. */
export type OriginKind = 'plant' | 'part' | 'product' | 'carrier'

/**
 * One step of where a mixture comes from (migration 0016): the plant, the part
 * used, what it is made into, and what it is sold in when it is sold diluted.
 * Each step carries its own source.
 */
export interface OriginStep {
  kind: OriginKind
  value: string // "Dipteryx odorata", "Bean", "Absolute"
  sourceId: string
}

export interface MaterialSummary {
  id: string
  slug: string
  canonicalName: string
  materialType: MaterialType
  casNumber: string | null
  families: FamilyRef[]
  /** Empty for NULL-SMILES materials: a mixture has no single structure. */
  chemicalClasses: ChemicalClassRef[]
  /**
   * Shown where a molecule's drawing goes. Plant, part, product, carrier, in
   * that order. Empty for a material with a SMILES, and for a mixture whose
   * origin has not been recorded.
   */
  origin: OriginStep[]
}

export interface UsageLimit {
  categoryId: string // IFRA's code: "1"–"12", subcategories "5A", "10B"
  categoryName: string
  restrictionType: RestrictionType
  maxPct: number | null // null = no numeric limit; read together with restrictionType
  notes: string | null
  ifraAmendmentVersion: string // e.g. "51st" — display prominently (data-strategy.md)
  verifiedAt: string
  sourceId: string
}

/**
 * A verified absence of an IFRA Standard, checked against one amendment's
 * complete index. Rows are never overwritten: when a later amendment brings a
 * Standard, its limits sit beside this row as history. A material with no
 * usageLimits AND no ifraAbsences has simply not been researched.
 */
export interface IfraAbsence {
  ifraAmendmentVersion: string // e.g. "51st"
  verifiedAt: string
  notes: string | null
  sourceId: string
}

export interface Hazard {
  code: string // e.g. "H317"
  description: string
  category: string
  sourceId: string
}

export interface OlfactiveDescription {
  description: string
  tenacity: Tenacity | null
  projection: Projection | null
  keyFacets: string[]
  sourceId: string | null // null = written from the maker's own experience
}

/**
 * What one published source says the material smells like, in that source's
 * own words (migration 0015; approved by the maker 2026-12-13). Neither the
 * maker's description (`OlfactiveDescription`) nor model output
 * (`OdorPrediction`): the page shows these under their own heading, combined
 * but never reworded.
 */
export interface CitedOdor {
  /** Who wrote the words, as the source names them: "dsm-firmenich". */
  attribution: string
  /** The words as printed: "clean musk dry animal sweet". */
  quote: string
  /** Terms taken from `quote`, in its order; each is printed in it verbatim. */
  descriptors: string[]
  /** How it was smelled, as printed, or null: "at 1.00 % in dipropylene glycol". */
  context: string | null
  sourceId: string
}

/**
 * What one published source says an odor word means, in that source's own
 * words (migration 0018; accepted by the maker 2026-12-20). Shown above the
 * word's list at `/materials?word=`, never on a material page, and never as
 * this site's wording. Only a definition the maker published reaches this
 * shape (`lib/db/odor-definitions.ts`).
 */
export interface OdorWordDefinition {
  /** The head word of `lib/odor-words.ts`: "balsamic". */
  word: string
  /** The entry's heading as the source prints it: "BALSAMIC". */
  term: string
  /** The definition exactly as printed. */
  quote: string
  /** Who wrote it, as the source names them: "IFRA". */
  attribution: string
  /** The line the source's terms of use require beside it, or null. */
  credit: string | null
  source: Citation
}

export interface UsageGuidance {
  typicalPctMin: number | null
  typicalPctMax: number | null
  thresholdNote: string | null
  dilutionNote: string | null
  sourceId: string | null
}

export interface LandmarkUse {
  perfumeName: string
  house: string | null
  year: number | null
  notes: string | null
  sourceId: string
}

export interface ComputedProperties {
  logp: number | null
  tpsa: number | null
  heavyAtomCount: number | null
  rdkitVersion: string // provenance — always shown alongside the values
}

/**
 * The 2D structure diagram, drawn once at seed time from `smiles` and stored
 * (migration 0009). `svg` is inline-ready markup: already narrowed to the
 * allowlist in `lib/structure/svg.ts` and inked with `currentColor`.
 */
export interface StructureDrawing {
  svg: string
  rdkitVersion: string // provenance — the drawing is a recomputation, not a cited fact
}

/**
 * One computed low-energy 3D shape of the molecule, for the "View in 3D"
 * model (migration 0014). Computed once at seed time with OpenChemLib, not a
 * cited fact and not the only shape the molecule takes.
 */
export interface StructureConformer {
  molfile: string // V2000, explicit hydrogens, coordinates in ångströms
  openchemlibVersion: string // provenance, shown with the model
}

/**
 * Where one of a material's chemical classes sits in its 2D drawing
 * (migration 0013): the atoms the class SMARTS matched, every match unioned,
 * as RDKit atom indices. They are the indices the stored drawing tags its
 * paths with (`atom-N`), because the seed classifies and draws the same
 * SMILES with the same RDKit; `rdkitVersion` lets the page check that before
 * it tints anything (`lib/structure/highlight.ts`).
 */
export interface ChemicalClassMatch {
  slug: string // a slug in `chemicalClasses`
  atoms: number[] // ascending, never empty
  rdkitVersion: string // provenance — computed, not a cited fact
}

/**
 * A molecule IFRA restricts that a mixture contains (migration 0016), with the
 * share IFRA's annex on contributions from other sources assumes. Not a
 * measurement, and a material's constituents are never its full makeup: the
 * page must say both.
 */
export interface Constituent {
  name: string // as IFRA's annex prints it
  casNumber: string
  sharePct: number
  sourceId: string
  /** A higher figure another source prints, or null. */
  reportedMax: { pct: number; sourceId: string } | null
  /** null where the name covers several molecules: "Cresol (unspecified)". */
  structure: StructureDrawing | null
  /** Where the drawn structure comes from; null exactly when it is. */
  structureSourceId: string | null
  /** Its own page, matched by CAS number; null when readers cannot open one. */
  slug: string | null
}

export interface SimilarMaterial {
  slug: string
  canonicalName: string
  tanimoto: number // 0–1
  rdkitVersion: string
}

export interface OdorPrediction {
  descriptor: string
  probability: number // 0–1
  modelVersion: string // e.g. "sor-v0.1" — always shown
}

export interface MaterialDetail extends MaterialSummary {
  iupacName: string | null
  smiles: string | null // null = natural/mixture → hide ALL structure features
  molecularFormula: string | null
  molecularWeight: number | null
  /** The record the identity scalars come from — one source, cited once. */
  identitySourceId: string
  /** The restricted molecules IFRA lists in a mixture. Empty when it lists none. */
  constituents: Constituent[]
  synonyms: { name: string; type: SynonymType; sourceId: string }[]
  usageLimits: UsageLimit[]
  ifraAbsences: IfraAbsence[]
  hazards: Hazard[]
  olfactive: OlfactiveDescription | null
  /**
   * What published sources say it smells like, in their own words, one entry
   * per source line, in the data file's order. Never the maker's text, never
   * model output. Empty when none has been collected.
   */
  citedOdors: CitedOdor[]
  usageGuidance: UsageGuidance | null
  landmarkUses: LandmarkUse[]
  computed: ComputedProperties | null
  /** null for every NULL-SMILES material, and for one the seed has not drawn yet. */
  structure: StructureDrawing | null
  /**
   * null for every NULL-SMILES material, for macrocycles and very flexible
   * molecules (one shape would mislead), and for one not yet computed.
   */
  conformer: StructureConformer | null
  /**
   * The matched atoms of each entry in `chemicalClasses`, in the same order.
   * Empty for NULL-SMILES materials. A class seeded before migration 0013 has
   * no entry until the next seed.
   */
  classMatches: ChemicalClassMatch[]
  similar: SimilarMaterial[]
  odorPredictions: OdorPrediction[] // renders ONLY in the labeled experimental module
  /**
   * Every sourceId above resolves here. Citation superscript number =
   * index in this array + 1, so ordering is part of the contract: sources
   * are ordered by first reference, walking the fields above in declaration
   * order (identity → origin → constituents → synonyms → usageLimits →
   * ifraAbsences → hazards → olfactive → citedOdors → …),
   * which is also the page's visual order.
   */
  sources: Citation[]
}

/**
 * 0 CAS exact · 1 canonical-name exact · 2 synonym exact ·
 * 3 prefix/trigram · 4 full-text
 */
export type MatchTier = 0 | 1 | 2 | 3 | 4

export interface SearchResult {
  id: string
  slug: string
  canonicalName: string
  casNumber: string | null
  matchTier: MatchTier
  matchedSynonym: string | null // set when the hit came via a synonym → UI shows "matched: OTNE"
}
