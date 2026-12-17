import {
  CATEGORY_STORAGE_KEY,
  FINE_FRAGRANCE_CATEGORY,
  LOADS_STORAGE_KEY,
  isCategoryCode,
  parseLoad,
  parseStoredCategory,
  parseStoredLoads,
} from './product'

/**
 * The reader's product, kept in their browser and nowhere else: the IFRA
 * category they work in, and the fragrance load they typed for each one.
 * A soap maker chooses once and every material page then leads with their
 * category's limit.
 *
 * CLIENT-ONLY by construction, like `lib/search/recent.ts`: every function
 * but `getServerProductChoice` touches `window`, and only `'use client'`
 * modules call them. Storage is allowed to fail (private windows, blocked
 * site data), and then the choice lasts for the page view.
 *
 * An external store read through `useSyncExternalStore`, as the theme is
 * (components/theme-toggle.tsx): the server snapshot is what the markup
 * ships with, so hydration matches, and React reads the browser's copy once
 * it is done.
 *
 * A load is kept per category on purpose. One load for every category would
 * carry a perfume's 18% over to a soap the moment the category changed, and
 * print a result nobody asked for.
 */

export interface ProductChoice {
  /** An IFRA category code: fine fragrance until the reader chooses. */
  category: string
  /** The load typed for each category, as `parseLoad` prints it. */
  loads: Readonly<Record<string, string>>
  /**
   * False on the server and while the page hydrates: the browser's copy has
   * not been read, and `category` is only the default. What depends on the
   * category marks itself `data-unsettled` until this is true, and for a
   * reader who chose another one the page holds that markup back
   * (PRODUCT CATEGORY in app/globals.css).
   */
  settled: boolean
}

const SERVER_CHOICE: ProductChoice = {
  category: FINE_FRAGRANCE_CATEGORY,
  loads: {},
  settled: false,
}

let cached: ProductChoice | null = null
const listeners = new Set<() => void>()

function readStored(): ProductChoice {
  try {
    return {
      category:
        parseStoredCategory(
          window.localStorage.getItem(CATEGORY_STORAGE_KEY)
        ) ?? FINE_FRAGRANCE_CATEGORY,
      loads: parseStoredLoads(window.localStorage.getItem(LOADS_STORAGE_KEY)),
      settled: true,
    }
  } catch {
    return { category: FINE_FRAGRANCE_CATEGORY, loads: {}, settled: true }
  }
}

function publish(next: ProductChoice) {
  cached = next
  for (const listener of listeners) listener()
}

/** Another tab changed the choice: follow it here too. */
function onStorage(event: StorageEvent) {
  if (
    event.key !== null &&
    event.key !== CATEGORY_STORAGE_KEY &&
    event.key !== LOADS_STORAGE_KEY
  ) {
    return
  }
  publish(readStored())
}

/**
 * Back to a page the browser kept whole (the back-forward cache): it still
 * holds the choice it had when it was left, and no `storage` event tells a
 * tab about its own later writes.
 */
function onPageShow(event: PageTransitionEvent) {
  if (event.persisted) publish(readStored())
}

let watching = false

/**
 * One pair of window listeners however many rows are subscribed, and they
 * stay once added. Removed with the last row, they would miss a choice made
 * in another tab while this one is on a page with no picker, and the next
 * material here would open on the old category.
 */
export function subscribeToProductChoice(onStoreChange: () => void) {
  if (!watching) {
    watching = true
    window.addEventListener('storage', onStorage)
    window.addEventListener('pageshow', onPageShow)
  }
  listeners.add(onStoreChange)

  return () => {
    listeners.delete(onStoreChange)
  }
}

/** Must return one object between changes, hence the cache. */
export function getProductChoice(): ProductChoice {
  cached ??= readStored()
  return cached
}

export function getServerProductChoice(): ProductChoice {
  return SERVER_CHOICE
}

export function chooseCategory(category: string): void {
  if (!isCategoryCode(category)) return
  const current = getProductChoice()
  if (current.category === category) return

  try {
    // Fine fragrance is stored as no choice at all, so the head script in
    // app/layout.tsx holds nothing back for a reader who went back to it.
    if (category === FINE_FRAGRANCE_CATEGORY) {
      window.localStorage.removeItem(CATEGORY_STORAGE_KEY)
    } else {
      window.localStorage.setItem(CATEGORY_STORAGE_KEY, category)
    }
  } catch {
    // Non-fatal: the choice applies to this page view, it just won't persist.
  }

  publish({ ...current, category })
}

/**
 * Keep what was typed for a category, or forget it when the text is not a
 * load: a stale 18% must not go on answering for a field that now reads
 * "abc".
 */
export function rememberLoad(category: string, text: string): void {
  if (!isCategoryCode(category)) return
  const current = getProductChoice()
  const load = parseLoad(text)
  if ((current.loads[category] ?? null) === load) return

  const loads = { ...current.loads }
  if (load === null) delete loads[category]
  else loads[category] = load

  try {
    if (Object.keys(loads).length === 0) {
      window.localStorage.removeItem(LOADS_STORAGE_KEY)
    } else {
      window.localStorage.setItem(LOADS_STORAGE_KEY, JSON.stringify(loads))
    }
  } catch {
    // Non-fatal, as above.
  }

  publish({ ...current, loads })
}
