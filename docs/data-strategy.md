# Data strategy

The curated, cited dataset is the project; the code is replaceable.

## Principles

- **Quality over coverage.** Fifty deeply cited materials beat five hundred
  shallow ones.
- **Every fact row has a source.** Identity, synonyms, IFRA limits, verified
  IFRA absences, GHS hazards and landmark uses each require a `source_id`
  (`NOT NULL` in the schema).
- **Olfactive descriptions are the maker's own,** written from bench
  experience. They may be uncited; they are never generated. What sources say
  a material smells like is shown apart from them, quoted and cited, never
  reworded (`material_cited_odors`, [database-schema.md](./database-schema.md)).
- **Regulatory data is versioned.** IFRA rows carry their amendment and a
  verification time, and a new amendment adds rows beside the old ones.
  `/ifra` compares them (`lib/ifra/changes.ts`). A missing row never reads as
  "unchanged": an older Standard counts as carried into an amendment only if
  it was verified on or after the day IFRA notified that amendment, which is
  the `published_at` of the amendment's cited index.
- **Nothing reaches readers unreviewed.** The maker publishes each material
  page through the review gate ([database-schema.md](./database-schema.md)).

## How material data is produced

Material files live in the separate data repository (`PerfumersCodexData`):
one JSON file per material, validated by `lib/validation/material-data.ts`,
plus a dossier recording every fact with its URL and a verbatim quote.

Cited facts are researched by AI agents from primary sources. Each fact is
then re-fetched by two independent checker agents told to refute it; a fact
is stored only if both confirm it, and dropped facts are recorded in the
dossier with the reasons. The checkers also judge every source line (title,
author, date, address) and every sentence the page will print. Nothing comes
from model memory. A script compares the result with its sources again before
every seed and once a month. The maker then reviews the rendered page and
publishes it. The whole method, with the brief each agent gets, is the data
repo's `method/README.md`. How facts are represented (one CAS for an isomer
mixture, majority GHS classifications only, and so on) is its
`DATA-DECISIONS.md`.

## Data layers

| Layer                                                | Source                                  | Treatment                                             |
| ---------------------------------------------------- | --------------------------------------- | ----------------------------------------------------- |
| Identity (CAS, IUPAC, formula, weight, SMILES)       | PubChem, registries, manufacturers      | Cited, one identity source per material               |
| Computed (drawings, classes, similarity, properties) | RDKit                                   | Recomputed, stamped with `rdkit_version`, no citation |
| Regulatory (IFRA, GHS)                               | IFRA Standards, ECHA, SDSs              | Facts entered and linked, never republished verbatim  |
| Olfactive (description, families, facets)            | The maker                               | Original writing                                      |
| Landmark uses                                        | Interviews, books, perfumer disclosures | Hand-curated, cited                                   |
| Personal (bookmarks, notes)                          | Readers                                 | Private to each account, RLS-enforced                 |

## Source-by-source

- **IFRA Standards** are copyrighted and IFRA enforces against republication.
  Enter the numbers (facts are not copyrightable), link the official
  Standard, stamp the amendment, never copy tables or rehost PDFs, never
  imply the site replaces the Standards. The 51st Amendment is current; the
  52nd is expected in mid-January 2027, after which every limit and
  every verified absence is re-checked and new rows are added.
- **GHS / SDS:** H-codes are a public standard. Store only the CLP-coded,
  majority classification and link the source.
- **Olfactive text elsewhere** (The Good Scents Company, Fragrantica,
  Basenotes, supplier copy) is copyrighted or marketing; it is quoted in the
  dossiers as research, never republished as the description.
- **Landmark uses:** a short list of well-documented examples, each cited.
  Not Fragrantica's coverage.
- **Pricing:** not in v1.
- **Structure–odor training data** stays under its own licence, outside the
  CC BY-SA dataset.

## Per-material target

Identity with at least three synonyms; IFRA limits for every category (or a
verified absence); GHS hazards; the maker's description (3–6 sentences),
family, tenacity, projection and 3–5 facets; typical use range, threshold and
dilution notes; 2–4 cited landmark uses.

## Adding a landmark use

A landmark use says "this material is in this perfume", so it needs a page or
a book that says exactly that. None is recorded yet.

1. **Choose the perfume and find the evidence.** Good sources are the house's
   or perfumer's own words, the producer of the material, a book, or a named
   interview. A note pyramid, a shop listing, a fragrance database or a forum
   is not evidence: it says what a perfume smells like, not what is in it.
2. **Open the source and read the sentence.** Store only what it prints. If it
   names the perfume but not the launch year, `year` is `null` unless the
   source cited for the row prints it. Doses in particular vary between
   accounts of the same perfume.
3. **Edit `<slug>.json` in the data repository:** one entry in `sources`, one
   in `landmark_uses`, joined by the source's key.

   ```json
   "sources": [
     {
       "key": "escentric-molecules-about",
       "type": "other",
       "title": "About Escentric Molecules",
       "url": "https://www.escentric.com/pages/about-escentric-molecules",
       "author": "Escentric Molecules",
       "published_at": null,
       "accessed_at": "2026-12-16T04:30:00Z",
       "notes": null
     }
   ],
   "landmark_uses": [
     {
       "perfume_name": "Molecule 01",
       "house": "Escentric Molecules",
       "year": null,
       "notes": "Made solely from Iso E Super.",
       "source_key": "escentric-molecules-about"
     }
   ]
   ```

   Add to the existing lists rather than replacing them. `type` is
   `interview`, `book`, `perfumer_blog` or `other` here; a book has
   `"url": null`, its writer in `author` and the page number in `title`. The
   landmark row's `notes` is printed on the page, so write it for readers.

4. **Check, seed, publish.** Run `python3 tools/check-citations.py <slug>` in
   the data repository, then back up, seed and review as for any other change.
   The page is hidden until the maker publishes it again.

Two to four per material is enough. The page sorts them by year,
then name, with undated ones last.

## Anti-patterns

- Scraping Fragrantica.
- Auto-generating descriptions, or presenting a model prediction as one.
- Skipping a citation because a fact is "obvious".
- Growing the corpus faster than it can be reviewed.
