'use client'

import { useSyncExternalStore, type MouseEvent } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { ArrowLeft } from 'lucide-react'

import { labelFor, previousIndex, trailFor } from '@/lib/navigation'

import { pageName, subscribeToPageNames } from './page-names'

/**
 * The strip under the header: where this page sits in the site, and a link
 * back to the page that led here.
 *
 * It lives in the root layout, outside <main>, so loading, error and 404
 * screens have it too and "Skip to content" still skips it. Not on the
 * homepage, which is where every trail starts. It scrolls away with the page:
 * on a phone the header and the "On this page" row are already pinned.
 *
 * The two halves answer different questions. The trail is the site's
 * structure and is the same for everyone. The link back is this reader's own
 * path, so it can return to a search or a filtered list, scrolled to where
 * they left it, which no link in the trail can.
 */
export function LocationBar() {
  const pathname = usePathname()
  const named = useSyncExternalStore(
    subscribeToPageNames,
    () => pageName(pathname),
    () => undefined
  )

  const previous = useSyncExternalStore(
    subscribeToHistory,
    previousPage,
    () => null
  )

  if (pathname === '/') return null

  const { parents, current } = trailFor(pathname, named)

  return (
    <div className="border-b border-border">
      <div className="mx-auto flex h-10 w-full max-w-page items-center justify-between gap-4 px-gutter text-sm md:px-gutter-lg">
        <nav aria-label="Breadcrumb" className="min-w-0">
          <ol className="flex min-w-0 items-center gap-2 text-muted-foreground">
            {parents.map((crumb) => (
              <li key={crumb.href} className="flex shrink-0 items-center gap-2">
                <Link
                  href={crumb.href}
                  className={`inline-flex ${LINK_CLASSNAME}`}
                >
                  {crumb.label}
                </Link>
                <span aria-hidden="true">/</span>
              </li>
            ))}
            {current === null ? null : (
              <li className="min-w-0 truncate">
                <span aria-current="page" className="text-foreground">
                  {current}
                </span>
              </li>
            )}
          </ol>
        </nav>

        {previous === null ? null : (
          <nav
            aria-label="Previous page"
            className="min-w-0 shrink-0 sm:max-w-[45%]"
          >
            <PreviousPageLink previous={previous} />
          </nav>
        )}
      </div>
    </div>
  )
}

/** `min-h-10` makes each link as tall as the bar, so a tap above or below
 * its words still lands on it. */
const LINK_CLASSNAME =
  'min-h-10 items-center rounded-sm underline-offset-4 outline-offset-2 transition-colors hover:text-foreground hover:underline focus-visible:outline-2 focus-visible:outline-ring'

/**
 * A real link to the previous page's address, so it can be opened in a new
 * tab. A plain click goes back through the browser's history instead, which
 * also restores the scroll position. Below `sm` it shows only "Back"; the
 * full name stays its accessible name.
 */
function PreviousPageLink({ previous }: { previous: PreviousPage }) {
  const onClick = (event: MouseEvent) => {
    if (
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    ) {
      return
    }
    event.preventDefault()
    window.history.go(previous.delta)
  }

  return (
    <Link
      href={previous.href}
      prefetch={false}
      onClick={onClick}
      className={`flex min-w-0 items-center gap-1.5 text-muted-foreground ${LINK_CLASSNAME}`}
    >
      <ArrowLeft aria-hidden="true" className="size-4 shrink-0" />
      <span className="truncate">
        Back
        <span className="max-sm:sr-only">
          {' '}
          to {previous.label ?? 'the previous page'}
        </span>
      </span>
    </Link>
  )
}

/* ---------------------------------------------------------------------------
   The browser's own history, read through the Navigation API. It knows which
   entry is current, so the answer stays right after Back, Forward and a
   reload, where a list kept here would drift. A browser without it shows no
   link back; the trail and the browser's own button still work.
   --------------------------------------------------------------------------- */

interface PreviousPage {
  href: string
  label: string | null
  /** How far back it is, for `history.go`. */
  delta: number
}

/** The part of the API used here. TypeScript's DOM library has no `navigation` yet. */
interface Navigation extends EventTarget {
  entries(): NavigationHistoryEntry[]
  readonly currentEntry: NavigationHistoryEntry | null
}

function navigationApi(): Navigation | undefined {
  return (window as { navigation?: Navigation }).navigation
}

function subscribeToHistory(listener: () => void) {
  // Next changes the address while React is committing the new page, when an
  // update may not be scheduled. A microtask later is still before paint.
  const onChange = () => queueMicrotask(listener)
  const navigation = navigationApi()
  navigation?.addEventListener('currententrychange', onChange)
  const unsubscribe = subscribeToPageNames(listener)
  return () => {
    navigation?.removeEventListener('currententrychange', onChange)
    unsubscribe()
  }
}

let last: PreviousPage | null = null

/** Returns the same object until the answer changes, as a store must. */
function previousPage(): PreviousPage | null {
  const navigation = navigationApi()
  const current = navigation?.currentEntry?.index ?? -1
  const urls = navigation?.entries().map((entry) => entry.url) ?? []
  const index = previousIndex(urls, current, pageName)
  const address = urls[index]
  if (!address) return (last = null)

  const url = new URL(address)
  const next: PreviousPage = {
    href: url.pathname + url.search,
    label: labelFor(url, pageName),
    delta: index - current,
  }
  if (
    last?.href !== next.href ||
    last.label !== next.label ||
    last.delta !== next.delta
  ) {
    last = next
  }
  return last
}
