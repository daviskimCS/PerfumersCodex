/**
 * Which listings crawlers are kept off, and which visitors are crawlers.
 *
 * The filters on `/materials` are plain links, so a crawler that follows them
 * all asks for tens of thousands of near-identical lists, each read from the
 * database. `robots.txt` asks it not to (`app/robots.ts`), and in December
 * 2026 Meta's search crawler was found loading them anyway, most of the site's
 * database traffic for the month. So `proxy.ts` also refuses, before anything
 * is read. The rule and the patterns below say one thing in two forms;
 * `crawlers.test.ts` holds them together.
 *
 * Every single filter stays open, and so does every material's own page, which
 * the sitemap lists.
 */

/** The parameters that narrow, order or page a listing, by path. */
const LISTING_PARAMS = new Map([
  // `category` belongs to `sort=limit` and is not a second choice.
  ['/materials', ['word', 'sort', 'recorded', 'family', 'class', 'page']],
  ['/volatility', ['family', 'highlight']],
])

/**
 * The same rule for robots.txt. `browseHref` and `volatilityHref` write their
 * parameters in one order, so an `&` after any of these means a second one.
 */
export const COMBINATION_PATTERNS = [
  '/materials?word=*&',
  '/materials?sort=limit&category=*&',
  '/materials?sort=recently-updated&',
  '/materials?recorded=*&',
  '/materials?family=*&',
  '/materials?class=*&',
  '/volatility?family=*&',
]

/** Whether an address combines two or more of a listing's choices. */
export function isCombinedListing({
  pathname,
  searchParams,
}: Pick<URL, 'pathname' | 'searchParams'>): boolean {
  const params = LISTING_PARAMS.get(pathname) ?? []
  return params.filter((param) => searchParams.has(param)).length > 1
}

/**
 * Link previews: one fetch because a person shared the link. They name
 * themselves like crawlers, and the page they ask for is one somebody wants.
 */
const LINK_PREVIEW = /twitterbot|slackbot|discordbot|telegrambot|linkedinbot/i

/**
 * What crawlers call themselves. "bot" counts only as the end of a name
 * ("Googlebot/2.1", "PetalBot;"), because Cubot is a make of phone.
 */
const CRAWLER = /bot[/;)]|crawler|spider|meta-(?:webindexer|externalagent)/i

/**
 * Whether a user agent says it is a crawler. One that lies passes: this saves
 * bandwidth and protects nothing.
 */
export function isCrawler(userAgent: string | null): boolean {
  return (
    userAgent !== null &&
    CRAWLER.test(userAgent) &&
    !LINK_PREVIEW.test(userAgent)
  )
}
