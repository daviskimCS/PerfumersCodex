import Link from 'next/link'

import { About } from '@/components/fold'
import { wordHref } from '@/lib/browse'
import {
  combineCitedOdors,
  headWord,
  linesPrinting,
  markDescriptors,
} from '@/lib/cited-odors'
import type { Citation, CitedOdor } from '@/lib/types'

import { Cite, CiteAll } from './cite'
import { termStyle } from './odor-styles'
import { ScentBandsList, type Band } from './scent-bands-list'

/** Rows a phone shows before the fold. */
const PHONE_ROWS = 5

/**
 * The words sources use for this material, one coloured band each, at the
 * foot of the hero: the combined list of `lib/cited-odors.ts`, most shared
 * first. One band is open and prints its word upright, over the lines it
 * comes from, each as its source worded it and cited, and a link to the
 * materials whose sources print the word or a form of it
 * (`/materials?word=`). The others are closed: the word sideways, as wide
 * (on a phone, as tall) as the number of sources that print it, with those
 * citations. Nothing is said by colour alone, and the colours are ours, not
 * the sources' (`lib/odor-colors.ts`). `ScentBandsList` holds which band is
 * open.
 *
 * An open band says only what the "What sources say" panel below says: the
 * same lines, in the same lower case, and nothing of this site's. What a word
 * means in general is not written here (AGENTS.md: no olfactive description
 * but the maker's).
 *
 * The caption is part of the block, not decoration. These words sit far from
 * the panel, right under the material's name, where they could be taken for
 * the maker's own description, so the block says whose they are.
 *
 * Renders nothing when no source has been quoted: the "What sources say"
 * panel below carries that empty state.
 */
export function ScentBands({
  citedOdors,
  sources,
  familySlug,
}: {
  citedOdors: CitedOdor[]
  sources: Citation[]
  /** The field above the bands: a word far from its hue is quieter. */
  familySlug: string | undefined
}) {
  const terms = combineCitedOdors(citedOdors)
  if (terms.length === 0) return null

  const bands: Band[] = terms.map(({ term, sourceIds }) => ({
    term,
    weight: sourceIds.length,
    style: termStyle(term, familySlug),
    size: sidewaysSize(term, sourceIds.length),
    long: term.length > 17,
    cites: <CiteAll sources={sources} sourceIds={sourceIds} of={term} wraps />,
    detail: (
      <BandLines
        term={term}
        lines={linesPrinting(citedOdors, term)}
        sources={sources}
      />
    ),
  }))

  return (
    <div>
      <ScentBandsList bands={bands} phoneRows={PHONE_ROWS} />

      {/* Whose words these are stays in view; how to read the bands folds
          (components/fold.tsx). */}
      <div className="mx-auto flex w-full max-w-page flex-wrap items-baseline gap-x-4 px-gutter pt-3 md:px-gutter-lg">
        <p className="text-xs text-muted-foreground">
          What published sources say it smells like, in their words, not this
          site&apos;s.
        </p>
        <About label="How to read the bands">
          <p>
            <span className="md:hidden">
              Taller bands: more sources use the word. Press a word to read the
              lines it comes from.
            </span>
            <span className="max-md:hidden">
              One band is open and shows the lines its word comes from. Point at
              another, or press it, to open that one. Among the closed ones,
              wider bands: more sources use the word.
            </span>{' '}
            An open band links to every material whose sources use its word.
          </p>
        </About>
      </div>
    </div>
  )
}

/**
 * What an open band shows under its word: each line that prints it, the word
 * picked out, with who wrote the line, how it was smelled when the source
 * says, and its citation. Then the way to the other materials.
 */
function BandLines({
  term,
  lines,
  sources,
}: {
  term: string
  lines: CitedOdor[]
  sources: Citation[]
}) {
  const word = headWord(term)

  return (
    <div className="space-y-2.5 text-sm">
      <ul className="space-y-1.5">
        {lines.map((line, index) => (
          <li key={`${line.sourceId}-${index}`}>
            <q>
              {markDescriptors(line).map((segment, at) =>
                segment.isTerm && headWord(segment.text) === word ? (
                  <strong
                    key={at}
                    className="font-semibold underline decoration-1 underline-offset-4"
                  >
                    {segment.text}
                  </strong>
                ) : (
                  segment.text
                )
              )}
            </q>{' '}
            {/* Kept together: a context such as "at 100.00 %" must not
                break before its unit, nor a citation from its line. */}
            <span className="inline-block">
              {line.attribution}
              {line.context === null ? null : `, ${line.context}`}
              <Cite sources={sources} sourceId={line.sourceId} of={term} />
            </span>
          </li>
        ))}
      </ul>
      <p>
        <Link
          href={wordHref(term)}
          prefetch={false}
          aria-label={`Materials whose sources use “${term}”`}
          className="font-medium underline decoration-foreground/40 decoration-1 underline-offset-4 hover:decoration-foreground"
        >
          Materials whose sources use it
        </Link>
      </p>
    </div>
  )
}

/**
 * The sideways word's size in a closed band: bigger for a word more sources
 * share, and smaller for one too long for the band's height.
 */
function sidewaysSize(term: string, count: number): Band['size'] {
  if (term.length > 17) return 'sm'
  if (count === 1 || term.length > 13) return 'lg'
  if (count === 2 || term.length > 8) return '2xl'
  return '4xl'
}
