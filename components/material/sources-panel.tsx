import { BookOpen } from 'lucide-react'

import { EmptyState } from '@/components/empty-state'
import { LEGAL_CONTACT_EMAIL } from '@/components/legal/legal-page'
import type { MaterialColumn } from '@/lib/compare/columns'
import type { Citation } from '@/lib/types'
import { cn } from '@/lib/utils'

import { citationMark, sourceAnchorId } from './citations'
import { datePart, sourceTypeLabel } from './format'
import { PanelSection } from './section'

/**
 * Sources tab: the numbered list every superscript on the page points into.
 *
 * The numbering is not assigned here. `MaterialDetail.sources` arrives already
 * ordered by first reference (lib/db/materials.ts), and this list renders that
 * order — so entry N is the entry superscript N means, by construction rather
 * than by agreement.
 */
export function SourcesPanel({
  sources,
  materialName,
}: {
  sources: Citation[]
  /**
   * On a material page, the material's name: the section then ends with a
   * link to report an error, the subject naming the page.
   */
  materialName?: string
}) {
  return (
    <PanelSection title="Sources" icon={BookOpen}>
      {sources.length === 0 ? (
        <EmptyState
          compact
          icon={BookOpen}
          headingLevel={3}
          title="No sources cited yet"
          description="Every fact-bearing row on a material page carries a source. This material has no cited rows, so there is nothing to list."
        />
      ) : (
        <ol className="space-y-4">
          {sources.map((source, index) => (
            <SourceEntry key={source.id} source={source} number={index + 1} />
          ))}
        </ol>
      )}
      {materialName === undefined ? null : (
        <p className="mt-8 text-sm">
          <a
            href={`mailto:${LEGAL_CONTACT_EMAIL}?subject=${encodeURIComponent(
              `Error on ${materialName}`
            )}`}
            className="text-brand underline underline-offset-4 hover:no-underline"
          >
            Report an error on this page
          </a>
        </p>
      )}
    </PanelSection>
  )
}

/**
 * One source, where its superscript lands. On /compare the entry is marked
 * with its material's `column`, as the superscripts there are.
 *
 * Focusable (`tabIndex={-1}`) so a citation jump can move focus as well as
 * scroll; a keyboard reader who follows "[3]" ends up *at* source 3 rather
 * than looking at it from wherever they were.
 */
export function SourceEntry({
  source,
  number,
  column,
}: {
  source: Citation
  number: number
  column?: MaterialColumn
}) {
  const mark = citationMark(number, column)
  return (
    <li
      id={sourceAnchorId(number, column)}
      tabIndex={-1}
      className={cn(
        'grid grid-cols-[2.5rem_minmax(0,1fr)] rounded-md outline-offset-4 target:bg-brand-subtle/60 focus-visible:outline-2 focus-visible:outline-ring',
        column !== undefined && 'grid-cols-[3rem_minmax(0,1fr)]'
      )}
    >
      <span
        aria-hidden="true"
        className="font-mono text-sm text-muted-foreground"
      >
        [{mark}]
      </span>
      <div className="min-w-0">
        <p className="min-w-0 break-words">
          <span className="sr-only">Source {mark}. </span>
          {source.url ? (
            <a
              href={source.url}
              target="_blank"
              rel="noreferrer noopener"
              className="text-brand underline underline-offset-4 hover:no-underline"
            >
              {source.title}
            </a>
          ) : (
            source.title
          )}
        </p>
        <p className="mt-1 text-sm text-muted-foreground">
          {source.author ? `${source.author} · ` : null}
          {sourceTypeLabel(source.type)}
          {source.publishedAt ? ` · published ${source.publishedAt}` : null}
          {` · accessed ${datePart(source.accessedAt)}`}
        </p>
      </div>
    </li>
  )
}
