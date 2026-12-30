import type { IfraAbsence, UsageLimit } from '@/lib/types'

import { amendmentNumber, limitHistory } from './changes'

/**
 * A reader's own product, as far as IFRA sees it: which category's limit is
 * theirs, and how much of a fragrance concentrate that limit leaves room for.
 * Pure and database-free, like `changes.ts`, so the sums run without a page.
 *
 * Nothing here is a cited fact. A limit comes from `MaterialDetail` with its
 * source; this only picks one row and divides it, and the page prints the
 * division beside the result.
 */

/**
 * IFRA Category 4, fine fragrance: the row most perfumers on this site look
 * up first, so it is the one shown until a reader chooses another.
 * Presentation only; the category codes are IFRA's own and have been stable
 * since the 49th Amendment.
 */
export const FINE_FRAGRANCE_CATEGORY = '4'

/**
 * Where the choice is kept in the browser (`product-store.ts`). Here, not
 * there, because app/layout.tsx reads the first one in its head script and
 * must not import a module that touches `window`. The privacy page lists
 * both keys (app/privacy/page.tsx).
 */
export const CATEGORY_STORAGE_KEY = 'perfumers-codex:ifra-category'
export const LOADS_STORAGE_KEY = 'perfumers-codex:fragrance-loads'

/** IFRA's codes: "1" to "12", with a letter for a subcategory ("5A"). */
const CATEGORY_CODE = /^\d{1,2}[A-Z]?$/

export function isCategoryCode(value: unknown): value is string {
  return typeof value === 'string' && CATEGORY_CODE.test(value)
}

/** What IFRA says about a material today, in the one line a summary has. */
export type IfraStanding =
  /** A Standard is in force: its rows, one per category. */
  | { kind: 'standard'; limits: UsageLimit[] }
  /** The newest check found no Standard. */
  | { kind: 'no-standard'; absence: IfraAbsence }
  /** Nobody has looked yet. */
  | { kind: 'unrecorded' }

/**
 * Whether the newest check found no Standard, from the amendments alone:
 * those a material's limits were issued by, and those it was checked against
 * with none found. A check counts over a Standard only when it is newer than
 * all of them (a Standard IFRA withdrew). Labels with no number cannot be
 * ordered, and then the Standard wins: the safety section tabulates it in
 * that case too, and a limit is the safer of the two to show.
 */
export function noStandardInForce(
  limitVersions: readonly string[],
  absenceVersions: readonly string[]
): boolean {
  if (absenceVersions.length === 0) return false
  const checked = Math.max(
    ...absenceVersions.map(
      (version) => amendmentNumber(version) ?? Number.NEGATIVE_INFINITY
    )
  )
  return limitVersions.every((version) => {
    const issued = amendmentNumber(version)
    return issued !== null && issued < checked
  })
}

/** The newest thing known, by the rule of `noStandardInForce`. */
export function ifraStanding(
  usageLimits: UsageLimit[],
  ifraAbsences: IfraAbsence[]
): IfraStanding {
  const absence = newestAbsence(ifraAbsences)
  if (
    absence !== null &&
    noStandardInForce(
      usageLimits.map((limit) => limit.ifraAmendmentVersion),
      ifraAbsences.map((row) => row.ifraAmendmentVersion)
    )
  ) {
    return { kind: 'no-standard', absence }
  }
  const { current } = limitHistory(usageLimits)
  return current.length === 0
    ? { kind: 'unrecorded' }
    : { kind: 'standard', limits: current }
}

function newestAbsence(absences: IfraAbsence[]): IfraAbsence | null {
  let newest: IfraAbsence | null = null
  let newestNumber = Number.NEGATIVE_INFINITY
  for (const absence of absences) {
    const number =
      amendmentNumber(absence.ifraAmendmentVersion) ?? Number.NEGATIVE_INFINITY
    if (newest === null || number > newestNumber) {
      newest = absence
      newestNumber = number
    }
  }
  return newest
}

/**
 * The one row for a category, or null when there is none or more than one.
 * Two rows can share a category only when their amendments cannot be told
 * apart in age, and then neither may be shown as the limit.
 */
export function limitFor<Row extends { categoryId: string }>(
  limits: readonly Row[],
  categoryId: string
): Row | null {
  const rows = limits.filter((limit) => limit.categoryId === categoryId)
  return rows.length === 1 ? rows[0] : null
}

/**
 * The percentage of the finished product a row allows, when it is one a
 * fragrance load can be divided into. Only a restriction is: a prohibition
 * and "No Restriction" give no figure, and a specification's figure is a
 * condition on the material itself, not a share of the product.
 */
export function divisibleLimit(
  limit: Pick<UsageLimit, 'restrictionType' | 'maxPct'>
): number | null {
  return limit.restrictionType === 'restriction' ? limit.maxPct : null
}

/** A non-negative decimal as a whole number of 10^-scale. */
interface Scaled {
  units: bigint
  scale: number
}

