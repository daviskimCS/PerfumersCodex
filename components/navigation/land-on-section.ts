/**
 * Finishes a link to a section of another page, such as
 * `/materials/iso-e-super#safety`.
 *
 * Next looks for the section once, as soon as the new page is up. A page that
 * shows its skeleton first does not have it yet, and without this the reader
 * is left wherever they had scrolled to on the page before. This waits for
 * the section and goes there when it arrives, unless the reader has started
 * to move about by then.
 *
 * Returns what calls the wait off, for when they leave first.
 */
export function landOnSection(main: HTMLElement): (() => void) | undefined {
  const id = window.location.hash.slice(1)
  if (id === '' || document.getElementById(id) !== null) return undefined

  const moved = new AbortController()
  const arrivals = new MutationObserver(() => {
    const section = document.getElementById(id)
    if (section === null) return
    stop()
    // Not the smooth scroll of an in-page link: this is where the page opens.
    section.scrollIntoView({ behavior: 'instant' })
  })
  const stop = () => {
    arrivals.disconnect()
    moved.abort()
  }

  arrivals.observe(main, { childList: true, subtree: true })
  for (const type of ['wheel', 'touchmove', 'keydown']) {
    window.addEventListener(type, stop, { passive: true, signal: moved.signal })
  }
  return stop
}
