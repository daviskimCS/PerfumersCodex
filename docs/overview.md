# Overview and scope

## What it is

A curated, citation-driven aromachemical reference for working perfumers: one
searchable place for the identity, safety data, olfactive character, usage
guidance and landmark uses of the materials used in modern perfumery.

## Why it exists

A perfumer checking one material today keeps five to eight tabs open: IFRA's
Standards, a supplier page, The Good Scents Company, Fragrantica, an SDS PDF.
The information is scattered, often unsourced and often out of date.

What sets this one apart:

- **Citation-driven.** Every cited fact links to its source, and the schema
  refuses a fact row without one.
- **Structure-aware.** 2D structures, structural similarity and substructure
  search: a search axis the free perfumery references lack.
- **Curated, not aggregated.** A small set of deeply cited materials, with
  olfactive descriptions written from bench experience.
- **Open.** MIT code, CC BY-SA data ([licensing.md](./licensing.md)).

## Who it is for

- **Primary:** indie perfumers working with aromachemicals, from serious
  hobbyists to small commercial brands.
- **Secondary:** perfumery students, fragrance writers, newcomers who want a
  trustworthy starting point.

## What it is not

- Not a substitute for the IFRA Standards: it links to them.
- Not a marketplace, supplier directory or perfume-rating site.
- Not comprehensive: quality over coverage.
- Not a formulation log (v2).

## v1 scope and status

| Area                                                                                   | Status                                                              |
| -------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| Search: names, synonyms, trade names, IUPAC, CAS short-circuit, typo tolerance         | Built                                                               |
| Material pages: identity, safety (IFRA, GHS), olfactive, usage, landmark uses, sources | Built                                                               |
| The limit for the reader's own IFRA category, and what it allows in a concentrate      | Built; the choice stays in the browser                              |
| Browse by odor word, olfactive family and structural class (`/materials`)              | Built; the words are the sources' own                               |
| Materials in order of IFRA limit for one product category (`/materials?sort=limit`)    | Built; one without a percentage goes in a labelled group            |
| Materials with no IFRA Standard and no GHS codes (`/materials?recorded=…`)             | Built; says it is not a statement that a material is safe           |
| 2D structures, similar materials, computed properties                                  | Built                                                               |
| Class highlights on the 2D drawing; View in 3D (conformer computed at seed time)       | Built                                                               |
| Arbitrary SMARTS search (`/structure`)                                                 | Built                                                               |
| Volatility map: molecular weight against computed logP (`/volatility`)                 | Built                                                               |
| What sources say: cited odor descriptors, quoted and combined (migration 0015)         | Built; live since 2026-12-14                                        |
| Where a mixture comes from, and the restricted molecules in it (migration 0016)        | Built; migration live (2026-12-18), data not seeded yet             |
| Odor map: materials placed by the words their sources share (`/odor-map`)              | Built; groups appear as more materials are published                |
| IFRA amendments compared, by the reader's category and saved materials (`/ifra`)       | Built; the first comparison appears with the 52nd Amendment's rows  |
| Two to four materials side by side, each figure and word cited (`/compare`)            | Built                                                               |
| Accounts: bookmarks, private notes, export, change email/password, deletion            | Built                                                               |
| Google sign-in                                                                         | Built, dormant until the provider is configured                     |
| Privacy policy and terms                                                               | Built; the maker reviewed both on 2026-12-14                        |
| Review gate (nothing public until the maker publishes it)                              | Built                                                               |
| Rate limiting on sign-up, sign-in and search                                           | Sign-in forms: built, dormant until configured. Search: not built   |
| Structure–odor experiment (labelled, model-versioned predictions)                      | Not built; the table and the labelled module exist                  |
| Admin dashboard, submit-a-correction form                                              | Not built; the tables exist                                         |
| Error monitoring                                                                       | Not built                                                           |
| Analytics                                                                              | Vercel Web Analytics (cookieless, no IPs)                           |
| Corpus                                                                                 | 35–50 materials at launch; launch publishes the first reviewed ones |

## Deferred to v2 (no commitment)

- **Personal layer:** formulation logs, stock tracking, session journal.
- **Community:** trusted contributors, per-material discussion.
- **Discovery:** pairings, accord views.
- **v1.1:** an MCP server exposing the reference to LLM clients.
- **Later:** embeddings / pgvector retrieval, internationalization, native
  app, a bench companion device.

## Decisions

- **Bookmarks and notes are the only personal features in v1.** Public
  sign-up with nothing to sign up for is pointless; the full personal layer
  would triple the scope and needs a phone-first design.
- **Cheminformatics is in v1.** Similarity, substructure search and
  rendering are deterministic (nothing to hallucinate), absent from the free
  references, and cheap to serve. The structure–odor experiment is the
  opposite bet: a mediocre model is the likely outcome, so the deliverable is
  the published evaluation, not the predictions ([cheminformatics.md](./cheminformatics.md)).
- **Curated, not comprehensive.** Fifty fully cited materials beat five
  hundred shallow ones; coverage can grow after launch.
- **English only.** Shared components avoid hard-coded English where it is
  cheap, but there is no localization pipeline.
