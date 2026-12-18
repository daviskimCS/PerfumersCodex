import { Fragment, type ReactNode } from 'react'

import type { MaterialColumn } from '@/lib/compare/columns'
import { dosageRange } from '@/lib/dosage-range'
import { ifraStanding } from '@/lib/ifra/product'
import type { MaterialDetail } from '@/lib/types'

import { BenchLimit } from './bench-limit'
import { categoryLimits } from './category-limits'
import { Cite, CiteAll } from './cite'
import { listInSentence, moleculeInSentence } from './format'
import { SectionLink } from './section-link'

/**
 * The three things a perfumer at the bench opens a material for, in the hero
 * under its name: the IFRA limit for their product, the use level a source
 * gives, and the GHS codes. On a phone they used to sit four and ten screens
 * down the page.
 *
 * It restates the safety and usage sections and adds nothing to them: every
 * figure carries the citation it has below, and comes from `MaterialDetail`,
 * so the review fingerprint covers it. The honesty rules of those sections
 * hold here too, in less room:
 *
 * - "No Standard" is never left alone. Readers took that heading for "safe
 *   at any dose" (components/material/safety-panel.tsx), so the line under
 *   it says what was checked and what that does not mean. For a natural the
 *   line is stronger: a Standard on a molecule covers what a natural brings
 *   of it, so those limits still apply, and the line names the molecules when
 *   IFRA's annex lists them.
 * - "Not recorded yet" is not "none": nobody has looked.
 * - The use level never says what it is a share of (`lib/dosage-range.ts`),
 *   and a figure with a note says so: the note is usually where a producer's
 *   level is told apart from an IFRA limit.
 *
 * The terms link to their sections, which are safe targets for an in-page
 * link (REVEAL in app/globals.css); the GHS list inside the safety section
 * is not, so its term is plain text.
 *
 * Laid out by its own width, not the screen's (`@container`): the hero's
 * column is as narrow on a tablet as on a phone, and wide only on a desktop.
 *
 * The three values are exported for /compare (components/compare/), which
 * stands several materials' side by side: the wording and its caveats are
 * written once, here. Each renders `<dd>`s for the caller's `<dl>`, and with a
 * `column` its citations carry that column's letter.
 */

/** A row: the term, then its `<dd>`s. */
const ROW =
  'grid grid-cols-[6.5rem_minmax(0,1fr)] items-baseline gap-x-3 gap-y-1.5'

/** The limit, the level, the codes. */
const VALUE = 'min-w-0'

/**
 * What needs room under a value, the category picker or a sentence: the
 * strip's whole width where the strip is narrow, the value's column where
 * it is not.
 */
const DETAIL = 'col-span-2 min-w-0 @md:col-span-1 @md:col-start-2'

const LINK = 'underline underline-offset-4'

export function BenchFacts({ material }: { material: MaterialDetail }) {
  return (
    <dl className="@container mt-5 space-y-2.5 border-t border-foreground/25 pt-4 text-sm">
      <Row term={<TermLink href="#safety">IFRA limit</TermLink>}>
        <IfraLimitValue material={material} detailClassName={DETAIL} />
      </Row>
      <Row term={<TermLink href="#usage">Typical use</TermLink>}>
        <TypicalUseValue material={material} />
      </Row>
      <Row term="GHS">
        <GhsValue material={material} />
      </Row>
    </dl>
  )
}

interface ValueProps {
  material: MaterialDetail
  /** The material's column on /compare. */
  column?: MaterialColumn
}

