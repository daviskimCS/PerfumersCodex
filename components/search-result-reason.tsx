import type { ExplainedSearchResult } from '@/lib/search/types'

/**
 * Why a search row is in the list, and the only place tiers are read. Shared
 * by the palette and `/search`, so the two can never explain one result two
 * ways.
 *
 * No tier number ever reaches the reader: a tier is an explanation, not a fact
 * about the material. What it earns is the reason: which synonym matched, the
 * CAS number, the family, or the word a source uses for the smell. That last
 * one says whose word it is, because it is never the maker's description.
 */
export function SearchResultReason({
  result,
  casShown = false,
}: {
  result: ExplainedSearchResult
  /** The row prints the CAS number itself, so a CAS match adds nothing. */
  casShown?: boolean
}) {
  const reason = reasonText(result)
  if (reason !== null) {
    return (
      <span className="shrink-0 text-xs text-muted-foreground">{reason}</span>
    )
  }

  if (!casShown && result.matchTier === 0 && result.casNumber !== null) {
    return (
      <span className="shrink-0 font-mono text-xs text-muted-foreground">
        {result.casNumber}
      </span>
    )
  }

  return null
}

function reasonText(result: ExplainedSearchResult): string | null {
  // The ranker's contract: non-null only when a synonym decided the hit.
  if (result.matchedSynonym !== null) return `matched: ${result.matchedSynonym}`
  if (result.matchedOn === null) return null
  return result.matchedOn.kind === 'family'
    ? `family: ${result.matchedOn.text}`
    : `a source says: ${result.matchedOn.text}`
}
