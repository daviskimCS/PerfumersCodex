import type { Metadata } from 'next'
import { Suspense, type ReactNode } from 'react'
import Link from 'next/link'
import { ShieldCheck } from 'lucide-react'

import { EmptyState } from '@/components/empty-state'
import { About, Fold, FoldList } from '@/components/fold'
import { LimitChanges } from '@/components/ifra/limit-changes'
import { PageCategory } from '@/components/ifra/page-category'
import { StandardLimit } from '@/components/ifra/standard-limit'
import { categoryLimits } from '@/components/material/category-limits'
import { Cite, CiteAll } from '@/components/material/cite'
import { SourcesPanel } from '@/components/material/sources-panel'
import { Skeleton } from '@/components/ui/skeleton'
import { getCurrentUserId, getSavedMaterialIds } from '@/lib/db/bookmarks'
import { getIfraOverview, type IfraMaterial } from '@/lib/db/ifra'
import { categoriesOf, type IfraCategory } from '@/lib/ifra/categories'
import {
  isAffected,
  outcomeOf,
  type Amendment,
  type AmendmentOutcome,
  type OutcomeKind,
} from '@/lib/ifra/changes'
import type { Citation, UsageLimit } from '@/lib/types'
import { withReturnPath } from '@/lib/validation/auth'

/**
 * What each IFRA amendment changed, and for a signed-in reader, which of
 * their saved materials it touches.
 *
 * Read per request like every editorial page, so a material the review gate
 * hides leaves this list at once. What counts as a change, and above all
 * what counts as "unchanged" rather than "not checked yet", is decided in
 * `lib/ifra/changes.ts`.
 */

// Without this Next prerenders the page and queries the database at build
// time, which CI has none of — the same reason as /materials.
export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'IFRA amendments',
  description:
    'What each IFRA amendment changed, material by material: new Standards, revised limits side by side, and what stayed the same.',
}

type RawSearchParams = Record<string, string | string[] | undefined>

const LINK_CLASSNAME =
  'text-brand underline underline-offset-4 hover:no-underline'

interface Entry {
  material: IfraMaterial
  outcome: AmendmentOutcome
}
type EntryOf<K extends OutcomeKind> = Entry & {
  outcome: Extract<AmendmentOutcome, { kind: K }>
}

function ofKind<K extends OutcomeKind>(
  entries: Entry[],
  kind: K
): EntryOf<K>[] {
  return entries.filter((entry): entry is EntryOf<K> => {
    return entry.outcome.kind === kind
  })
}

/** Every row an outcome puts on the page, for numbering its citations. */
function sourceIdsOf(outcome: AmendmentOutcome): string[] {
  switch (outcome.kind) {
    case 'revised':
      return outcome.changes.flatMap(({ before, after }) =>
        [before, after].flatMap((limit) => (limit ? [limit.sourceId] : []))
      )
    case 'withdrawn':
      return [
        ...outcome.limits.map((limit) => limit.sourceId),
        outcome.absence.sourceId,
      ]
    case 'new':
    case 'issued':
    case 'unchanged':
      return outcome.limits.map((limit) => limit.sourceId)
    case 'no-standard':
      return [outcome.absence.sourceId]
    case 'unchecked':
    case 'unrecorded':
      return []
  }
}

/**
 * The categories an outcome prints a limit by, for the picker above the
 * lists. A changed Standard counts whole, though its table leaves out what
 * stayed the same: a reader in one of those categories has to be able to say
 * so.
 */
function categoriesShown(outcome: AmendmentOutcome): IfraCategory[] {
  if (outcome.kind === 'revised') {
    return isAffected(outcome) ? outcome.changes : []
  }
  return 'limits' in outcome ? outcome.limits : []
}

