import { headWord } from '@/lib/cited-odors'
import type { MaterialSort } from '@/lib/db/materials'
import { FINE_FRAGRANCE_CATEGORY, isCategoryCode } from '@/lib/ifra/product'

/**
 * One view of the materials index (`app/materials/page.tsx`) as an address.
 * The URL is that page's whole state, so reading and writing it is the page's
 * logic. Pure, like `lib/navigation.ts`, so it is tested without a browser.
 */

/** The database's orders, and the IFRA limit's (`lib/ifra/limit-order.ts`). */
export type BrowseSort = MaterialSort | 'limit'

export interface BrowseQuery {
  /** An odor word the sources print, by its head word (`lib/odor-words.ts`). */
  word: string | null
  sort: BrowseSort
  /** The IFRA product category `sort=limit` reads. Unused by other sorts. */
  category: string
  /**
   * What the IFRA and GHS records of a material hold. One value is known,
   * `NO_STANDARD_NO_CODES`; any other is kept, and matches nothing.
   */
  recorded: string | null
  family: string | null
  /** The structural axis. Independent of `family`; every filter composes. */
  class: string | null
  page: number
}

const DEFAULT_SORT: BrowseSort = 'name'

/**
 * `?recorded=`: the newest check found no IFRA Standard, and no GHS hazard
 * code is stored (`listNoStandardNoCodeIds` in `lib/db/ifra.ts`). It names
 * what the records hold and nothing more: the page that lists by it always
 * says that this is not a statement that a material is safe.
 */
export const NO_STANDARD_NO_CODES = 'no-standard-no-codes'

/** The plain index: every material by name, from the first page. */
const EVERYTHING: BrowseQuery = {
  word: null,
  sort: DEFAULT_SORT,
  category: FINE_FRAGRANCE_CATEGORY,
  recorded: null,
  family: null,
  class: null,
  page: 1,
}

/**
 * The longest word an address may ask for. No stored descriptor is longer
 * (`lib/validation/material-data.ts`), so a longer one matches nothing; it is
 * cut, and marked as cut, because every link on the page repeats it.
 */
const MAX_WORD_LENGTH = 60

export type RawSearchParams = Record<string, string | string[] | undefined>

/** `?sort=a&sort=b` is not a thing a person types; take the first and move on. */
function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value
}

/** A filter's value, or null for one that is missing or blank. */
function filled(value: string | string[] | undefined): string | null {
  return first(value)?.trim() || null
}

function readWord(value: string | string[] | undefined): string | null {
  const word = headWord(first(value) ?? '')
  if (word === '') return null
  const letters = [...word]
  return letters.length > MAX_WORD_LENGTH
    ? `${letters.slice(0, MAX_WORD_LENGTH).join('')}…`
    : word
}

/**
 * Parse leniently, never throw. A hand-mangled query string should show a
 * sensible page, not a 500. The only values that survive unrecognised are the
 * filters, because an unknown word, record, family or class has to reach the
 * empty state rather than silently widen to the whole corpus.
 */
export function readBrowseQuery(params: RawSearchParams): BrowseQuery {
  const sort = first(params.sort)
  const category = filled(params.category)?.toUpperCase()
  const page = Number(first(params.page))

  return {
    word: readWord(params.word),
    sort: sort === 'recently-updated' || sort === 'limit' ? sort : DEFAULT_SORT,
    category: isCategoryCode(category) ? category : FINE_FRAGRANCE_CATEGORY,
    recorded: filled(params.recorded),
    family: filled(params.family),
    class: filled(params.class),
    page: Number.isInteger(page) && page > 1 ? page : 1,
  }
}

/**
 * Build a browse URL, omitting defaults so the plain view stays `/materials`
 * and every state has exactly one address.
 *
 * The limit sort is the exception: it always names its category, fine
 * fragrance too. A limit means nothing without one, and a link that says
 * whose limits it lists still says so when it is pasted somewhere else.
 *
 * `word`, then `sort` and `category`, then `recorded`, lead on purpose:
 * `app/robots.ts` names the addresses that combine them with another filter
 * by what comes first.
 */
export function browseHref(query: BrowseQuery): string {
  const params = new URLSearchParams()
  if (query.word !== null) params.set('word', query.word)
  if (query.sort !== DEFAULT_SORT) params.set('sort', query.sort)
  if (query.sort === 'limit') params.set('category', query.category)
  if (query.recorded !== null) params.set('recorded', query.recorded)
  if (query.family !== null) params.set('family', query.family)
  if (query.class !== null) params.set('class', query.class)
  if (query.page > 1) params.set('page', String(query.page))

  const search = params.toString()
  return search === '' ? '/materials' : `/materials?${search}`
}

/** Every published material whose sources print this word, or a form of it. */
export function wordHref(term: string): string {
  return browseHref({ ...EVERYTHING, word: headWord(term) })
}

/** The most choices a long menu shows before the rest fold. */
const MOST_SHOWN_FIRST = 30

/**
 * A long menu in two parts, so that opening it does not put every choice on
 * the screen at once (the odor words: a few for every material).
 *
 * `first` holds the choices that list the most materials, the most first.
 * `rest` holds every other one in the order given. The cut falls between two
 * counts and never inside one, so no choice is put before another that lists
 * as many. A menu short enough to show whole is not cut, and neither is one
 * where even the top count is shared by too many: both come back in the
 * order given, with nothing in `rest`.
 */
export function splitByCount<Choice extends { count: number }>(
  choices: readonly Choice[],
  mostFirst = MOST_SHOWN_FIRST
): { first: Choice[]; rest: Choice[] } {
  const whole = { first: [...choices], rest: [] }
  if (choices.length <= mostFirst) return whole

  // The lowest count whose choices, with every higher one, still fit.
  let floor: number | null = null
  for (const count of [...new Set(choices.map(({ count }) => count))].sort(
    (a, b) => b - a
  )) {
    if (choices.filter((choice) => choice.count >= count).length > mostFirst) {
      break
    }
    floor = count
  }
  if (floor === null) return whole

  const atLeast = floor
  return {
    // The sort is stable, so equal counts keep the order given.
    first: choices
      .filter(({ count }) => count >= atLeast)
      .sort((a, b) => b.count - a.count),
    rest: choices.filter(({ count }) => count < atLeast),
  }
}
