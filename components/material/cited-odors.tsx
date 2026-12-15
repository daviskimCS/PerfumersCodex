import { TextQuote } from 'lucide-react'

import { EmptyState } from '@/components/empty-state'
import { combineCitedOdors } from '@/lib/cited-odors'
import type { Citation, CitedOdor } from '@/lib/types'

import { Cite, CiteAll } from './cite'
import { Field, FieldList, PanelSection } from './section'

/**
 * "What sources say": what published sources say the material smells like,
 * in their own words. It sits under the maker's olfactive description and is
 * kept apart from it on purpose (AGENTS.md): the maker's description is the
 * only olfactive text written for this site, and nothing here is.
 *
 * Two views of the same lines. First every term once, with the superscripts
 * of every source that uses it (`lib/cited-odors.ts`, the terms most sources
 * share first). Then each line as its source printed it, in quotation marks,
 * with who wrote it and, when the source says, how it was smelled. Nothing
 * here is reworded: validation refuses a descriptor that its quote does not
 * print, and the terms merge only when they are spelled the same.
 *
 * The maker's key facets render as outline badges; these terms stay plain
 * text so the two lists cannot be mistaken for each other.
 */
export function CitedOdorsPanel({
  citedOdors,
  sources,
}: {
  citedOdors: CitedOdor[]
  sources: Citation[]
}) {
  const terms = combineCitedOdors(citedOdors)

  return (
    <PanelSection
      title="What sources say"
      icon={TextQuote}
      info={
        <div className="space-y-2">
          <p>
            Each line below is one published source&apos;s own odor description,
            quoted exactly as it prints it and cited: a producer&apos;s or
            seller&apos;s page, The Good Scents Company&apos;s odor description,
            or a register that names who wrote it. Pages that only relay other
            houses&apos; descriptions are left out.
          </p>
          <p>
            The row of terms combines them: each term once, with every source
            that uses it, the terms most sources share first. Terms merge only
            when they are spelled the same, so &ldquo;musk&rdquo; and
            &ldquo;musky&rdquo; stay apart. Nothing is reworded or summarized.
          </p>
        </div>
      }
    >
      {citedOdors.length === 0 ? (
        <EmptyState
          compact
          icon={TextQuote}
          headingLevel={3}
          title="No source quoted yet"
          description="This part quotes what published sources say the material smells like, each in its own words and cited. None has been quoted for this material yet."
        />
      ) : (
        <>
          <p className="max-w-measure text-sm text-muted-foreground">
            In the sources&apos; own words, combined. Not the maker&apos;s
            description.
          </p>

          <ul
            aria-label="Terms the sources use, the most shared first"
            className="mt-5 flex max-w-measure flex-wrap gap-x-5 gap-y-2 text-lg"
          >
            {terms.map(({ term, sourceIds }) => (
              <li key={term}>
                {term}
                <CiteAll sources={sources} sourceIds={sourceIds} />
              </li>
            ))}
          </ul>

          <div className="mt-6">
            <FieldList>
              {citedOdors.map((line, index) => (
                <Field
                  key={`${line.sourceId}-${index}`}
                  term={line.attribution}
                  value={
                    <>
                      <q>{line.quote}</q>
                      <Cite sources={sources} sourceId={line.sourceId} />
                      {line.context !== null ? (
                        <span className="block text-sm text-muted-foreground">
                          {line.context}
                        </span>
                      ) : null}
                    </>
                  }
                />
              ))}
            </FieldList>
          </div>
        </>
      )}
    </PanelSection>
  )
}
