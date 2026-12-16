'use client'

import { useEffect } from 'react'

/**
 * Makes Back work after an in-page link.
 *
 * "On this page" links and citations are plain `#` links on purpose: the
 * browser does the scroll, the `:target` mark and where Tab goes next. But
 * the history entry the browser adds for one carries no state, and Next
 * ignores an entry without its own state when it is returned to. So: follow
 * "Safety", then a link to another page, then Back, and the address changed
 * while the page did not.
 *
 * The new entry is the same page, so it gets a copy of the state the entry
 * it was followed from had. Not `router.replace`, which does the same but
 * fetches the page again for every jump.
 */
export function HashHistory() {
  useEffect(() => {
    let left: { page: string; state: unknown } | null = null
    const page = () => window.location.pathname + window.location.search

    // Enter on a link is a click too. Captured, so it runs before the link.
    const onClick = () => {
      left = { page: page(), state: window.history.state }
    }
    const onHashChange = () => {
      if (window.history.state !== null || left?.page !== page()) return
      window.history.replaceState(left.state, '')
    }
    document.addEventListener('click', onClick, { capture: true })
    window.addEventListener('hashchange', onHashChange)
    return () => {
      document.removeEventListener('click', onClick, { capture: true })
      window.removeEventListener('hashchange', onHashChange)
    }
  }, [])

  return null
}