export function IfraLimitValue({
  material,
  column,
  detailClassName,
}: ValueProps & {
  /** Lays out the second `<dd>`, the one that needs room. */
  detailClassName: string
}) {
  const { usageLimits, ifraAbsences, sources } = material
  const standing = ifraStanding(usageLimits, ifraAbsences)

  if (standing.kind === 'standard') {
    return (
      <BenchLimit
        limits={categoryLimits(standing.limits, sources)}
        detailClassName={detailClassName}
        column={column}
      />
    )
  }
  if (standing.kind === 'unrecorded') {
    return <dd className={VALUE}>Not recorded yet</dd>
  }
  return (
    <>
      <dd className={VALUE}>
        <span className="text-base font-semibold">No Standard</span>
        <Cite
          sources={sources}
          sourceId={standing.absence.sourceId}
          of="the IFRA index"
          column={column}
        />
      </dd>
      <dd className={`${detailClassName} text-xs`}>
        Not in IFRA&apos;s index for the {standing.absence.ifraAmendmentVersion}{' '}
        Amendment
        {material.materialType === 'natural' ? (
          <>
            , but{' '}
            <strong className="font-semibold">
              IFRA&apos;s limits on {restrictedIn(material)} still apply.
            </strong>
          </>
        ) : (
          <>. That does not mean it is safe at any dose.</>
        )}
      </dd>
    </>
  )
}

/** "its coumarin and dihydrocoumarin", or the general case when none is listed. */
function restrictedIn({ constituents }: MaterialDetail): string {
  if (constituents.length === 0) return 'restricted molecules it contains'
  const names = constituents.map(({ name }) => moleculeInSentence(name))
  return `its ${listInSentence(names)}`
}

export function TypicalUseValue({
  material: { usageGuidance, sources },
  column,
}: ValueProps) {
  if (usageGuidance === null) {
    return <dd className={VALUE}>Not recorded yet</dd>
  }

  const range = dosageRange(usageGuidance)
  if (range === null) {
    // A row with notes and no range: figures that do not fit the two
    // bounds, kept in the source's words.
    return (
      <dd className={VALUE}>
        <SectionLink section="usage" column={column} className={LINK}>
          Read the note
        </SectionLink>
      </dd>
    )
  }

  return (
    <dd className={`${VALUE} flex flex-wrap items-baseline gap-x-2`}>
      <span>
        <span className="text-base font-semibold">{range}</span>
        <Cite
          sources={sources}
          sourceId={usageGuidance.sourceId}
          of="the typical use"
          column={column}
        />
      </span>
      {usageGuidance.sourceId === null ? (
        // No citation to show: the usage section says the same.
        <span className="text-xs">the maker&apos;s own experience</span>
      ) : null}
      {usageGuidance.thresholdNote ? (
        <SectionLink
          section="usage"
          column={column}
          className={`${LINK} text-xs`}
        >
          Read its note
        </SectionLink>
      ) : null}
    </dd>
  )
}

export function GhsValue({
  material: { hazards, sources },
  column,
}: ValueProps) {
  if (hazards.length === 0) {
    return (
      <dd className={VALUE}>None recorded. Check a current supplier SDS.</dd>
    )
  }

  return (
    <dd className={VALUE}>
      <span className="text-base font-semibold">
        {hazards.map((hazard, index) => (
          <Fragment key={hazard.code}>
            {index > 0 ? ' ' : null}
            {/* The statement shows on hover where there is a pointer;
                the safety section prints it for everyone. */}
            <abbr
              title={hazard.description}
              className="no-underline pointer-fine:underline pointer-fine:decoration-dotted pointer-fine:underline-offset-4"
            >
              {hazard.code}
            </abbr>
          </Fragment>
        ))}
      </span>
      <CiteAll
        sources={sources}
        sourceIds={hazards.map((hazard) => hazard.sourceId)}
        of="the GHS codes"
        column={column}
      />
    </dd>
  )
}

function Row({ term, children }: { term: ReactNode; children: ReactNode }) {
  return (
    <div className={ROW}>
      <dt>{term}</dt>
      {children}
    </div>
  )
}

function TermLink({ href, children }: { href: string; children: string }) {
  return (
    <a
      href={href}
      className="underline decoration-foreground/40 underline-offset-4 hover:decoration-foreground"
    >
      {children}
    </a>
  )
}
