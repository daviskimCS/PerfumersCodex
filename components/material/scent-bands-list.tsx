'use client'

import {
  useId,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type MouseEvent,
  type ReactNode,
} from 'react'

import { cn } from '@/lib/utils'

/** One band, drawn on the server: its word, its color and its lines. */
export interface Band {
  term: string
  /** How many sources use the word: the closed band's share of the strip. */
  weight: number
  /** The band's colors (`termStyle`). */
  style: CSSProperties
  /** The sideways word's size in a closed band (SCENT BANDS in globals.css). */
  size: 'sm' | 'lg' | '2xl' | '4xl'
  /** Too long for the open band's heading at full size. */
  long: boolean
  /** The citations of every source that uses the word. */
  cites: ReactNode
  /** What the open band shows under its word. */
  detail: ReactNode
}

/** Tailwind's `md`, from which the bands stand side by side. */
const SIDE_BY_SIDE = '(min-width: 48rem)'

function watchWidth(onChange: () => void) {
  const query = window.matchMedia(SIDE_BY_SIDE)
  query.addEventListener('change', onChange)
  return () => query.removeEventListener('change', onChange)
}

/**
 * Which band is open (SCENT BANDS in app/globals.css says how each state
 * looks). The bands arrive drawn; this holds only what a reader does.
 *
 * Side by side, one band is always open, the first to begin with. Pointing
 * at another with a mouse, reaching its word by keyboard or pressing it
 * opens that one instead, and it stays open when the pointer leaves. Stacked
 * on a phone nothing is open until a word is pressed, and pressing it again
 * closes it; the rows after the first few fold behind a button, because
 * sixteen words would put a whole screen between a material's name and its
 * page.
 */
export function ScentBandsList({
  bands,
  phoneRows,
}: {
  bands: Band[]
  /** Rows a phone shows before the fold. */
  phoneRows: number
}) {
  const id = useId()
  // The server cannot know, and a wide screen is where a band is open with
  // nobody having asked.
  const sideBySide = useSyncExternalStore(
    watchWidth,
    () => window.matchMedia(SIDE_BY_SIDE).matches,
    () => true
  )
  const [open, setOpen] = useState(0)
  const [chosen, setChosen] = useState(false)
  const [unfolded, setUnfolded] = useState(false)

  // A fold that hides a single row costs the reader more than it saves.
  const folded = bands.length > phoneRows + 1 ? bands.length - phoneRows : 0

  function choose(index: number) {
    setOpen(index)
    setChosen(true)
  }

  function press(event: MouseEvent<HTMLLIElement>, index: number) {
    if (!(event.target instanceof Element)) return
    // A citation, or the link to the word's materials: it goes where it says.
    if (event.target.closest('a') !== null) return
    if (!sideBySide) {
      // A row is as wide as the phone, so only the word itself is a button.
      if (event.target.closest('button') === null) return
      if (index === open && chosen) {
        setChosen(false)
        return
      }
    }
    choose(index)
  }

  return (
    <div
      className="group/bands"
      data-folded={folded > 0 && !unfolded}
      data-chosen={chosen}
    >
      <ul
        aria-label="Words the sources use, the most shared first. Choose one to read the lines it comes from"
        className="bands"
      >
        {bands.map((band, index) => {
          const isOpen = index === open
          const panel = `${id}-${index}`
          return (
            <li
              key={band.term}
              className={cn(
                'band swatch',
                folded > 0 &&
                  index >= phoneRows &&
                  'max-md:group-data-[folded=true]/bands:hidden'
              )}
              data-open={isOpen}
              style={
                { ...band.style, '--weight': band.weight } as CSSProperties
              }
              onPointerEnter={(event) => {
                if (sideBySide && event.pointerType === 'mouse') choose(index)
              }}
              onFocus={(event) => {
                // Only the word, and only by keyboard: opening hides the
                // closed band's citations, which must not take a focus away
                // that has just landed on one of them.
                if (
                  event.target.closest('button') !== null &&
                  event.target.matches(':focus-visible')
                ) {
                  choose(index)
                }
              }}
              onClick={(event) => press(event, index)}
            >
              <div className="band-row">
                <button
                  type="button"
                  className="band-word rounded-sm outline-none focus-visible:ring-3 focus-visible:ring-ring"
                  data-size={band.size}
                  data-long={band.long}
                  data-shared={band.weight > 1}
                  aria-expanded={isOpen && (sideBySide || chosen)}
                  aria-controls={panel}
                >
                  {band.term}
                </button>
                <span className="band-cites">{band.cites}</span>
              </div>
              <span
                aria-hidden="true"
                className="band-ghost"
                data-long={band.long}
              >
                {band.term}
              </span>
              <div id={panel} className="band-detail">
                {band.detail}
              </div>
            </li>
          )
        })}
      </ul>
      {folded > 0 ? (
        <button
          type="button"
          aria-expanded={unfolded}
          onClick={() => setUnfolded((value) => !value)}
          className="flex h-11 w-full items-center border-b border-border px-gutter text-sm font-medium text-brand underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring focus-visible:ring-inset md:hidden"
        >
          {unfolded ? 'Show fewer words' : `Show ${folded} more words`}
        </button>
      ) : null}
    </div>
  )
}
