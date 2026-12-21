# Database Schema

## Design principles

- **Slugs as URL identifiers, not IDs.** `/materials/iso-e-super` is readable, SEO-friendly, stable.
- **Citations are structural, not optional.** Every fact-bearing row has a non-nullable `source_id`.
- **Soft deletes on editorial content.** `deleted_at` columns on materials and descriptions; never lose history.
- **Nothing is published unreviewed** (migration `0008`). Readers see a material only when `deleted_at IS NULL AND reviewed_hash = content_hash`. Both columns hold a fingerprint of what the material's page renders, including the shared rows it shows (family and IFRA category names, hazard statements, class names, full citation rows). The seed refreshes `content_hash` for every live material after each run; only `npm run db:review publish`, given the fingerprint the maker was shown, sets `reviewed_hash`. Any change to what a reviewed page shows hides it until it is reviewed again, and the detail page re-checks the fingerprint on every request. One predicate, `materialIsPublished` in `lib/db/published.ts`, applies this everywhere. Families with no published material are hidden too.
- **Constraints liberally applied.** NOT NULL, FOREIGN KEY, CHECK constraints are documentation that the database enforces.
- **Timestamps where rows are edited in place.** `created_at` and `updated_at` on `materials`, `material_descriptions`, `material_usage_guidance` and `user_notes`. Fact rows the seed replaces wholesale (synonyms, limits, hazards, landmark uses, sources, absences) carry none.
- **Row-Level Security on every table, deny-by-default** (migration `0002`). Supabase grants `anon` full DML over PostgREST, so a table without RLS is world-writable the moment the site is live. Editorial tables carry no policies — the app reads them through Drizzle, which connects as `postgres` and bypasses RLS; user tables carry owner-scoped policies. Never touch user tables through Drizzle.

## Core tables

### `materials`

The central table — one row per aromachemical or natural material.

| Column             | Type                               | Notes                                                                                                                                                           |
| ------------------ | ---------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| id                 | uuid PK                            |                                                                                                                                                                 |
| slug               | text UNIQUE NOT NULL               | URL identifier (e.g. "iso-e-super")                                                                                                                             |
| canonical_name     | text NOT NULL                      | The display name                                                                                                                                                |
| material_type      | enum NOT NULL                      | synthetic / natural / isolate — drives browse filters; the starter list mixes all three and users will expect to filter by it                                   |
| cas_number         | text NULLABLE, INDEXED             | Some naturals lack CAS; allow null. Unique among live non-natural materials (`0011`; DATA-DECISIONS D6)                                                         |
| iupac_name         | text NULLABLE                      |                                                                                                                                                                 |
| smiles             | text NULLABLE                      | Canonical SMILES (PubChem); NULL for naturals/mixtures. Drives rendering, similarity, substructure search                                                       |
| molecular_formula  | text NULLABLE                      |                                                                                                                                                                 |
| identity_source_id | uuid FK → sources NOT NULL         | The record the identity scalars (cas_number, iupac_name, smiles, molecular_formula, molecular_weight) come from — one source per material, cited once.          |
| molecular_weight   | numeric NULLABLE                   |                                                                                                                                                                 |
| created_at         | timestamptz NOT NULL DEFAULT now() |                                                                                                                                                                 |
| updated_at         | timestamptz NOT NULL DEFAULT now() | Bumped when the material's own columns change and when its fingerprint changes (an IFRA row, a hazard), so "recently updated" means what the page shows changed |
| deleted_at         | timestamptz NULLABLE               | Soft delete                                                                                                                                                     |
| content_hash       | text NULLABLE                      | Review gate (`0008`): stored fingerprint of what the page renders (`lib/review/fingerprint.ts`), refreshed by the seed for every live material                  |
| reviewed_hash      | text NULLABLE                      | Review gate: written ONLY by `npm run db:review publish`. Readers see the row only while it equals the fingerprint of what the page renders                     |
| reviewed_at        | timestamptz NULLABLE               | When the maker reviewed it. CHECK: set together with `reviewed_hash` or not at all                                                                              |

### `material_synonyms`

Many synonyms per material — drives search.