function scaled(decimal: string): Scaled {
  const [whole, fraction = ''] = decimal.split('.')
  return { units: BigInt(whole + fraction), scale: fraction.length }
}

function powerOfTen(exponent: number): bigint {
  return BigInt(`1${'0'.repeat(exponent)}`)
}

/** Up to three digits, then up to three decimals after a point or a comma. */
const LOAD = /^(?:\d{1,3}(?:[.,]\d{0,3})?|[.,]\d{1,3})$/

/**
 * A typed fragrance load as a plain decimal ("12,5" → "12.5"), or null when
 * it is not a percentage above 0 and up to 100. A comma is a decimal point
 * here, as it is on half the keyboards this is typed on, and "12." is 12:
 * someone is still typing.
 */
export function parseLoad(text: string): string | null {
  const typed = text.trim()
  if (!LOAD.test(typed)) return null
  const [whole, fraction = ''] = typed.replace(',', '.').split('.')
  const digits = whole.replace(/^0+(?=\d)/, '') || '0'
  const decimals = fraction.replace(/0+$/, '')
  const load = decimals === '' ? digits : `${digits}.${decimals}`
  const { units, scale } = scaled(load)
  if (units <= BigInt(0)) return null
  if (units > BigInt(100) * powerOfTen(scale)) return null
  return load
}

/** `toFixed`, not `String`: a very small number prints as "1e-7". */
function decimalOf(value: number): string | null {
  if (!Number.isFinite(value) || value < 0) return null
  return value.toFixed(12).replace(/\.?0+$/, '')
}

/** How much of a fragrance concentrate a limit leaves room for. */
export type ConcentrateCeiling =
  /**
   * The most the material can be of the concentrate, as a percentage.
   * `rounded` when the true quotient is larger than the figure printed, so
   * the page says "rounded down" only where something was.
   */
  | { kind: 'share'; pct: string; rounded: boolean }
  /** The limit is at or above the load, so no concentrate can pass it. */
  | { kind: 'unreachable' }

const DECIMALS = 18
const SIGNIFICANT_FIGURES = 3

/**
 * The most a material can be of a fragrance concentrate before a finished
 * product holding `load` percent of that concentrate passes `limitPct`:
 * limit ÷ load × 100.
 *
 * Rounded DOWN to three significant figures, never to nearest: this is a
 * ceiling, and 31.36 printed as 31.4 would be over it. Worked in whole
 * numbers because binary fractions put 0.6 ÷ 20 × 100 at 2.9999999999999996,
 * which rounds down to 2.99.
 *
 * Null when either figure is not usable.
 */
export function concentrateCeiling(
  limitPct: number,
  load: string
): ConcentrateCeiling | null {
  const limitText = decimalOf(limitPct)
  const loadText = parseLoad(load)
  if (limitText === null || loadText === null) return null

  const limit = scaled(limitText)
  const share = scaled(loadText)
  // limit ÷ load, with both brought to one scale.
  const numerator = limit.units * powerOfTen(share.scale)
  const denominator = share.units * powerOfTen(limit.scale)
  if (numerator >= denominator) return { kind: 'unreachable' }

  const dividend = numerator * BigInt(100) * powerOfTen(DECIMALS)
  const floored = dividend / denominator
  const pct = significant(floored)
  const printed = scaled(pct)
  const exact =
    floored * denominator === dividend &&
    printed.units * powerOfTen(DECIMALS - printed.scale) === floored
  return { kind: 'share', pct, rounded: !exact }
}

/** A count of 10^-DECIMALS cut, not rounded, to the leading figures. */
function significant(units: bigint): string {
  const digits = units.toString().padStart(DECIMALS + 1, '0')
  const first = digits.search(/[1-9]/)
  if (first === -1) return '0'
  const kept = digits
    .slice(0, first + SIGNIFICANT_FIGURES)
    .padEnd(digits.length, '0')
  const whole = kept.slice(0, -DECIMALS)
  const decimals = kept.slice(-DECIMALS).replace(/0+$/, '')
  return decimals === '' ? whole : `${whole}.${decimals}`
}

/**
 * What the browser kept, read back as untrusted: another tab, an older build
 * or a reader in devtools can leave anything under a key.
 */
export function parseStoredCategory(raw: string | null): string | null {
  return isCategoryCode(raw) ? raw : null
}

/** More categories than IFRA has; a stored list longer than this is not ours. */
const MAX_STORED_LOADS = 32

/** The loads a reader typed, one per category, each a valid `parseLoad`. */
export function parseStoredLoads(raw: string | null): Record<string, string> {
  if (raw === null) return {}
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return {}
  }
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return {}
  }
  const loads: Record<string, string> = {}
  for (const [category, value] of Object.entries(parsed)) {
    if (Object.keys(loads).length === MAX_STORED_LOADS) break
    if (!isCategoryCode(category) || typeof value !== 'string') continue
    const load = parseLoad(value)
    if (load !== null) loads[category] = load
  }
  return loads
}
