import { asc, eq } from 'drizzle-orm'

import { odorWordDefinitions, sources } from '@/db/schema'
import { db } from '@/lib/db'
import { definitionFingerprint } from '@/lib/review/definition-fingerprint'
import type { OdorWordDefinition } from '@/lib/types'

/**
 * What published sources say an odor word means, quoted (migration 0018).
 *
 * `listPublishedDefinitions` is the only read the app may use. A definition
 * has a review gate of its own: it is public only while `reviewed_hash`
 * equals the fingerprint of the row and its source as they are at this
 * moment. That is recomputed here on every read, as `getMaterialBySlug` does
 * for a material, so there is no stored copy to go stale: a seed that changes
 * the quote, or any file that rewrites the shared source row, hides the
 * definition at once. A word has two at most, so the cost is nothing.
 */

/** One stored row with its source, and the fingerprint of what it prints. */
export interface StoredDefinition {
  id: string
  definition: OdorWordDefinition
  /** Of the row as it is now. */
  fingerprint: string
  reviewedHash: string | null
  reviewedAt: Date | null
}

/**
 * Every stored definition, or one word's, reviewed or not, in the order a
 * page prints them. For the review command and the seed's report; never for
 * a page.
 */
export async function loadDefinitions(
  word?: string
): Promise<StoredDefinition[]> {
  const rows = await db
    .select({
      id: odorWordDefinitions.id,
      word: odorWordDefinitions.word,
      term: odorWordDefinitions.term,
      quote: odorWordDefinitions.quote,
      attribution: odorWordDefinitions.attribution,
      credit: odorWordDefinitions.credit,
      reviewedHash: odorWordDefinitions.reviewedHash,
      reviewedAt: odorWordDefinitions.reviewedAt,
      sourceId: sources.id,
      sourceType: sources.type,
      sourceTitle: sources.title,
      sourceUrl: sources.url,
      sourceAuthor: sources.author,
      sourcePublishedAt: sources.publishedAt,
      sourceAccessedAt: sources.accessedAt,
    })
    .from(odorWordDefinitions)
    .innerJoin(sources, eq(odorWordDefinitions.sourceId, sources.id))
    .where(word === undefined ? undefined : eq(odorWordDefinitions.word, word))
    .orderBy(
      asc(odorWordDefinitions.word),
      asc(odorWordDefinitions.position),
      // `position` is not unique; the id makes the order fixed all the same.
      asc(odorWordDefinitions.id)
    )

  return rows.map((row) => {
    const definition: OdorWordDefinition = {
      word: row.word,
      term: row.term,
      quote: row.quote,
      attribution: row.attribution,
      credit: row.credit,
      source: {
        id: row.sourceId,
        type: row.sourceType,
        title: row.sourceTitle,
        url: row.sourceUrl,
        author: row.sourceAuthor,
        publishedAt: row.sourcePublishedAt,
        accessedAt: row.sourceAccessedAt.toISOString(),
      },
    }
    return {
      id: row.id,
      definition,
      fingerprint: definitionFingerprint(definition),
      reviewedHash: row.reviewedHash,
      reviewedAt: row.reviewedAt,
    }
  })
}

/**
 * The definitions of one head word that the maker has published in exactly
 * their present form, in the data file's order. Empty for a word nobody has
 * defined, which is most of them.
 */
export async function listPublishedDefinitions(
  word: string
): Promise<OdorWordDefinition[]> {
  return (await loadDefinitions(word))
    .filter((stored) => stored.reviewedHash === stored.fingerprint)
    .map((stored) => stored.definition)
}
