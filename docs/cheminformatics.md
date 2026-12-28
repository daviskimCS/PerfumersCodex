# Cheminformatics and the structure–odor experiment

Every discrete-molecule material carries a SMILES string from PubChem.
Naturals are mixtures and carry none, and every feature below skips a
NULL-SMILES material rather than erroring.

## What is built

- **2D structures.** The seed draws each structure with RDKit.js in Node
  (`scripts/draw.ts`), stores the SVG in `material_structure_drawings` with
  its `rdkit_version`, and the material page inlines it in the server render.
  Readers never download the 6.6 MB WebAssembly to see a picture that only
  changes when the seed runs.
- **3D model ("View in 3D").** The seed computes one low-energy conformer per
  material in Node with OpenChemLib (`scripts/conformer.ts`: up to 20
  candidates from its torsion database with a fixed seed, each minimised with
  MMFF94s+, lowest energy kept, explicit hydrogens, turned broadside to the
  reader) and stores the molfile in `material_conformers` with its
  `openchemlib_version`. Every stereocentre and double bond the SMILES
  specifies is read back from the 3D coordinates and compared before the
  model is stored, so it can never show the wrong isomer. A stored conformer is
  kept, not recomputed, while its SMILES, toolkit version and method are
  unchanged, so a Node upgrade cannot move a coordinate and hide a reviewed
  page. Macrocycles (a ring of 12 or more atoms, such as Civetone) and
  molecules with more than five rotatable bonds get no model: one shape of a
  floppy molecule would mislead, so their pages show no button. The page
  loads 3Dmol.js only when the reader presses the button and labels the model
  "one computed low-energy shape, not the only one". OpenChemLib is a
  development dependency of the seed and never reaches a browser.
- **Structural classes.** "Ester", "macrocyclic ketone", "contains a lactone
  ring". Each class is a SMARTS pattern in the data repo's
  `chemical-classes.json`; the seed computes membership
  (`scripts/classify.ts`) into `material_chemical_classes`, stamped with
  `rdkit_version`. Browsing is a SQL filter on `/materials?class=…`: server
  rendered, shareable, works without scripting, composes with `?family=`.
  Membership is derived, never authored, so a data file cannot claim a class
  its structure does not support. Two measured traps: an empty pattern
  compiles to a valid query that matches nothing, so validation rejects it;
  ring-size queries (`[r{12-}]`) do work in RDKit.js, which is what makes
  "macrocyclic" expressible. The seed also keeps the atoms each class
  matched, so on a material page each class under the drawing is a toggle
  that tints the bonds and labels that earned it (`lib/structure/highlight.ts`);
  the stored drawing never changes. Ester and lactone name their atoms by
  element (`#6`, `#8`), because RDKit perceives coumarin's pyranone ring as
  aromatic and an aliphatic `C`/`O` pattern missed it.
- **Arbitrary SMARTS search.** `/structure` lazy-loads RDKit.js in the
  browser for a pattern the reader types, the one case that cannot be
  precomputed. Without scripting or the WebAssembly it falls back to the
  precomputed class links. Withdrawn for now (2026-12-20): the route is
  deleted and redirects to `/materials`; the components stay in
  `components/structure-search/` (AGENTS.md says how to restore it).
- **Similar materials and computed properties.** Tanimoto similarity over
  Morgan fingerprints, and logP, TPSA and heavy-atom count as
  volatility-adjacent context (never presented as measured fact). The page
  hides matches below 0.3 as noise and says so, and drops neighbours that are
  not published, so a page with no published neighbour at 0.3 or above has no
  section at all. What logP means is explained once, at `/about/reading#logp`; the
  material page's info panel and the volatility map summarize it and link
  there.
- **Volatility map.** `/volatility` plots every published material with a
  structure by molecular weight (cited, from the identity record) against
  computed logP: an SVG drawn on the server, no chart library, that pans and
  zooms in the browser (`components/maps/map-frame.tsx`, shared with the odor
  map), each dot in the color of its material's first family, with a table of
  the same points. The copy calls it a proxy for top, heart and
  base, not a measurement. Each plotted value is already in its own
  material's reviewed record, so the page adds no fingerprint field; for the
  same reason it is linked from a material page (`?highlight=<slug>`), never
  embedded in one.
- **Odor map.** `/odor-map` lays published materials out with UMAP over their
  cited odor words, not their fingerprints: molecules built alike often smell
  unlike, naturals have no fingerprint at all, and structural neighbours are
  already on the material page. Each material is a vector of its sources'
  words (more weight for more sources, less for a word many materials carry),
  compared by cosine distance. `lib/odor-map/umap.ts` is the algorithm written
  out, seeded and deterministic; it runs on the server in about 70 ms for
  fifty materials and again only when the published set or its quotes change.
  Groups come from average-linkage clustering of the distances, never of the
  drawing. On the fifty materials of December 2026 the flat layout kept most
  neighbourhoods (trustworthiness about 0.9 at five neighbours), but some groups
  are stretched, which is why the page says to read the words.

## Provenance

Computed values carry the RDKit version that produced them instead of a
citation: they are deterministic recomputations, not cited facts.

Computed properties (Crippen logP, TPSA, heavy atoms) are derived by the
seed for every material with a SMILES (`scripts/properties.ts`), from the same
RDKit load that classifies and draws. logP is rounded to four places and TPSA
to two, which reproduces exactly the values the old research script wrote for
Iso E Super, Javanol and Civetone, so a re-seed leaves their reviewed
fingerprints unchanged (`scripts/properties.test.ts` holds that). A data file
may still carry a `computed_properties` block; the seed refuses one that
disagrees with what it computes.

Similarity arrives precomputed in the data files; the seed only writes it.
`tools/similarity.cjs` in the data repository computes it for every material
with a SMILES: Tanimoto over Morgan fingerprints (radius 2, 2048 bits,
chirality off), rounded to four places, with RDKit.js loaded from this
repository's `node_modules` so its version matches the seed's. It reproduces the
values the original, uncommitted script stored for Iso E Super, Javanol and
Civetone. Rerun it whenever a structured material is added, because every file
lists every other structured material. The stored rows carry only
`rdkit_version`, so the parameters live in that script: changing them would
change the numbers under the same stamp.

## Structure–odor experiment (not built)

A fingerprint → odor-descriptor classifier trained on public labelled
datasets (Leffingwell, GoodScents-derived), whose licences must be reviewed
before use and which are never redistributed as project data.

The deliverable is the evaluation, not the model: olfaction is the hardest
modality in ML, the datasets are small and noisy, and structure–odor cliffs
are real, so a mediocre model is the likely outcome.

- Held-out split first; per-descriptor AUROC/F1, not one flattering
  aggregate; a written failure analysis.
- Predictions go in `odor_predictions` with a `model_version` and render only
  in the clearly labelled experimental module
  (`components/material/odor-predictions.tsx`, already built, showing nothing
  until rows exist), never mixed with `material_descriptions`.

## Evaluation discipline

Search is held to the same standard: a gold set of query → expected-material
pairs (`lib/search/gold-set.ts`) asserted in Vitest, and zero-result
production queries feed it.

## Deferred

| Item                                             | When                                              |
| ------------------------------------------------ | ------------------------------------------------- |
| MCP server exposing the reference to LLM clients | v1.1                                              |
| Embeddings / pgvector retrieval                  | When the corpus outgrows FTS + trigram + synonyms |
