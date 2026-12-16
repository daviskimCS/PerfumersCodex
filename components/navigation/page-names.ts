import type { PageName } from '@/lib/navigation'

/**
 * The names of pages that take them from the database, as each page reports
 * its own (`page-location.tsx`). The location bar sits in the root layout,
 * above the page, so it cannot be handed the name as a prop.
 *
 * In memory only, for this tab, until a full page load: nothing about what a
 * reader visited is stored.
 */
const names = new Map<string, PageName>()
const listeners = new Set<() => void>()

export function pageName(pathname: string): PageName | undefined {
  return names.get(pathname)
}

export function reportPageName(pathname: string, page: PageName) {
  if (JSON.stringify(names.get(pathname)) === JSON.stringify(page)) return
  names.set(pathname, page)
  listeners.forEach((listener) => listener())
}

export function subscribeToPageNames(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}
