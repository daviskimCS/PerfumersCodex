import Link from 'next/link'

import { About } from '@/components/fold'
import { wordHref } from '@/lib/browse'
import { combineCitedOdors } from '@/lib/cited-odors'
import type { Citation, CitedOdor } from '@/lib/types'
import { cn } from '@/lib/utils'

import { CiteAll } from './cite'
import { termStyle } from './odor-styles'
import { ScentBandsFold } from './scent-bands-fold'

/** Rows a phone shows before the fold. */
const PHONE_ROWS = 5

/**
 * The words sources use for this material, one coloured band each, at the
 * foot of the hero: the combined list of `lib/cited-odors.ts`, most shared
 * first. A band is as wide (on a phone, as tall) as the number of sources
 * that print its word, and carries the word and those citations, so nothing
 * is said by colour alone. The colours are ours, not the sources'
 * (`lib/odor-colors.ts`). The word links to the materials whose sources
 * print it, or a form of it (`/materials?word=`).
 *
 * The caption is part of the block, not decoration. These words sit far from
 * their quotes, right under the material's name, where they could be taken
 * for the maker's own description, so the block says whose they are.
 *
 * Renders nothing when no source has been quoted: the "What sources say"
 * panel below carries that empty state.
 */
export function ScentBands({
  citedOdors,
  sources,
}: {
  citedOdors: CitedOdor[]
  sources: Citation[]
}) {
  const terms = combineCitedOdors(citedOdors)
  if (terms.length === 0) return null

  // A fold that hides a single row costs the reader more than it saves.
  const folded = terms.length > PHONE_ROWS + 1 ? terms.length - PHONE_ROWS : 0

  return (
    <div>
      <ScentBandsFold folded={folded}>
        <ul
          aria-label="Words the sources use, the most shared first. Each lists the materials it is used for"
          className="flex flex-col md:h-60 md:flex-row"
        >
          {terms.map(({ term, sourceIds }, index) => (
            <li
              key={term}
              className={cn(
                'swatch flex items-center justify-between gap-3 px-gutter md:h-auto! md:min-w-0 md:basis-0 md:flex-col md:items-start md:justify-end md:px-2 md:pb-4 lg:px-3',
                folded > 0 &&
                  index >= PHONE_ROWS &&
                  'max-md:group-data-[folded=true]/bands:hidden'
              )}
              style={{
                ...termStyle(term),
                flexGrow: sourceIds.length,
                height: `${1.75 + Math.min(sourceIds.length, 4)}rem`,
              }}
            >
              {/* The whole band but the end that holds the citations: they are
                  small to hit, and a near miss must not open another page. */}
              <Link
                href={wordHref(term)}
                prefetch={false}
                className="group/word -ml-gutter flex flex-1 items-center self-stretch pl-gutter focus-visible:-outline-offset-4 md:-mx-2 md:items-end md:px-2 lg:-mx-3 lg:px-3"
              >
                <span
                  className={cn(
                    'whitespace-nowrap underline decoration-foreground/40 decoration-1 underline-offset-4 group-hover/word:decoration-foreground md:rotate-180 md:[writing-mode:vertical-rl]',
                    sourceIds.length > 1
                      ? 'text-xl font-semibold'
                      : 'text-base font-medium',
                    bandTextClass(term, sourceIds.length)
                  )}
                >
                  {term}
                </span>
              </Link>
              <span className="whitespace-nowrap">
                <CiteAll sources={sources} sourceIds={sourceIds} of={term} />
              </span>
            </li>
          ))}
        </ul>
      </ScentBandsFold>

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
              Taller bands: more sources use the word.
            </span>
            <span className="max-md:hidden">
              Wider bands: more sources use the word.
            </span>{' '}
            Choose a word to see every material whose sources use it.
          </p>
        </About>
      </div>
    </div>
  )
}

/**
 * The upright word's size from `md`: bigger for a word more sources share, and
 * smaller for one too long for the 15rem band, which has about 12rem for it.
 */
function bandTextClass(term: string, count: number): string {
  if (term.length > 17) return 'md:text-sm md:leading-none'
  if (count === 1 || term.length > 13) return 'md:text-lg md:leading-none'
  if (count === 2 || term.length > 8) return 'md:text-2xl md:leading-none'
  return 'md:text-4xl md:leading-none'
}
