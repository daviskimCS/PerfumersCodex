import type { MetadataRoute } from 'next'

import { env } from '@/lib/env'

/**
 * robots.txt: crawl the reference, skip the per-reader and machine routes.
 *
 * The disallowed paths hold nothing a search result should point at: account
 * and saved pages redirect a crawler to /login, the auth routes are one-time
 * links, and /api answers JSON. Search result pages are left out too, since
 * every query string would otherwise be indexed as its own thin page.
 *
 * On /materials, the list for one odor word, the order for one IFRA category
 * and the list by what the IFRA and GHS records hold are worth finding. What
 * they combine into is not: the controls there are plain links, so a crawler
 * that followed them all would ask for thousands of near-identical lists,
 * each read from the database. `browseHref` (lib/browse.ts) writes those
 * three first, so an `&` after any of them means a combination. The
 * volatility map's family picker does the same with `highlight`
 * (`volatilityHref`, lib/volatility/families.ts).
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: [
        '/account',
        '/saved',
        '/search',
        '/api/',
        '/auth/',
        '/materials?word=*&',
        '/materials?sort=limit&category=*&',
        '/materials?recorded=*&',
        '/volatility?family=*&',
      ],
    },
    sitemap: new URL('/sitemap.xml', env.NEXT_PUBLIC_SITE_URL).toString(),
  }
}
