import { statesStrength, wordOf } from '@/lib/odor-words'
import type { CitedOdor } from '@/lib/types'

/**
 * Combining what sources say a material smells like into one list of terms,
 * and finding the materials whose sources share one.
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
 * The maker's head word for a term as a source prints it or a reader types
 * it: "Musky" is "musk". A word in no line of `lib/odor-words.ts` is itself.
 */
export function headWord(text: string): string {
  return wordOf(foldOdorTerm(text))
}

/** Each form a word is printed in, with the ids of whoever prints it. */
type PrintedForms = Map<string, Set<string>>

/**
 * Every word in some lines once, by head word. `printerOf` says who a line
 * speaks for: its source on one material's page, its material across all of
 * them. Both count words here, so a page and the index cannot disagree on
 * what is one word.
 */
function printedWords<Line extends { descriptors: readonly string[] }>(
  lines: readonly Line[],
  printerOf: (line: Line) => string
): Map<string, PrintedForms> {
  // Maps keep insertion order and the sorts below are stable, so ties need
  // no help.
  const words = new Map<string, PrintedForms>()
  for (const line of lines) {
    for (const descriptor of line.descriptors) {
      const term = foldOdorTerm(descriptor)
      if (term === '') continue
      const word = wordOf(term)
      const forms = words.get(word) ?? new Map<string, Set<string>>()
      words.set(word, forms)
      forms.set(term, (forms.get(term) ?? new Set()).add(printerOf(line)))
    }
  }
  return words
}

/**
 * A word's forms, the one to call it by first: the one most print, the first
 * printed on a tie. A form that states a strength ("intensely green") comes
 * after every plain one.
 */
function rankForms(forms: PrintedForms): string[] {
  return [...forms]
    .sort(
      ([a, aIds], [b, bIds]) =>
        Number(statesStrength(a)) - Number(statesStrength(b)) ||
        bIds.size - aIds.size
    )
    .map(([term]) => term)
}

/** Everyone who prints any form of a word, in the order given. */
function printersOf(forms: PrintedForms, order: Iterable<string>): string[] {
  const printedBy = new Set([...forms.values()].flatMap((ids) => [...ids]))
  return [...order].filter((id) => printedBy.has(id))
}

/**
 * Every word once, with every source that prints a form of it. The words most
 * sources share come first; ties keep the order in which the lines first
 * name them, so the list is stable for the review fingerprint's sake and
 * reads in the sources' own order. `rankForms` says which form names a word.
 */
export function combineCitedOdors(lines: CitedOdor[]): CombinedOdorTerm[] {
  const lineOrder = new Set(lines.map((line) => line.sourceId))
  return [...printedWords(lines, (line) => line.sourceId).values()]
    .map((forms) => ({
      term: rankForms(forms)[0],
      sourceIds: printersOf(forms, lineOrder),
    }))
    .sort((a, b) => b.sourceIds.length - a.sourceIds.length)
}

/**
 * The lines that print a word, or a form of it, in the order given: what a
 * band stands on. The same test as `combineCitedOdors`, so a band's lines
 * are exactly the ones its citations name.
 */
export function linesPrinting<Line extends { descriptors: readonly string[] }>(
  lines: readonly Line[],
  term: string
): Line[] {
  const word = headWord(term)
  return lines.filter((line) =>
    line.descriptors.some((descriptor) => headWord(descriptor) === word)
  )
}

/** Words quoted about one material, in the order of its lines. */
export interface MaterialWords {
  materialId: string
  descriptors: readonly string[]
}

/** A word across materials: what `/materials?word=` filters by. */
export interface IndexedOdorWord {
  /** The head word, which is what an address carries (`lib/browse.ts`). */
  word: string
  /**
   * Every form the sources print, the one to call the word by first: the
   * head word if any source prints it, or else the form most materials have.
   * Print one of these and never `word`, which may be nobody's.
   */
  forms: string[]
  /** Every material with a source that prints one of them, in line order. */
  materialIds: string[]
}

const ALPHABETICAL = new Intl.Collator('en')

/**
 * Every word the lines print, with the materials it is printed about, A to Z
 * by the form that names it.
 *
 * A whole descriptor counts, never a piece of a quote. Two are one word here
 * exactly when a material page shows them as one band, so "rose petals" is
 * not "rose", and a word that no line of the maker's list joins to another
 * stays apart.
 */
export function indexOdorWords(
  lines: readonly MaterialWords[]
): IndexedOdorWord[] {
  const lineOrder = new Set(lines.map((line) => line.materialId))
  return [...printedWords(lines, (line) => line.materialId)]
    .map(([word, forms]) => ({
      word,
      forms: [
        ...(forms.has(word) ? [word] : []),
        ...rankForms(forms).filter((form) => form !== word),
      ],
      materialIds: printersOf(forms, lineOrder),
    }))
    .sort((a, b) => ALPHABETICAL.compare(a.forms[0], b.forms[0]))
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
