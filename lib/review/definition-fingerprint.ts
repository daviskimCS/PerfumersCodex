import { createHash } from 'node:crypto'

import { stableStringify } from '@/lib/review/fingerprint'
import type { OdorWordDefinition } from '@/lib/types'

/**
 * The review gate's fingerprint of one quoted definition of an odor word
 * (migration 0018): a hash of exactly what the word's list prints of it. The
 * word, the heading the source prints, the quote, who wrote it, the credit
 * its terms require and the whole citation row, as `OdorWordDefinition`
 * carries them.
 *
 * The source is hashed as resolved, like a material's: a material file that
 * rewrites a shared source row changes what this definition cites, and hides
 * it until the maker has read it again. Its place among a word's definitions
 * is not hashed: the order says nothing, and a second definition added before
 * this one would otherwise hide a quote nobody touched.
 *
 * Apart from a material's fingerprint on purpose (`lib/review/fingerprint.ts`).
 * A definition is not in `MaterialDetail` and shows on no material page, so
 * publishing or changing one never hides a material.
 *
 * The prefix makes an algorithm change explicit: a new one un-reviews every
 * definition at once.
 */
export const DEFINITION_FINGERPRINT_VERSION = 'd1'

export function definitionFingerprint(definition: OdorWordDefinition): string {
  const digest = createHash('sha256')
    .update(stableStringify(definition))
    .digest('hex')
  return `${DEFINITION_FINGERPRINT_VERSION}:sha256:${digest}`
}

/**
 * Where one definition stands, for `npm run db:review words` and the seed's
 * report. Only 'published' reaches readers, and this must agree with
 * `listPublishedDefinitions` (lib/db/odor-definitions.ts): the stored hash
 * equals the fingerprint of the row as it is now.
 */
export type DefinitionState =
  'published' | 'awaiting review' | 'changed since review'

export function definitionState(
  fingerprint: string,
  reviewedHash: string | null
): DefinitionState {
  if (reviewedHash === null) return 'awaiting review'
  return reviewedHash === fingerprint ? 'published' : 'changed since review'
}
