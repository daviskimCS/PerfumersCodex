import type { MatchTier } from '@/lib/types'
import type { ExplainedSearchResult, SearchCandidate } from '@/lib/search/types'
import {
  MIN_PREFIX_KEY_LENGTH,
  nameKey,
  normalizeQuery,
} from '@/lib/search/normalize'

/**
 * Ranking rules 1–5 (docs/database-schema.md, "Search ranking rules") as a
 * pure function — step 4 of the pipeline in docs/architecture.md D2.
 *
 * Pure means pure: no I/O, no `Date.now()`, no randomness, no mutation of the
 * argument. Everything the ranker needs, including `updatedAt`, arrives on the
 * candidate. That is what lets the gold set run with no database.
 */

/**
 * The tiers this function can assign.
 *
 * Tier 0 (CAS exact) is part of `MatchTier` because the *pipeline* returns it:
 * rule 0 is an exact lookup on the indexed `cas_number` column that
 * short-circuits before ranking runs (D2 step 2, lands with P2-E). The ranker
 * never sees that path, and this type says so.
 */
type RankedTier = Exclude<MatchTier, 0>

/**
 * Matches pg_trgm's default `pg_trgm.similarity_threshold`, so the tier
 * boundary here agrees with the `%` operator that produced the candidate set
 * in the first place. Change one and change the other.
 */
export const TRIGRAM_THRESHOLD = 0.3

interface ScoredCandidate {
  candidate: SearchCandidate
  tier: RankedTier
  score: number
}

export function rankCandidates(
  candidates: SearchCandidate[],
  normalizedQuery: string
): ExplainedSearchResult[] {
  // An empty query has no evidence to match against. The guard also closes the
  // `''.startsWith` trap: every string is prefixed by the empty string, so
  // without this an empty query would return the entire corpus as tier 3.
  if (normalizedQuery.trim() === '') return []

  const scored: ScoredCandidate[] = []
  for (const candidate of candidates) {
    const tier = assignTier(candidate, normalizedQuery)
    // No tier means no rule matched. Drop it rather than pad the results with
    // a row we cannot justify: in a citation-driven reference an unexplained
    // hit is worse than a shorter list, and rule-0-to-4 misses are exactly the
    // signal `search_queries` is meant to surface.
    if (tier === null) continue
    scored.push({
      candidate,
      tier,
      score: scoreFor(candidate, normalizedQuery, tier),
    })
  }

  scored.sort(compareScored)

  // Dedupe to the best tier per material. The sort already put the strongest
  // evidence for each material first, so first-one-wins is the best one.
  const seen = new Set<string>()
  const results: ExplainedSearchResult[] = []
  for (const entry of scored) {
    if (seen.has(entry.candidate.id)) continue
    seen.add(entry.candidate.id)
    results.push(toResult(entry, normalizedQuery))
  }
  return results
}

function assignTier(
  candidate: SearchCandidate,
  normalizedQuery: string
): RankedTier | null {
  // Rule 1 — exact canonical name, however it is punctuated (`nameKey`).
  const key = nameKey(normalizedQuery)
  if (
    normalizeQuery(candidate.canonicalName) === normalizedQuery ||
    (key !== '' && nameKey(candidate.canonicalName) === key)
  ) {
    return 1
  }

  // Rule 2 — exact synonym, on the same terms. The join that proves it is
  // SQL's job (D2).
  if (candidate.exactSynonymMatch) return 2

  // Rule 3 — prefix or trigram. The canonical-name prefix is checked here
  // because it is exact and free; the synonym-side prefix arrives as a flag,
  // because only SQL sees the synonyms. Typos arrive as trigram similarity,
  // which is what the pg_trgm indexes exist for.
  if (prefixStrength(candidate, normalizedQuery) > 0) return 3
  if (candidate.trigramSimilarity >= TRIGRAM_THRESHOLD) return 3

  // Rule 4 — the remainder: the weighted tsvector, the family's name, or a
  // word a cited source uses for the smell. No name matched, so all of these
  // stay below every name.
  if (candidate.tsRank > 0) return 4
  if (candidate.familyMatch !== null || candidate.citedOdorMatch !== null) {
    return 4
  }

  return null
}

