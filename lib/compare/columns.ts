import { combineCitedOdors, type CombinedOdorTerm } from '@/lib/cited-odors'
import { dosageRange } from '@/lib/dosage-range'
import { ifraStanding } from '@/lib/ifra/product'
import { wordOf } from '@/lib/odor-words'
import type { Citation, MaterialDetail, UsageLimit } from '@/lib/types'

/**
 * What /compare works out from the materials it stands side by side. Pure and
 * database-free, like the modules it calls: the words are combined, the
 * standing read and the numbers counted exactly as each material's own page
 * does it, so the two pages cannot disagree.
 */

/**
 * The column a material stands in. Citation numbers start again at 1 for
 * every material, so beside another one a bare "4" says nothing. There, each
 * is printed with its column's letter: "A4" is source 4 of the material in
 * column A, under the number it has on that material's own page.
 */
export interface MaterialColumn {
  /** "A" for the first. */
  letter: string
  name: string
  /** The material's own page, where the links to its sections lead. */
  href: string
}

export function materialColumn(
  { slug, canonicalName }: Pick<MaterialDetail, 'slug' | 'canonicalName'>,
  index: number
): MaterialColumn {
  return {
    letter: String.fromCharCode(65 + index),
    name: canonicalName,
    href: `/materials/${slug}`,
  }
}

export interface WordSplit {
  /**
   * One row per word that sources print for more than one of the materials,
   * and in it one entry per column: the form that material's sources use,
   * with those sources, or null where none prints the word. Words in the most
   * columns come first, then those the most sources print.
   */
  shared: (CombinedOdorTerm | null)[][]
  /** Per column, the words no other column has, in its own page's order. */
  alone: CombinedOdorTerm[][]
}

/**
 * Splits the words of several materials into the shared and the unshared.
 *
 * Two words are one only where the maker lists them as forms of one word
 * (`wordOf`, lib/odor-words.ts), and each column keeps its own form: "amber"
 * beside "ambery". Two different words never match, however alike they may
 * smell. Deciding that would be describing a smell, which is the maker's
 * alone (AGENTS.md).
 */
export function splitWords(
  materials: readonly Pick<MaterialDetail, 'citedOdors'>[]
): WordSplit {
  const rows = new Map<string, (CombinedOdorTerm | null)[]>()
  materials.forEach(({ citedOdors }, column) => {
    for (const use of combineCitedOdors(citedOdors)) {
      const word = wordOf(use.term)
      const row = rows.get(word) ?? materials.map(() => null)
      row[column] = use
      rows.set(word, row)
    }
  })

  const columnsIn = (row: (CombinedOdorTerm | null)[]) =>
    row.filter((use) => use !== null).length
  const sourcesIn = (row: (CombinedOdorTerm | null)[]) =>
    row.reduce((sum, use) => sum + (use?.sourceIds.length ?? 0), 0)

  // A map keeps insertion order and the sort is stable, so ties stay in the
  // order the columns name them.
  const all = [...rows.values()]
  return {
    shared: all
      .filter((row) => columnsIn(row) > 1)
      .sort(
        (a, b) => columnsIn(b) - columnsIn(a) || sourcesIn(b) - sourcesIn(a)
      ),
    alone: materials.map((_, column) =>
      all.flatMap((row) => {
        const use = row[column]
        return use && columnsIn(row) === 1 ? [use] : []
      })
    ),
  }
}

/** "4", "5A", "10B": by the number, then the letter. */
const CODE_ORDER = new Intl.Collator('en', { numeric: true })

/**
 * Every category that any of the materials' Standards in force lists, once,
 * in IFRA's order: the choices of the page's one picker. Empty when none of
 * them has a Standard.
 */
export function categoriesIn(
  materials: readonly Pick<MaterialDetail, 'usageLimits' | 'ifraAbsences'>[]
): Pick<UsageLimit, 'categoryId' | 'categoryName'>[] {
  const names = new Map<string, string>()
  for (const { usageLimits, ifraAbsences } of materials) {
    const standing = ifraStanding(usageLimits, ifraAbsences)
    if (standing.kind !== 'standard') continue
    for (const { categoryId, categoryName } of standing.limits) {
      names.set(categoryId, categoryName)
    }
  }
  return [...names]
    .map(([categoryId, categoryName]) => ({ categoryId, categoryName }))
    .sort((a, b) => CODE_ORDER.compare(a.categoryId, b.categoryId))
}

/**
 * The sources a material's column cites, each with the number it has on the
 * material's own page. Only these are listed under a comparison: the rest of
 * a material's sources back facts that this page does not show.
 *
 * Must name every source the column's cells cite
 * (`components/compare/comparison.tsx`), or a citation leads nowhere. Every
 * category of a Standard counts, because the reader can switch to it.
 */
export function citedSources(
  material: MaterialDetail
): { number: number; source: Citation }[] {
  const { usageGuidance } = material
  const standing = ifraStanding(material.usageLimits, material.ifraAbsences)
  const cited = new Set<string | null>([
    ...(material.molecularWeight === null ? [] : [material.identitySourceId]),
    ...(standing.kind === 'standard'
      ? standing.limits.map((limit) => limit.sourceId)
      : []),
    ...(standing.kind === 'no-standard' ? [standing.absence.sourceId] : []),
    ...(usageGuidance !== null && dosageRange(usageGuidance) !== null
      ? [usageGuidance.sourceId]
      : []),
    ...material.hazards.map((hazard) => hazard.sourceId),
    ...combineCitedOdors(material.citedOdors).flatMap((use) => use.sourceIds),
  ])
  return material.sources.flatMap((source, index) =>
    cited.has(source.id) ? [{ number: index + 1, source }] : []
  )
}
