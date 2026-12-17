import { divisibleLimit } from '@/lib/ifra/product'
import type { Citation, RestrictionType, UsageLimit } from '@/lib/types'

import { citationNumber } from './citations'
import { limitPhrase } from './format'

/**
 * One category's row of the Standard in force, cut down to what the client
 * pieces print: the hero's limit, the category picker and the concentrate
 * sum. The phrase and the citation number are worked out here, on the
 * server, so they cannot differ from the table's.
 *
 * A plain module with no `'use client'`: the server builds the rows and the
 * client pieces import the type.
 */
export interface CategoryLimit {
  categoryId: string
  categoryName: string
  /** `limitPhrase`: "4.7% maximum", "Prohibited", "No restriction". */
  phrase: string
  restrictionType: RestrictionType
  /** The figure a fragrance load divides into, or null (`divisibleLimit`). */
  divisiblePct: number | null
  notes: string | null
  /** The amendment that issued the row's Standard: "51st". */
  amendment: string
  /** The superscript number of the row's source, or null. */
  citation: number | null
}

export function categoryLimits(
  limits: UsageLimit[],
  sources: Citation[]
): CategoryLimit[] {
  return limits.map((limit) => ({
    categoryId: limit.categoryId,
    categoryName: limit.categoryName,
    phrase: limitPhrase(limit),
    restrictionType: limit.restrictionType,
    divisiblePct: divisibleLimit(limit),
    notes: limit.notes,
    amendment: limit.ifraAmendmentVersion,
    citation: citationNumber(sources, limit.sourceId),
  }))
}
