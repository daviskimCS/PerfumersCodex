import { createHash } from 'node:crypto'

import type { MaterialDetail } from '@/lib/types'

/**
 * The review gate's fingerprint of one material (migration 0008): a hash of
 * EXACTLY what its page renders, not of the file it was seeded from.
 *
 * Input is the `MaterialDetail` the page is built from, as loaded by
 * `loadMaterialForReview` (lib/db/materials.ts): identity, synonyms, family
 * and class NAMES, IFRA limits with their category NAMES, absences, hazards
 * with their statement TEXT, olfactive description, what sources say it
 * smells like (cited odours), origin and constituents, guidance, landmark uses, computed properties,
 * predictions and the full citation rows. Shared rows are hashed as resolved, so a family
 * rename, an IFRA category rename, a hazard-text edit, a reclassification,
 * or another material's file overwriting a shared source all change the
 * fingerprint of every material that shows them. That hides those pages
 * until the maker reviews them again.
 *
 * Because this hashes the render input itself, a field added to
 * `MaterialDetail` later is covered automatically. Anything a page shows
 * that is NOT in `MaterialDetail` is not covered; keep it that way.
 *
 * One field is left out on purpose: `similar`. Its scores are recomputed by
 * RDKit, not cited, and each neighbour is a link to a page that passes this
 * gate on its own; `getMaterialBySlug` drops unpublished neighbours at
 * render time. Hashing it meant renaming an unpublished draft, or seeding a
 * new one into a published material's top neighbours, hid the published
 * page until the maker reviewed it again.
 *
 * The version prefix makes an algorithm change explicit. A new prefix
 * un-reviews every material at once, which is the correct consequence.
 * v2 (October 2026): `similar` left out, and IFRA categories became codes.
 */
export const FINGERPRINT_VERSION = 'v2'

/** Hex digits shown to the maker and accepted by `db:review publish`. */
export const SHORT_FINGERPRINT_LENGTH = 16

export function materialFingerprint(detail: MaterialDetail): string {
  // stableStringify drops keys whose value is undefined. A material with no
  // 3D conformer hashes exactly as it did before `conformer` joined
  // `MaterialDetail` (migration 0014), so adding the field hid no page; one
  // that has a conformer hashes it like any other field. `citedOdors`
  // (migration 0015) works the same way: no lines, no change; the seed that
  // adds lines to a published material hides it until it is reviewed again.
  // `origin` and `constituents` (migration 0016) follow the same rule. A
  // constituent's `slug` is left out for the reason `similar` is: it is a
  // link to a page that passes this gate on its own, and publishing or
  // seeding that page must not hide this one.
  const digest = createHash('sha256')
    .update(
      stableStringify({
        ...detail,
        similar: undefined,
        conformer: detail.conformer ?? undefined,
        citedOdors: detail.citedOdors?.length ? detail.citedOdors : undefined,
        origin: detail.origin?.length ? detail.origin : undefined,
        constituents: detail.constituents?.length
          ? detail.constituents.map((row) => ({ ...row, slug: undefined }))
          : undefined,
      })
    )
    .digest('hex')
  return `${FINGERPRINT_VERSION}:sha256:${digest}`
}

/** The form printed by `db:review show`: enough to type, enough to be unique. */
export function shortFingerprint(fingerprint: string): string {
  const digest = fingerprint.split(':').at(-1) ?? ''
  return digest.slice(0, SHORT_FINGERPRINT_LENGTH)
}

/**
 * JSON with object keys in sorted order at every depth, so two values that
 * differ only in key order hash the same. Array order is kept, because it is
 * data (citation numbering, list order). Keys whose value is `undefined` are
 * omitted, as `JSON.stringify` does.
 *
 * Exported for tests only.
 */
export function stableStringify(value: unknown): string {
  if (Array.isArray(value)) {
    return `[${value.map((item) => (item === undefined ? 'null' : stableStringify(item))).join(',')}]`
  }
  if (value !== null && typeof value === 'object') {
    const record = value as Record<string, unknown>
    const entries = Object.keys(record)
      .filter((key) => record[key] !== undefined)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${stableStringify(record[key])}`)
    return `{${entries.join(',')}}`
  }
  // string, number, boolean, null — JSON's own encoding.
  return JSON.stringify(value)
}
