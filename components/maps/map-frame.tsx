'use client'

import { useEffect, useRef, type ReactNode } from 'react'
import { Minus, Plus, RotateCcw } from 'lucide-react'

import { Button } from '@/components/ui/button'
import {
  clampView,
  MAX_ZOOM,
  zoomAt,
  type Size,
  type View,
  type XY,
} from '@/lib/maps/view'
import { cn } from '@/lib/utils'

/**
 * The frame both maps are drawn in (`components/odor-map.tsx`,
 * `components/volatility-chart.tsx`): pan, zoom, the keys, the buttons, the
 * hover card's place, and telling a drag from a click. Each map keeps its own
 * view and draws itself for it, so what sits still (axes, dot sizes, text) is
 * the map's to say.
 *
 * Accessibility: the SVG is one labelled image, and its dots stay out of the
 * tab order because the table under each map has the same links in reading
 * order. The frame takes focus for the arrow, plus, minus and 0 keys, and
 * every zoom has a button.
 *
 * Scrolling: a plain wheel or a one-finger swipe scrolls the page, never the
 * map, until the reader has zoomed in. Ctrl or ⌘ with the wheel, which is
 * also what a trackpad pinch sends, zooms.
 */

/** The part of the SVG that pans, in the SVG's own units. */
export interface PanArea extends Size, XY {}

/** How far a pointer may move and still be a click on a dot. */
const CLICK_SLOP = 4
export const ZOOM_STEP = 1.6
const PAN_STEP = 60

export function MapFrame({
  label,
  description,
  size,
  area,
  view,
  onView,
  canReset,
  onReset,
  buttonInset,
  card,
  onHoverEnd,
  children,
}: {
  /** The focusable frame's name: what it is, and its keys. */
  label: string
  /** The SVG's own label, read as one image. */
  description: string
  size: Size
  /** The whole SVG for the odor map, the plot inside its axes for volatility. */
  area: PanArea
  /** Relative to the area's top left corner. */
  view: View
  onView: (update: (current: View) => View) => void
  canReset: boolean
  onReset: () => void
  /** From the frame's right and bottom, in the SVG's units. */
  buttonInset?: XY
  /** The hover card and the dot it belongs to, in the SVG's units. */
  card: { at: XY; content: ReactNode } | null
  /**
   * The pointer is on no dot or name. A name can go from under a pointer that
   * never left it, when a zoom leaves it no room, and then it cannot say so.
   */
  onHoverEnd: () => void
  children: ReactNode
}) {
  const svgRef = useRef<SVGSVGElement>(null)
  /** Pointers now down, by id, where each was last seen. */
  const pointers = useRef(new Map<number, XY>())
  const travelled = useRef(0)

  // React attaches wheel listeners as passive, and a passive one cannot stop
  // the browser from zooming the whole page instead.
  useEffect(() => {
    const svg = svgRef.current
    if (svg === null) return
    const onWheel = (event: WheelEvent) => {
      if (!event.ctrlKey && !event.metaKey) return
      event.preventDefault()
      const at = toArea(svg, size, area, event)
      const factor = Math.exp(-Math.max(-50, Math.min(50, event.deltaY)) * 0.01)
      onView((current) => zoomAt(current, factor, at.x, at.y, area))
    }
    svg.addEventListener('wheel', onWheel, { passive: false })
    return () => svg.removeEventListener('wheel', onWheel)
  }, [size, area, onView])

  const zoomBy = (factor: number) =>
    onView((current) =>
      zoomAt(current, factor, area.width / 2, area.height / 2, area)
    )
  const panBy = (x: number, y: number) =>
    onView((current) =>
      clampView({ ...current, x: current.x + x, y: current.y + y }, area)
    )

  const onPointerDown = (event: React.PointerEvent<SVGSVGElement>) => {
    if (event.button !== 0) return
    if (pointers.current.size === 0) travelled.current = 0
    pointers.current.set(
      event.pointerId,
      toArea(event.currentTarget, size, area, event)
    )
  }
  const onPointerMove = (event: React.PointerEvent<SVGSVGElement>) => {
    const before = pointers.current.get(event.pointerId)
    if (before === undefined) return
    const now = toArea(event.currentTarget, size, area, event)
    const other = [...pointers.current].find(
      ([id]) => id !== event.pointerId
    )?.[1]
    pointers.current.set(event.pointerId, now)
    travelled.current += Math.hypot(now.x - before.x, now.y - before.y)
    // Captured only once it is a drag: capturing at once would take the
    // click away from the dot under the pointer.
    if (travelled.current > CLICK_SLOP) {
      event.currentTarget.setPointerCapture(event.pointerId)
    }
    if (other === undefined) {
      panBy(now.x - before.x, now.y - before.y)
      return
    }
    const spread = (a: XY) =>
      Math.max(Math.hypot(a.x - other.x, a.y - other.y), 1)
    const factor = spread(now) / spread(before)
    onView((current) =>
      zoomAt(
        current,
        factor,
        (now.x + other.x) / 2,
        (now.y + other.y) / 2,
        area
      )
    )
  }
  const onPointerEnd = (event: React.PointerEvent<SVGSVGElement>) => {
    pointers.current.delete(event.pointerId)
  }

  const onKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    // Only the frame itself: Enter and the arrows belong to a focused button.
    if (event.target !== event.currentTarget) return
    if (event.ctrlKey || event.metaKey || event.altKey) return
    const actions: Record<string, () => void> = {
      ArrowLeft: () => panBy(PAN_STEP, 0),
      ArrowRight: () => panBy(-PAN_STEP, 0),
      ArrowUp: () => panBy(0, PAN_STEP),
      ArrowDown: () => panBy(0, -PAN_STEP),
      '+': () => zoomBy(ZOOM_STEP),
      '=': () => zoomBy(ZOOM_STEP),
      '-': () => zoomBy(1 / ZOOM_STEP),
      '0': onReset,
    }
    const action = actions[event.key]
    // The whole map in view has nowhere to pan: let the arrows scroll the page.
    if (
      action === undefined ||
      (event.key.startsWith('Arrow') && view.zoom === 1)
    ) {
      return
    }
    event.preventDefault()
    action()
  }

  return (
    <div
      role="group"
      aria-label={label}
      tabIndex={0}
      onKeyDown={onKeyDown}
      className="relative overflow-hidden rounded-xl border border-border bg-card outline-none focus-visible:ring-3 focus-visible:ring-ring"
    >
      <svg
        ref={svgRef}
        viewBox={`0 0 ${size.width} ${size.height}`}
        role="img"
        aria-label={description}
        className={cn(
          'block h-auto w-full select-none',
          view.zoom > 1
            ? 'cursor-grab touch-none active:cursor-grabbing'
            : 'touch-pan-y'
        )}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
        onPointerLeave={(event) => {
          onPointerEnd(event)
          onHoverEnd()
        }}
        onPointerOver={(event) => {
          if ((event.target as Element).closest('a') === null) onHoverEnd()
        }}
        // A drag that ends over a dot is not a click on it.
        onClickCapture={(event) => {
          if (travelled.current > CLICK_SLOP) {
            event.preventDefault()
            event.stopPropagation()
          }
        }}
      >
        {children}
      </svg>

      {card === null ? null : (
        <HoverCard at={card.at} size={size}>
          {card.content}
        </HoverCard>
      )}

      <div
        className="absolute right-3 bottom-3 flex gap-1"
        style={
          buttonInset === undefined
            ? undefined
            : {
                right: `${(buttonInset.x / size.width) * 100}%`,
                bottom: `${(buttonInset.y / size.height) * 100}%`,
              }
        }
      >
        <Button
          variant="outline"
          size="icon"
          onClick={() => zoomBy(1 / ZOOM_STEP)}
          disabled={view.zoom <= 1}
        >
          <Minus aria-hidden="true" />
          <span className="sr-only">Zoom out</span>
        </Button>
        <Button
          variant="outline"
          size="icon"
          onClick={() => zoomBy(ZOOM_STEP)}
          disabled={view.zoom >= MAX_ZOOM}
        >
          <Plus aria-hidden="true" />
          <span className="sr-only">Zoom in</span>
        </Button>
        <Button
          variant="outline"
          size="icon"
          onClick={onReset}
          disabled={!canReset}
        >
          <RotateCcw aria-hidden="true" />
          <span className="sr-only">Show the whole map</span>
        </Button>
      </div>
    </div>
  )
}

