/**
 * The address of a comparison: `/compare?m=iso-e-super,ambroxan`. The whole
 * state of the page is in it, so a comparison can be shared, kept and gone
 * back to. Pure, and free of everything else the page needs, because the
 * browser imports it too (`components/compare/material-chooser.tsx`).
 */

/** One material is not a comparison. */
export const MIN_COMPARED = 2
/** What still fits side by side on a laptop. */
export const MAX_COMPARED = 4

export interface Asked {
  /** In the reader's order, each once, at most `MAX_COMPARED`. */
  slugs: string[]
  /** The address named more than fit, and the rest were dropped. */
  tooMany: boolean
}

/**
 * The slugs an address asks for. Lenient, as every address on the site is:
 * `?m=a,b`, the `?m=a&m=b` the browser's own form sends, stray commas and
 * repeats all read the same. Whether a slug is a published material is not
 * known here.
 *
 * Cut to four before anything is loaded, so a long address cannot ask the
 * database for more.
 */
export function readCompared(
  raw: string | readonly string[] | undefined
): Asked {
  const values = raw === undefined ? [] : typeof raw === 'string' ? [raw] : raw
  const slugs = [
    ...new Set(
      values
        .flatMap((value) => value.split(','))
        .map((slug) => slug.trim())
        .filter((slug) => slug !== '')
    ),
  ]
  return {
    slugs: slugs.slice(0, MAX_COMPARED),
    tooMany: slugs.length > MAX_COMPARED,
  }
}

/**
 * The one address for these materials in this order. Written out rather than
 * through URLSearchParams, which would turn the commas into `%2C`.
 */
export function compareHref(slugs: readonly string[]): string {
  return slugs.length === 0
    ? '/compare'
    : `/compare?m=${slugs.map(encodeURIComponent).join(',')}`
}
