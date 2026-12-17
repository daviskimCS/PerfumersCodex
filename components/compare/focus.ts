/** The page's <h1>, the one thing every state of /compare keeps. */
export const HEADING_ID = 'compare-heading'

/**
 * Where keyboard focus waits when the materials change. The control that
 * changed them can be gone from the new page (a removed column's own link, a
 * form with no room left to add to), and focus on something that goes away
 * falls back to the top of the document.
 */
export function focusHeading() {
  document.getElementById(HEADING_ID)?.focus({ preventScroll: true })
}
