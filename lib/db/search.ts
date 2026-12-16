import { and, desc, eq, sql, type SQL } from 'drizzle-orm'

import { materials, searchQueries } from '@/db/schema'
import { db } from '@/lib/db'
import { materialIsPublished, materialIsPublishedAs } from '@/lib/db/published'
import {
  GREEK_LETTERS,
  MIN_PREFIX_KEY_LENGTH,
  nameKey,
} from '@/lib/search/normalize'
import { TRIGRAM_THRESHOLD } from '@/lib/search/rank'
import type { SearchCandidate } from '@/lib/search/types'

/**
 * Search data access (P2-E). Raw SQL lives here by design — this IS the
 * `lib/db/` layer (docs/architecture.md D1), and D2's boundary says SQL
 * returns *evidence* while TypeScript assigns *rank*. Nothing in this file
 * orders or tiers results; `lib/search/rank.ts` owns that.
 *
 * Editorial/public reads only, so the Drizzle client is correct here (the
 * user-data boundary does not apply — no user tables are touched).
 */

/**
 * Identity evidence for rule 0's short-circuit. A subset of `SearchCandidate`
 * on purpose: the pipeline (`lib/search/index.ts`) turns a hit into the single
 * tier-0 `SearchResult` — assigning the tier is TypeScript's job, not this
 * layer's (D2).
 */
export type CasMatch = Pick<
  SearchCandidate,
  'id' | 'slug' | 'canonicalName' | 'casNumber'
>

/**
 * Rule 0: exact match on the indexed `cas_number` column. The base table, not
 * the view — CAS numbers are deliberately absent from the tsvector
 * (docs/database-schema.md). Only a published material can match: soft-deleted
 * and unreviewed rows are excluded here (`materialIsPublished`).
 *
 * Expects an already-normalized query (`normalizeQuery` output).
 */
export async function findByCasNumber(cas: string): Promise<CasMatch | null> {
  const rows = await db
    .select({
      id: materials.id,
      slug: materials.slug,
      canonicalName: materials.canonicalName,
      casNumber: materials.casNumber,
    })
    .from(materials)
    .where(and(eq(materials.casNumber, cas), materialIsPublished()))
    // The schema does not force CAS uniqueness (the curated corpus treats it
    // as unique in practice); if duplicates ever exist, mirror rule 5's
    // most-recently-updated tie-break rather than returning an arbitrary row.
    .orderBy(desc(materials.updatedAt))
    .limit(1)

  return rows[0] ?? null
}

/**
 * `nameKey` (lib/search/normalize.ts, which says what it keeps and why) as
 * SQL, for comparing a stored name with a query's key. Every piece is a
 * constant from this repository; `name` is a column reference, never input.
 */
export function nameKeySql(name: SQL): SQL {
  let key = sql`regexp_replace(lower(${name}), '[®™©℠_]', ' ', 'g')`
  key = sql`regexp_replace(${key}, '[(](±|[+]/[-−])[)]', 'plusminus', 'g')`
  key = sql`replace(${key}, '(+)', 'plus')`
  key = sql`regexp_replace(${key}, '[(][-−][)]', 'minus', 'g')`
  for (const [letter, spelled] of GREEK_LETTERS) {
    key = sql`replace(${key}, ${sql.raw(`'${letter}'`)}, ${sql.raw(`'${spelled}'`)})`
  }
  key = sql`normalize(${key}, NFKD)`
  // The doubled backslash is one backslash in the SQL: the first group.
  key = sql`regexp_replace(${key}, '([0-9])[^a-z0-9]+(?=[0-9])', '\\1_', 'g')`
  return sql`regexp_replace(${key}, '[^a-z0-9_]+', '', 'g')`
}

