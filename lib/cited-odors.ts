import type { CitedOdor } from '@/lib/types'

/**
 * Combining what sources say a material smells like into one list of terms.
 *
 * Pure and database-free, like `lib/search/rank.ts`: the material page and
 * `db:review show` both call it, so the maker reviews the list exactly as the
 * page prints it.
 *
 * Combining is de-duplication, never rewording. Two descriptors are one term
 * only when they differ in case, Unicode width or spacing: "Musky" and
 * "musky" merge, "musk" and "musky" stay two terms, and so do "animal" and
 * "animalic". Deciding that two different words mean the same smell would be
 * writing an olfactive description, which is the maker's alone (AGENTS.md).
 */

export interface CombinedOdorTerm {
  /** The term as the page prints it: lower case, spacing collapsed. */
  term: string
  /** Every source that prints it, each once, in the order the lines name them. */
  sourceIds: string[]
}

/** Case, width and spacing are typography; everything else is wording. */
export function foldOdorTerm(text: string): string {
  return text.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim()
}

/**
 * Every descriptor once, with every source that prints it. The terms most
 * sources share come first; ties keep the order in which the lines first
 * name them, so the list is stable for the review fingerprint's sake and
 * reads in the sources' own order.
 */
export function combineCitedOdors(lines: CitedOdor[]): CombinedOdorTerm[] {
  const byTerm = new Map<string, { sourceIds: string[]; first: number }>()
  for (const line of lines) {
    for (const descriptor of line.descriptors) {
      const term = foldOdorTerm(descriptor)
      if (term === '') continue
      const entry = byTerm.get(term)
      if (entry === undefined) {
        byTerm.set(term, { sourceIds: [line.sourceId], first: byTerm.size })
      } else if (!entry.sourceIds.includes(line.sourceId)) {
        entry.sourceIds.push(line.sourceId)
      }
    }
  }
  return [...byTerm.entries()]
    .sort(
      ([, a], [, b]) =>
        b.sourceIds.length - a.sourceIds.length || a.first - b.first
    )
    .map(([term, { sourceIds }]) => ({ term, sourceIds }))
}

/** A stretch of a quote: plain text, or one of the line's descriptors. */
export interface QuoteSegment {
  text: string
  isTerm: boolean
}

/**
 * Cuts a quote at its descriptors so the page can mark them. The segments
 * joined are the quote, character for character: marking never rewords.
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
  return segments
}
