'use client'

import { Analytics as VercelAnalytics } from '@vercel/analytics/next'

/**
 * Vercel Web Analytics, told the page and never the query string.
 *
 * Left alone it reports the whole address, so `/search?q=…` and
 * `/structure?smarts=…` would give the host what a reader typed, beside the
 * country and browser it records with each view. /privacy says it does not.
 */
export function Analytics() {
  return (
    <VercelAnalytics
      beforeSend={(event) => ({ ...event, url: withoutQuery(event.url) })}
    />
  )
}

function withoutQuery(address: string): string {
  const url = new URL(address)
  return url.origin + url.pathname
}
