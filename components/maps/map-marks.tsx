import type { CSSProperties, ReactNode } from 'react'
import Link from 'next/link'

import type { PlacedLabel } from '@/lib/maps/labels'
import type { XY } from '@/lib/maps/view'
import { cn } from '@/lib/utils'

/**
 * One dot and one name, on either map. A map draws every dot first and every
 * name after, so a press on a name is never taken by a neighbour's dot.
 *
 * Links for pointer users only: they stay out of the tab order and the
 * accessibility tree, because the table under each map has the same links in
 * reading order.
 */

export const DOT_R = 5
export const PLAIN_DOT_R = 4.5
const MARKED_R = 6
export const MARKED_RING_R = 10

interface Mark {
  href: string
  /** The browser's own tooltip. */
  title: string
  /**
   * What `fieldStyle` or `termStyle` returns for the family or word this is
   * coloured by. Null for neither: a grey dot and a plain name.
   */
  swatch: CSSProperties | null
  /** The material `?highlight=` names: it keeps its colour, inside a ring. */
  marked: boolean
  faded: boolean
  onHover: (over: boolean) => void
}

function MarkLink({
  href,
  title,
  swatch,
  faded,
  onHover,
  className,
  children,
}: Omit<Mark, 'marked'> & { className?: string; children: ReactNode }) {
  return (
    <Link
      href={href}
      prefetch={false}
      draggable={false}
      tabIndex={-1}
      aria-hidden="true"
      onPointerEnter={() => onHover(true)}
      onPointerLeave={() => onHover(false)}
      style={swatch ?? undefined}
      className={cn('group', faded && 'opacity-40', className)}
    >
      <title>{title}</title>
      {children}
    </Link>
  )
}

export function MapDot({
  at,
  reach,
  marked,
  ...link
}: Mark & {
  at: XY
  /** How far from its centre it answers a press (`hitRadii`). */
  reach: number
}) {
  const isPlain = link.swatch === null
  return (
    <MarkLink {...link}>
      {/* Hit target larger than the mark, never over another's. */}
      <circle cx={at.x} cy={at.y} r={reach} className="fill-transparent" />
      {marked ? (
        <circle
          cx={at.x}
          cy={at.y}
          r={MARKED_RING_R}
          strokeWidth={1.5}
          className="fill-none stroke-brand"
        />
      ) : null}
      <circle
        cx={at.x}
        cy={at.y}
        r={marked ? MARKED_R : isPlain ? PLAIN_DOT_R : DOT_R}
        strokeWidth={isPlain ? 2 : 1.25}
        className={
          isPlain
            ? 'fill-muted-foreground stroke-card group-hover:stroke-foreground'
            : 'family-dot stroke-foreground group-hover:stroke-2'
        }
      />
    </MarkLink>
  )
}

export function MapName({
  label,
  text,
  fontSize,
  marked,
  ...link
}: Mark & { label: PlacedLabel; text: string; fontSize: number }) {
  if (!label.visible) return null
  const isPlain = link.swatch === null
  const { box } = label
  return (
    <MarkLink {...link} className={isPlain ? undefined : 'name-tag'}>
      {isPlain ? null : (
        <rect
          x={box.x0}
          y={box.y0}
          width={box.x1 - box.x0}
          height={box.y1 - box.y0}
          rx={4}
        />
      )}
      <text
        x={label.x}
        y={label.y}
        textAnchor={label.anchor}
        fontSize={fontSize}
        fontWeight={marked ? 600 : undefined}
        strokeWidth={isPlain ? 3 : undefined}
        strokeLinejoin="round"
        className={
          isPlain
            ? 'fill-foreground stroke-card [paint-order:stroke]'
            : undefined
        }
      >
        {text}
      </text>
    </MarkLink>
  )
}
