'use client'

import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import Link from 'next/link'

import { Button } from '@/components/ui/button'
import {
  TOUR_PARTS,
  anchorFor,
  groupInView,
  groupsOf,
  readingLine,
  type TourPart,
} from '@/lib/about/example-tour'
import { cn } from '@/lib/utils'

/**
 * The notes over `/about/example`'s material page (maker's decision
 * 2026-12-21, chosen from a mock of four ways to do it).
 *
 * A note at the foot of the screen says what the part being read is, and
 * follows the scroll. A number stands on every part: pressing one jumps to
 * it. So do the left and right arrow keys, which the note's two buttons name
 * (up and down stay the browser's own scroll). The part the note is about is
 * ringed.
 *
 * The page itself is `children`, drawn on the server and untouched here: the
 * parts are found in it by the selectors in `lib/about/example-tour.ts`, and
 * one the page does not have is left out. Until this has measured them,
 * and for a reader without JavaScript, nothing is added and the page reads as
 * it does on the site.
 *
 * The note is the last thing in the box around the page and sticks to the
 * foot of the window, so it leaves with the page instead of covering the
 * site footer. It comes first in the document, so a keyboard reaches its
 * buttons before the page's own, and a control that takes focus underneath
 * it is scrolled clear (SC 2.4.11).
 */

interface Box {
  left: number
  top: number
  width: number
  height: number
}

interface Step {
  part: TourPart
  box: Box
}

interface Layout {
  /** The width of the box around the page, which the ring and numbers stay inside. */
  width: number
  steps: Step[]
}

const EMPTY: Layout = { width: 0, steps: [] }

/** Room between the ring and what it is around. */
const RING_GAP = 6

/** What the arrow keys already mean something in. */
const KEYS_TAKEN =
  'input, textarea, select, [contenteditable], [role="dialog"], [role="menu"], [role="listbox"], [role="slider"], [role="application"]'

const half = (value: number) => Math.round(value * 2) / 2

function sameLayout(a: Layout, b: Layout): boolean {
  return (
    a.width === b.width &&
    a.steps.length === b.steps.length &&
    a.steps.every(({ part, box }, index) => {
      const other = b.steps[index]
      return (
        part === other.part &&
        box.left === other.box.left &&
        box.top === other.box.top &&
        box.width === other.box.width &&
        box.height === other.box.height
      )
    })
  )
}

const scrollPaddingTop = () =>
  parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0

/** A key cap, shown only where there is likely a keyboard. */
function Key({ children }: { children: string }) {
  return (
    <kbd
      aria-hidden="true"
      className="hidden rounded-sm border border-current/50 px-1 text-2xs pointer-fine:inline-block"
    >
      {children}
    </kbd>
  )
}