/** Row shape the candidate SQL emits, keyed exactly by its column aliases. */
interface CandidateRow extends Record<string, unknown> {
  id: string
  slug: string
  canonical_name: string
  cas_number: string | null
  exact_synonym_match: boolean
  matched_synonym: string | null
  synonym_prefix_match: boolean
  trigram_similarity: number
  ts_rank: number
  family_match: string | null
  cited_odor_match: string | null
  updated_at: Date | string
}

/**
 * D2 step 3: ONE round-trip returning evidence rows, capped at ~50, with no
 * ordering promise to the caller. Candidate generation is a union of six
 * legs:
 *
 * - `materials.canonical_name` (base table): a prefix match, or trigram `%`
 * - `material_synonyms.name` (base table): a prefix match, or trigram `%`
 * - either name by its `nameKey`: equal, or a prefix of three characters up.
 *   A leg of its own, because no index serves it and an OR would cost the
 *   two above theirs. It reads every published name: about 4 ms at 700.
 * - full-text `@@` on `material_search_view.weighted_vector`
 * - `families.name`: the query is the name, or (from three characters) starts it
 * - `material_cited_odors.descriptors`: the query is a whole word of a term a
 *   source prints, or (from three characters) starts the term
 *
 * The prefix half exists because trigrams cannot see it: "eth" shares three
 * of the sixteen trigrams it and "Ethyl vanillin" have between them, a
 * similarity of 0.19, so without its own leg rule 3's prefix match could never fire on a short
 * prefix of a long name — the ranker can only promote what SQL returned.
 * `ILIKE 'eth%'` is served by the same trigram GIN indexes (migration 0001)
 * from three characters up; one or two characters scan the published rows,
 * which stays cheap at the corpus sizes this project plans for.
 *
 * The trigram legs filter to published materials themselves. The view,
 * family and cited-odor legs do not (the view predates the review gate and
 * knows only `deleted_at`), so the final `WHERE` applies `materialIsPublished` to every candidate.
 *
 * The `%` operator is what lets the GIN index answer, and it reads the
 * session's `pg_trgm.similarity_threshold`. The explicit `similarity() >=`
 * beside it pins the floor to `TRIGRAM_THRESHOLD` in `lib/search/rank.ts`, so
 * the SQL admission rule and the TypeScript tier boundary are one constant,
 * whatever a pooled session's setting happens to be. (A session threshold
 * ABOVE 0.3 would still narrow the index's answer; nothing in this project
 * sets one, and the Postgres default is 0.3.)
 *
 * The tsquery side parses the query under both configs the vector was built
 * with, OR-ed: 'simple' lexemes reach the name/synonym weights verbatim and
 * 'english' stems reach the description weight (docs/database-schema.md).
 *
 * Expects an already-normalized query (`normalizeQuery` output).
 */