/**
 * How many names had no room. A phone has no hover, so a dot without a label
 * has no name until the reader zooms: say so rather than leave unnamed dots.
 */
export function HiddenNames({
  count,
  pick,
}: {
  count: number
  /** What else brings names out: 'group' or 'family'. */
  pick: string
}) {
  if (count === 0) return null
  return (
    <p className="mt-2 text-sm text-muted-foreground">
      {count === 1 ? '1 name is' : `${count} names are`} hidden for room. Zoom
      in or pick a {pick} to see {count === 1 ? 'it' : 'them'}.
    </p>
  )
}

/** A pointer's place in the area that pans, in the SVG's own units. */
function toArea(
  svg: SVGSVGElement,
  size: Size,
  area: PanArea,
  { clientX, clientY }: { clientX: number; clientY: number }
): XY {
  const box = svg.getBoundingClientRect()
  return {
    x: ((clientX - box.left) / box.width) * size.width - area.x,
    y: ((clientY - box.top) / box.height) * size.height - area.y,
  }
}

/**
 * Beside the hovered dot, on the side with room. Pointer only, and hidden
 * from assistive tech: the table has the same facts for everyone.
 */
function HoverCard({
  at,
  size,
  children,
}: {
  at: XY
  size: Size
  children: ReactNode
}) {
  const toLeft = at.x > size.width / 2
  const above = at.y > size.height / 2
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute z-10 w-60 max-w-[60%] rounded-lg border border-border bg-popover p-3 text-sm text-popover-foreground shadow-lg max-sm:hidden"
      style={{
        left: `${(at.x / size.width) * 100}%`,
        top: `${(at.y / size.height) * 100}%`,
        transform: `translate(${toLeft ? 'calc(-100% - 14px)' : '14px'}, ${above ? 'calc(-100% - 14px)' : '14px'})`,
      }}
    >
      {children}
    </div>
  )
}
