# Proposal: a cited glossary of odor words

Status: accepted by the maker, 2026-12-20, with the answers recorded under
"Decisions" below. The table, the seed and the review gate are built
(migration 0018); no definition has been collected. Two things were built
differently from section 2 and section 4: there is no `content_hash` column,
because the one read recomputes the fingerprint, and there is a nullable
`credit` column for the line a source's terms require. The rules now live in
`AGENTS.md`, "Cited glossary".

**In short:** show a published definition of an odor word, quoted exactly and
cited, at the top of that word's list (`/materials?word=`), behind its own
review gate, starting with the 27 descriptor terms IFRA defines. Keep it out
of the open scent band.

## 1. Where definitions would come from

Opened and read on 2026-12-20:

| Source                                                                                                | What it prints                                                                                                                                                                                |
| ----------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| IFRA, _Fragrance Ingredient Glossary_, April 2020 (PDF under `ifrafragrance.org/docs/`)               | "Decoding the glossary" defines its 27 primary descriptor terms, one to three sentences each. In copyright; its terms require a set credit to IFRA and speak of use by the fragrance industry |
| PerfumersWorld, "Glossary Perfumery Terms" (`perfumersworld.com/glossary.php`)                        | 148 entries by a perfumery school and supplier, no byline; about twenty are odor words                                                                                                        |
| Bois de Jasmin, "Speaking Perfume: A–Z of Common Fragrance Descriptions", signed Victoria, 2012-02-03 | About thirty entries, many defined by naming commercial perfumes. The live page refused a script (511); read in the Internet Archive capture of 2024-12-13                                    |

Opened, and not usable: Wiktionary ("ketonic" and "lactonic" carry only the
chemical sense); The Good Scents Company's descriptor pages (no definitions);
the Now Smell This and Frederic Malle glossaries (ingredients, trade terms).
Not opened: Merriam-Webster (403) and printed books (Arctander, Calkin and
Jellinek). I found no glossary from any producer. `ifrafragrance.org/glossary`
answered 404, so April 2020 may not be IFRA's newest edition.

**Nothing I opened defines "ketonic", "waxy", "oily", "warm", "clean" or
"natural" as a smell.** A word with no qualifying definition gets none.

Collection rules, for a new `method/glossary.md` modelled on D21:

1. Only an entry headed by the word. Never a sentence that merely uses it,
   never a general dictionary.
2. Read at the address of whoever wrote it, fetched that day and saved. No
   relay sites.
3. `term` is the entry's heading as printed. `quote` is the whole entry, or
   its opening whole sentences, exactly as printed: no ellipsis, no stitching.
4. An entry serves a word only when `headWord(term)` is that word. No agent
   decides that a definition of one word serves another.
5. At most two per word, a trade body's first. A second checker reads each
   against the saved page, as does `tools/check-citations.py`.

## 2. Data shape

A new table, `odor_word_definitions`, editorial (RLS on, no policies):

| Column                          | Notes                                            |
| ------------------------------- | ------------------------------------------------ |
| `word`                          | The head word of `lib/odor-words.ts`, lower case |
| `position`                      | Order in the data file; UNIQUE with `word`       |
| `term`                          | The entry's heading as printed ("ANIMAL-LIKE")   |
| `quote`                         | The definition exactly as printed                |
| `attribution`                   | Who wrote it, as the source names them           |
| `source_id`                     | NOT NULL, FK to `sources`; UNIQUE with `word`    |
| `content_hash`, `reviewed_hash` | The review gate of section 4                     |

`npm run db:seed` reads one data-repo file (`glossary/odor-words.json`). One
Zod schema refuses a `word` that is not its own head word, a `term` whose head
word is another word, a quote over the cap and an undeclared source.

The migration adds only this table, so the code already live keeps working.
Its pull request is a draft that says so in its first line; the maker backs up
and applies it, and only then is it marked ready. `lib/types.ts` is
contract-locked, so the new shape goes into `docs/database-schema.md` first.

## 3. Where it would show

| Option                                  | What it takes                                                                                                                                                                                                                                                                                                                                                                        |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| (a) The open scent band                 | The definition joins `MaterialDetail` and the fingerprint. The first seed hides nearly every published page at once ("floral" is on 59 of the 120 data files with lines), and each later definition, or edit to its source, hides every page using the word until it is published again. It also sets a general definition right over a producer's line, as if the producer meant it |
| (b) The word's list, `/materials?word=` | One read, outside every material's fingerprint, shown once per word. The open band already links there, and the page already says the words are the sources' own. Needs the gate of section 4                                                                                                                                                                                        |
| (c) A section on `/about/reading`       | Cheapest, but far from where a reader meets the word                                                                                                                                                                                                                                                                                                                                 |

**Recommended: (b).** Above the list, in view and never folded, because it
limits what the quote claims:

> Balsamic, as IFRA's glossary uses the word: "…" ¹ A definition of the word,
> not of any material listed here, and not this site's.

IFRA's required credit prints with the citation. (c) can follow as an index of
the same rows. The open band needs no change.

## 4. Review

The pattern of migration 0008, per definition. The seed writes `content_hash`
over the word, term, quote, attribution and resolved source row. Only the
maker writes `reviewed_hash`, with a new `npm run db:review publish-word` and
the fingerprint `db:review show-word` printed. One function in `lib/db/` is
the only public read and returns a row only when the two match. No agent, seed
flag or data file publishes one.

## 5. Cost

- **Words.** The Word menu leads with about 30. In the data checkout (120
  files with lines, 339 head words) 61 words are used for four or more
  materials and 30 for eight or more. Of those 30, 15 have an IFRA entry under
  the same word, and "musk" and "animal" join them if the maker adds the
  "-like" forms. PerfumersWorld would add "sweet", "fresh" and "dry", Bois de
  Jasmin "creamy". "Rose", "apple" and "tropical" name a thing. The rest have
  no entry of their own. A first pass is about 20 words, most from one
  document.
- **Agents' work.** One collecting session and a checker; the method page; a
  draft pull request here and one in the data repo. `LICENSE-DATA` and
  `/terms` must exclude the definitions from CC BY-SA, as they do the quoted
  lines.
- **The maker's work.** The decisions below; backup, migration and seed;
  reading and publishing each definition; re-reading when IFRA issues a new
  edition. A word's meaning in the maker's own words stays the maker's.

## Decisions

The maker's answers, 2026-12-20:

1. **Yes.** A cited glossary is accepted. A quoted definition is still a
   description of a smell, in someone else's words, as D21 allowed for a
   material.
2. **Sources: all three.** IFRA, PerfumersWorld and Bois de Jasmin.
3. **IFRA is asked first.** The maker writes to the contact IFRA's terms name.
   No IFRA definition is collected or published until IFRA answers; the table,
   the seed and the gate can be built meanwhile.
4. **Where: (b)**, the word's list.
5. **Word forms.** "animal-like" is a form of "animal", "musk-like" of "musk"
   and "ozonic" of "ozone". They go into `lib/odor-words.ts`. No stored line
   prints any of the three today, so no band changes.

Still open, with what this proposal assumes until the maker says otherwise:

6. **Limits.** A quote of at most 400 characters (IFRA's longest entry is 334;
   cited lines stop at 200), and two definitions per word, in the order IFRA,
   PerfumersWorld, Bois de Jasmin.
7. **Words nobody defines** show nothing.
