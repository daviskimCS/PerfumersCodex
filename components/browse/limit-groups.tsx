import type { ReactNode } from 'react'

import {
  MaterialCard,
  MaterialCardGrid,
  typesDiffer,
} from '@/components/material-card'
import { limitPhrase } from '@/components/material/format'
import type {
  LimitGroup,
  LimitPlace,
  LimitPlaceKind,
} from '@/lib/ifra/limit-order'
import type { MaterialSummary, UsageLimit } from '@/lib/types'

/**
 * The materials index ordered by IFRA limit, one section per group
 * (`lib/ifra/limit-order.ts`).
 *
 * The honesty rules of a material's safety section hold here, where a figure
 * is further from its source (components/material/safety-panel.tsx):
 *
 * - a material with no percentage stands under the reason, never at either
 *   end of those that have one;
 * - "No Standard" is never left alone, because it is read as "safe at any
 *   dose";
 * - a figure never stands without its category and the amendment that issued
 *   it, so every card repeats both: by the tenth card the heading that says
 *   them is off a phone's screen;
 * - a row's note can change what its figure covers, so the card says there is
 *   one.
 *
 * The citation is on the material's page, one click on the card away. It
 * cannot be on the card, which is one link as a whole.
 */
export function LimitGroups({
  groups,
  thumbnails,
}: {
  groups: LimitGroup<MaterialSummary>[]
  thumbnails: Map<string, string>
}) {
  // One answer for the whole list, so cards do not differ group by group.
  const showType = typesDiffer(
    groups.flatMap(({ entries }) => entries.map(({ material }) => material))
  )
  return groups.map(({ kind, count, entries }) => {
    const { title, intro } = GROUP_TEXT[kind]
    const id = `limit-group-${kind}`
    return (
      <section key={kind} aria-labelledby={id} className="mt-10">
        <h2 id={id} className="border-b border-border pb-2 text-xl">
          {title}{' '}
          <span className="font-mono text-sm font-normal text-muted-foreground">
            {count}
          </span>
        </h2>
        <p className="mt-3 max-w-measure text-sm text-muted-foreground">
          {intro}
        </p>
        <MaterialCardGrid className="mt-4">
          {entries.map(({ material, place }) => (
            <li key={material.id}>
              <MaterialCard
                material={material}
                structureSvg={thumbnails.get(material.id) ?? null}
                detail={<PlaceOnCard place={place} />}
                showType={showType}
              />
            </li>
          ))}
        </MaterialCardGrid>
      </section>
    )
  })
}

const GROUP_TEXT: Record<LimitPlaceKind, { title: string; intro: string }> = {
  percentage: {
    title: 'Limited, lowest first',
    intro:
      'The maximum concentration in the finished product for this category.',
  },
  prohibited: {
    title: 'Prohibited',
    intro: 'The Standard prohibits these in this category.',
  },
  'no-figure': {
    title: 'Restricted, no figure recorded',
    intro:
      'The Standard limits these in this category, but the figure is not on record here. Read the Standard.',
  },
  specification: {
    title: 'Under a specification',
    intro:
      'The Standard sets a condition on the material itself. A percentage here is part of that condition, not a share of the finished product.',
  },
  'no-restriction': {
    title: 'No restriction in this category',
    intro:
      'A Standard is in force for each of these, and it sets no limit here. It can set one for other categories.',
  },
  'no-single-limit': {
    title: 'No single limit for this category',
    intro:
      'The Standard in force gives none, or more than one. The material’s page has its table.',
  },
  'no-standard': {
    title: 'No Standard',
    intro:
      'Checked against IFRA’s complete index of Standards, and not in it. That does not mean they are safe at any dose, and a later amendment can add them.',
  },
  unrecorded: {
    title: 'Not recorded yet',
    intro:
      'Nobody has looked these up yet. That is not the same as finding no Standard.',
  },
}

/**
 * The limit a card was placed by, or the reason it has none. A prohibition is
 * not red here as it is on a material's page: outside those, brand brown is
 * the only hue (AGENTS.md, Aesthetic), and its group's heading says it too.
 */
function PlaceOnCard({ place }: { place: LimitPlace }) {
  switch (place.kind) {
    case 'percentage':
    case 'prohibited':
    case 'no-figure':
    case 'specification':
    case 'no-restriction':
      return (
        <Placed basis={<RowBasis limit={place.limit} />}>
          {limitPhrase(place.limit)}
        </Placed>
      )
    case 'no-single-limit':
      return <Placed>No single limit</Placed>
    case 'no-standard':
      return (
        <Placed basis={`${place.absence.ifraAmendmentVersion} Amendment index`}>
          No Standard
        </Placed>
      )
    case 'unrecorded':
      return <Placed>Not recorded yet</Placed>
  }
}

function Placed({
  basis,
  children,
}: {
  basis?: ReactNode
  children: ReactNode
}) {
  return (
    <>
      <span className="block text-sm font-semibold">{children}</span>
      {basis === undefined ? null : (
        <span className="block text-xs text-muted-foreground">{basis}</span>
      )}
    </>
  )
}

/**
 * Which category a row is for, and the amendment that issued it. A note gets
 * a line of its own: at the end of the first it broke in two on most cards.
 */
function RowBasis({ limit }: { limit: UsageLimit }) {
  return (
    <>
      <abbr title="Category" className="no-underline">
        Cat.
      </abbr>{' '}
      {limit.categoryId} · {limit.ifraAmendmentVersion} Amendment
      {limit.notes === null ? null : (
        <span className="block">With a note on its page</span>
      )}
    </>
  )
}
