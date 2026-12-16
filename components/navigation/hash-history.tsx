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
 *
 * Back also puts keyboard focus on the link that was followed. Browsers
 * restore the scroll but leave focus at the far end, so checking a citation
 * lost a keyboard reader's place: the next Tab jumped back down to the source.
 */
export function HashHistory() {
  useEffect(() => {
    let left: { page: string; state: unknown } | null = null
    const page = () => window.location.pathname + window.location.search
    /** In-page links followed and not yet returned from, the latest last. */
    let followed: { link: HTMLAnchorElement; from: string; to: string }[] = []

    // Enter on a link is a click too. Captured, so it runs before the link.
    const onClick = (event: MouseEvent) => {
      left = { page: page(), state: window.history.state }
      const link =
        event.target instanceof Element
          ? event.target.closest<HTMLAnchorElement>('a[href^="#"]')
          : null
      if (link !== null && link.hash !== window.location.hash) {
        followed.push({ link, from: window.location.hash, to: link.hash })
      }
    }
    const refocus = () => {
      const { hash } = window.location
      if (followed.at(-1)?.to === hash) return
      const index = followed.findLastIndex(({ from }) => from === hash)
      // Back lands on the link; Forward, on what it points at.
      const place =
        followed[index]?.link ?? document.getElementById(hash.slice(1))
      followed = followed.slice(0, Math.max(index, 0))
      // The scroll is the browser's to restore.
      if (place?.isConnected) place.focus({ preventScroll: true })
    }
    const onHashChange = () => {
      refocus()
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
