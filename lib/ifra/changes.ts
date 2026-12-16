import type { IfraAbsence, UsageLimit } from '@/lib/types'

/**
 * What one IFRA amendment did to each material, worked out from the dated
 * rows already stored. Pure and database-free, like `lib/search/rank.ts`.
 *
 * Two facts about the data decide the rules:
 *
 * - A limit row is stamped with the amendment that ISSUED its Standard (data
 *   repo D10). A Standard stays in force until IFRA revises it, so a 49th
 *   row can be exactly right under the 51st and nothing new is stored.
 * - Rows are never overwritten. When an amendment changes a Standard, its
 *   rows sit beside the old ones, and the pair is the change.
 *
 * So silence is ambiguous: no new row may mean "unchanged" or "nobody has
 * looked since". The two are told apart by date. A limit counts as carried
 * into an amendment only when it was verified on or after the day IFRA
 * notified that amendment; otherwise the answer is "not checked yet". A
 * reader must never be told a limit stands because a row is missing.
 */

export interface Amendment {
  /** As stored and shown: "51st". */
  version: string
  number: number
  /**
   * The day IFRA notified it (YYYY-MM-DD), from the cited index of its
   * Standards; null when no row cites that index.
   */
  notifiedAt: string | null
}

/** One material's dated IFRA rows. */
export interface IfraRecord {
  usageLimits: UsageLimit[]
  ifraAbsences: IfraAbsence[]
}

/**
 * "51st" → 51. Null for a label with no number, such as a test fixture's:
 * it has no place in the order, so it takes part in no comparison.
 */
export function amendmentNumber(version: string): number | null {
  const digits = /^\d+/.exec(version.trim())?.[0]
  return digits === undefined ? null : Number(digits)
}

/** What the rows of one amendment say about one material. */
type Evidence =
  | { kind: 'limits'; number: number; version: string; limits: UsageLimit[] }
  | { kind: 'absence'; number: number; version: string; absence: IfraAbsence }

/** Every amendment that left a row on this material, oldest first. */
function evidenceOf(record: IfraRecord): Evidence[] {
  const byNumber = new Map<number, Evidence>()
  for (const absence of record.ifraAbsences) {
    const number = amendmentNumber(absence.ifraAmendmentVersion)
    if (number === null) continue
    byNumber.set(number, {
      kind: 'absence',
      number,
      version: absence.ifraAmendmentVersion,
      absence,
    })
  }
  // Limits after absences: validation refuses both for one amendment, and if
  // that ever failed a Standard is the safer of the two to show.
  for (const limit of record.usageLimits) {
    const number = amendmentNumber(limit.ifraAmendmentVersion)
    if (number === null) continue
    const entry = byNumber.get(number)
    if (entry?.kind === 'limits') entry.limits.push(limit)
    else {
      byNumber.set(number, {
        kind: 'limits',
        number,
        version: limit.ifraAmendmentVersion,
        limits: [limit],
      })
    }
  }
  return [...byNumber.values()].sort((a, b) => a.number - b.number)
}

/**
 * Which way a category's limit moved. `changed` is a difference with no
 * direction: a condition on the material against a percentage, or a limit
 * whose figure is not recorded.
 */
export type LimitDirection =
  'same' | 'tighter' | 'looser' | 'changed' | 'added' | 'removed'

export interface LimitChange {
  categoryId: string
  categoryName: string
  before: UsageLimit | null
  after: UsageLimit | null
  direction: LimitDirection
}

/** How much a limit lets through, or null when it gives no comparable figure. */
function allowance(limit: UsageLimit): number | null {
  switch (limit.restrictionType) {
    case 'prohibition':
      return -1 // below 0 %, which is itself a possible printed limit
    case 'no_restriction':
      return Number.POSITIVE_INFINITY
    case 'restriction':
    case 'specification':
      return limit.maxPct
  }
}

function directionOf(before: UsageLimit, after: UsageLimit): LimitDirection {
  const from = allowance(before)
  const to = allowance(after)
  if (from !== null && to !== null && from !== to) {
    return to < from ? 'tighter' : 'looser'
  }
  return from === to && before.restrictionType === after.restrictionType
    ? 'same'
    : 'changed'
}

/**
 * Two sets of limits category by category, in the order they are given (the
 * new Standard's, then any category only the old one had).
 */
