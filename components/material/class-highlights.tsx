'use client'

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'

import { cn } from '@/lib/utils'
import {
  clearOfLabels,
  HIGHLIGHT_STROKE,
  isHighlighted,
  labelBoxes,
} from '@/lib/structure/highlight'
import { STRUCTURE_DRAW_OPTIONS } from '@/lib/structure/svg'
import type { ChemicalClassMatch, ChemicalClassRef } from '@/lib/types'

/** A bond at RDKit's full weight: the strokes a highlight draws bold. */
const FULL_WEIGHT = `stroke-width:${STRUCTURE_DRAW_OPTIONS.bondLineWidth}px`

/**
 * The structure plate with the material's chemical classes under it. A class
 * whose matched atoms are known is a toggle: pressing it draws the bonds and
 * atom labels that earned the class bold and dims the rest, so the word and
 * the shape connect. One class at a time; pressing it again clears it.
 *
 * The drawing arrives as `children`, already rendered on the server, so it
 * is in the HTML with scripting off. Pressing a chip lays a second SVG over
 * it, holding copies of the class's paths (`lib/structure/highlight.ts`
 * decides which, and pulls a bold bond back from a letter), marks the
 * copied paths `data-highlighted` and the wrapper `data-highlighting`; CSS
 * does the rest (CLASS HIGHLIGHTS in globals.css). The copies are a layer of their own for two reasons. The
 * drawing under them can then be dimmed as one piece: dimmed path by path,
 * every joint where two faded bonds overlap showed as a darker dot. And they
 * are on top of all of it: in RDKit's own order a faded neighbour, drawn
 * later, covered the end of a highlighted bond. The stored markup is never
 * rewritten.
 */
export function ClassHighlights({
  classes,
  matches,
  children,
}: {
  classes: ChemicalClassRef[]
  /** Only matches drawn by the drawing's own RDKit (`drawableMatches`). */
  matches: ChemicalClassMatch[]
  children: ReactNode
}) {
  const [active, setActive] = useState<string | null>(null)
  const drawing = useRef<HTMLDivElement>(null)
  const atomsBySlug = useMemo(
    () => new Map(matches.map((match) => [match.slug, new Set(match.atoms)])),
    [matches]
  )

  useEffect(() => {
    const drawn = drawing.current?.querySelector('.structure-draw > svg')
    const atoms = active === null ? undefined : atomsBySlug.get(active)
    if (drawn == null || atoms === undefined) return

    const elements = [...drawn.querySelectorAll('[class]')].map((element) => ({
      element,
      style: element.getAttribute('style') ?? '',
      classAttribute: element.getAttribute('class') ?? '',
      d: element.getAttribute('d') ?? '',
    }))
    const boxes = labelBoxes(elements)

    // The drawing's own root without its children: same viewBox, same size.
    const layer = drawn.cloneNode(false) as SVGSVGElement
    layer.setAttribute('class', 'class-highlight-layer')
    layer.setAttribute('aria-hidden', 'true')
    layer.style.setProperty('--highlight-stroke', `${HIGHLIGHT_STROKE}px`)
    const copied: Element[] = []
    for (const drawnPath of elements) {
      if (!isHighlighted(drawnPath.classAttribute, atoms)) continue
      const copy = drawnPath.element.cloneNode(false) as Element
      if (drawnPath.style.includes(FULL_WEIGHT)) {
        copy.setAttribute('d', clearOfLabels(drawnPath, boxes))
      }
      layer.append(copy)
      // The path under a copy steps out: where a bold bond was pulled back
      // from a letter, the thinner one would show past its end.
      drawnPath.element.setAttribute('data-highlighted', '')
      copied.push(drawnPath.element)
    }
    drawn.after(layer)
    return () => {
      layer.remove()
      for (const element of copied) element.removeAttribute('data-highlighted')
    }
  }, [active, atomsBySlug])

  return (
    <div>
      <div
        ref={drawing}
        className="class-highlights"
        data-highlighting={active === null ? undefined : ''}
      >
        {children}
      </div>

      {classes.length > 0 ? (
        <div className="mt-4">
          <p
            id="chemical-classes-label"
            className="font-mono text-xs tracking-widest text-muted-foreground uppercase"
          >
            Chemical classes
          </p>
          <ul
            aria-labelledby="chemical-classes-label"
            className="mt-2 flex flex-wrap gap-2"
          >
            {classes.map((chemicalClass) => {
              const toggleable = atomsBySlug.has(chemicalClass.slug)
              const pressed = active === chemicalClass.slug
              return (
                <li key={chemicalClass.slug}>
                  {toggleable ? (
                    <button
                      type="button"
                      aria-pressed={pressed}
                      title={
                        pressed
                          ? 'Clear the highlight'
                          : 'Highlight in the structure'
                      }
                      onClick={() =>
                        setActive(pressed ? null : chemicalClass.slug)
                      }
                      className={cn(
                        'inline-flex h-8 items-center gap-2 rounded-lg border px-2.5 text-sm transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring',
                        pressed
                          ? 'border-brand bg-brand-subtle text-foreground'
                          : 'border-border bg-background hover:bg-muted dark:border-input dark:bg-input/30 dark:hover:bg-input/50'
                      )}
                    >
                      {/* The tint's own colour, hollow until pressed: the
                          chip and the atoms it lights share one swatch. */}
                      <span
                        aria-hidden="true"
                        className={cn(
                          'size-2 rounded-full border border-brand',
                          pressed && 'bg-brand'
                        )}
                      />
                      {chemicalClass.name}
                    </button>
                  ) : (
                    <span className="inline-flex h-8 items-center rounded-lg border border-border px-2.5 text-sm">
                      {chemicalClass.name}
                    </span>
                  )}
                </li>
              )
            })}
          </ul>
        </div>
      ) : null}
    </div>
  )
}
