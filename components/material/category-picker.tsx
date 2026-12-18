'use client'

import { useEffect, useRef } from 'react'
import { ChevronDown } from 'lucide-react'

import { chooseCategory } from '@/lib/ifra/product-store'
import { cn } from '@/lib/utils'

/**
 * Chooses the IFRA category a reader's product falls in. The choice is one
 * for the whole site (`lib/ifra/product-store.ts`), so every picker on a
 * page moves together, and the next material opens on the same category.
 *
 * A native `<select>`, for its keyboard handling and a phone's own wheel,
 * laid invisibly over a label this component draws. IFRA's category names
 * run past a hundred characters, and a closed native select is as wide as
 * its longest option; drawn here, the label is cut to its box and the full
 * names stay in the list. The select carries the popover colours because a
 * desktop browser paints the open list in the select's own, and inside the
 * material's field those are the field's.
 *
 * 16px on the select: iOS zooms the page when a control under that takes
 * focus (components/ui/input.tsx). `overflow-hidden` on it: Safari on a Mac
 * lays the chosen name out on one line past the select's own box, and the
 * whole page then scrolls sideways.
 */
export function CategoryPicker({
  id,
  options,
  category,
  missing = 'not listed in this Standard',
  className,
}: {
  /** For a visible `<label htmlFor>`; without one the select names itself. */
  id?: string
  /** The rows of the Standard in force: only its categories can be chosen. */
  options: readonly { categoryId: string; categoryName: string }[]
  category: string
  /** What the list says of a stored category that is not in `options`. */
  missing?: string
  className?: string
}) {
  const select = useRef<HTMLSelectElement>(null)
  // One entry per category, even where two rows share one (`limitFor`).
  const categories = options.filter(
    (option, index) =>
      options.findIndex((other) => other.categoryId === option.categoryId) ===
      index
  )
  const chosen = categories.find((option) => option.categoryId === category)

  // React does not correct a select that was changed before the page
  // hydrated, or restored by the browser on reload. The label above always
  // shows the stored choice, so the list under it must agree.
  useEffect(() => {
    if (select.current && select.current.value !== category) {
      select.current.value = category
    }
  }, [category])

  return (
    <span
      className={cn(
        'relative inline-flex h-8 max-w-full min-w-0 items-center gap-1.5 rounded-lg border border-input px-2.5 text-sm transition-colors has-[:focus-visible]:border-ring has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring forced-colors:has-[:focus-visible]:outline-2 forced-colors:has-[:focus-visible]:outline-offset-2 forced-colors:has-[:focus-visible]:outline-[Highlight]',
        className
      )}
    >
      <span aria-hidden="true" className="min-w-0 flex-1 truncate">
        {/* The code and IFRA's name for it, as the limit table prints
            them. No "Category": the label beside the picker says so, and
            the names need the room. */}
        <span className="font-medium">{category}</span>
        {chosen ? ` · ${chosen.categoryName}` : null}
      </span>
      <ChevronDown aria-hidden="true" className="size-4 shrink-0" />
      <select
        ref={select}
        id={id}
        aria-label={id === undefined ? 'IFRA product category' : undefined}
        autoComplete="off"
        value={category}
        onChange={(event) => chooseCategory(event.target.value)}
        className="absolute inset-0 size-full cursor-pointer appearance-none overflow-hidden bg-popover text-base text-popover-foreground opacity-0"
      >
        {chosen ? null : (
          // A category chosen on another material that this Standard does
          // not list: it stays the choice, and the page says so.
          <option value={category}>
            {category} · {missing}
          </option>
        )}
        {categories.map(({ categoryId, categoryName }) => (
          <option key={categoryId} value={categoryId}>
            {categoryId} · {categoryName}
          </option>
        ))}
      </select>
    </span>
  )
}