export function PageTour({
  citation,
  children,
}: {
  /** The source the page's first citation leads to, shown in that note. */
  citation?: ReactNode
  /** The material page. */
  children: ReactNode
}) {
  const wrapper = useRef<HTMLDivElement>(null)
  const note = useRef<HTMLElement>(null)
  const elements = useRef<Element[]>([])
  // Set while a jump's own scroll runs, so the note does not flick through
  // the parts in between (as `on-this-page-links.tsx` holds its mark).
  const held = useRef<number | undefined>(undefined)
  // Hiding the note takes away the button that was pressed, and showing it
  // takes away the other. Focus follows to the one that undoes the press,
  // instead of dropping to the top of the document.
  const hide = useRef<HTMLButtonElement>(null)
  const show = useRef<HTMLButtonElement>(null)
  const refocus = useRef(false)

  const [layout, setLayout] = useState<Layout>(EMPTY)
  const [chosen, setChosen] = useState(0)
  const [open, setOpen] = useState(true)
  // Read out when a reader jumps. Scrolling changes the note too, but saying
  // every one of those aloud would talk over the page.
  const [said, setSaid] = useState('')
  const titleId = useId()

  const { steps, width } = layout
  const current = Math.min(chosen, steps.length - 1)
  const groups = useMemo(() => groupsOf(steps.map(({ part }) => part)), [steps])

  // Where the parts are, measured again whenever the page changes size: a
  // fold opening, a band chosen, the window resized.
  useEffect(() => {
    const root = wrapper.current
    if (!root) return
    let frame = 0
    const measure = () => {
      frame = 0
      const origin = root.getBoundingClientRect()
      const found: Element[] = []
      const next: Step[] = []
      for (const part of TOUR_PARTS) {
        const element = root.querySelector(part.target)
        const rect = element?.getBoundingClientRect()
        if (!element || !rect || rect.width === 0 || rect.height === 0) continue
        found.push(element)
        next.push({
          part,
          box: {
            left: half(rect.left - origin.left),
            top: half(rect.top - origin.top),
            width: half(rect.width),
            height: half(rect.height),
          },
        })
      }
      elements.current = found
      const measured = { width: half(origin.width), steps: next }
      setLayout((before) => (sameLayout(before, measured) ? before : measured))
    }
    const schedule = () => {
      if (!frame) frame = window.requestAnimationFrame(measure)
    }
    const resized = new ResizeObserver(schedule)
    resized.observe(root)
    window.addEventListener('resize', schedule)
    return () => {
      window.cancelAnimationFrame(frame)
      resized.disconnect()
      window.removeEventListener('resize', schedule)
    }
  }, [])

  // The note follows the scroll, a group at a time. A group with several
  // pieces keeps whichever of them the reader chose.
  useEffect(() => {
    if (!open || steps.length === 0) return
    let frame = 0
    const rearm = () => {
      window.clearTimeout(held.current)
      held.current = window.setTimeout(() => {
        held.current = undefined
      }, 150)
    }
    const follow = () => {
      frame = 0
      const root = wrapper.current
      if (!root || held.current !== undefined) return
      const origin = root.getBoundingClientRect().top
      const line = readingLine({
        padding: scrollPaddingTop(),
        windowHeight: window.innerHeight,
        scrollTop: window.scrollY,
        scrollHeight: document.documentElement.scrollHeight,
      })
      const reading = groupInView(
        groups.map(([first]) => origin + steps[first].box.top),
        line
      )
      if (!groups[reading].includes(current)) setChosen(groups[reading][0])
    }
    const onScroll = () => {
      if (held.current !== undefined) rearm()
      if (!frame) frame = window.requestAnimationFrame(follow)
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      window.cancelAnimationFrame(frame)
      window.removeEventListener('scroll', onScroll)
    }
  }, [open, steps, groups, current])

  useEffect(() => {
    if (!refocus.current) return
    refocus.current = false
    ;(open ? hide : show).current?.focus({ preventScroll: true })
  }, [open])

  // Tab never leaves focus underneath the note (SC 2.4.11): a control that
  // takes focus there is scrolled clear of it. Not `scroll-padding-bottom`,
  // which would do the same in CSS: the note sticks inside that padding, so
  // focusing its own buttons scrolled the page a note's height each time.
  useEffect(() => {
    const root = wrapper.current
    if (!open || !root) return
    const onFocusIn = ({ target }: FocusEvent) => {
      const box = note.current
      if (!box || !(target instanceof Element) || box.contains(target)) return
      // A press of the mouse is already where the reader is looking.
      if (!target.matches(':focus-visible')) return
      const over = box.getBoundingClientRect()
      const rect = target.getBoundingClientRect()
      if (
        rect.bottom <= over.top - 8 ||
        rect.top >= over.bottom ||
        rect.right <= over.left ||
        rect.left >= over.right
      ) {
        return
      }
      window.scrollBy({ top: rect.bottom - over.top + 16 })
    }
    root.addEventListener('focusin', onFocusIn)
    return () => root.removeEventListener('focusin', onFocusIn)
  }, [open])

  /** Scrolls only when the part cannot already be read above the note. */
  const bringIntoView = (index: number) => {
    const element = elements.current[index]
    if (!element) return
    const rect = element.getBoundingClientRect()
    const top = scrollPaddingTop()
    const bottom =
      window.innerHeight - (note.current ? note.current.offsetHeight + 24 : 0)
    const room = bottom - top
    const readable =
      rect.height > room
        ? rect.top >= top - 1 && rect.top <= top + 80
        : rect.top >= top - 1 && rect.bottom <= bottom
    if (readable) return
    const group = groups.find((members) => members.includes(index)) ?? [index]
    const upTo = group.slice(0, group.indexOf(index) + 1)
    const anchor = anchorFor(
      upTo.map((member) => {
        const { top, bottom } = elements.current[member].getBoundingClientRect()
        return { top, bottom }
      }),
      room
    )
    // The page's own scroll-behavior and scroll-padding decide how it moves
    // and where it stops, as for an "On this page" link.
    elements.current[upTo[anchor]].scrollIntoView({ block: 'start' })
  }

  /** A jump the reader asked for: a key, a button or a number. */
  const go = (index: number) => {
    if (index < 0 || index >= steps.length) return
    window.clearTimeout(held.current)
    held.current = window.setTimeout(() => {
      held.current = undefined
    }, 150)
    setOpen(true)
    setChosen(index)
    setSaid(`Part ${index + 1} of ${steps.length}: ${steps[index].part.title}`)
    // After the note has its new text, and so its new height.
    window.requestAnimationFrame(() => bringIntoView(index))
  }

  // Left and right jump a part; up and down are the browser's own scroll.
  // Not with a modifier (Alt and an arrow is Back), and not where the keys
  // already mean something: a field, a menu, the 3D model.
  useEffect(() => {
    if (!open || steps.length === 0) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return
      if (event.defaultPrevented) return
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) {
        return
      }
      if (event.target instanceof Element && event.target.closest(KEYS_TAKEN)) {
        return
      }
      event.preventDefault()
      go(current + (event.key === 'ArrowRight' ? 1 : -1))
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  })

  if (steps.length === 0) {
    return (
      <div ref={wrapper} className="relative flex flex-col">
        <div className="min-w-0">{children}</div>
      </div>
    )
  }

  const toggle = (next: boolean) => {
    refocus.current = true
    setOpen(next)
  }

  const { part, box } = steps[current]
  // A citation's number has text right beside it, which the gap and the
  // halo would cross.
  const small = box.width < 24
  const gap = small ? 0 : RING_GAP
  const ringLeft = Math.max(RING_GAP, box.left - gap)
  const ringRight = Math.min(width - RING_GAP, box.left + box.width + gap)

  return (
    <div ref={wrapper} className="relative flex flex-col">
      {/* First in the document, so a keyboard or a screen reader meets the
          note before the page it explains; last in the layout, where it
          sticks to the foot of the window. */}
      {open ? (
        <aside
          ref={note}
          aria-labelledby={titleId}
          className="sticky bottom-3 z-30 order-last mx-auto mb-6 w-[calc(100%-1rem)] max-w-measure rounded-xl border border-border-strong bg-popover text-popover-foreground shadow-lg print:hidden"
        >
          <div className="flex items-baseline gap-x-3 px-4 pt-3">
            <p className="shrink-0 font-mono text-xs tracking-widest text-muted-foreground uppercase tabular-nums">
              {current + 1} of {steps.length}
            </p>
            <h2
              id={titleId}
              className="min-w-0 flex-1 text-base font-semibold text-balance"
            >
              {part.title}
            </h2>
            <p
              aria-hidden="true"
              className="hidden shrink-0 text-xs whitespace-nowrap text-muted-foreground pointer-fine:sm:block"
            >
              Scroll, or jump with <Key>←</Key> <Key>→</Key>
            </p>
            <button
              type="button"
              ref={hide}
              onClick={() => toggle(false)}
              className="shrink-0 rounded-sm text-sm text-muted-foreground underline underline-offset-4 outline-offset-2 hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
            >
              Hide
            </button>
          </div>

          <div className="space-y-2 px-4 pt-1 pb-3 text-sm">
            {part.body.map((paragraph) => (
              <p key={paragraph}>{paragraph}</p>
            ))}
            {part.id === 'citation' && citation ? (
              <>
                <p>This one leads to:</p>
                <div className="rounded-md border border-border bg-muted/60 px-3 py-2">
                  {citation}
                </div>
              </>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center gap-x-2 gap-y-2 border-t border-border px-4 py-2">
            <p className="min-w-0 flex-1 truncate text-sm text-muted-foreground">
              More:{' '}
              <Link
                href={part.more.href}
                className="text-brand underline underline-offset-4 hover:no-underline"
              >
                {part.more.label}
              </Link>
            </p>
            <Button
              variant="outline"
              disabled={current === 0}
              aria-keyshortcuts="ArrowLeft"
              onClick={() => go(current - 1)}
            >
              <Key>←</Key>
              Back
            </Button>
            <Button
              disabled={current === steps.length - 1}
              aria-keyshortcuts="ArrowRight"
              onClick={() => go(current + 1)}
            >
              Next
              <Key>→</Key>
            </Button>
          </div>
        </aside>
      ) : (
        <div className="sticky bottom-3 z-30 order-last mb-6 flex justify-end px-gutter md:px-gutter-lg print:hidden">
          <Button
            variant="outline"
            className="bg-popover shadow-md"
            ref={show}
            onClick={() => toggle(true)}
          >
            Show the notes
          </Button>
        </div>
      )}

      <div className="min-w-0">{children}</div>

      {open ? (
        <div
          aria-hidden="true"
          className={cn(
            'pointer-events-none absolute z-4 ring-2 ring-brand transition-[left,top,width,height] duration-300 ease-out motion-reduce:transition-none print:hidden',
            // Two tones, so one of them shows on any field in either theme.
            small
              ? 'rounded-sm outline-1 outline-offset-2 outline-background'
              : 'rounded-lg outline-2 outline-offset-2 outline-background'
          )}
          style={{
            left: ringLeft,
            top: box.top - gap,
            width: ringRight - ringLeft,
            height: box.height + gap * 2,
          }}
        />
      ) : null}

      <nav aria-label="Parts of this page, by number" className="print:hidden">
        {steps.map((step, index) => {
          const after = step.part.marker === 'after'
          const isCurrent = open && index === current
          return (
            <button
              key={step.part.id}
              type="button"
              aria-label={`Part ${index + 1}: ${step.part.title}`}
              aria-current={isCurrent ? 'step' : undefined}
              onClick={() => go(index)}
              className={cn(
                'absolute z-5 grid size-7 place-items-center rounded-full border-2 border-background bg-foreground text-xs font-semibold text-background tabular-nums shadow-md transition-transform outline-none hover:scale-110 focus-visible:ring-3 focus-visible:ring-ring motion-reduce:transition-none',
                isCurrent && 'scale-110 bg-brand text-brand-foreground'
              )}
              style={{
                left: after
                  ? Math.min(width - 32, step.box.left + step.box.width + 6)
                  : Math.max(4, step.box.left - 32),
                top: Math.max(2, step.box.top - (after ? 20 : 28)),
              }}
            >
              {index + 1}
            </button>
          )
        })}
      </nav>

      <p aria-live="polite" className="sr-only">
        {said}
      </p>
    </div>
  )
}
