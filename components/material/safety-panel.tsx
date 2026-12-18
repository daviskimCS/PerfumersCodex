import Link from 'next/link'
import { ShieldAlert, ShieldCheck, TriangleAlert } from 'lucide-react'

import { EmptyState } from '@/components/empty-state'
import { CategoryRow } from '@/components/ifra/category-row'
import { LimitChanges } from '@/components/ifra/limit-changes'
import { CATEGORY_ROW_MARK_CLASS } from '@/components/ifra/row-styles'
import { Badge } from '@/components/ui/badge'
import { limitHistory } from '@/lib/ifra/changes'
import { ifraStanding } from '@/lib/ifra/product'
import type { Citation, Hazard, IfraAbsence, UsageLimit } from '@/lib/types'
import { cn } from '@/lib/utils'

import { categoryLimits } from './category-limits'
import { Cite } from './cite'
import {
  compareVersions,
  datePart,
  limitPhrase,
  sharedProvenance,
} from './format'
import { LimitCalculator } from './limit-calculator'
import { PanelSection } from './section'

/**
 * Safety tab: IFRA usage limits and GHS hazards.
 *
 * Three rules shape this panel, and all are honesty rules rather than layout
 * ones:
 *
 * 1. `restrictionType` decides what the limit column says. A prohibition with
 *    a NULL `maxPct` is "Prohibited" — never a dash, never "no limit". The
 *    numeric column is not the whole fact, and rendering it as if it were
 *    would invert the meaning of the most consequential row on the page.
 * 2. The IFRA amendment a limit was verified against is displayed prominently
 *    (docs/data-strategy.md): the 52nd Amendment lands around launch, rows are
 *    inserted rather than overwritten, so a reader has to be able to see which
 *    standard they are reading without hunting for it. Only the newest
 *    Standard is tabulated; each older one is shown as what changed, so a
 *    superseded limit never sits in the table as if it applied.
 * 3. "No Standard" and "not researched" are different facts and get different
 *    blocks. A verified absence (`ifraAbsences`, checked against an
 *    amendment's complete index) is *content* with a citation — the answer a
 *    perfumer came for is "unrestricted". Only the case with no limits AND no
 *    absence is an empty state, and it means exactly "nobody has looked yet".
 *
 * The table follows the reader. The row for their own product category is
 * tinted (`CategoryRow`), and above the table `LimitCalculator` states that
 * row's limit and what it leaves room for in a concentrate. Fine fragrance
 * until they choose (`lib/ifra/product-store.ts`).
 */

/** a, b, … z, then aa, bb: a note's mark in the phone table. */
function noteMark(index: number): string {
  return String.fromCharCode(97 + (index % 26)).repeat(
    Math.floor(index / 26) + 1
  )
}

/**
 * Every amendment this material has been checked against — whether the check
 * found a Standard (a limit row) or verified there is none (an absence row).
 */
function AmendmentBadges({
  limits,
  absences,
}: {
  limits: UsageLimit[]
  absences: IfraAbsence[]
}) {
  const versions = [
    ...new Set([
      ...limits.map((limit) => limit.ifraAmendmentVersion),
      ...absences.map((absence) => absence.ifraAmendmentVersion),
    ]),
  ].sort(compareVersions)
  if (versions.length === 0) return null
  return (
    <div className="flex flex-wrap items-center gap-2">
      {versions.map((version) => (
        <Badge key={version} variant="secondary" className="font-mono">
          IFRA {version} Amendment
        </Badge>
      ))}
    </div>
  )
}

/**
 * The verified-absence state, when there are no limits to tabulate. Not an
 * `EmptyState`: it states a fact and cites its evidence, one block per
 * amendment checked.
 */
function IfraAbsenceStatement({
  absences,
  sources,
}: {
  absences: IfraAbsence[]
  sources: Citation[]
}) {
  return (
    <div className="max-w-measure">
      <h3 className="text-xl">No IFRA Standard</h3>
      <div className="mt-2 space-y-4">
        {absences.map((absence) => (
          <div key={absence.ifraAmendmentVersion}>
            <p className="text-foreground">
              Checked against the complete index of IFRA Standards for the{' '}
              {absence.ifraAmendmentVersion} Amendment on{' '}
              <span className="font-mono text-sm">
                {datePart(absence.verifiedAt)}
              </span>
              : this material is not the subject of any restriction, prohibition
              or specification.
              <Cite sources={sources} sourceId={absence.sourceId} />
            </p>
            {absence.notes ? (
              <p className="mt-1 text-sm text-muted-foreground">
                {absence.notes}
              </p>
            ) : null}
          </div>
        ))}
      </div>
      {/* The heading alone was read as "safe at any dose". Visible, not behind
          an info button: PanelSection's rule for a caveat nobody may miss. */}
      <p className="mt-4 text-sm text-muted-foreground">
        This says only that IFRA&apos;s index for that amendment does not list
        the material. It does not mean the material is safe at any dose, and a
        later amendment can add it.
      </p>
    </div>
  )
}

/**
 * The verified-absence footnote under a limits table: the material has a
 * Standard under one amendment and none under another, and the reader needs
 * both halves to know which applies to them.
 */
