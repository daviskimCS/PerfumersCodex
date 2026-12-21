/**
 * The notes on `/about/example`: one for each part of a material page, and
 * the rules for which one a reader is looking at. Pure, so it is tested
 * without a browser; `components/about/page-tour.tsx` draws it.
 *
 * Every sentence describes what the page does and is cut from the other About
 * pages (`more` names the passage), so re-check a note when that passage or
 * the part it describes changes. A note never describes a smell and never
 * states a fact about a material: those come only from the page beside it.
 */

export interface TourPart {
  id: string
  title: string
  /** One or two short paragraphs. */
  body: readonly string[]
  /** The About passage that says the same at length. */
  more: { label: string; href: string }
  /**
   * What the note is about: a selector inside the example page. A part the
   * page does not have (no similar materials, no CAS number) is left out,
   * and the rest are numbered without it.
   */
  target: string
  /**
   * Parts that stand on one screen share a group. Scrolling cannot tell them
   * apart, so it shows the group's first; the numbers and the arrow keys
   * reach the others.
   */
  group?: string
  /** Where the number stands: before the part unless this says after. */
  marker?: 'after'
}

export const TOUR_PARTS: readonly TourPart[] = [
  {
    id: 'name',
    title: 'Kind, family and name',
    body: [
      'The small line says which of three kinds the material is: synthetic, natural or isolate.',
      'The family after it, such as Woody, is my own editorial grouping, not a cited fact.',
    ],
    more: { label: 'What a material is here', href: '/about/reading#material' },
    target: '[data-part="name"]',
    group: 'top',
  },
  {
    id: 'identifiers',
    title: 'CAS number, formula and weight',
    body: [
      'Trade names vary from supplier to supplier. The CAS number is the surest way to tell whether two products are the same material.',
      'Under it, the molecular formula and the weight in grams per mole.',
    ],
    more: { label: 'The top of a page', href: '/about/reading#top' },
    target: '[data-part="identifiers"]',
    group: 'top',
  },
  {
    id: 'citation',
    title: 'The small numbers are citations',
    body: ['Each one links to the Sources list at the foot of the page.'],
    more: { label: 'Citations', href: '/about/sources#citations' },
    target: '[data-part="identifiers"] sup',
    group: 'top',
    marker: 'after',
  },
  {
    id: 'facts',
    title: 'Limit, use level and hazards',
    body: [
      'The IFRA limit is the highest share of the material allowed in the finished product, for the product category chosen here. Until you choose one, it is Category 4, fine fragrance.',
      'Under it, the typical use level and the GHS hazard codes.',
    ],
    more: { label: 'IFRA limits', href: '/about/safety#ifra' },
    target: '[data-part="facts"]',
    group: 'top',
  },
  {
    id: 'figure',
    title: 'The structure',
    body: [
      'A drawing of the molecule, made by the RDKit chemistry software from the material’s SMILES string. It is a picture of the chemistry, not a cited fact.',
      'The chemical classes under it are worked out from the structure, not assigned by hand.',
    ],
    more: { label: 'The top of a page', href: '/about/reading#top' },
    target: '[data-part="figure"]',
    group: 'top',
  },
  {
    id: 'bands',
    title: 'The colored bands',
    body: [
      'The odor words published sources use, in their words, not this site’s. A wider band means more of the sources use that word, not that the smell is stronger. The colors only tell the words apart.',
      'Choose a word to read the lines it comes from.',
    ],
    more: { label: 'Olfactive', href: '/about/reading#olfactive' },
    target: '[data-part="bands"]',
  },
  {
    id: 'names',
    title: 'Names and identifiers',
    body: [
      'Folded away here: trade names, supplier names, other names, abbreviations and systematic names. One molecule is often sold under many names, and each name cites the document it came from.',
    ],
    more: { label: 'The top of a page', href: '/about/reading#top' },
    target: '[data-part="names"]',
  },
  {
    id: 'olfactive',
    title: 'Olfactive',
    body: [
      'A description of how the material smells, written by hand at the bench. When it carries no citation, the page says it was written from my own bench experience.',
      '“What sources say” is separate: it quotes the odor words published sources use, each line in its source’s own words and cited.',
    ],
    more: { label: 'Olfactive', href: '/about/reading#olfactive' },
    target: '#olfactive',
  },
  {
    id: 'safety',
    title: 'Safety',
    body: [
      'One row for each IFRA category, with the limit for the finished product in that category. The badge names the amendment that issued the Standard.',
      'GHS gives each kind of hazard a code, such as H317. Each code cites the safety data sheet or classification it came from.',
    ],
    more: { label: 'Safety and standards', href: '/about/safety#ifra' },
    target: '#safety',
  },
  {
    id: 'usage',
    title: 'Usage',
    body: [
      'Typical use is the range the cited source gives for how much of the material is commonly used. Producers often do not say whether the figure is a share of the fragrance concentrate or of the finished product.',
    ],
    more: { label: 'Usage', href: '/about/reading#usage' },
    target: '#usage',
  },
  {
    id: 'sources',
    title: 'Sources',
    body: [
      'Every small number on the page leads here. Each entry gives the document’s title, what kind of source it is, and the date it was accessed.',
    ],
    more: { label: 'Citations', href: '/about/sources#citations' },
    target: '#sources',
  },
  {
    id: 'computed',
    title: 'Computed properties',
    body: [
      'Values worked out from the structure by RDKit. They are calculations, not measurements and not cited facts, and none of them tells you how a material smells or how long it lasts.',
    ],
    more: { label: 'Computed values', href: '/about/reading#computed' },
    target: '#computed',
  },
  {
    id: 'similar',
    title: 'Structurally similar',
    body: [
      'Scores how many structural fragments two molecules share, from 0 (none) to 1 (identical). Similar structure does not mean similar smell.',
    ],
    more: { label: 'Similar materials', href: '/about/reading#computed' },
    target: '#similar',
  },
]

