import Link from 'next/link'
import { TextQuote } from 'lucide-react'

import { EmptyState } from '@/components/empty-state'
import { markDescriptors } from '@/lib/cited-odors'
import type { Citation, CitedOdor } from '@/lib/types'

import { Cite } from './cite'
import { termStyle } from './odor-styles'
import { Field, FieldList, PanelSection } from './section'

/**
 * "What sources say": what published sources say the material smells like,
 * in their own words. It sits under the maker's olfactive description and is
 * kept apart from it on purpose (AGENTS.md): the maker's description is the
 * only olfactive text written for this site, and nothing here is.
 *
 * Each line as its source worded it, in lower case and quotation marks, with
 * who wrote it and, when the source says, how it was smelled. The same words combined are
 * the bands under the material's name (`./scent-bands`), and each word is
 * marked here in its band's colour, so a reader can trace a band back to the
 * lines it came from. Marking changes nothing in a quote but its capitals
 * (`markDescriptors`), and validation refuses a descriptor that its quote
 * does not print.
 */
export function CitedOdorsPanel({
  slug,
  citedOdors,
  sources,
  familySlug,
}: {
  /** Only for the link to the odor map, where this material is marked. */
  slug: string
  citedOdors: CitedOdor[]
  sources: Citation[]
  /** The same family the bands were given, so a mark matches its band. */
  familySlug: string | undefined
}) {
  return (
    <PanelSection
      title="What sources say"
      icon={TextQuote}
      info={
        <div className="space-y-2">
          <p>
            Each line below is one published source&apos;s own odor description,
            in its exact words and cited, sometimes only the part that names the
            smell, with capitals set in lower case so they all read alike: a
            producer&apos;s or seller&apos;s page, The Good Scents
            Company&apos;s odor description, or a register that names who wrote
            it. Pages that only relay other houses&apos; descriptions are left
            out.
          </p>
          <p>
            The bands at the top of the page combine them: each word once, with
            every source that uses it, the most shared first. Forms of one word,
            such as &ldquo;musk&rdquo; and &ldquo;musky&rdquo;, share a band,
            named by the form most of these sources use. So does a word given
            with its strength: &ldquo;intensely green&rdquo; joins
            &ldquo;green&rdquo;. Different words stay apart, and each line below
            keeps its source&apos;s own.
          </p>
          <p>
            The colors are this site&apos;s choice, to match a word here to its
            band. No source gives a smell a color.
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
            In the sources&apos; own words, not this site&apos;s description.
          </p>

          <div className="mt-4">
            <FieldList>
              {citedOdors.map((line, index) => (
                <Field
                  key={`${line.sourceId}-${index}`}
                  term={line.attribution}
                  value={
                    <>
                      <q>
                        {markDescriptors(line).map((segment, at) =>
                          segment.isTerm ? (
                            <span
                              key={at}
                              className="swatch rounded-sm box-decoration-clone px-1 py-0.5"
                              style={termStyle(segment.text, familySlug)}
                            >
                              {segment.text}
                            </span>
                          ) : (
                            segment.text
                          )
                        )}
                      </q>
                      <Cite sources={sources} sourceId={line.sourceId} />
                      <SourceTitle sources={sources} sourceId={line.sourceId} />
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

          <p className="mt-4 text-sm">
            <Link
              href={`/odor-map?highlight=${encodeURIComponent(slug)}`}
              className="text-brand underline underline-offset-4 hover:no-underline"
            >
              See which materials are described alike on the odor map
            </Link>
          </p>
        </>
      )}
    </PanelSection>
  )
}

/**
 * The title of the page a line was read from, which names the product it
 * describes. The same molecule is sold under several names, and a company's
 * line is about its own: without this, dsm-firmenich's words for Dersantol
 * read as its words for Sandalore, which is Givaudan's.
 */
function SourceTitle({
  sources,
  sourceId,
}: {
  sources: Citation[]
  sourceId: string
}) {
  const title = sources.find((source) => source.id === sourceId)?.title
  if (title === undefined) return null
  return (
    <span className="block text-sm text-muted-foreground">On: {title}</span>
  )
}