export default async function IfraPage({
  searchParams,
}: {
  searchParams: Promise<RawSearchParams>
}) {
  const raw = (await searchParams).amendment
  const requested = (Array.isArray(raw) ? raw[0] : raw)?.trim()
  const { amendments, materials, sources: byId } = await getIfraOverview()
  // An amendment nobody has recorded falls back to the newest, as an unknown
  // sort order does on /materials.
  const amendment =
    amendments.find(({ version }) => version === requested) ?? amendments[0]

  return (
    <div className="mx-auto w-full max-w-page px-gutter py-section md:px-gutter-lg">
      <h1 className="text-3xl">IFRA amendments</h1>
      {/* What to do with the page stays in view; what it is and is not is
          folded. */}
      <p className="mt-3 max-w-measure text-muted-foreground">
        What each amendment changed for the materials published here. Check the
        current Standard before you formulate.
      </p>
      <About label="What this page covers" className="mt-2">
        <p>
          IFRA revises its Standards in numbered amendments. This page compares
          what is recorded here under each one, material by material. It covers
          the materials published on this site, not every Standard IFRA issues,
          and it does not replace the Standards.
        </p>
      </About>

      {amendment === undefined ? (
        <EmptyState
          className="mt-10"
          icon={ShieldCheck}
          title="No amendment recorded yet"
          description="Changes are listed once a published material has an IFRA entry. Every entry is reviewed by hand first."
        />
      ) : (
        <AmendmentReport
          amendment={amendment}
          amendments={amendments}
          entries={materials.map((material) => ({
            material,
            outcome: outcomeOf(material, amendment),
          }))}
          sourcesById={byId}
        />
      )}
    </div>
  )
}

