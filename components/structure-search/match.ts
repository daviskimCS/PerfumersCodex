import type { JSMol, RDKitModule } from '@rdkit/rdkit'

/**
 * The whole cheminformatics half of `/structure`, in one function with no
 * React and no database in it.
 *
 * Kept separate from the component for the same reason `lib/search/rank.ts` is
 * kept separate from the search page (docs/architecture.md D2): the part that
 * decides *which materials match* should be readable, and provable, without a
 * DOM or a Postgres connection around it.
 *
 * MEMORY. Every handle RDKit hands back is a C++ object on the WASM heap that
 * the JavaScript garbage collector knows nothing about, so each one is
 * `delete()`d in a `finally` — the house rule `scripts/classify.ts` and
 * `scripts/draw.ts` follow too. Over ~50 candidates a leaked
 * molecule per keystroke would be invisible right up until it wasn't.
 *
 * FAILURE POSTURE. Nothing here throws. An unparseable pattern is a *result*
 * (`invalid`) the page renders calmly beside the input, and an unparseable
 * SMILES drops one material from the answer rather than taking the page down
 * with it. This function is called from a `useMemo` during render, so a throw
 * here would land in `error.tsx` — which is exactly the wrong place for "you
 * typed a bracket wrong".
 */

/** The minimum a candidate needs to be matched. */
export interface MatchCandidate {
  id: string
  /** Never null: NULL-SMILES materials are excluded before they get here. */
  smiles: string
}

export type MatchOutcome =
  /** `get_qmol` could not read the pattern. Not an error — a message. */
  | { status: 'invalid' }
  /** Ids of the candidates containing the fragment. Possibly empty. */
  | {
      status: 'matched'
      ids: ReadonlySet<string>
      /**
       * True when the pattern matched nothing as SMARTS and was read again as
       * the SMILES it also is. The page says so: the reader should know which
       * question was answered.
       */
      readAsSmiles: boolean
    }

/**
 * Which of `candidates` contain `smarts` as a substructure.
 *
 * **`smarts` must already be non-empty and trimmed.** RDKit accepts `""` as a
 * *valid* query — `get_qmol('')` returns a live handle whose `is_valid()` is
 * true — so an empty pattern cannot be distinguished here from a real one, and
 * whatever it then answers (2025.03.4 reports no match for every molecule) is
 * not an answer to any question a reader asked. The caller guards it instead;
 * see the empty-pattern branch in `structure-search.tsx`.
 *
 * The query is compiled once and reused across every candidate — compiling per
 * material would be the expensive part of an otherwise instant loop.
 *
 * A pasted SMILES gets a second reading (`aromaticReading`) when the first
 * finds nothing, so Vanillin's own SMILES, copied from its page, finds
 * Vanillin.
 */
export function matchPattern(
  rdkit: RDKitModule,
  smarts: string,
  candidates: readonly MatchCandidate[]
): MatchOutcome {
  const literal = matchSmarts(rdkit, smarts, candidates)
  if (literal === null) return { status: 'invalid' }
  if (literal.size > 0) {
    return { status: 'matched', ids: literal, readAsSmiles: false }
  }

  const aromatic = aromaticReading(rdkit, smarts)
  const reread =
    aromatic === null ? null : matchSmarts(rdkit, aromatic, candidates)
  return reread === null
    ? { status: 'matched', ids: literal, readAsSmiles: false }
    : { status: 'matched', ids: reread, readAsSmiles: true }
}

/**
 * The pattern rewritten with aromatic atoms in lower case, when it is a whole
 * SMILES that draws an aromatic ring as alternating double bonds; otherwise
 * null.
 *
 * `C1=CC=CC=C1` is benzene in SMILES, and it is how PubChem and this site
 * write one. In SMARTS the same text asks for *aliphatic* carbons, which no
 * benzene ring has, so a chemist pasting a structure was told nothing matched.
 * RDKit's own SMILES of the molecule carries the aromatic form.
 */
function aromaticReading(rdkit: RDKitModule, text: string): string | null {
  let mol: JSMol | null = null

  try {
    mol = rdkit.get_mol(text)
    if (mol === null || !mol.is_valid()) return null
    const smiles = mol.get_smiles()
    return hasAromaticAtom(smiles) && !hasAromaticAtom(text) ? smiles : null
  } catch {
    return null
  } finally {
    mol?.delete()
  }
}

/** Lower-case b, c, n, o, p or s that is not the tail of Cl, Br, Sc and so on. */
function hasAromaticAtom(smiles: string): boolean {
  return /(?<![A-Z])[bcnops]/.test(smiles)
}

/** Ids matching one SMARTS, or null when it cannot be read. */
function matchSmarts(
  rdkit: RDKitModule,
  smarts: string,
  candidates: readonly MatchCandidate[]
): Set<string> | null {
  let query: JSMol | null = null

  try {
    query = rdkit.get_qmol(smarts)
    // 2025.03.4 returns null for everything malformed we could throw at it
    // ("not a smarts", "[[", "c1ccccc1)"), but the `is_valid()` check costs
    // nothing and covers a build that prefers to hand back a dead handle.
    if (query === null || !query.is_valid()) return null

    const ids = new Set<string>()
    for (const candidate of candidates) {
      if (containsFragment(rdkit, query, candidate.smiles)) {
        ids.add(candidate.id)
      }
    }
    return ids
  } catch {
    // Nothing observed so far throws out of `get_qmol`, so this is the
    // belt-and-braces branch: a future build that raises instead of returning
    // null still reads as "that pattern isn't valid" rather than as a crash.
    return null
  } finally {
    query?.delete()
  }
}

/** One candidate, tested against an already-compiled query. */
function containsFragment(
  rdkit: RDKitModule,
  query: JSMol,
  smiles: string
): boolean {
  let mol: JSMol | null = null

  try {
    mol = rdkit.get_mol(smiles)
    if (mol === null || !mol.is_valid()) return false
    return isHit(mol.get_substruct_match(query))
  } catch {
    return false
  } finally {
    mol?.delete()
  }
}

/**
 * `get_substruct_match` returns a JSON *string*: `{"atoms":[…],"bonds":[…]}`
 * for a hit and `{}` for a miss. So "did it match" is "did it name at least
 * one atom" — checking for a non-empty `atoms` array rather than for
 * truthiness, because `"{}"` is a perfectly truthy string.
 */
function isHit(raw: string): boolean {
  try {
    const parsed: unknown = JSON.parse(raw)
    if (typeof parsed !== 'object' || parsed === null) return false
    const atoms = (parsed as { atoms?: unknown }).atoms
    return Array.isArray(atoms) && atoms.length > 0
  } catch {
    return false
  }
}

/**
 * Whether a pattern marks stereochemistry: `/` or `\\` on a bond, or `@` inside
 * an atom's brackets (outside them it means "any ring bond"). RDKit.js matches
 * these patterns without regard to the marks, so the page has to say so.
 */
export function marksStereochemistry(pattern: string): boolean {
  return /[/\\]/.test(pattern) || /\[[^\]]*@/.test(pattern)
}
