import { Fragment, type ReactNode } from 'react'
import Link from 'next/link'

import { PageCategory } from '@/components/ifra/page-category'
import {
  GhsValue,
  IfraLimitValue,
  TypicalUseValue,
} from '@/components/material/bench-facts'
import { Cite, CiteAll } from '@/components/material/cite'
import { formatLogP, humanize } from '@/components/material/format'
import { ReferenceOnly } from '@/components/material/safety-panel'
import { SectionLink } from '@/components/material/section-link'
import { SourceEntry } from '@/components/material/sources-panel'
import type { CombinedOdorTerm } from '@/lib/cited-odors'
import { compareHref, MIN_COMPARED } from '@/lib/compare/address'
import {
  categoriesIn,
  citedSources,
  materialColumn,
  splitWords,
  type MaterialColumn,
  type WordSplit,
} from '@/lib/compare/columns'
import type { MaterialDetail } from '@/lib/types'
import { cn } from '@/lib/utils'

import { CELLS, columnCount, PAGE, ROW } from './layout'
import { RemoveLink } from './remove-link'

/**
 * Two to four materials side by side: one column each, one row for each thing
 * a perfumer weighs them by.
 *
 * It states each material's own facts next to the others' and stops there.
 * Nothing is sorted, scored, coloured or summed up, because every one of those
 * would be a claim that no source makes: that one material is safer, or that
 * two of them smell alike. What the words have in common is counted word by
 * word (`splitWords`), and the bench facts are the ones under each material's
 * name, caveats included (`components/material/bench-facts.tsx`).
 *
 * Citations: numbers start again at 1 on every material's page, so a bare "4"
 * here would belong to nobody. Each carries its column's letter, "A4", and
 * lands on the entry marked "[A4]" under that material's own name.
 *
 * On a phone two columns fit. Two materials keep their columns, under names
 * that stay pinned; three or four stand two by two, with the name over every
 * value. From `md` each has a column and the names stay pinned; from `lg` the
 * rows' own headings move out to the left.
 *
 * Brand colours only. A material's colour belongs to its page.
 */

interface Entry {
  material: MaterialDetail
  column: MaterialColumn
}

const LINK = 'text-brand underline underline-offset-4 hover:no-underline'

export function Comparison({ materials }: { materials: MaterialDetail[] }) {
  const entries = materials.map((material, index) => ({
    material,
    column: materialColumn(material, index),
  }))
  const slugs = materials.map(({ slug }) => slug)
  const categories = categoriesIn(materials)
  const words = splitWords(materials)

  return (
    <>
      <div style={columnCount(entries.length)}>
        <Names entries={entries} slugs={slugs} />
        <div className={cn(PAGE, 'divide-y divide-border')}>
          <Row
            title="Type and families"
            entries={entries}
            cell={({ material }) => <Kind material={material} />}
          />
          <Row
            title="Molecular weight"
            entries={entries}
            cell={(entry) => <Weight {...entry} />}
          />
          <Row
            title="logP"
            note={
              <>
                Calculated from the structure, not measured.{' '}
                <Link href="/about/reading#logp" className={LINK}>
                  What logP means
                </Link>
              </>
            }
            entries={entries}
            cell={({ material }) => <LogP material={material} />}
          />
          <Row
            title="IFRA limit"
            control={
              categories.length === 0 ? null : (
                <PageCategory options={categories} />
              )
            }
            entries={entries}
            cell={(entry) => (
              <IfraLimitValue {...entry} detailClassName="mt-1" />
            )}
          />
          <Row
            title="Typical use"
            note="Producers often do not say whether a figure is a share of the concentrate or of the finished product, so two figures may not be comparable."
            entries={entries}
            cell={(entry) => <TypicalUseValue {...entry} />}
          />
          <Row
            title="GHS"
            note="Codes classify the undiluted material. Companies sometimes classify one material differently."
            entries={entries}
            cell={(entry) => <GhsValue {...entry} />}
          />
          <ReferenceOnly className="max-w-none py-5" />
          <SharedWords entries={entries} shared={words.shared} />
          <Row
            title="Words used for only one"
            note="A word missing from a column only means that no quoted source prints it for that material."
            entries={entries}
            cell={(entry, index) => (
              <OwnWords {...entry} words={words.alone[index]} />
            )}
          />
        </div>
      </div>
      <Sources entries={entries} />
    </>
  )
}

/* ---------------------------------------------------------------------------
   The frame
   --------------------------------------------------------------------------- */