export async function fetchCandidates(
  normalizedQuery: string
): Promise<SearchCandidate[]> {
  const rows = await db.execute<CandidateRow>(sql`
    WITH params AS (
      SELECT
        ${normalizedQuery}::text AS q,
        ${likePrefixPattern(normalizedQuery)}::text AS prefix,
        ${nameKey(normalizedQuery)}::text AS key,
        ${TRIGRAM_THRESHOLD}::float4 AS min_similarity,
        -- Below three characters a prefix says nothing about a smell: "wo"
        -- is not yet a word. Matches nothing then, rather than everything.
        char_length(${normalizedQuery}::text) >= 3 AS word_like,
        (
          plainto_tsquery('simple', ${normalizedQuery}) ||
          plainto_tsquery('english', ${normalizedQuery})
        ) AS tsq
    ),
    candidate_ids AS (
      SELECT m.id
      FROM materials m, params p
      WHERE ${materialIsPublishedAs('m')}
        AND (
          m.canonical_name ILIKE p.prefix
          OR (
            m.canonical_name % p.q
            AND similarity(m.canonical_name, p.q) >= p.min_similarity
          )
        )
      UNION
      SELECT s.material_id
      FROM material_synonyms s
      JOIN materials m ON m.id = s.material_id AND ${materialIsPublishedAs('m')}
      CROSS JOIN params p
      WHERE s.name ILIKE p.prefix
        OR (s.name % p.q AND similarity(s.name, p.q) >= p.min_similarity)
      UNION
      SELECT n.material_id
      FROM (
        SELECT m.id AS material_id, ${nameKeySql(sql`m.canonical_name`)} AS key
        FROM materials m
        WHERE ${materialIsPublishedAs('m')}
        UNION ALL
        SELECT s.material_id, ${nameKeySql(sql`s.name`)}
        FROM material_synonyms s
        JOIN materials m
          ON m.id = s.material_id AND ${materialIsPublishedAs('m')}
      ) n, params p
      WHERE p.key <> '' AND ${keyMatches(sql`n.key`)}
      UNION
      SELECT v.id
      FROM material_search_view v, params p
      WHERE v.weighted_vector @@ p.tsq
      UNION
      SELECT mf.material_id
      FROM families f
      JOIN material_families mf ON mf.family_id = f.id
      CROSS JOIN params p
      WHERE p.word_like AND lower(f.name) LIKE p.prefix
      UNION
      SELECT o.material_id
      FROM material_cited_odors o
      CROSS JOIN params p
      CROSS JOIN LATERAL unnest(o.descriptors) AS d(term)
      WHERE p.word_like
        AND (
          lower(d.term) LIKE p.prefix
          OR to_tsvector('simple', d.term) @@ phraseto_tsquery('simple', p.q)
        )
    )
    SELECT
      m.id,
      m.slug,
      m.canonical_name,
      m.cas_number,
      coalesce(syn.exact_match, false) AS exact_synonym_match,
      CASE
        WHEN syn.exact_match THEN syn.matched_name
        WHEN syn.prefix_match THEN syn.prefix_name
        WHEN syn.best_similarity > similarity(m.canonical_name, p.q)
          THEN syn.closest_name
      END AS matched_synonym,
      coalesce(syn.prefix_match, false) AS synonym_prefix_match,
      greatest(
        similarity(m.canonical_name, p.q),
        coalesce(syn.best_similarity, 0)
      )::float8 AS trigram_similarity,
      coalesce(fts.rank, 0)::float8 AS ts_rank,
      fam.name AS family_match,
      odor.term AS cited_odor_match,
      m.updated_at
    FROM candidate_ids c
    JOIN materials m ON m.id = c.id
    CROSS JOIN params p
    LEFT JOIN LATERAL (
      -- "The same name" means the same thing on both sides of the SQL/TS
      -- boundary: names are compared as normalizeQuery leaves them (lower,
      -- trim, collapse whitespace) and by nameKey. The picked names keep the
      -- stored casing for the UI ("matched: OTNE"); every ORDER BY ends in
      -- the name itself, so the pick is the same on every run. A literal
      -- match is preferred to one that only matches by key.
      SELECT
        bool_or(n.is_exact) AS exact_match,
        (array_agg(n.name ORDER BY n.plain = p.q DESC, n.name)
          FILTER (WHERE n.is_exact))[1] AS matched_name,
        bool_or(n.is_prefix) AS prefix_match,
        (array_agg(n.name ORDER BY length(n.name), n.name)
          FILTER (WHERE n.is_prefix))[1] AS prefix_name,
        max(n.similarity) AS best_similarity,
        (array_agg(n.name ORDER BY n.similarity DESC, n.name))[1]
          AS closest_name
      FROM (
        SELECT
          k.name,
          k.plain,
          k.similarity,
          k.plain = p.q OR (p.key <> '' AND k.key = p.key) AS is_exact,
          k.plain LIKE p.prefix OR (p.key <> '' AND ${keyMatches(sql`k.key`)})
            AS is_prefix
        FROM (
          SELECT
            s.name,
            lower(regexp_replace(btrim(s.name), '[[:space:]]+', ' ', 'g'))
              AS plain,
            ${nameKeySql(sql`s.name`)} AS key,
            similarity(s.name, p.q) AS similarity
          FROM material_synonyms s
          WHERE s.material_id = m.id
        ) k
      ) n
    ) syn ON true
    LEFT JOIN LATERAL (
      SELECT ts_rank(v.weighted_vector, p.tsq) AS rank
      FROM material_search_view v
      WHERE v.id = m.id
    ) fts ON true
    LEFT JOIN LATERAL (
      SELECT f.name
      FROM families f
      JOIN material_families mf ON mf.family_id = f.id
      WHERE mf.material_id = m.id
        AND p.word_like
        AND lower(f.name) LIKE p.prefix
      ORDER BY (lower(f.name) = p.q) DESC, f.name
      LIMIT 1
    ) fam ON true
    LEFT JOIN LATERAL (
      -- The term closest to what was typed explains the row best: the word
      -- itself, then the shortest term that carries it.
      SELECT d.term
      FROM material_cited_odors o
      CROSS JOIN LATERAL unnest(o.descriptors) AS d(term)
      WHERE o.material_id = m.id
        AND p.word_like
        AND (
          lower(d.term) LIKE p.prefix
          OR to_tsvector('simple', d.term) @@ phraseto_tsquery('simple', p.q)
        )
      ORDER BY (lower(d.term) = p.q) DESC, char_length(d.term), d.term
      LIMIT 1
    ) odor ON true
    WHERE ${materialIsPublishedAs('m')}
    -- Cap-eviction policy only, NOT an ordering promise (D2): when more than
    -- 50 rows qualify, keep the strongest evidence. rankCandidates re-sorts.
    ORDER BY trigram_similarity DESC, ts_rank DESC, m.id
    LIMIT 50
  `)

  return rows.map(toCandidate)
}