function AmendmentReport({
  amendment,
  amendments,
  entries,
  sourcesById,
}: {
  amendment: Amendment
  amendments: Amendment[]
  entries: Entry[]
  sourcesById: Map<string, Citation>
}) {
  const affected = entries.filter(({ outcome }) => isAffected(outcome))
  const issued = ofKind(entries, 'issued')
  const unchecked = ofKind(entries, 'unchecked')
  const unchanged = entries.filter(
    ({ outcome }) =>
      outcome.kind === 'unchanged' ||
      (outcome.kind === 'revised' && !isAffected(outcome))
  )
  const noStandard = ofKind(entries, 'no-standard')
  const unrecorded = ofKind(entries, 'unrecorded')

  // Numbered by first appearance, as on a material page.
  const sources = [
    ...new Set(
      [...affected, ...issued, ...unchanged, ...noStandard].flatMap(
        ({ outcome }) => sourceIdsOf(outcome)
      )
    ),
  ].flatMap((id) => sourcesById.get(id) ?? [])
  const categories = categoriesOf(
    entries.flatMap(({ outcome }) => categoriesShown(outcome))
  )
  const { version, notifiedAt } = amendment
  const rest =
    issued.length +
    unchecked.length +
    unchanged.length +
    noStandard.length +
    unrecorded.length

  return (
    <>
      <nav aria-label="Amendment" className="mt-8">
        <ul className="flex flex-wrap gap-2">
          {amendments.map((item) => (
            <li key={item.version}>
              <Link
                href={`/ifra?amendment=${encodeURIComponent(item.version)}`}
                aria-current={item.version === version ? 'page' : undefined}
                className="inline-flex h-9 items-center rounded-lg border border-border px-3 font-mono text-sm text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring aria-[current]:border-brand aria-[current]:bg-brand-subtle aria-[current]:text-foreground"
              >
                {item.version}
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      <h2 className="mt-8 text-2xl">{version} Amendment</h2>
      {notifiedAt === null ? null : (
        <p className="mt-1 text-sm text-muted-foreground">
          Notified <span className="font-mono">{notifiedAt}</span>
        </p>
      )}
      {/* Nothing changed: say so in words rather than lead with "Changed 0".
          Only a material verified against this amendment counts as
          unchanged, so the line names what has not been checked. */}
      {affected.length === 0 ? (
        <NoChangeLead
          version={version}
          unknown={unchecked.length + unrecorded.length}
          issued={issued.length}
        />
      ) : null}

      <Suspense fallback={<Skeleton className="mt-6 h-24 w-full" />}>
        <SavedMaterials version={version} entries={entries} />
      </Suspense>

      {categories.length === 0 ? null : (
        <div className="mt-8">
          <PageCategory label="Product category" options={categories} />
        </div>
      )}

      {affected.length === 0 ? null : (
        <Group title="Changed" count={affected.length}>
          <ul className="space-y-10">
            {affected.map((entry) => (
              <li key={entry.material.slug}>
                <AffectedMaterial
                  entry={entry}
                  version={version}
                  sources={sources}
                />
              </li>
            ))}
          </ul>
        </Group>
      )}

      {/* Only what changed stands open. The rest is one line each, with its
          count, so a reader sees that it is there and how much of it. */}
      {rest === 0 ? null : (
        <FoldList className="mt-12">
          {issued.length === 0 ? null : (
            <FoldedGroup
              title="Standard issued by this amendment"
              count={issued.length}
              intro="What applied before is not on record here, so there is nothing to compare."
            >
              <MaterialList
                entries={issued}
                detail={({ outcome }) => (
                  <StandardSummary limits={outcome.limits} sources={sources} />
                )}
              />
            </FoldedGroup>
          )}

          {unchecked.length === 0 ? null : (
            <FoldedGroup
              title="Not checked against this amendment yet"
              count={unchecked.length}
              intro="These may or may not have changed. Until someone has read the new Standards for them, treat the entry on their page as the older amendment’s."
            >
              <MaterialList
                entries={unchecked}
                detail={({ outcome }) => <>on record: {lastKnown(outcome)}</>}
              />
            </FoldedGroup>
          )}

          {unchanged.length === 0 ? null : (
            <FoldedGroup
              title="Standard still in force, unchanged"
              count={unchanged.length}
              intro="Each was verified after this amendment was notified."
            >
              <MaterialList
                entries={unchanged}
                detail={({ outcome }) =>
                  outcome.kind === 'unchanged' ? (
                    <StandardSummary
                      limits={outcome.limits}
                      issuedBy={outcome.standardVersion}
                      sources={sources}
                    />
                  ) : (
                    <>
                      re-issued with the same limits
                      <CiteAll
                        sources={sources}
                        sourceIds={sourceIdsOf(outcome)}
                      />
                    </>
                  )
                }
              />
            </FoldedGroup>
          )}

          {/* "No Standard" is never left alone: readers took the heading for
              "safe at any dose" (components/material/safety-panel.tsx). The
              line that says otherwise is in the summary, so it shows while
              the group is closed. */}
          {noStandard.length === 0 ? null : (
            <FoldedGroup
              title="No Standard"
              note="not a statement that a material is safe at any dose"
              count={noStandard.length}
              intro={
                <>
                  Checked against the complete index of Standards for this
                  amendment and not in it.
                  <CiteAll
                    sources={sources}
                    sourceIds={noStandard.map(
                      ({ outcome }) => outcome.absence.sourceId
                    )}
                  />
                </>
              }
            >
              <MaterialList entries={noStandard} />
            </FoldedGroup>
          )}

          {unrecorded.length === 0 ? null : (
            <FoldedGroup
              title="Nothing recorded"
              count={unrecorded.length}
              intro="No IFRA entry on record for this amendment or an earlier one."
            >
              <MaterialList entries={unrecorded} />
            </FoldedGroup>
          )}
        </FoldList>
      )}

      {sources.length === 0 ? null : (
        <div className="mt-14">
          <SourcesPanel sources={sources} />
        </div>
      )}
    </>
  )
}

/**
 * The lead when this amendment changed nothing recorded here. It claims no
 * more than the record holds: a material not checked against the amendment,
 * or whose earlier position is not on record, may still have changed.
 */
function NoChangeLead({
  version,
  unknown,
  issued,
}: {
  version: string
  /** Not checked against this amendment, or nothing recorded at all. */
  unknown: number
  /** Issued by this amendment with no earlier position to compare. */
  issued: number
}) {
  const open = [
    unknown > 0
      ? `${unknown} ${unknown === 1 ? 'is' : 'are'} not checked against it yet`
      : null,
    issued > 0
      ? `${issued} ${issued === 1 ? 'has' : 'have'} no earlier position on record to compare`
      : null,
  ].filter((part) => part !== null)

  return (
    <div className="mt-6 max-w-measure space-y-2">
      <p className="text-lg">
        {open.length === 0
          ? `No published material’s limit changed in the ${version} Amendment.`
          : `No change is recorded for a published material in the ${version} Amendment.`}
      </p>
      <p className="text-sm text-muted-foreground">
        {open.length === 0
          ? 'Each was checked against it; the lists below say how.'
          : `Of the materials published here, ${open.join(', and ')}: those are listed below.`}{' '}
        A change is listed when both the earlier position and this
        amendment&rsquo;s are on record.
      </p>
    </div>
  )
}

/** The one group that stands open: what this amendment changed. */
function Group({
  title,
  count,
  children,
}: {
  title: string
  count: number
  children: ReactNode
}) {
  return (
    <section className="mt-12">
      <h3 className="border-b border-border pb-2 text-xl">
        {title}{' '}
        <span className="font-mono text-sm font-normal text-muted-foreground">
          {count}
        </span>
      </h3>
      <div className="mt-4">{children}</div>
    </section>
  )
}

/** Every other group: its heading and count, with the list folded under. */
function FoldedGroup({
  title,
  note,
  count,
  intro,
  children,
}: {
  title: string
  note?: string
  count: number
  intro: ReactNode
  children: ReactNode
}) {
  return (
    <Fold title={title} note={note} count={count} headingLevel={3}>
      <p className="max-w-measure text-sm text-muted-foreground">{intro}</p>
      <div className="mt-4">{children}</div>
    </Fold>
  )
}

function MaterialLink({ material }: { material: IfraMaterial }) {
  return (
    <Link
      href={`/materials/${material.slug}#safety`}
      className={LINK_CLASSNAME}
    >
      {material.canonicalName}
    </Link>
  )
}

/** One line per material. Columns only when a line is a bare name. */
function MaterialList<E extends Entry>({
  entries,
  detail,
}: {
  entries: E[]
  detail?: (entry: E) => ReactNode
}) {
  if (detail === undefined) {
    return (
      <ul className="gap-x-8 sm:columns-2 lg:columns-3">
        {entries.map(({ material }) => (
          <li key={material.slug} className="break-inside-avoid py-1.5">
            <MaterialLink material={material} />
          </li>
        ))}
      </ul>
    )
  }
  return (
    <ul className="divide-y divide-border/60">
      {entries.map((entry) => (
        <li
          key={entry.material.slug}
          className="grid gap-x-6 gap-y-1 py-2.5 sm:grid-cols-[16rem_minmax(0,1fr)]"
        >
          <MaterialLink material={entry.material} />
          <span className="text-sm text-muted-foreground">{detail(entry)}</span>
        </li>
      ))}
    </ul>
  )
}

/**
 * A Standard in one line: its limit for the reader's product category. Which
 * one that is, only their browser knows, so it gets the limit for each.
 */
function StandardSummary({
  limits,
  issuedBy,
  sources,
}: {
  limits: UsageLimit[]
  issuedBy?: string
  sources: Citation[]
}) {
  return (
    <StandardLimit
      rows={categoryLimits(limits, sources).map(
        ({ categoryId, phrase, citation, notes }) => ({
          categoryId,
          phrase,
          citation,
          hasNote: notes !== null,
        })
      )}
      issuedBy={issuedBy}
    />
  )
}

function AffectedMaterial({
  entry: { material, outcome },
  version,
  sources,
}: {
  entry: Entry
  version: string
  sources: Citation[]
}) {
  return (
    <>
      <h4 className="text-lg">
        <MaterialLink material={material} />
      </h4>
      <p className="mt-1 mb-3 text-sm text-muted-foreground">
        {outcomePhrase(outcome)}
      </p>
      {outcome.kind === 'revised' ? (
        <LimitChanges
          changes={outcome.changes}
          from={outcome.beforeVersion}
          to={version}
          sources={sources}
        />
      ) : outcome.kind === 'new' ? (
        <p className="text-sm">
          <StandardSummary limits={outcome.limits} sources={sources} />
        </p>
      ) : outcome.kind === 'withdrawn' ? (
        <p className="text-sm">
          Not in this amendment&rsquo;s index of Standards.
          <Cite
            sources={sources}
            sourceId={outcome.absence.sourceId}
          /> Before:{' '}
          <StandardSummary
            limits={outcome.limits}
            issuedBy={outcome.beforeVersion}
            sources={sources}
          />
        </p>
      ) : null}
    </>
  )
}

/**
 * The last position on record. A Standard is named by the amendment that
 * issued it, which is not when it was last checked, so this must not say so.
 */
function lastKnown(
  outcome: Extract<AmendmentOutcome, { kind: 'unchecked' }>
): string {
  return outcome.hadStandard
    ? `the ${outcome.lastVersion} Amendment’s Standard`
    : `no Standard under the ${outcome.lastVersion}`
}

/** What happened, in one line, for a heading or for a saved material. */
function outcomePhrase(outcome: AmendmentOutcome): string {
  switch (outcome.kind) {
    case 'revised': {
      const moved = outcome.changes.filter(
        (change) => change.direction !== 'same'
      )
      if (moved.length === 0) return 'Re-issued with the same limits'
      const stricter = moved.filter(
        (change) => change.direction === 'tighter'
      ).length
      const looser = moved.filter(
        (change) => change.direction === 'looser'
      ).length
      const parts = [
        stricter > 0 ? `stricter in ${stricter}` : null,
        looser > 0 ? `looser in ${looser}` : null,
        moved.length > stricter + looser
          ? `otherwise changed in ${moved.length - stricter - looser}`
          : null,
      ].filter((part) => part !== null)
      return `Revised from the ${outcome.beforeVersion}: ${parts.join(', ')} of ${outcome.changes.length} ${
        outcome.changes.length === 1 ? 'category' : 'categories'
      }`
    }
    case 'new':
      return `New Standard: there was none under the ${outcome.beforeVersion}`
    case 'withdrawn':
      return `Standard withdrawn: there was one under the ${outcome.beforeVersion}`
    case 'issued':
      return 'Standard issued by this amendment; the earlier position is not on record'
    case 'unchanged':
      return `Unchanged: the ${outcome.standardVersion} Standard is still in force`
    case 'no-standard':
      return 'No Standard'
    case 'unchecked':
      return `Not checked yet; on record: ${lastKnown(outcome)}`
    case 'unrecorded':
      return 'Nothing recorded'
  }
}

/** The order a reader with something to fix wants: changed, then unknown. */
function urgency(outcome: AmendmentOutcome): number {
  if (isAffected(outcome)) return 0
  if (outcome.kind === 'issued') return 1
  if (outcome.kind === 'unchecked' || outcome.kind === 'unrecorded') return 2
  return 3
}

/**
 * The reader's saved materials under this amendment. Their ids come through
 * the Supabase client, so Row-Level Security decides whose they are; the
 * outcomes are the public ones already on the page.
 */
async function SavedMaterials({
  version,
  entries,
}: {
  version: string
  entries: Entry[]
}) {
  let savedIds: string[] | null
  try {
    savedIds = (await getCurrentUserId()) ? await getSavedMaterialIds() : null
  } catch (error) {
    // The public half of the page stands without this. Say it failed: an
    // empty list would read as "nothing of yours is affected".
    console.error('[ifra] saved materials unavailable:', error)
    return (
      <SavedBox>
        <p className="text-sm text-muted-foreground">
          Your saved materials couldn&rsquo;t be loaded, so they are not checked
          here. Reload the page to try again.
        </p>
      </SavedBox>
    )
  }

  if (savedIds === null) {
    return (
      <SavedBox>
        <p className="text-sm text-muted-foreground">
          <Link
            href={withReturnPath(
              '/login',
              `/ifra?amendment=${encodeURIComponent(version)}`
            )}
            className={LINK_CLASSNAME}
          >
            Sign in
          </Link>{' '}
          to see which of the materials you have saved this amendment affects.
        </p>
      </SavedBox>
    )
  }

  const ids = new Set(savedIds)
  const saved = entries
    .filter(({ material }) => ids.has(material.id))
    .sort((a, b) => urgency(a.outcome) - urgency(b.outcome))
  if (saved.length === 0) {
    return (
      <SavedBox>
        <p className="text-sm text-muted-foreground">
          You have no saved materials to check. Save one from its{' '}
          <Link href="/materials" className={LINK_CLASSNAME}>
            page
          </Link>{' '}
          and it is listed here.
        </p>
      </SavedBox>
    )
  }

  const affected = saved.filter(({ outcome }) => isAffected(outcome)).length
  const unknown = saved.filter(
    ({ outcome }) =>
      outcome.kind === 'unchecked' || outcome.kind === 'unrecorded'
  ).length
  return (
    <SavedBox>
      <p className="text-sm">
        {affected === 0 ? 'No recorded change' : `${affected} changed`} among
        your {saved.length} saved{' '}
        {saved.length === 1 ? 'material' : 'materials'}
        {unknown > 0 ? `; ${unknown} not checked yet` : null}.
      </p>
      <ul className="mt-3 divide-y divide-border/60">
        {saved.map(({ material, outcome }) => (
          <li
            key={material.slug}
            className="grid gap-x-6 gap-y-1 py-2 sm:grid-cols-[16rem_minmax(0,1fr)]"
          >
            <MaterialLink material={material} />
            <span
              className={
                isAffected(outcome)
                  ? 'text-sm font-medium'
                  : 'text-sm text-muted-foreground'
              }
            >
              {outcomePhrase(outcome)}
            </span>
          </li>
        ))}
      </ul>
    </SavedBox>
  )
}

function SavedBox({ children }: { children: ReactNode }) {
  return (
    <section
      aria-labelledby="ifra-saved-heading"
      className="mt-6 rounded-xl border border-border bg-card p-4 text-card-foreground md:p-5"
    >
      <h3 id="ifra-saved-heading" className="mb-2 text-base">
        Your saved materials
      </h3>
      {children}
    </section>
  )
}
