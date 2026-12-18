/**
 * Where a reader is and how they got there, worked out from addresses alone.
 * Pure, so it is tested without a browser; `components/navigation/` draws it.
 */

export interface Crumb {
  label: string
  href: string
}

/** What a page whose name lives in the database says about itself. */
export interface PageName {
  name: string
  /** Extra steps between the section and the page (a family's parent). */
  parents?: readonly Crumb[]
  /** False for a page not worth going back to: the 404. */
  returnable?: boolean
}

export type NameLookup = (pathname: string) => PageName | undefined

/**
 * The site's main sections, in the order the header lists them. `short` is
 * for the header's row, which shares its width with the search field.
 */
export const SECTIONS: readonly (Crumb & { short?: string })[] = [
  { label: 'Materials', href: '/materials' },
  { label: 'Structure search', short: 'Structure', href: '/structure' },
  { label: 'Volatility map', short: 'Volatility', href: '/volatility' },
  { label: 'Odor map', href: '/odor-map' },
  { label: 'IFRA amendments', short: 'IFRA', href: '/ifra' },
  { label: 'About', href: '/about' },
]

const HOME: Crumb = { label: 'Home', href: '/' }
const MATERIALS: Crumb = SECTIONS[0]
const ABOUT: Crumb = SECTIONS[5]

/** Every page with a fixed name. */
const PAGE_LABELS: ReadonlyMap<string, string> = new Map([
  ...[HOME, ...SECTIONS].map(({ href, label }) => [href, label] as const),
  ['/about/reading', 'Reading a page'],
  ['/about/safety', 'Safety and standards'],
  ['/about/sources', 'Sources'],
  ['/search', 'Search'],
  ['/compare', 'Compare'],
  ['/saved', 'Saved'],
  ['/account', 'Account'],
  ['/privacy', 'Privacy'],
  ['/terms', 'Terms'],
  ['/login', 'Sign in'],
  ['/signup', 'Create an account'],
  ['/forgot-password', 'Reset your password'],
  ['/reset-password', 'Choose a new password'],
])

/** Steps on the way in, never a place to be sent back to. */
export const SIGN_IN_PAGES: ReadonlySet<string> = new Set([
  '/login',
  '/signup',
  '/forgot-password',
  '/reset-password',
])

/**
 * The section a page belongs to, so the header can mark it. A family page is
 * part of Materials: there is no families index of its own.
 */
export function sectionFor(pathname: string): string | null {
  if (pathname.startsWith('/families/')) return MATERIALS.href
  return (
    SECTIONS.find(
      ({ href }) => pathname === href || pathname.startsWith(`${href}/`)
    )?.href ?? null
  )
}

/**
 * The trail for a page: the links above it, and its own name. `current` is
 * null until a page named by the database has said what it is called.
 */
export function trailFor(
  pathname: string,
  named?: PageName
): { parents: Crumb[]; current: string | null } {
  const isEntry = /^\/(materials|families)\/./.test(pathname)
  const isAboutPage = pathname.startsWith(`${ABOUT.href}/`)
  return {
    parents: [
      HOME,
      ...(isEntry ? [MATERIALS] : []),
      ...(isAboutPage ? [ABOUT] : []),
      ...(named?.parents ?? []),
    ],
    current: named?.name ?? PAGE_LABELS.get(pathname) ?? null,
  }
}

/** What to call an address already visited. Null when its name is unknown. */
export function labelFor(url: URL, nameOf: NameLookup): string | null {
  const { pathname, searchParams } = url
  const label = nameOf(pathname)?.name ?? PAGE_LABELS.get(pathname) ?? null

  if (pathname === '/search') {
    const query = searchParams.get('q')?.trim()
    return query ? `results for “${query}”` : label
  }
  if (pathname === MATERIALS.href) {
    const filtered = ['word', 'family', 'class'].some((filter) =>
      searchParams.get(filter)
    )
    return filtered ? 'filtered materials' : label
  }
  if (pathname === '/compare') {
    return searchParams.get('m')?.includes(',') ? 'your comparison' : label
  }
  return label
}

/**
 * The history entry that led to the current page, as an index into `urls`,
 * or -1 when there is none on this site.
 *
 * Entries for the page itself are passed over: an "On this page" link, a
 * filter and a second search each add one, and none is another page. So are
 * the sign-in pages and any page that marked itself not returnable.
 */
export function previousIndex(
  urls: readonly (string | null)[],
  current: number,
  nameOf: NameLookup
): number {
  const here = urls[current]
  if (!here) return -1
  const { pathname } = new URL(here)

  for (let index = current - 1; index >= 0; index -= 1) {
    const url = urls[index]
    if (!url) continue
    const candidate = new URL(url).pathname
    if (candidate === pathname || SIGN_IN_PAGES.has(candidate)) continue
    if (nameOf(candidate)?.returnable === false) continue
    return index
  }
  return -1
}
