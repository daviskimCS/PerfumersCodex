'use client'

import { useState, type ReactNode } from 'react'

/**
 * The phone fold of the scent bands. Stacked, sixteen words would put a whole
 * screen of bands between a material's name and its page, so a phone shows
 * the most shared first and this button opens the rest. From `md` the bands
 * stand side by side, all of them, and the button is gone.
 *
 * The bands arrive as `children`, rendered on the server; this only sets
 * `data-folded` on their wrapper, and CSS hides the rows.
 */
export function ScentBandsFold({
  folded,
  children,
}: {
  /** How many rows the fold holds; 0 for none. */
  folded: number
  children: ReactNode
}) {
  const [open, setOpen] = useState(false)

  return (
    <div className="group/bands" data-folded={folded > 0 && !open}>
      {children}
      {folded > 0 ? (
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen((value) => !value)}
          className="flex h-11 w-full items-center border-b border-border px-gutter text-sm font-medium text-brand underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring focus-visible:ring-inset md:hidden"
        >
          {open ? 'Show fewer words' : `Show ${folded} more words`}
        </button>
      ) : null}
    </div>
  )
}
