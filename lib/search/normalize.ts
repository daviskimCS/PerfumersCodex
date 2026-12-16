/**
 * Query normalization — step 1 of the search pipeline (docs/architecture.md
 * D2). Pure and database-free so the Week 5 gold set can run before Phase 0
 * credentials exist.
 */

/**
 * The one definition of "the same query string" in the codebase.
 *
 * Ranking compares the query against candidate names, so both sides run
 * through here — otherwise "Iso  E Super" and "iso e super" would count as
 * different strings and rule 1's exact match would miss on nothing but
 * whitespace.
 */
export function normalizeQuery(raw: string): string {
  return raw.trim().toLowerCase().replace(/\s+/g, ' ')
}

/**
 * CAS registry form: 2–7 digits, 2 digits, 1 check digit.
 *
 * Anchored on purpose. Rule 0 short-circuits the whole pipeline on a CAS hit,
 * so only a query that is *entirely* a CAS number may trigger it — a
 * description search that happens to contain a CAS-shaped substring must not.
 */
const CAS_PATTERN = /^\d{2,7}-\d{2}-\d$/

/**
 * Form check only: no check-digit arithmetic. Rule 0 is an exact lookup on the
 * indexed `cas_number` column (database-schema.md), so a mistyped CAS number
 * simply misses and falls through to the normal pipeline. Validating the check
 * digit here would buy nothing and would reject any supplier-sheet oddity the
 * corpus later has to carry.
 *
 * Expects an already-normalized query — `normalizeQuery` first, then this.
 */
export function isCasNumber(q: string): boolean {
  return CAS_PATTERN.test(q)
}

/** Every dash a PDF or a supplier page prints where a CAS number has "-". */
const DASHES = /\s*[-\u2010-\u2015\u2212\ufe58\ufe63\uff0d]\s*/g

/**
 * The CAS number a query is, in registry form, or null when it is not one.
 *
 * Accepts what people paste rather than only what they should type: a "CAS"
 * or "CAS No." label, a typographic dash, and the zero-padded form some
 * catalogues print ("0024851-98-7"). Anything else in the query means it is
 * not a CAS query, for the reason `isCasNumber` is anchored.
 *
 * Expects an already-normalized query.
 */
export function parseCasNumber(q: string): string | null {
  const bare = q
    .replace(/^cas(?:rn)?\b[\s.:#]*(?:(?:no|nr|number)\b[\s.:#]*)?/, '')
    .replace(DASHES, '-')
  const unpadded = /^0*(\d{2,7}-\d{2}-\d)$/.exec(bare)?.[1]
  return unpadded !== undefined && isCasNumber(unpadded) ? unpadded : null
}

/** Greek letters as chemical names spell them out. Shared with the SQL twin. */
export const GREEK_LETTERS: readonly (readonly [string, string])[] = [
  ['α', 'alpha'],
  ['β', 'beta'],
  ['γ', 'gamma'],
  ['δ', 'delta'],
  ['ε', 'epsilon'],
  ['ω', 'omega'],
]

/**
 * A name reduced to what identifies it, so the ways one name is written
 * compare equal: "AMBROX® SUPER" and "ambrox super", "cis-3-Hexenol" and
 * "cis 3 hexenol", "β-ionone" and "beta ionone", "C-12 MNA" and "c12 mna".
 *
 * Two things that look like punctuation are kept, because dropping them would
 * make two compounds one: a break between digits ("1,2-" is not "12-") and an
 * optical sign ("(+)-" is not "(-)-"). Letters such as (E) and (Z) survive on
 * their own.
 *
 * '' when a name has no Latin letter or digit; callers must treat that as
 * "no key", never as a match.
 *
 * `nameKeySql` in lib/db/search.ts is the same function in SQL. Change both;
 * tests/integration/search.integration.test.ts compares them.
 */
export function nameKey(name: string): string {
  let key = name
    .toLowerCase()
    .replace(/[®™©℠_]/g, ' ')
    .replace(/\((?:±|\+\/[-−])\)/g, 'plusminus')
    .replace(/\(\+\)/g, 'plus')
    .replace(/\([-−]\)/g, 'minus')
  for (const [letter, spelled] of GREEK_LETTERS) {
    key = key.replaceAll(letter, spelled)
  }
  return key
    .normalize('NFKD')
    .replace(/([0-9])[^a-z0-9]+(?=[0-9])/g, '$1_')
    .replace(/[^a-z0-9_]+/g, '')
}

/**
 * The shortest key a prefix match may use. Below it a key says too little:
 * "5%" reduces to "5", which starts half the systematic names in the corpus.
 */
export const MIN_PREFIX_KEY_LENGTH = 3
