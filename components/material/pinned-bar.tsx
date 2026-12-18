'use client'

import { useEffect, useState, type CSSProperties } from 'react'

import { limitFor } from '@/lib/ifra/product'
import { cn } from '@/lib/utils'

import type { CategoryLimit } from './category-limits'
import { CitationLink } from './citation-link'
import { useProductChoice } from './use-product-choice'

/**
 * The material, pinned under the site header once its name has scrolled out
 * of view: the name on the family's colour and the IFRA limit for the
 * reader's product. Deep in a limit table there was otherwise nothing on
 * screen to say whose limits they were.
 *
 * It repeats the hero and adds nothing to it, so the same rules hold. The
 * limit carries its citation and its category, is held back until the
 * reader's own category is known (`data-unsettled`, bench-limit.tsx), and
 * says when its row has a note. With no Standard in force there is no figure
 * to print, and "No Standard" may not stand without the line that explains it
 * (bench-facts.tsx), so the bar only links to the section that has both.
 *
 * The wrapper is sticky with no height, so the bar takes no room in the page
 * and nothing moves when it appears. While hidden it is `visibility: hidden`,
 * out of the tab order and the accessibility tree. How tall it is, what makes
 * room for it and where it never shows: PINNED BAR in app/globals.css.
 */
export function PinnedBar({
  nameId,
  name,
  kind,
  limits,
  style,
}: {
  /** The id of the page's <h1>: the bar takes over once it is out of view. */
  nameId: string
  name: string
  /** "Synthetic · Woody", as the hero prints it. */
  kind: string
  /** The rows of the Standard in force, or null when there is none. */
  limits: CategoryLimit[] | null
  /** The family's colours (`fieldStyle`). */
  style: CSSProperties
}) {
  const [shown, setShown] = useState(false)

  useEffect(() => {
    const heading = document.getElementById(nameId)
    if (!heading) return
    // The top margin is the site header's height, under which the name is
    // out of sight. Below the window is not "scrolled away".
    const observer = new IntersectionObserver(
      ([entry]) => {
        setShown(!entry.isIntersecting && entry.boundingClientRect.top < 64)
      },
      { rootMargin: '-64px 0px 0px 0px' }
    )
    observer.observe(heading)
    return () => observer.disconnect()
  }, [nameId])

  return (
    <div
      data-shown={shown ? '' : undefined}
      className="pinned-bar sticky top-14 z-30 h-0 md:top-16"
    >
      <div
        style={style}
        className={cn(
          'swatch material-field h-9 border-b border-foreground/25 transition-[translate,visibility] duration-200 ease-out motion-reduce:transition-none sm:h-11',
          shown ? 'visible translate-y-0' : 'invisible -translate-y-full'
        )}
      >
        <div className="mx-auto flex h-full w-full max-w-page items-center gap-3 px-gutter text-sm whitespace-nowrap md:gap-5 md:px-gutter-lg">
          <p className="min-w-0 truncate font-semibold md:shrink-0 md:text-base">
            {name}
          </p>
          <p className="hidden min-w-0 truncate md:block">{kind}</p>
          <div className="ml-auto flex shrink-0 items-baseline gap-2 lg:min-w-0 lg:shrink">
            {limits === null ? (
              <a href="#safety" className="underline underline-offset-4">
                IFRA status
              </a>
            ) : (
              <PinnedLimit limits={limits} />
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

function PinnedLimit({ limits }: { limits: CategoryLimit[] }) {
  const { category, settled } = useProductChoice()
  const limit = limitFor(limits, category)

  return (
    <>
      <a
        href="#safety"
        className="shrink-0 underline underline-offset-4 max-[22rem]:hidden"
      >
        IFRA<span className="max-md:sr-only"> limit</span>
      </a>
      <span
        data-unsettled={settled ? undefined : ''}
        className="flex min-w-0 items-baseline gap-2"
      >
        <span className="shrink-0 font-semibold">
          {limit === null ? 'No single limit' : limit.phrase}
          {limit === null || limit.citation === null ? null : (
            <CitationLink
              number={limit.citation}
              of={`category ${limit.categoryId}`}
            />
          )}
        </span>
        <span className="min-w-0 truncate text-xs">
          <abbr title="Category" className="no-underline">
            Cat.
          </abbr>{' '}
          {category}
          {limit === null ? null : (
            <span className="max-lg:hidden"> · {limit.categoryName}</span>
          )}
        </span>
        {limit === null || limit.notes === null ? null : (
          <a
            href="#safety"
            aria-label="Read the limit's note"
            className="shrink-0 text-xs underline underline-offset-4"
          >
            Note
          </a>
        )}
      </span>
    </>
  )
}