/** The columns' names, pinned under the site header as far as the last row. */
function Names({ entries, slugs }: { entries: Entry[]; slugs: string[] }) {
  return (
    <div
      className={cn(
        // Opaque and edge to edge, like the header: the rows pass under it.
        'top-14 z-20 border-y border-t-border border-b-border-strong bg-background py-2.5 md:top-16',
        // Not in a window under 30rem tall, like the bar on a material page.
        // `pinned-names` makes room for it (PINNED BAR in app/globals.css).
        entries.length > 2
          ? 'pinned-names md:[@media(min-height:30rem)]:sticky'
          : 'pinned-names [@media(min-height:30rem)]:sticky'
      )}
    >
      <div className={PAGE}>
        <div className={ROW}>
          <h2 className="text-sm max-lg:sr-only">Materials</h2>
          <ol className={cn(CELLS, 'gap-y-2')}>
            {entries.map(({ column }, index) => (
              <li
                key={column.href}
                className="flex min-w-0 items-start gap-1.5"
              >
                <Letter column={column} />
                {/* A phone's column has room for a twelve-letter name; a
                    longer word breaks, with a hyphen where the browser knows
                    how. */}
                <Link
                  href={column.href}
                  className="min-w-0 text-sm font-semibold break-words hyphens-auto underline-offset-4 hover:underline max-md:flex-1 xl:text-base xl:leading-5"
                >
                  {column.name}
                </Link>
                <RemoveLink
                  name={column.name}
                  href={compareHref(
                    slugs.filter((_, other) => other !== index)
                  )}
                  // With one left there are no rows to stay at.
                  stay={entries.length > MIN_COMPARED}
                />
              </li>
            ))}
          </ol>
        </div>
      </div>
    </div>
  )
}

function Letter({ column }: { column: MaterialColumn }) {
  return (
    <span className="inline-flex size-5 shrink-0 items-center justify-center rounded-sm bg-brand-subtle font-mono text-xs font-medium text-brand">
      {column.letter}
    </span>
  )
}

/** One fact, for each material. */
function Row({
  title,
  note,
  control,
  entries,
  cell,
}: {
  title: string
  note?: ReactNode
  /** What changes the whole row, over its cells. */
  control?: ReactNode
  entries: Entry[]
  /** The `<dd>`s of one material's cell. */
  cell: (entry: Entry, index: number) => ReactNode
}) {
  return (
    <div className={cn('py-5', ROW)}>
      <RowHeading title={title} note={note} />
      <div>
        {control ? <div className="mb-3">{control}</div> : null}
        <dl className={cn(CELLS, 'text-sm')}>
          {entries.map((entry, index) => (
            <div key={entry.column.href} className="min-w-0">
              <CellName column={entry.column} of={entries.length} />
              {cell(entry, index)}
            </div>
          ))}
        </dl>
      </div>
    </div>
  )
}

function RowHeading({ title, note }: { title: string; note?: ReactNode }) {
  return (
    <div className="max-lg:mb-3">
      <h2 className="text-sm">{title}</h2>
      {note ? (
        <p className="mt-1 max-w-measure text-xs text-muted-foreground">
          {note}
        </p>
      ) : null}
    </div>
  )
}

/**
 * Whose value it is. Always there for a reader who hears the page; printed
 * only where the pinned names cannot say it, two by two on a phone.
 */
function CellName({ column, of }: { column: MaterialColumn; of: number }) {
  return (
    <dt
      className={cn(
        'mb-0.5 text-xs break-words text-muted-foreground',
        of > 2 ? 'md:sr-only' : 'sr-only'
      )}
    >
      <span className="font-mono">{column.letter}</span> {column.name}
    </dt>
  )
}

/* ---------------------------------------------------------------------------
   The cells
   --------------------------------------------------------------------------- */

function Kind({ material }: { material: MaterialDetail }) {
  return (
    <dd>
      <span className="inline-block first-letter:uppercase">
        {humanize(material.materialType)}
      </span>
      {material.families.map((family, index) => (
        <Fragment key={family.slug}>
          {index === 0 ? ' · ' : ', '}
          <Link href={`/families/${family.slug}`} className={LINK}>
            {family.name}
          </Link>
        </Fragment>
      ))}
    </dd>
  )
}

/** A mixture has neither a weight nor a logP, which is not a gap in the data. */
const MIXTURE = 'None: a mixture has no single structure'

function Weight({ material, column }: Entry) {
  if (material.molecularWeight === null) {
    return <dd>{material.smiles === null ? MIXTURE : 'Not recorded yet'}</dd>
  }
  return (
    <dd>
      <span className="font-mono">{material.molecularWeight} g/mol</span>
      <Cite
        sources={material.sources}
        sourceId={material.identitySourceId}
        of="the molecular weight"
        column={column}
      />
    </dd>
  )
}