/**
 * The parts as scrolling sees them: each entry lists the positions, in
 * `parts`, of one group. A part with no group is a group of its own.
 */
export function groupsOf(
  parts: readonly Pick<TourPart, 'group'>[]
): number[][] {
  const groups: number[][] = []
  parts.forEach((part, index) => {
    const last = groups[groups.length - 1]
    if (
      part.group !== undefined &&
      last !== undefined &&
      parts[last[0]].group === part.group
    ) {
      last.push(index)
    } else {
      groups.push([index])
    }
  })
  return groups
}

/**
 * How far down the window a part's top must have come to be the one being
 * read: a third of the way, never above the page's scroll-padding (where a
 * jump puts a part's top). Over the last stretch of the page the line eases
 * down to the foot of the window, because the short parts at the end could
 * otherwise never climb to it. The "On this page" list marks its sections by
 * the same rule (`components/on-this-page-links.tsx`).
 */
export function readingLine({
  padding,
  windowHeight,
  scrollTop,
  scrollHeight,
}: {
  /** The page's `scroll-padding-top`, in pixels. */
  padding: number
  windowHeight: number
  scrollTop: number
  scrollHeight: number
}): number {
  const line = Math.max(padding + 8, windowHeight / 3)
  const reach = windowHeight - line
  const range = scrollHeight - windowHeight
  const left = Math.max(range - scrollTop, 0)
  const stretch = Math.min(reach, range)
  return stretch > 0 && left < stretch
    ? line + reach * (1 - left / stretch)
    : line
}

/**
 * Which group is being read: the last whose top has passed the line, or the
 * first while none has. `tops` are measured from the top of the window.
 */
export function groupInView(tops: readonly number[], line: number): number {
  let found = 0
  tops.forEach((top, index) => {
    if (top <= line) found = index
  })
  return found
}

/**
 * Where to scroll to so that a part can be read: the earliest part of its
 * own group that still leaves it on screen. Stepping through the pieces at
 * the top of the page then moves the page once and not five times.
 *
 * `group` lists each part's top and bottom, in order, up to and including
 * the one wanted (the last); `room` is the height there is to show them in.
 * An earlier part that starts below the wanted one's top is passed over: on
 * a wide screen the structure stands beside the name, not under the limits,
 * and scrolling to the limits would cut its top off.
 */
export function anchorFor(
  group: readonly { top: number; bottom: number }[],
  room: number
): number {
  const wanted = group[group.length - 1]
  const index = group.findIndex(
    ({ top }) => top <= wanted.top && wanted.bottom - top <= room
  )
  return index === -1 ? group.length - 1 : index
}
