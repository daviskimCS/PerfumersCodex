'use client'

import { useLayoutEffect, useRef, type ReactNode } from 'react'
import { usePathname } from 'next/navigation'

import { landOnSection } from './land-on-section'

/**
 * The page's <main>, which fades in and settles when the page in it changes.
 *
 * The animation runs on top of a navigation and never holds one up. React's
 * `<ViewTransition>` was tried here first and does: a page that shows its
 * skeleton first could not swap in its content until the skeleton's own
 * transition had finished, however fast the server was. This also plays on
 * the browser's Back and Forward, which React's does not.
 *
 * It follows the path alone, so a filter or a search on the same page does
 * not play it, and neither does the first page a reader lands on. The rise is
 * less than a line of text. Reduced motion turns it off.
 *
 * A link to a section of the new page is finished here too, for a page that
 * shows its skeleton first (`landOnSection`).
 *
 * tabIndex={-1} is what makes the skip link work. Without it the link only
 * sets location.hash: Chrome then moves the TAB START into main, which
 * half-works, but focus itself never moves — Safari does not follow at all
 * and no screen-reader virtual cursor goes with it. -1 keeps it out of the
 * tab order while making it programmatically focusable, which is exactly the
 * case this attribute exists for.
 */
export function PageMain({ children }: { children: ReactNode }) {
  const pathname = usePathname()
  const main = useRef<HTMLElement>(null)
  const shown = useRef(pathname)

  useLayoutEffect(() => {
    if (shown.current === pathname || main.current === null) return
    shown.current = pathname
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      main.current.animate(
        [
          { opacity: 0, transform: 'translateY(6px)' },
          { opacity: 1, transform: 'none' },
        ],
        { duration: 240, easing: 'cubic-bezier(0.2, 0, 0, 1)' }
      )
    }
    return landOnSection(main.current)
  }, [pathname])

  return (
    <main
      ref={main}
      id="main-content"
      tabIndex={-1}
      className="flex flex-1 flex-col"
    >
      {children}
    </main>
  )
}