| Column       | Type                         | Notes                                                                                                        |
| ------------ | ---------------------------- | ------------------------------------------------------------------------------------------------------------ |
| id           | uuid PK                      |                                                                                                              |
| material_id  | uuid FK → materials NOT NULL |                                                                                                              |
| name         | text NOT NULL                |                                                                                                              |
| synonym_type | enum NOT NULL                | trade_name / iupac / common_name / abbreviation / supplier_name                                              |
| source_id    | uuid FK → sources NOT NULL   | Per row — synonyms come from different documents (PubChem list, TGSC, the IFRA Standard's commercial names). |

Indexes: `(material_id)`; a trigram GIN index on `name` (migration `0001`). Synonyms reach full-text search only through `material_search_view`.

### `families`

Olfactive families and sub-families.

| Column           | Type                        | Notes                                 |
| ---------------- | --------------------------- | ------------------------------------- |
| id               | uuid PK                     |                                       |
| name             | text UNIQUE NOT NULL        | e.g. "Woody", "Amber", "Iso E ambers" |
| slug             | text UNIQUE NOT NULL        |                                       |
| parent_family_id | uuid FK → families NULLABLE | Self-referential for hierarchy        |

### `material_families`

Many-to-many join, in the order of the material's data file. The first family leads: it is the producer's own (data decision D20), and a material page takes its color from it. Read one material's families by `position`, then by name; family pages, counts and filters do not use it.

| Column                               | Type                         | Notes                                                                                                                                                                                                                        |
| ------------------------------------ | ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| material_id                          | uuid FK → materials NOT NULL |                                                                                                                                                                                                                              |
| family_id                            | uuid FK → families NOT NULL  |                                                                                                                                                                                                                              |
| position                             | smallint NOT NULL DEFAULT 0  | The family's index in the file's `families` list, written by the seed (migration `0017`). CHECK `>= 0`. Rows written before `0017`, or by a seed from an older checkout, all hold 0 and read alphabetically, hence no UNIQUE |
| PRIMARY KEY (material_id, family_id) |                              |                                                                                                                                                                                                                              |

### `usage_categories`

IFRA's categories as the Standards print them since the 49th Amendment: 1–12, with 5, 7, 10 and 11 split into subcategories that carry their own limits (migration `0012`). Static reference data, seeded from `usage-categories.json`, which must list exactly the 18 codes in `IFRA_CATEGORY_CODES` (`lib/validation/material-data.ts`).

| Column      | Type              | Notes                                                                                                                                |
| ----------- | ----------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| id          | text PK           | IFRA's code: "1"–"4", "5A"–"5D", "6", "7A", "7B", "8", "9", "10A", "10B", "11A", "11B", "12". CHECK `id ~ '^([1-9]\|1[0-2])[A-D]?$'` |
| name        | text NOT NULL     | The product-type description, without IFRA's "Category N" prefix                                                                     |
| description | text              |                                                                                                                                      |
| sort_order  | smallint NOT NULL | Display order (text codes sort "10A" before "2"); the seed sets it from the code's position in `IFRA_CATEGORY_CODES`                 |

Limits from amendments before the 49th used a different category scheme (QRA1); storing those would need their own codes. The parent rows "5", "7", "10" and "11" that the 1–11 scheme left behind stay in the table unreferenced: the seed never deletes reference rows.

### `material_usage_limits`

Per-material, per-category IFRA limits.

| Column                 | Type                                | Notes                                                                                                                                                                                                                                                   |
| ---------------------- | ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| id                     | uuid PK                             |                                                                                                                                                                                                                                                         |
| material_id            | uuid FK → materials NOT NULL        |                                                                                                                                                                                                                                                         |
| category_id            | text FK → usage_categories NOT NULL |                                                                                                                                                                                                                                                         |
| restriction_type       | enum NOT NULL DEFAULT 'restriction' | restriction / prohibition / specification / no_restriction — without this, NULL max_pct ambiguously means both "unrestricted" and "prohibited". `no_restriction` is IFRA's printed "No Restriction" (often Category 12); CHECK: it carries NULL max_pct |
| max_pct                | numeric NULLABLE                    | NULL = "no numeric limit"; check constraint: 0 ≤ max_pct ≤ 100; prohibitions carry NULL max_pct + restriction_type='prohibition'                                                                                                                        |
| notes                  | text NULLABLE                       |                                                                                                                                                                                                                                                         |
| source_id              | uuid FK → sources NOT NULL          |                                                                                                                                                                                                                                                         |
| ifra_amendment_version | text NOT NULL                       | e.g. "51st"                                                                                                                                                                                                                                             |
| verified_at            | timestamptz NOT NULL                |                                                                                                                                                                                                                                                         |

UNIQUE (material_id, category_id, ifra_amendment_version).

### `chemical_classes`

Structural classes a molecule can belong to — "ester", "macrocyclic ketone", "contains a lactone ring" (migration `0006`). Reference data, seeded from `chemical-classes.json` like `usage_categories` and `hazard_codes`.

| Column      | Type              | Notes                                                                                                                                                      |
| ----------- | ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| slug        | text PK           | URL identifier, e.g. "macrocyclic-ketone"                                                                                                                  |
| name        | text NOT NULL     | Display name                                                                                                                                               |
| smarts      | text NOT NULL     | The SMARTS pattern membership is computed from. Validated by compiling it before any write; an empty pattern is rejected because it matches every molecule |
| description | text NOT NULL     | One line of plain language for the reader                                                                                                                  |
| sort_order  | smallint NOT NULL | Display order; the list is curated, not alphabetical                                                                                                       |

This is a **structural** axis, not an olfactive one — `families` remains the olfactive taxonomy and the two are independent.

### `material_chemical_classes`

Which materials belong to which class.

| Column                                | Type                                | Notes                                                                                                                                                                                                                                      |
| ------------------------------------- | ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| material_id                           | uuid FK → materials NOT NULL        |                                                                                                                                                                                                                                            |
| class_slug                            | text FK → chemical_classes NOT NULL |                                                                                                                                                                                                                                            |
| matched_atoms                         | smallint[] NOT NULL DEFAULT '{}'    | The atoms the class SMARTS matched, every match unioned, as RDKit atom indices (migration `0013`). The material page tints them on the stored drawing when the reader presses the class; the default only covers rows seeded before `0013` |
| rdkit_version                         | text NOT NULL                       | Provenance, exactly as on `material_computed_properties` and `material_similarity`                                                                                                                                                         |
| PRIMARY KEY (material_id, class_slug) |                                     |                                                                                                                                                                                                                                            |

Index: `(class_slug)`, for the `/materials?class=…` filter.

**Not a cited fact and carries no `source_id`.** Membership is a deterministic recomputation from `materials.smiles` and the class's SMARTS, so it is stamped with the RDKit version that produced it (AGENTS.md). It is never authored by hand: the seed derives it, so a data file cannot claim a class the structure does not support. A NULL-SMILES material — a natural or any other mixture — simply has no rows here.

### `material_ifra_absences`

A verified absence of an IFRA Standard, checked against one amendment's complete index (migration `0004`). It lets the page tell "checked: no Standard exists" apart from "not researched", which would otherwise both be zero `material_usage_limits` rows.

| Column                                            | Type                         | Notes                                               |
| ------------------------------------------------- | ---------------------------- | --------------------------------------------------- |
| material_id                                       | uuid FK → materials NOT NULL |                                                     |
| ifra_amendment_version                            | text NOT NULL                | The amendment whose index was searched, e.g. "51st" |
| source_id                                         | uuid FK → sources NOT NULL   | The index document                                  |
| verified_at                                       | timestamptz NOT NULL         |                                                     |
| notes                                             | text NULLABLE                |                                                     |
| PRIMARY KEY (material_id, ifra_amendment_version) |                              |                                                     |

Index: `(material_id)`.

Never overwritten: when a later amendment brings a Standard, its `material_usage_limits` rows sit beside this row as history. Validation refuses a file carrying both a limit and an absence for the same amendment. No limits and no absence means "not researched", and the UI says exactly that.

### `hazard_codes`

GHS reference data, static, seeded once.

| Column      | Type          | Notes                                                        |
| ----------- | ------------- | ------------------------------------------------------------ |
| code        | text PK       | e.g. "H317"                                                  |
| description | text NOT NULL | "May cause an allergic skin reaction"                        |
| category    | text NOT NULL | "Health hazard" / "Physical hazard" / "Environmental hazard" |

### `material_hazards`

Join table.

| Column                                 | Type                            | Notes |
| -------------------------------------- | ------------------------------- | ----- |
| material_id                            | uuid FK → materials NOT NULL    |       |
| hazard_code                            | text FK → hazard_codes NOT NULL |       |
| source_id                              | uuid FK → sources NOT NULL      |       |
| PRIMARY KEY (material_id, hazard_code) |                                 |       |

### `sources`

Citations.

| Column       | Type                                       | Notes                                                                                                                                                                           |
| ------------ | ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| id           | uuid PK                                    |                                                                                                                                                                                 |
| key          | text NULLABLE, UNIQUE (`sources_key_uniq`) | Global identity from the seed input, so one document cited by many materials is one row (migration `0003`). Every live row is keyed; the column is nullable for legacy reasons. |
| type         | enum NOT NULL                              | ifra / sds / pubchem / gsc / perfumer_blog / book / interview / other                                                                                                           |
| url          | text NULLABLE                              |                                                                                                                                                                                 |
| title        | text NOT NULL                              |                                                                                                                                                                                 |
| author       | text NULLABLE                              |                                                                                                                                                                                 |
| published_at | date NULLABLE                              |                                                                                                                                                                                 |
| accessed_at  | timestamptz NOT NULL                       |                                                                                                                                                                                 |
| notes        | text NULLABLE                              |                                                                                                                                                                                 |

Sources resolve by `key` first. The partial unique index `UNIQUE (url) WHERE url IS NOT NULL` remains as the secondary guard — without it the seed pipeline accumulated duplicate rows every run.

### `material_descriptions`

Editorial olfactive descriptions, written by maker.

| Column      | Type                         | Notes                                             |
| ----------- | ---------------------------- | ------------------------------------------------- |
| id          | uuid PK                      |                                                   |
| material_id | uuid FK → materials NOT NULL |                                                   |
| description | text NOT NULL                | 3–6 sentences                                     |
| tenacity    | enum NULLABLE                | low / medium / high / very_high                   |
| projection  | enum NULLABLE                | low / medium / high                               |
| key_facets  | text[] NOT NULL DEFAULT '{}' | e.g. {"velvety","ambery","woody"}                 |
| source_id   | uuid FK → sources NULLABLE   | NULL when written purely from personal experience |
| created_at  | timestamptz NOT NULL         |                                                   |
| updated_at  | timestamptz NOT NULL         |                                                   |
| deleted_at  | timestamptz NULLABLE         |                                                   |

Partial unique index: `UNIQUE (material_id) WHERE deleted_at IS NULL` — one _active_ description per material. Without it, the search view (below) silently emits duplicate rows per material, and the detail page has to arbitrarily pick one.

### `material_cited_odors`

What published sources say a material smells like, in their own words (migration `0015`, the maker's decision of 2026-12-13). One row per source line, shown under the maker's description and apart from it as "What sources say". Never an olfactive description: `material_descriptions` stays the maker's alone, and nothing here is written by us.

| Column      | Type                         | Notes                                                                         |
| ----------- | ---------------------------- | ----------------------------------------------------------------------------- |
| id          | uuid PK                      |                                                                               |
| material_id | uuid FK → materials NOT NULL |                                                                               |
| position    | smallint NOT NULL            | The data file's order; CHECK ≥ 0. The page and the fingerprint follow it      |
| attribution | text NOT NULL                | Who wrote the words, as the source names them, e.g. "dsm-firmenich"           |
| quote       | text NOT NULL                | The words exactly as printed, e.g. "clean musk dry animal sweet"              |
| descriptors | text[] NOT NULL              | Terms taken whole from `quote`, in its order; CHECK cardinality > 0           |
| context     | text NULLABLE                | How the source smelled it, as printed, e.g. "at 1.00 % in dipropylene glycol" |
| source_id   | uuid FK → sources NOT NULL   | A quotation, so citation-mandatory                                            |

Constraints: `UNIQUE (material_id, position)`, which also serves the per-page read, and `UNIQUE (material_id, source_id, quote)`. That every descriptor is printed in its quote, as a whole term and in order, is checked by `lib/validation/material-data.ts` before the seed writes; that the quote is on the cited page is checked by the data repo's `tools/check-citations.py`. The page combines the terms with `lib/cited-odors.ts`, merging only spellings that differ in case or spacing.

### `odor_word_definitions`

What a published source says an odor word means, in its own words (migration `0018`, the maker's decision of 2026-12-20, `docs/proposals/cited-glossary.md`). One row per word and source, shown above that word's list at `/materials?word=` and nowhere on a material page. Never the maker's wording, and never a description of a material.

| Column        | Type                       | Notes                                                                 |
| ------------- | -------------------------- | --------------------------------------------------------------------- |
| id            | uuid PK                    |                                                                       |
| word          | text NOT NULL              | A head word of `lib/odor-words.ts`, e.g. "balsamic"; CHECK lower case |
| position      | smallint NOT NULL          | The data file's order among one word's definitions; CHECK ≥ 0         |
| term          | text NOT NULL              | The entry's heading as the source prints it, e.g. "ANIMAL-LIKE"       |
| quote         | text NOT NULL              | The definition exactly as printed                                     |
| attribution   | text NOT NULL              | Who wrote it, as the source names them, e.g. "IFRA"                   |
| credit        | text NULLABLE              | The line the source's terms of use require beside it, as they word it |
| source_id     | uuid FK → sources NOT NULL | A quotation, so citation-mandatory                                    |
| reviewed_hash | text NULLABLE              | The fingerprint the maker published; NULL until then                  |
| reviewed_at   | timestamptz NULLABLE       | CHECK: set exactly when `reviewed_hash` is                            |

Constraint: `UNIQUE (word, source_id)`, which serves the per-word read and is the seed's upsert key, so a re-seed keeps a row's review.

**Its own review gate.** A definition is public only while `reviewed_hash` equals the fingerprint of the row and its source as they are now (`lib/review/definition-fingerprint.ts`: word, term, quote, attribution, credit and the full citation row; `position` is left out). No copy of that fingerprint is stored: `listPublishedDefinitions` (`lib/db/odor-definitions.ts`), the only public read, recomputes it for the one or two rows of a word. The seed never writes `reviewed_hash`; only `npm run db:review publish-word <word> <fingerprint>` does, with the fingerprint `db:review show-word <word>` printed. A seed that changes a definition, or any file that rewrites its shared source row, hides that definition until it is published again, and no material page with it: the definition is outside every material's fingerprint.

Checked by `lib/validation/material-data.ts` before the seed writes: `word` is its own head word, `term` is a form of it, the quote is within the cap and carries no ellipsis, the source is declared, and a word has at most two definitions. That the quote is on the cited page is the data repo's check.

### `material_origin_steps`

Where a material with no single structure comes from (migration `0016`, the maker's decision of 2026-12-16). Shown where a molecule shows its drawing, on the page and on list cards.

| Column      | Type                         | Notes                                                                                 |
| ----------- | ---------------------------- | ------------------------------------------------------------------------------------- |
| material_id | uuid FK → materials NOT NULL | PK with `kind`                                                                        |
| kind        | enum NOT NULL                | plant / part / product / carrier; the enum's order is the order the page draws        |
| value       | text NOT NULL                | e.g. "Dipteryx odorata", "Bean", "Absolute"; CHECK 1–40 characters, so it fits a card |
| source_id   | uuid FK → sources NOT NULL   | Each step its own: the plant and the dilution are often in different documents        |

Checked by `lib/validation/material-data.ts` before the seed writes: only on a material with a NULL SMILES, and never without a plant and a product.

### `material_constituents`

The molecules IFRA restricts in a mixture, at the share IFRA's annex on contributions from other sources assumes (migration `0016`). Never a full composition and never a measurement; the page says both.

| Column                 | Type                         | Notes                                                                                       |
| ---------------------- | ---------------------------- | ------------------------------------------------------------------------------------------- |
| id                     | uuid PK                      |                                                                                             |
| material_id            | uuid FK → materials NOT NULL |                                                                                             |
| position               | smallint NOT NULL            | The data file's order; CHECK ≥ 0                                                            |
| name                   | text NOT NULL                | As the annex prints it                                                                      |
| cas_number             | text NOT NULL                | Also how the page finds the molecule's own page, when it is read; no FK, nothing stored     |
| share_pct              | numeric NOT NULL             | CHECK above 0, up to 100                                                                    |
| source_id              | uuid FK → sources NOT NULL   | The annex                                                                                   |
| reported_max_pct       | numeric NULLABLE             | A higher figure another source prints; CHECK above `share_pct`, and present with its source |
| reported_max_source_id | uuid FK → sources NULLABLE   |                                                                                             |
| smiles                 | text NULLABLE                | NULL when the name covers several molecules, e.g. "Cresol (unspecified)"                    |
| structure_source_id    | uuid FK → sources NULLABLE   | CHECK present exactly when `smiles` is                                                      |
| svg / rdkit_version    | text NULLABLE                | Drawn by the seed from `smiles`, like `material_structure_drawings`                         |

Constraints: `UNIQUE (material_id, position)` and `UNIQUE (material_id, cas_number)`. Both tables are left out of the review fingerprint when a material has no rows, and the link to a constituent's own page always is.

### `material_usage_guidance`

Practical usage guidance — backs the Usage section beyond IFRA limits. A recommended maximum that is not an IFRA limit goes in `threshold_note`, never in `typical_pct_max` (data repo DATA-DECISIONS D15a).

| Column                  | Type                                | Notes                                                                                                    |
| ----------------------- | ----------------------------------- | -------------------------------------------------------------------------------------------------------- |
| id                      | uuid PK                             |                                                                                                          |
| material_id             | uuid FK → materials NOT NULL UNIQUE | One guidance row per material                                                                            |
| typical_pct_min         | numeric NULLABLE                    | Typical use range as the cited source states it; what it is a share of is not recorded here. CHECK 0–100 |
| typical_pct_max         | numeric NULLABLE                    | CHECK 0–100, ≥ typical_pct_min                                                                           |
| threshold_note          | text NULLABLE                       | Threshold-of-perception note                                                                             |
| dilution_note           | text NULLABLE                       | Common working dilution recommendation                                                                   |
| source_id               | uuid FK → sources NULLABLE          | NULL when from the maker's own bench practice                                                            |
| created_at / updated_at | timestamptz NOT NULL                |                                                                                                          |

### `landmark_uses`

"Material X in Perfume Y" cited references.

| Column       | Type                         | Notes |
| ------------ | ---------------------------- | ----- |
| id           | uuid PK                      |       |
| material_id  | uuid FK → materials NOT NULL |       |
| perfume_name | text NOT NULL                |       |
| house        | text NULLABLE                |       |
| year         | smallint NULLABLE            |       |
| notes        | text NULLABLE                |       |
| source_id    | uuid FK → sources NOT NULL   |       |

Indexes: `(material_id)` (migration `0011`).

## Cheminformatics tables

Backs the cheminformatics features ([cheminformatics.md](./cheminformatics.md)). Design notes:

- **`smiles` is nullable** — naturals are mixtures with no single structure; every cheminformatics feature simply skips NULL-SMILES materials.
- **Class membership is precomputed** (`material_chemical_classes`, above); only arbitrary SMARTS patterns run client-side, on `/structure`, and need no schema.
- **Provenance for computed rows is the tool version, not a `source_id`** — the values are deterministic recomputations; `rdkit_version` records exactly what produced them.
- **Model predictions never touch `material_descriptions`** — they live in their own table, carry a `model_version`, and render only inside a clearly-labeled experimental module.

### `material_computed_properties`

| Column           | Type                    | Notes                            |
| ---------------- | ----------------------- | -------------------------------- |
| material_id      | uuid PK, FK → materials | One row per material with SMILES |
| logp             | numeric NULLABLE        | Crippen logP                     |
| tpsa             | numeric NULLABLE        | Topological polar surface area   |
| heavy_atom_count | int NULLABLE            |                                  |
| rdkit_version    | text NOT NULL           | Provenance                       |
| computed_at      | timestamptz NOT NULL    |                                  |

### `material_structure_drawings`

The 2D structure diagram, drawn by the seed (`scripts/draw.ts`) and inlined by the material page (migration 0009). Derived from `materials.smiles`, never authored. Part of `MaterialDetail`, so it is covered by the review fingerprint: a redraw (a new SMILES or a new RDKit version) hides the page until it is reviewed again.

| Column        | Type                    | Notes                                                                                          |
| ------------- | ----------------------- | ---------------------------------------------------------------------------------------------- |
| material_id   | uuid PK, FK → materials | One row per material with SMILES                                                               |
| svg           | text NOT NULL           | Inline-ready markup, narrowed to the allowlist in `lib/structure/svg.ts`; CHECK `<svg …</svg>` |
| rdkit_version | text NOT NULL           | Provenance                                                                                     |
| drawn_at      | timestamptz NOT NULL    |                                                                                                |

### `material_conformers`

One computed low-energy 3D conformer per material, for the "View in 3D" model (migration 0014). Computed by the seed (`scripts/conformer.ts`) with OpenChemLib from `materials.smiles`, never authored. Mixtures, macrocycles and molecules with more than five rotatable bonds have no row. Part of `MaterialDetail` (`conformer`), so it is covered by the review fingerprint, except that a material with no conformer hashes as it did before the field existed (`lib/review/fingerprint.ts`).

| Column              | Type                    | Notes                                                                       |
| ------------------- | ----------------------- | --------------------------------------------------------------------------- |
| material_id         | uuid PK, FK → materials | One row per material with a model                                           |
| molfile             | text NOT NULL           | V2000, explicit hydrogens, ångströms; CHECK contains `V2000` and `M  END`   |
| smiles              | text NOT NULL           | The SMILES it was computed from; the seed recomputes when it changes        |
| openchemlib_version | text NOT NULL           | Provenance; the seed recomputes when it changes                             |
| method              | text NOT NULL           | Search and force field (`METHOD` in the script); recomputed when it changes |
| computed_at         | timestamptz NOT NULL    |                                                                             |

### `material_similarity`

Precomputed top-N (N≈10) Tanimoto neighbors per material, refreshed by the seed pipeline.

| Column                                         | Type                | Notes                                    |
| ---------------------------------------------- | ------------------- | ---------------------------------------- |
| material_id                                    | uuid FK → materials |                                          |
| similar_material_id                            | uuid FK → materials | CHECK material_id <> similar_material_id |
| tanimoto                                       | numeric NOT NULL    | CHECK 0–1; Morgan/ECFP4 fingerprints     |
| rdkit_version                                  | text NOT NULL       |                                          |
| PRIMARY KEY (material_id, similar_material_id) |                     |                                          |

### `odor_predictions`

Output of the structure–odor experiment. Experimental, clearly labeled in the UI, regenerable wholesale.

| Column        | Type                         | Notes                                          |
| ------------- | ---------------------------- | ---------------------------------------------- |
| id            | uuid PK                      |                                                |
| material_id   | uuid FK → materials NOT NULL |                                                |
| descriptor    | text NOT NULL                | The model's label space, e.g. "woody", "musky" |
| probability   | numeric NOT NULL             | CHECK 0–1                                      |
| model_version | text NOT NULL                | e.g. "sor-v0.1"                                |
| created_at    | timestamptz NOT NULL         |                                                |

UNIQUE (material_id, descriptor, model_version).

## User tables

### `users`

Managed by Supabase Auth; the schema is theirs. `db/schema.ts` declares a stub of `auth.users` only so the cascade foreign keys can be written; nothing reads through it. The caller's identity comes from `supabase.auth.getClaims()` (reads) or `getUser()` (sensitive writes).

### `user_saved_materials`

Bookmarks. RLS-protected.

| Column                             | Type                                   | Notes                                                                    |
| ---------------------------------- | -------------------------------------- | ------------------------------------------------------------------------ |
| user_id                            | uuid FK → auth.users ON DELETE CASCADE | Cascade makes Supabase account deletion actually delete user data (GDPR) |
| material_id                        | uuid FK → materials NOT NULL           |                                                                          |
| created_at                         | timestamptz NOT NULL                   |                                                                          |
| PRIMARY KEY (user_id, material_id) |                                        |                                                                          |

RLS policy: SELECT/INSERT/DELETE allowed only when `auth.uid() = user_id`. No UPDATE policy: a bookmark is added or removed, never edited.

### `user_notes`

Free-text private notes per material.

| Column      | Type                                            | Notes                                                                     |
| ----------- | ----------------------------------------------- | ------------------------------------------------------------------------- |
| id          | uuid PK                                         |                                                                           |
| user_id     | uuid FK → auth.users NOT NULL ON DELETE CASCADE |                                                                           |
| material_id | uuid FK → materials NOT NULL                    |                                                                           |
| body        | text NOT NULL, CHECK char_length(body) <= 4000  | Same cap as `NOTE_MAX_LENGTH`; the CHECK binds Data API writes too (0010) |
| created_at  | timestamptz NOT NULL                            |                                                                           |
| updated_at  | timestamptz NOT NULL                            |                                                                           |

UNIQUE (user_id, material_id) — one note per user per material.
RLS: SELECT/INSERT/DELETE as above, plus UPDATE with the same check in both `USING` and `WITH CHECK`, so a note cannot be re-pointed at another user.

## Operational tables

These back the planned correction form and admin dashboard ([overview.md](./overview.md#v1-scope-and-status)).

### `correction_submissions`

For the planned "submit a correction" form. **A placeholder:** RLS is on with no policies, and no code reads or writes it yet; corrections go by email until the form ships.

| Column      | Type                         | Notes                                  |
| ----------- | ---------------------------- | -------------------------------------- |
| id          | uuid PK                      |                                        |
| material_id | uuid FK → materials NULLABLE | NULL for general/site-wide corrections |
| email       | text NULLABLE                | Optional contact for follow-up         |
| body        | text NOT NULL                | The suggested correction               |
| status      | enum NOT NULL DEFAULT 'new'  | new / accepted / rejected              |
| created_at  | timestamptz NOT NULL         |                                        |

### `search_queries`

Drives the admin dashboard's "search count" and "top searches." Privacy-deliberate: no user_id, no IP, no session key — just the query string.

| Column       | Type                 | Notes                                                      |
| ------------ | -------------------- | ---------------------------------------------------------- |
| id           | uuid PK              |                                                            |
| query        | text NOT NULL        | Normalized (lowercased, trimmed)                           |
| result_count | int NOT NULL         | 0 = a miss — the most useful signal for synonym-table gaps |
| created_at   | timestamptz NOT NULL |                                                            |

Retention: rows are kept indefinitely. A ~90-day purge job was intended but does not exist (no `pg_cron`, no job). `/privacy` says exactly that rather than promising a retention period nothing enforces; both need updating together when the job lands.

## Search infrastructure

### Extension: `pg_trgm`

`CREATE EXTENSION IF NOT EXISTS pg_trgm;` (one click on Supabase). Trigram GIN indexes on `materials.canonical_name` and `material_synonyms.name` serve ranking rule 3 (the `ILIKE 'q%'` prefix leg, from three characters up; shorter prefixes scan the published rows) and give typo tolerance ("galoxolide" still finds galaxolide) — FTS alone cannot do either.

### Materialized view: `material_search_view`

Joins materials + synonyms + descriptions into a unified searchable corpus.

Design notes (each fixes a real failure mode):

- **`'simple'` config for names/synonyms, `'english'` only for descriptions.** English stemming mangles trade names — they aren't English words and must match verbatim.
- **CAS numbers are _not_ in the vector.** The `'english'`/`'simple'` tokenizers split `54464-57-2` unpredictably; CAS search is an exact-match short-circuit on the indexed `cas_number` column (rule 0 below; `isCasNumber` in `lib/search/normalize.ts`, `findByCasNumber` in `lib/db/search.ts`).
- **Synonyms and descriptions aggregate in lateral subqueries**, not a flat `GROUP BY` join — joining both tables directly cross-multiplies rows when a material has several synonyms and more than one description row.
- **A plain unique index on `id` is mandatory** — `REFRESH MATERIALIZED VIEW CONCURRENTLY` refuses to run without one.
- **The view filters only `deleted_at`.** The review gate is applied at query time (`materialIsPublishedAs('m')` in `lib/db/search.ts`), so an unpublished material never matches.
- **Closed to the Data API.** A view cannot carry RLS, so migration `0007` revokes all access from `anon` and `authenticated`. Any migration that drops and recreates the view must repeat the `REVOKE`.

```sql
CREATE MATERIALIZED VIEW material_search_view AS
SELECT
  m.id,
  m.slug,
  m.canonical_name,
  m.cas_number,
  -- weights: name = A, synonyms = B, description = C
  setweight(to_tsvector('simple', m.canonical_name), 'A') ||
  setweight(to_tsvector('simple', coalesce(syn.names, '')), 'B') ||
  setweight(to_tsvector('english', coalesce(d.description, '')), 'C') AS weighted_vector
FROM materials m
LEFT JOIN LATERAL (
  SELECT string_agg(s.name, ' ') AS names
  FROM material_synonyms s
  WHERE s.material_id = m.id
) syn ON true
LEFT JOIN LATERAL (
  SELECT d.description
  FROM material_descriptions d
  WHERE d.material_id = m.id AND d.deleted_at IS NULL
  ORDER BY d.updated_at DESC
  LIMIT 1
) d ON true
WHERE m.deleted_at IS NULL;

CREATE UNIQUE INDEX ON material_search_view (id);  -- required for REFRESH ... CONCURRENTLY
CREATE INDEX ON material_search_view USING GIN (weighted_vector);
```

Refresh: editorial data only changes via the seed script in v1, so refresh is one statement at the end of the seed run — no triggers, no debouncing needed yet.

### Search ranking rules

0. Exact match on `cas_number` → immediate top, short-circuit. A "CAS No." label, zero-padding and typographic dashes are removed first (`parseCasNumber`)
1. Exact match on `canonical_name`, punctuation aside → top
2. Exact match on a synonym, punctuation aside → second
3. Prefix match on `canonical_name` or a synonym, or trigram similarity ≥ 0.3 on the name or a synonym → third (a canonical-name prefix scores above a synonym prefix, and both above a trigram-only hit)
4. No name matched: the olfactive family's name, then a word a cited source uses for the smell (both from three characters), then a full-text match weighted by `setweight` (A > B > C) → remainder. The row says which family or source word it was; a source's word is never shown as the maker's
5. Tie-break: most recently updated material first, then id. A candidate matching no rule is dropped.

"Punctuation aside" is `nameKey` (`lib/search/normalize.ts`) and its SQL twin `nameKeySql` (`lib/db/search.ts`): case, ®/™, spaces, hyphens and accents are ignored and Greek letters are spelled out, so "ambrox super" is "AMBROX® SUPER" and "β-ionone" is "beta ionone". Locant breaks ("1,2-" against "12-") and optical signs ("(+)-" against "(-)-") are kept, because without them two compounds would share a key. Spelling variants therefore need no synonym rows. A result reached through a synonym says which one ("matched: Timbersilk"), typos and prefixes included.

Rule 0 lives in `lib/search/index.ts`; rules 1–5 in `lib/search/rank.ts`, with Vitest cases for each. Log every query + result count to `search_queries` — zero-result queries are the to-do list for the synonym table.

## Schema decisions and rationale

- **Why slugs not IDs in URLs:** human-readable, SEO-friendly, stable across DB resets, support natural redirects.
- **Why mandatory `source_id`:** the entire project's value proposition is "every fact has a citation." Encoding that in the schema rather than convention is good engineering.
- **Why versioned IFRA limits:** standards change with each amendment. Old standards must remain queryable. Never overwrite — insert new rows with new amendment version.
- **Why soft deletes only on editorial content:** users can hard-delete their own data (GDPR); editorial content keeps history for audit and recovery.
- **Why text array for `key_facets` instead of join table:** facets are tags, not entities. They don't need their own lifecycle. A PostgreSQL array handles this (no index yet; add a GIN index if facets become a filter).
- **Why predictions live apart from descriptions:** the editorial layer is the product's trust anchor. Model output carries its own provenance (`model_version`), renders only as labeled-experimental, and can be regenerated or withdrawn wholesale without touching human-written content.
- **Why computed properties have `rdkit_version` instead of `source_id`:** they aren't cited facts, they're deterministic recomputations — the honest provenance is the exact tool that produced them.

## Deferred schema work

Facts the first materials produced that the schema cannot hold yet. Each has
an interim rule in the data repository's `DATA-DECISIONS.md`, which owns the
list (backlog S2–S5; S1, IFRA subcategories, shipped as migration `0012`):

- **S2.** Physical properties and registry identifiers (FEMA, JECFA, EC,
  UNII, substantivity). Interim: source `notes` and the dossier (D18).
- **S3.** A citation per `usage_guidance` field.
- **S4.** Hazard absences and notifier share. Interim: store majority GHS
  classifications only (D14a).
- **S5.** A `recommended_max_pct` field. Interim: `threshold_note` (D15a).

Adding any of these to what a material page renders changes every review
fingerprint.