/** Computed, so it carries the version that computed it and no citation. */
function LogP({
  material: { smiles, computed },
}: {
  material: MaterialDetail
}) {
  if (smiles === null) return <dd>{MIXTURE}</dd>
  if (computed === null || computed.logp === null) {
    return <dd>Not computed yet</dd>
  }
  return (
    <dd className="flex flex-wrap items-baseline gap-x-2">
      <span className="font-mono">{formatLogP(computed.logp)}</span>
      <span className="font-mono text-xs text-muted-foreground">
        RDKit {computed.rdkitVersion}
      </span>
    </dd>
  )
}

/* ---------------------------------------------------------------------------
   The words
   --------------------------------------------------------------------------- */

/** One line per word, each column in its own sources' form of it. */
function SharedWords({
  entries,
  shared,
}: {
  entries: Entry[]
  shared: WordSplit['shared']
}) {
  const quoted = entries.filter(
    ({ material }) => material.citedOdors.length > 0
  )

  return (
    <div className={cn('py-5', ROW)}>
      <RowHeading
        title="Shared words"
        note={
          <>
            What published sources say they smell like, in their words, not this
            site&apos;s. Forms of one word, such as musk and musky, count as
            one. Two different words never do.
          </>
        }
      />
      {shared.length === 0 ? (
        <p className="text-sm">
          {quoted.length < 2
            ? 'Nothing to match yet: fewer than two of them have a quoted source.'
            : 'None: their quoted sources share no word.'}
        </p>
      ) : (
        <ul
          className={cn(
            'space-y-2 text-sm',
            entries.length > 2 && 'max-md:space-y-4'
          )}
        >
          {shared.map((uses) => (
            <li key={uses.map((use) => use?.term ?? '').join('|')}>
              <dl
                className={cn(
                  CELLS,
                  'gap-y-0',
                  // Two by two, a gap would only shift the others about. On a
                  // phone the words of three or four run on instead, and the
                  // letter on each citation says whose it is.
                  entries.length > 2 && 'max-md:flex max-md:flex-wrap'
                )}
              >
                {entries.map((entry, index) => {
                  const use = uses[index]
                  return (
                    <div
                      key={entry.column.href}
                      className={cn(
                        'min-w-0',
                        use === null && entries.length > 2 && 'max-md:hidden'
                      )}
                    >
                      <dt className="sr-only">{entry.column.name}</dt>
                      <dd>
                        {use === null ? (
                          <NoSource />
                        ) : (
                          <Word {...entry} use={use} />
                        )}
                      </dd>
                    </div>
                  )
                })}
              </dl>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function NoSource() {
  return (
    <>
      <span aria-hidden="true" className="text-muted-foreground">
        –
      </span>
      <span className="sr-only">No quoted source prints it</span>
    </>
  )
}

/** The words of one material that no other column has. */
function OwnWords({
  material,
  column,
  words,
}: Entry & { words: CombinedOdorTerm[] }) {
  if (material.citedOdors.length === 0) return <dd>No source quoted yet</dd>
  return (
    <>
      <dd>
        {words.length === 0 ? (
          'None'
        ) : (
          <ul className="space-y-1.5">
            {words.map((use) => (
              <li key={use.term}>
                <Word material={material} column={column} use={use} />
              </li>
            ))}
          </ul>
        )}
      </dd>
      <dd className="mt-3 text-xs">
        <SectionLink
          section="olfactive"
          column={column}
          className="underline underline-offset-4"
        >
          Read the quotes
        </SectionLink>
      </dd>
    </>
  )
}

function Word({
  use,
  material,
  column,
}: Entry & {
  use: CombinedOdorTerm
}) {
  return (
    <span className="break-words">
      {use.term}
      <CiteAll
        sources={material.sources}
        sourceIds={use.sourceIds}
        of={use.term}
        column={column}
      />
    </span>
  )
}

/* ---------------------------------------------------------------------------
   The sources
   --------------------------------------------------------------------------- */

function Sources({ entries }: { entries: Entry[] }) {
  return (
    <section aria-labelledby="compare-sources" className={PAGE}>
      <div className="mt-9 border-t border-border-strong pt-8">
        <h2 id="compare-sources" className="text-xl">
          Sources
        </h2>
        <p className="mt-2 max-w-measure text-sm text-muted-foreground">
          Numbered as on each material&apos;s own page. Only the ones cited
          above are listed.
        </p>
        <div className="mt-6 grid gap-x-12 gap-y-10 lg:grid-cols-2">
          {entries.map(({ material, column }) => (
            <div key={column.href} className="min-w-0">
              <h3 className="flex items-center gap-2 text-base">
                <Letter column={column} /> {column.name}
              </h3>
              <ol className="mt-4 space-y-4">
                {citedSources(material).map(({ number, source }) => (
                  <SourceEntry
                    key={source.id}
                    source={source}
                    number={number}
                    column={column}
                  />
                ))}
              </ol>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