function IfraAbsenceList({
  absences,
  sources,
}: {
  absences: IfraAbsence[]
  sources: Citation[]
}) {
  return (
    <ul className="mt-4 space-y-1 text-sm">
      {absences.map((absence) => (
        <li key={absence.ifraAmendmentVersion}>
          No Standard under the IFRA {absence.ifraAmendmentVersion} Amendment
          {' — '}
          <span className="text-muted-foreground">
            verified{' '}
            <span className="font-mono">{datePart(absence.verifiedAt)}</span>
          </span>
          <Cite sources={sources} sourceId={absence.sourceId} />
        </li>
      ))}
    </ul>
  )
}

export function SafetyPanel({
  usageLimits,
  ifraAbsences,
  hazards,
  sources,
}: {
  usageLimits: UsageLimit[]
  ifraAbsences: IfraAbsence[]
  hazards: Hazard[]
  sources: Citation[]
}) {
  const { current, revisions } = limitHistory(usageLimits)
  const shared = sharedProvenance(current)
  const standing = ifraStanding(usageLimits, ifraAbsences)
  // Each distinct note once, in row order: a phone lists them under the
  // table, where a note has the whole width, and marks its rows.
  const notes = [
    ...new Set(current.flatMap((limit) => (limit.notes ? [limit.notes] : []))),
  ]
  return (
    <div>
      <PanelSection
        title="IFRA usage limits"
        icon={ShieldCheck}
        info={
          usageLimits.length === 0 && ifraAbsences.length === 0 ? (
            <p>
              Category limits are hand-entered from the published standard and
              stamped with the amendment they were verified against.
            </p>
          ) : usageLimits.length > 0 ? (
            // Without this, a Standard issued under an older amendment (Iso E
            // Super's 49th) reads as stale beside materials checked against
            // the latest index.
            <p>
              Each limit is the maximum concentration in the finished product,
              by IFRA product category. The amendment is the one that issued the
              Standard: a Standard stays in force through later amendments until
              IFRA revises it, and the verified date is when it was last
              checked.{' '}
              <Link
                href="/ifra"
                className="text-brand underline underline-offset-4 hover:no-underline"
              >
                What each amendment changed
              </Link>
            </p>
          ) : undefined
        }
        aside={<AmendmentBadges limits={usageLimits} absences={ifraAbsences} />}
      >
        {usageLimits.length === 0 && ifraAbsences.length === 0 ? (
          // Neither a limit nor a verified absence: nobody has looked yet.
          // How limits are entered sits behind the heading's info button;
          // what the empty state means stays in view.
          <EmptyState
            compact
            icon={ShieldAlert}
            headingLevel={3}
            title="No IFRA limits recorded yet"
            description="None have been entered for this material."
          />
        ) : usageLimits.length === 0 ? (
          // Looked, and found no Standard: a cited fact, not an empty state.
          <IfraAbsenceStatement absences={ifraAbsences} sources={sources} />
        ) : (
          // Mixed provenance: below md the Amendment and Verified columns
          // fold into a line under the limit, because four columns at phone
          // width left the category name a word per line and pushed the
          // limit off the screen. Shared provenance: one line above the
          // table instead, and two columns.
          <div>
            {standing.kind === 'standard' ? (
              // Not for a Standard that a later check found withdrawn: its
              // table stays as history, and there is no limit to divide.
              <LimitCalculator
                limits={categoryLimits(standing.limits, sources)}
              />
            ) : null}
            {shared !== null ? (
              <p className="mb-2 font-mono text-xs text-muted-foreground">
                {/* The amendment itself is the badge beside the heading. */}
                {current.length === 1
                  ? 'Verified'
                  : `All ${current.length} verified`}{' '}
                {shared.verified} · maximum concentration in the finished
                product
              </p>
            ) : null}
            <table className="w-full border-collapse text-left">
              <caption className="sr-only">
                IFRA category limits, with the amendment each was verified
                against
              </caption>
              <thead>
                <tr className="border-b border-border text-xs text-muted-foreground">
                  <th scope="col" className="py-2 pr-4 font-medium">
                    Category
                  </th>
                  <th scope="col" className="py-2 pr-4 font-medium">
                    Limit
                  </th>
                  {shared === null ? (
                    <>
                      <th
                        scope="col"
                        className="hidden py-2 pr-4 font-medium md:table-cell"
                      >
                        Amendment
                      </th>
                      <th
                        scope="col"
                        className="hidden py-2 font-medium md:table-cell"
                      >
                        Verified
                      </th>
                    </>
                  ) : null}
                </tr>
              </thead>
              <tbody>
                {current.map((limit) => (
                  <CategoryRow
                    key={`${limit.categoryId}:${limit.ifraAmendmentVersion}`}
                    categoryId={limit.categoryId}
                  >
                    {/* Wraps: IFRA's category names run past a hundred
                        characters, and unwrapped they pushed the limit itself
                        off the right edge. On a phone the name is set small
                        and close: at body size in half the width it ran to
                        five lines a row, and the table to six screens. */}
                    <th
                      scope="row"
                      className={cn(
                        'w-[58%] py-2 pr-3 pl-2 font-normal md:w-[45%] md:py-3 md:pr-6',
                        CATEGORY_ROW_MARK_CLASS
                      )}
                    >
                      <span className="grid grid-cols-[2.25rem_minmax(0,1fr)] md:grid-cols-[2.75rem_minmax(0,1fr)]">
                        <span className="font-mono text-sm text-muted-foreground">
                          {limit.categoryId}
                        </span>
                        <span className="max-md:pt-0.5 max-md:text-xs">
                          {limit.categoryName}
                        </span>
                      </span>
                    </th>
                    {/* The size is on the cell, not the phrase: a line is as
                        tall as its block's type says, whatever is in it. */}
                    <td className="py-2 pr-2 max-md:text-sm md:py-3 md:pr-4">
                      <span
                        className={cn(
                          'font-medium',
                          limit.restrictionType === 'prohibition' &&
                            'text-destructive'
                        )}
                      >
                        {limitPhrase(limit)}
                      </span>
                      <Cite
                        sources={sources}
                        sourceId={limit.sourceId}
                        of={`category ${limit.categoryId}`}
                      />
                      {limit.notes ? (
                        <>
                          <sup className="ms-1 text-2xs text-muted-foreground md:hidden">
                            <span className="sr-only">note </span>
                            {noteMark(notes.indexOf(limit.notes))}
                          </sup>
                          <span className="mt-1 block text-sm text-muted-foreground max-md:hidden">
                            {limit.notes}
                          </span>
                        </>
                      ) : null}
                      {shared === null ? (
                        <span className="mt-1 block font-mono text-xs text-muted-foreground md:hidden">
                          {limit.ifraAmendmentVersion} Amendment · verified{' '}
                          {datePart(limit.verifiedAt)}
                        </span>
                      ) : null}
                    </td>
                    {shared === null ? (
                      <>
                        <td className="hidden py-3 pr-4 font-mono text-sm whitespace-nowrap md:table-cell">
                          {limit.ifraAmendmentVersion}
                        </td>
                        <td className="hidden py-3 font-mono text-sm whitespace-nowrap text-muted-foreground md:table-cell">
                          {datePart(limit.verifiedAt)}
                        </td>
                      </>
                    ) : null}
                  </CategoryRow>
                ))}
              </tbody>
            </table>
            {notes.length > 0 ? (
              // The same notes the wide table prints in each row.
              <ul className="mt-3 space-y-1.5 text-xs text-muted-foreground md:hidden">
                {notes.map((note, index) => (
                  <li
                    key={note}
                    className="grid grid-cols-[1.25rem_minmax(0,1fr)]"
                  >
                    <span>
                      <span className="sr-only">Note </span>
                      {noteMark(index)}
                    </span>
                    <span>{note}</span>
                  </li>
                ))}
              </ul>
            ) : null}
            {ifraAbsences.length > 0 ? (
              // A Standard under one amendment, none under another.
              <IfraAbsenceList absences={ifraAbsences} sources={sources} />
            ) : null}
            {revisions.map(({ from, to, changes }) => (
              <div key={from} className="mt-8">
                <h3 className="mb-2 text-base">
                  What the {to} Amendment changed
                </h3>
                <LimitChanges
                  changes={changes}
                  from={from}
                  to={to}
                  sources={sources}
                />
              </div>
            ))}
          </div>
        )}
      </PanelSection>

      <PanelSection
        title="GHS hazards"
        icon={TriangleAlert}
        info={
          hazards.length > 0 ? (
            <p>
              GHS codes classify the undiluted material, not a perfume or a
              dilution made with it. Companies sometimes classify one material
              differently; this list is not every code any of them has used.
              Each code links to the source that states it.
            </p>
          ) : (
            <p>
              Hazard codes are recorded only when a cited safety data sheet or
              majority classification states them.
            </p>
          )
        }
      >
        {hazards.length === 0 ? (
          <EmptyState
            compact
            icon={TriangleAlert}
            headingLevel={3}
            title="No GHS hazard codes recorded"
            description="Check a current supplier SDS before use."
          />
        ) : (
          <ul className="divide-y divide-border/60">
            {hazards.map((hazard) => (
              <li key={hazard.code} className="py-3">
                <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                  <span className="font-mono text-sm font-medium">
                    {hazard.code}
                  </span>
                  <span className="min-w-0">
                    {hazard.description}
                    <Cite
                      sources={sources}
                      sourceId={hazard.sourceId}
                      of={hazard.code}
                    />
                  </span>
                </div>
                <p className="mt-1 text-sm text-muted-foreground">
                  {hazard.category}
                </p>
              </li>
            ))}
          </ul>
        )}
      </PanelSection>

      <ReferenceOnly className="mt-10" />
    </div>
  )
}

/** How every safety section ends, and /compare's bench rows with them. */
export function ReferenceOnly({ className }: { className?: string }) {
  return (
    <p className={cn('max-w-measure text-sm text-muted-foreground', className)}>
      This page is a reference, not a regulatory authority. Check the current
      IFRA standard and the supplier&apos;s safety data sheet before you
      formulate.
    </p>
  )
}