function toCandidate(row: CandidateRow): SearchCandidate {
  return {
    id: row.id,
    slug: row.slug,
    canonicalName: row.canonical_name,
    casNumber: row.cas_number,
    exactSynonymMatch: row.exact_synonym_match,
    matchedSynonym: row.matched_synonym,
    synonymPrefixMatch: row.synonym_prefix_match,
    trigramSimilarity: Number(row.trigram_similarity),
    tsRank: Number(row.ts_rank),
    familyMatch: row.family_match,
    citedOdorMatch: row.cited_odor_match,
    updatedAt:
      row.updated_at instanceof Date
        ? row.updated_at.toISOString()
        : String(row.updated_at),
  }
}

/**
 * A stored key equal to the query's, or starting with it. `starts_with`, not
 * LIKE: a key may hold `_`, which LIKE reads as a wildcard.
 */
function keyMatches(key: SQL): SQL {
  return sql`(${key} = p.key OR (length(p.key) >= ${sql.raw(String(MIN_PREFIX_KEY_LENGTH))} AND starts_with(${key}, p.key)))`
}

/**
 * `q%` as a LIKE pattern that matches `q` literally. A query is user input,
 * so `%` and `_` in it are characters to find, not wildcards: "50%" must not
 * mean "starts with 50". Backslash is LIKE's default escape character, so it
 * is escaped first.
 */
function likePrefixPattern(normalizedQuery: string): string {
  return `${normalizedQuery.replace(/[\\%_]/g, '\\$&')}%`
}

/**
 * D2 step 5's write. Privacy-deliberate on purpose: the table holds query +
 * result count only — no user_id, no IP, no session key (the schema has no
 * such columns by design). Callers pass the *normalized* query so the admin
 * "top searches" view aggregates cleanly.
 *
 * This function just inserts; never-fail/never-block is the pipeline's job
 * (`lib/search/index.ts` wraps it in `after()` + try/catch).
 */
export async function logSearchQuery(
  normalizedQuery: string,
  resultCount: number
): Promise<void> {
  await db.insert(searchQueries).values({ query: normalizedQuery, resultCount })
}
