/**
 * Pipeline-internal search types.
 *
 * Deliberately NOT in `lib/types.ts`: that file is the app-facing contract
 * (docs/architecture.md D3), and `SearchCandidate` never leaves the search
 * pipeline. D2 also marks the exact candidate columns as flexible, so keeping
 * them here means a Week 5 SQL adjustment is not a contract change. Pages and
 * components only ever see `SearchResult`.
 */

/**
 * One evidence row from the candidate fetch (`lib/db/search.ts`, P2-E).
 *
 * D2's boundary is "SQL returns *evidence*, TypeScript assigns *rank*". Every
 * field below is something Postgres can compute and a pure function cannot:
 * the synonym join, a pg_trgm similarity, a weighted `ts_rank`. Nothing here
 * is a tier — `rankCandidates` derives those.
 */
export interface SearchCandidate {
  id: string
  slug: string
  canonicalName: string
  casNumber: string | null

  /**
   * True when the query is one of this material's synonyms, punctuation
   * aside (`nameKey`; ranking rule 2). SQL-side because the synonym join
   * lives there.
   */
  exactSynonymMatch: boolean

  /**
   * The synonym behind the strongest synonym evidence, in its stored casing,
   * so the UI can show "matched: OTNE": the exact match, else the shortest
   * one the query starts, else the closest by trigram similarity. Null when
   * no synonym is closer to the query than the canonical name is. The ranker
   * decides whether it explains the result.
   */
  matchedSynonym: string | null

  /**
   * True when one of this material's synonyms, normalized like the query or
   * reduced to its `nameKey`, starts with the query (ranking rule 3, synonym
   * side). SQL-side for the
   * same reason as `exactSynonymMatch`: the ranker never sees the synonyms.
   * The canonical-name prefix needs no flag — the ranker checks it on
   * `canonicalName` directly.
   */
  synonymPrefixMatch: boolean

  /**
   * Best pg_trgm `similarity()` of the query against the canonical name or
   * any synonym, 0–1. This is what gives typo tolerance ("galoxolide" still finds galaxolide) — FTS
   * alone cannot do either (database-schema.md, pg_trgm section).
   */
  trigramSimilarity: number

  /**
   * Weighted `ts_rank` over `material_search_view.weighted_vector`
   * (name = A > synonyms = B > description = C). 0 when the row did not match
   * the tsquery at all — a candidate can be here on trigram evidence alone.
   */
  tsRank: number

  /** `materials.updated_at` as an ISO string — ranking rule 5's tie-break. */
  updatedAt: string
}