function scoreFor(
  candidate: SearchCandidate,
  normalizedQuery: string,
  tier: RankedTier
): number {
  switch (tier) {
    case 1:
    case 2:
      // Exact is exact. Nothing separates two exact hits, so ordering falls
      // through to rule 5's most-recently-updated tie-break.
      return 1
    case 3:
      // A prefix hit is stronger evidence than a fuzzy one, so it takes the
      // top of the tier ahead of trigram-only matches (similarity is at most
      // 1), and a canonical-name prefix leads a synonym prefix, as rule 1
      // leads rule 2.
      return (
        prefixStrength(candidate, normalizedQuery) ||
        candidate.trigramSimilarity
      )
    case 4:
      // The maker's own grouping, then what sources say; full-text strength
      // (below 1) orders within each.
      return (
        (candidate.familyMatch !== null ? 2 : 0) +
        (candidate.citedOdorMatch !== null ? 1 : 0) +
        candidate.tsRank
      )
  }
}

/**
 * Rule 3's prefix evidence as a tier-3 score: 3 for the canonical name, 2 for
 * a synonym, 0 for neither. Both sit above any trigram similarity (0–1).
 */
function prefixStrength(
  candidate: SearchCandidate,
  normalizedQuery: string
): number {
  if (isCanonicalPrefix(candidate, normalizedQuery)) return 3
  return candidate.synonymPrefixMatch ? 2 : 0
}

function isCanonicalPrefix(
  candidate: SearchCandidate,
  normalizedQuery: string
): boolean {
  const key = nameKey(normalizedQuery)
  return (
    normalizeQuery(candidate.canonicalName).startsWith(normalizedQuery) ||
    (key.length >= MIN_PREFIX_KEY_LENGTH &&
      nameKey(candidate.canonicalName).startsWith(key))
  )
}

/** Sort order: tier asc, score desc, `updatedAt` desc (rule 5), then id. */
function compareScored(a: ScoredCandidate, b: ScoredCandidate): number {
  if (a.tier !== b.tier) return a.tier - b.tier
  if (a.score !== b.score) return b.score - a.score

  const byUpdatedAt =
    toTimestamp(b.candidate.updatedAt) - toTimestamp(a.candidate.updatedAt)
  if (byUpdatedAt !== 0) return byUpdatedAt

  // The candidate fetch makes no ordering promise beyond its cap (D2 step 3),
  // so without a final deterministic key the same query could come back in a
  // different order run to run. Id is arbitrary but stable.
  if (a.candidate.id < b.candidate.id) return -1
  if (a.candidate.id > b.candidate.id) return 1
  return 0
}

/**
 * Compared as parsed instants rather than raw strings so a `Z` and a `+00:00`
 * timestamp for the same moment tie instead of sorting apart.
 */
function toTimestamp(iso: string): number {
  const parsed = Date.parse(iso)
  // Unparseable timestamps sort as the epoch — last among ties, and never
  // NaN, which would silently corrupt the comparator.
  return Number.isNaN(parsed) ? 0 : parsed
}

/**
 * The synonym that put this material in the results, or null when its own
 * name or its description did. Without it a reader who types "timb" sees
 * Norlimbanol and has no idea why.
 */
function decidingSynonym(
  { candidate, tier }: ScoredCandidate,
  normalizedQuery: string
): string | null {
  if (tier === 2) return candidate.matchedSynonym
  if (tier === 3 && !isCanonicalPrefix(candidate, normalizedQuery)) {
    return candidate.matchedSynonym
  }
  return null
}

function toResult(
  entry: ScoredCandidate,
  normalizedQuery: string
): ExplainedSearchResult {
  const { candidate, tier } = entry
  return {
    id: candidate.id,
    slug: candidate.slug,
    canonicalName: candidate.canonicalName,
    casNumber: candidate.casNumber,
    matchTier: tier,
    matchedSynonym: decidingSynonym(entry, normalizedQuery),
    matchedOn: tier === 4 ? reasonFor(candidate) : null,
  }
}

/** Why a tier-4 row is here, when the reason is not the maker's description. */
function reasonFor(
  candidate: SearchCandidate
): ExplainedSearchResult['matchedOn'] {
  if (candidate.familyMatch !== null) {
    return { kind: 'family', text: candidate.familyMatch }
  }
  if (candidate.citedOdorMatch !== null) {
    return { kind: 'cited-odor', text: candidate.citedOdorMatch }
  }
  return null
}
