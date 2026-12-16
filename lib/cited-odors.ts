import { statesStrength, wordOf } from '@/lib/odor-words'
import type { CitedOdor } from '@/lib/types'

/**
 * Combining what sources say a material smells like into one list of terms.
 *
 * Pure and database-free, like `lib/search/rank.ts`: the material page and
 * `db:review show` both call it, so the maker reviews the list exactly as the
 * page prints it.
 *
 * Combining is de-duplication, never rewording. Two descriptors are one term
 * when they differ only in case, Unicode width or spacing, or when the maker
 * has listed them as forms of one word ("musk" and "musky", "animal" and
 * "animalic", "green" and "intensely green"; `lib/odor-words.ts`). Anything else stays apart: deciding that
 * two different words mean the same smell would be writing an olfactive
 * description, which is the maker's alone (AGENTS.md).
 */

export interface CombinedOdorTerm {
  /**
   * The term as the page prints it: lower case, spacing collapsed, in the
   * form most of these sources use. Always one that a source printed.
   */
  term: string
  /** Every source that prints any form of it, each once, in line order. */
  sourceIds: string[]
}

/** Case, width and spacing are typography; everything else is wording. */
export function foldOdorTerm(text: string): string {
  return text.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim()
}

/**
 * Every word once, with every source that prints a form of it. The words most
 * sources share come first; ties keep the order in which the lines first
 * name them, so the list is stable for the review fingerprint's sake and
 * reads in the sources' own order. A word's forms compete the same way: the
 * one most sources print names it, the first printed on a tie. A form that
 * states a strength ("intensely green") names it only when no plain one does.
 */
export function combineCitedOdors(lines: CitedOdor[]): CombinedOdorTerm[] {
  // Maps keep insertion order and the sort is stable, so ties need no help.
  const words = new Map<string, Map<string, Set<string>>>()
  for (const line of lines) {
    for (const descriptor of line.descriptors) {
      const term = foldOdorTerm(descriptor)
      if (term === '') continue
      const word = wordOf(term)
      const forms = words.get(word) ?? new Map<string, Set<string>>()
      words.set(word, forms)
      forms.set(term, (forms.get(term) ?? new Set()).add(line.sourceId))
    }
  }

  const lineOrder = new Set(lines.map((line) => line.sourceId))
  return [...words.values()]
    .map((forms) => {
      const [[term]] = [...forms].sort(
        ([a, aIds], [b, bIds]) =>
          Number(statesStrength(a)) - Number(statesStrength(b)) ||
          bIds.size - aIds.size
      )
      const printedBy = new Set([...forms.values()].flatMap((ids) => [...ids]))
      return {
        term,
        sourceIds: [...lineOrder].filter((id) => printedBy.has(id)),
      }
    })
    .sort((a, b) => b.sourceIds.length - a.sourceIds.length)
}

/** A stretch of a quote: plain text, or one of the line's descriptors. */
export interface QuoteSegment {
  text: string
  isTerm: boolean
}

/**
 * Cuts a quote at its descriptors so the page can mark them. The segments
 * joined are the quote in lower case, so one house's "GREEN" does not outshout
 * another's "green" (maker's decision, 2026-12-15). Nothing else changes: the
 * words, their order and the punctuation are the source's. The database and
 * `db:review show` keep the capitals as printed.
 *
 * Descriptors are looked for in order and whole, as validation requires
 * (`findTerm` in `lib/validation/material-data.ts`), but in the quote as
 * printed rather than in a folded copy, so the cuts land on real characters.
 * One that cannot be found is left unmarked.
 */
export function markDescriptors({
  quote,
  descriptors,
}: Pick<CitedOdor, 'quote' | 'descriptors'>): QuoteSegment[] {
  const segments: QuoteSegment[] = []
  let from = 0
  for (const descriptor of descriptors) {
    const words = descriptor
      .trim()
      .split(/\s+/)
      .map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
      .join('\\s+')
    if (words === '') continue
    const pattern = new RegExp(
      `(?<![\\p{L}\\p{N}])${words}(?![\\p{L}\\p{N}])`,
      'giu'
    )
    pattern.lastIndex = from
    const hit = pattern.exec(quote)
    if (hit === null) continue
    if (hit.index > from) {
      segments.push({ text: quote.slice(from, hit.index), isTerm: false })
    }
    segments.push({ text: hit[0], isTerm: true })
    from = hit.index + hit[0].length
  }
  if (from < quote.length) {
    segments.push({ text: quote.slice(from), isTerm: false })
  }
  return segments.map(({ text, isTerm }) => ({
    text: text.toLowerCase(),
    isTerm,
  }))
}