export function compareLimits(
  before: readonly UsageLimit[],
  after: readonly UsageLimit[]
): LimitChange[] {
  const old = new Map(before.map((limit) => [limit.categoryId, limit]))
  const kept = new Set(after.map((limit) => limit.categoryId))
  return [
    ...after.map((limit): LimitChange => {
      const previous = old.get(limit.categoryId) ?? null
      return {
        categoryId: limit.categoryId,
        categoryName: limit.categoryName,
        before: previous,
        after: limit,
        direction: previous === null ? 'added' : directionOf(previous, limit),
      }
    }),
    ...before
      .filter((limit) => !kept.has(limit.categoryId))
      .map((limit): LimitChange => ({
        categoryId: limit.categoryId,
        categoryName: limit.categoryName,
        before: limit,
        after: null,
        direction: 'removed',
      })),
  ]
}

/** What one amendment means for one material. */
export type AmendmentOutcome =
  /** Had a Standard; this amendment changed it. */
  | {
      kind: 'revised'
      beforeVersion: string
      changes: LimitChange[]
    }
  /** Verified to have no Standard before; has one now. */
  | { kind: 'new'; beforeVersion: string; limits: UsageLimit[] }
  /** Had a Standard; verified to have none now. */
  | {
      kind: 'withdrawn'
      beforeVersion: string
      limits: UsageLimit[]
      absence: IfraAbsence
    }
  /** Issued by this amendment, with nothing recorded before to compare. */
  | { kind: 'issued'; limits: UsageLimit[] }
  /** An earlier Standard, verified since this amendment, still in force. */
  | { kind: 'unchanged'; standardVersion: string; limits: UsageLimit[] }
  /** Verified against this amendment's index: no Standard. */
  | { kind: 'no-standard'; absence: IfraAbsence }
  /** Known under an earlier amendment; nobody has checked since. */
  | { kind: 'unchecked'; lastVersion: string; hadStandard: boolean }
  /** Nothing recorded at or before this amendment. */
  | { kind: 'unrecorded' }

export type OutcomeKind = AmendmentOutcome['kind']

/** The outcomes that ask a perfumer to look at a formula again. */
export function isAffected(outcome: AmendmentOutcome): boolean {
  return (
    outcome.kind === 'new' ||
    outcome.kind === 'withdrawn' ||
    (outcome.kind === 'revised' &&
      outcome.changes.some((change) => change.direction !== 'same'))
  )
}

export function outcomeOf(
  record: IfraRecord,
  amendment: Amendment
): AmendmentOutcome {
  const known = evidenceOf(record).filter(
    (entry) => entry.number <= amendment.number
  )
  const latest = known.at(-1)
  if (latest === undefined) return { kind: 'unrecorded' }

  if (latest.number < amendment.number) {
    // An older "no Standard" says nothing about a newer index, whenever it
    // was checked: the check was against the older one.
    const { notifiedAt } = amendment
    const carried =
      latest.kind === 'limits' &&
      notifiedAt !== null &&
      latest.limits.every(
        (limit) => limit.verifiedAt.slice(0, 10) >= notifiedAt
      )
    return carried
      ? {
          kind: 'unchanged',
          standardVersion: latest.version,
          limits: latest.limits,
        }
      : {
          kind: 'unchecked',
          lastVersion: latest.version,
          hadStandard: latest.kind === 'limits',
        }
  }

  const before = known.at(-2)
  if (latest.kind === 'absence') {
    return before?.kind === 'limits'
      ? {
          kind: 'withdrawn',
          beforeVersion: before.version,
          limits: before.limits,
          absence: latest.absence,
        }
      : { kind: 'no-standard', absence: latest.absence }
  }
  if (before === undefined) return { kind: 'issued', limits: latest.limits }
  return before.kind === 'limits'
    ? {
        kind: 'revised',
        beforeVersion: before.version,
        changes: compareLimits(before.limits, latest.limits),
      }
    : { kind: 'new', beforeVersion: before.version, limits: latest.limits }
}

/**
 * A material's limits split for its own page: the Standard in force, and
 * each earlier one as the change that replaced it, newest first. With one
 * amendment stored, which is the usual case, there is no history.
 */
export function limitHistory(limits: UsageLimit[]): {
  current: UsageLimit[]
  revisions: { from: string; to: string; changes: LimitChange[] }[]
} {
  // A label with no number cannot be ordered, so nothing may be set aside.
  if (
    limits.some((limit) => amendmentNumber(limit.ifraAmendmentVersion) === null)
  ) {
    return { current: limits, revisions: [] }
  }
  const standards = evidenceOf({ usageLimits: limits, ifraAbsences: [] })
    .filter((entry) => entry.kind === 'limits')
    .reverse()
  return {
    current: standards[0]?.limits ?? [],
    revisions: standards.slice(1).map((older, index) => ({
      from: older.version,
      to: standards[index]!.version,
      changes: compareLimits(older.limits, standards[index]!.limits),
    })),
  }
}
