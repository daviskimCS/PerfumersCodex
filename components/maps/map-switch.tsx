import Link from 'next/link'

import { mapLinks, type MapName } from '@/lib/maps/links'

/**
 * The way from one map to the other, at the top of both pages: the header
 * has one entry for the two (`lib/navigation.ts`). Plain links, so each map
 * keeps its own address.
 */
export function MapSwitch({
  current,
  highlight,
}: {
  current: MapName
  /** The slug marked on this map, already known to be on it, or null. */
  highlight: string | null
}) {
  return (
    <nav aria-label="Maps">
      <ul className="flex w-fit gap-1 rounded-xl border border-border bg-card p-1">
        {mapLinks(highlight).map(({ map, label, href }) => (
          <li key={map}>
            <Link
              href={href}
              aria-current={map === current ? 'page' : undefined}
              className="inline-flex min-h-10 items-center rounded-lg px-4 text-muted-foreground transition-colors outline-none hover:bg-accent hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring aria-[current=page]:bg-brand aria-[current=page]:font-semibold aria-[current=page]:text-background forced-colors:aria-[current=page]:underline"
            >
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  )
}
