import { CitationLink } from '@/components/material/citation-link'
import { SourceEntry } from '@/components/material/sources-panel'
import type { OdorWordDefinition } from '@/lib/types'

/**
 * What published sources say an odor word means, above that word's list of
 * materials (`/materials?word=`, migration 0018, the maker's decision of
 * 2026-12-20). Each definition is its source's own, exactly as printed and
 * cited: the heading the source prints it under, who wrote it, the credit
 * its terms of use require, and the source itself. Nothing here is this
 * site's wording, and no word is given a meaning nobody published.
 *
 * Only definitions the maker published arrive (`listPublishedDefinitions`,
 * lib/db/odor-definitions.ts). Most words have none, and then nothing is
 * drawn: an empty box would suggest a meaning is owed.
 *
 * Never folded (components/fold.tsx): the line under the quotes limits what
 * they claim. A source defines the word as that source uses it, while the
 * materials below are listed by what other sources print about them, so
 * without that line a definition would read as a description of them. For
 * the same reason this is never shown on a material page.
 *
 * The heading a source prints is set in lower case, as a quoted odor line's
 * capitals are (display only); the definition keeps its own. Brand brown
 * only: a word's color belongs to its band on a material page.
 */
export function WordDefinitions({
  name,
  definitions,
}: {
  /** The word as the list calls it: a form some source prints. */
  name: string
  definitions: OdorWordDefinition[]
}) {
  if (definitions.length === 0) return null

  return (
    <section
      aria-labelledby="word-definitions-heading"
      className="mt-6 max-w-measure border-l-2 border-border pl-4"
    >
      <h2 id="word-definitions-heading" className="text-sm font-medium">
        What sources say &ldquo;{name}&rdquo; means
      </h2>
      <ul className="mt-2 space-y-3 text-sm">
        {definitions.map((definition, index) => (
          <li key={definition.source.id}>
            <q>{definition.quote}</q>{' '}
            {/* Kept together: a citation must not break from its line. */}
            <span className="inline-block text-muted-foreground">
              {definition.attribution}, under &ldquo;
              {definition.term.toLowerCase()}&rdquo;
              <CitationLink
                number={index + 1}
                of={`${definition.attribution}'s definition`}
              />
            </span>
            {definition.credit === null ? null : (
              <p className="mt-1 text-xs text-muted-foreground">
                {definition.credit}
              </p>
            )}
          </li>
        ))}
      </ul>
      <p className="mt-3 text-sm text-muted-foreground">
        {definitions.length === 1 ? 'A definition' : 'Definitions'} of the word,
        not of any material listed here, and not this site&rsquo;s.
      </p>
      <ol className="mt-3 space-y-2 text-sm">
        {definitions.map((definition, index) => (
          <SourceEntry
            key={definition.source.id}
            source={definition.source}
            number={index + 1}
          />
        ))}
      </ol>
    </section>
  )
}
