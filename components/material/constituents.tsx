import { Fragment } from 'react'
import Link from 'next/link'

import { isSafeStructureSvg } from '@/lib/structure/svg'
import type { Citation, Constituent } from '@/lib/types'

import { Cite, CiteAll } from './cite'
import { listInSentence, moleculeInSentence } from './format'

/**
 * The molecules IFRA restricts in a mixture, under its origin: each drawn,
 * named, linked to its own page when readers can open one, and given the
 * share IFRA's annex on contributions from other sources assumes.
 *
 * The caption is part of the block, not decoration. Two drawings and two
 * percentages read as the recipe, and as an analysis; they are neither, so
 * the caption says both, with any higher figure another source prints.
 */
export function Constituents({
  constituents,
  sources,
}: {
  constituents: Constituent[]
  sources: Citation[]
}) {
  if (constituents.length === 0) return null

  // One sentence per source, however many figures it gives.
  const higher = new Map<string, string[]>()
  for (const { name, reportedMax } of constituents) {
    if (reportedMax === null) continue
    const figures = higher.get(reportedMax.sourceId) ?? []
    figures.push(`${reportedMax.pct}\u00a0% ${moleculeInSentence(name)}`)
    higher.set(reportedMax.sourceId, figures)
  }

  return (
    <div>
      <h2 className="text-sm font-medium">
        IFRA-restricted molecules in it
        <CiteAll
          sources={sources}
          sourceIds={constituents.map((row) => row.sourceId)}
          of="the shares"
        />
      </h2>
      <ul className="mt-3 grid grid-cols-2 gap-x-6 gap-y-5">
        {constituents.map((row) => (
          <li key={row.casNumber} className="flex min-w-0 flex-col">
            <ConstituentDrawing row={row} />
            <p className="mt-2 text-xs break-words lg:text-sm">
              {row.slug === null ? (
                row.name
              ) : (
                <Link
                  href={`/materials/${row.slug}`}
                  className="underline underline-offset-4"
                >
                  {row.name}
                </Link>
              )}
              <Cite
                sources={sources}
                sourceId={row.structureSourceId}
                of={`the structure of ${row.name}`}
              />
            </p>
            <p className="text-base font-semibold">{row.sharePct}&nbsp;%</p>
          </li>
        ))}
      </ul>
      <p className="mt-4 text-xs">
        Not the full makeup. These are the shares IFRA assumes, not measurements
        of a lot.
        {[...higher].map(([sourceId, figures]) => (
          <Fragment key={sourceId}>
            {' '}
            Another source gives up to {listInSentence(figures)}.
            <Cite
              sources={sources}
              sourceId={sourceId}
              of="the higher figures"
            />
          </Fragment>
        ))}
      </p>
    </div>
  )
}

/**
 * Re-checked before it is inlined, like every stored drawing (structure.tsx).
 * A name that covers several molecules keeps the space and says so, or two
 * columns would not line up and the gap would look like a fault.
 */
function ConstituentDrawing({ row }: { row: Constituent }) {
  if (row.structure === null || !isSafeStructureSvg(row.structure.svg)) {
    return (
      <p className="flex h-28 items-center text-xs">
        {row.structureSourceId === null
          ? 'Several molecules share this name'
          : 'Drawing unavailable'}
      </p>
    )
  }
  return (
    <div
      role="img"
      aria-label={`Structure diagram of ${row.name}`}
      className="constituent-structure h-28 [&>svg]:size-full"
      dangerouslySetInnerHTML={{ __html: row.structure.svg }}
    />
  )
}
