'use client'

import { useId, useState } from 'react'
import Link from 'next/link'

import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { concentrateCeiling, limitFor, parseLoad } from '@/lib/ifra/product'
import { rememberLoad } from '@/lib/ifra/product-store'
import { cn } from '@/lib/utils'

import type { CategoryLimit } from './category-limits'
import { CategoryPicker } from './category-picker'
import { CitationLink } from './citation-link'
import { useProductChoice } from './use-product-choice'

/**
 * The limit for the reader's own product, and what it leaves room for in a
 * fragrance concentrate.
 *
 * IFRA's limits are shares of the finished product. A perfumer weighs out a
 * concentrate, so the figure they need is limit ÷ load, and working it out
 * by hand for each material is where slips happen. This does the division
 * and prints it, so the result is never a number from nowhere.
 *
 * Three things keep it honest:
 *
 * - It divides only a restriction's percentage (`divisibleLimit`). For a
 *   prohibition, "No Restriction" or a specification it says why there is
 *   nothing to divide.
 * - The row's own note is printed with the result, in full. A note can
 *   change what the figure covers (one limit for all rose ketones added
 *   together), and a result without it would mislead.
 * - The result is rounded down (`concentrateCeiling`), and the line under
 *   it says the limit counts the material from every source in the formula.
 *
 * It offers no usual load for a kind of product, not even as a placeholder
 * in the field: that would be a claim with no source. The reader types their
 * own, and it is kept for that category in their browser
 * (`lib/ifra/product-store.ts`).
 *
 * No Zod schema: there is no server action behind this field, and so no
 * second parser to keep in step with (docs/architecture.md D6). `parseLoad`
 * is the one place the text is read.
 */
export function LimitCalculator({ limits }: { limits: CategoryLimit[] }) {
  const { category, loads, settled } = useProductChoice()
  const pickerId = useId()
  const limit = limitFor(limits, category)

  return (
    <div
      data-unsettled={settled ? undefined : ''}
      className="mb-6 rounded-xl border border-border p-4 md:p-5"
    >
      <h3 className="text-base">For your product</h3>
      <div className="mt-3 flex flex-col items-start gap-1.5">
        <Label htmlFor={pickerId}>Product category</Label>
        <CategoryPicker id={pickerId} options={limits} category={category} />
      </div>

      {limit === null ? (
        <p className="mt-4 max-w-measure text-sm text-muted-foreground">
          This Standard gives no single limit for Category {category}. Choose
          another category, or read the table below.
        </p>
      ) : (
        // Keyed so the field starts again from the load kept for the new
        // category.
        <LimitAnswer
          key={category}
          limit={limit}
          storedLoad={loads[category] ?? ''}
        />
      )}
    </div>
  )
}

function LimitAnswer({
  limit,
  storedLoad,
}: {
  limit: CategoryLimit
  storedLoad: string
}) {
  // Null until the reader types: the field shows the load kept for this
  // category, which is only known once the page has hydrated.
  const [typed, setTyped] = useState<string | null>(null)
  const text = typed ?? storedLoad
  const fieldId = useId()
  const errorId = useId()
  const hintId = useId()

  const load = parseLoad(text)
  const invalid = text.trim() !== '' && load === null
  const pct = limit.divisiblePct

  return (
    <>
      {/* Three pieces that wrap whole: on a phone each takes its own line. */}
      <p className="mt-4 flex flex-wrap items-baseline gap-x-2">
        <span>
          <span
            className={cn(
              'text-lg font-semibold',
              limit.restrictionType === 'prohibition' && 'text-destructive'
            )}
          >
            {limit.phrase}
          </span>
          {limit.citation === null ? null : (
            <CitationLink
              number={limit.citation}
              of={`category ${limit.categoryId}`}
            />
          )}
        </span>
        {pct === null ? null : (
          <span className="text-sm text-muted-foreground">
            of the finished product,
          </span>
        )}
        <span className="text-sm text-muted-foreground">
          IFRA {limit.amendment} Amendment
        </span>
      </p>
      {limit.notes ? (
        <p className="mt-1 max-w-measure text-sm text-muted-foreground">
          {limit.notes}
        </p>
      ) : null}

      {pct === null ? (
        <p className="mt-4 max-w-measure text-sm text-muted-foreground">
          {limit.restrictionType === 'prohibition'
            ? 'The Standard prohibits it in this category, so there is no share of a concentrate to work out.'
            : limit.restrictionType === 'no_restriction'
              ? 'IFRA sets no limit in this category, so there is nothing to divide.'
              : 'This row gives no percentage of the finished product to divide. Read it in the table below.'}
        </p>
      ) : (
        <>
          <div className="mt-4 flex flex-col items-start gap-1.5">
            <Label htmlFor={fieldId} className="leading-5">
              Fragrance concentrate in the finished product (%)
            </Label>
            {/* Soap and candle makers call it the fragrance load. The worked
                example sits in /about/safety's IFRA section, which has no anchor of
                its own. */}
            <p
              id={hintId}
              className="max-w-measure text-sm text-muted-foreground"
            >
              How much of the product is your fragrance blend, also called the
              fragrance load.{' '}
              <Link
                href="/about/safety#worked-example"
                className="text-brand underline underline-offset-4 hover:no-underline"
              >
                See a worked example
              </Link>
            </p>
            <Input
              id={fieldId}
              type="text"
              inputMode="decimal"
              autoComplete="off"
              enterKeyHint="done"
              value={text}
              onChange={(event) => {
                setTyped(event.target.value)
                rememberLoad(limit.categoryId, event.target.value)
              }}
              aria-invalid={invalid || undefined}
              aria-describedby={invalid ? `${hintId} ${errorId}` : hintId}
              className="w-28"
            />
          </div>

          {/* The answer, or what is wrong with the field above it. One
              region, always in the DOM, so what is announced is the change
              of text (components/note-editor.tsx). */}
          <div aria-live="polite" className="mt-3 max-w-measure">
            {invalid ? (
              <p id={errorId} className="text-sm text-destructive">
                Enter a percentage above 0, up to 100.
              </p>
            ) : (
              <ConcentrateResult pct={pct} load={load} />
            )}
          </div>
          <p className="mt-2 max-w-measure text-sm text-muted-foreground">
            The limit counts this material from every source in the formula, so
            what naturals and bases contain counts too.
          </p>
        </>
      )}
    </>
  )
}

function ConcentrateResult({
  pct,
  load,
}: {
  pct: number
  load: string | null
}) {
  const ceiling = load === null ? null : concentrateCeiling(pct, load)

  if (load === null || ceiling === null) {
    return (
      <p className="text-sm text-muted-foreground">
        Type a percentage to see how much of the concentrate this material can
        be.
      </p>
    )
  }

  if (ceiling.kind === 'unreachable') {
    return (
      <p>
        The limit cannot be exceeded here: the whole concentrate is {load}% of
        the product, and the limit is {pct}%.
      </p>
    )
  }

  return (
    <>
      <p>
        Up to <span className="font-semibold">{ceiling.pct}%</span> of the
        concentrate can be this material.
      </p>
      <p className="mt-1 font-mono text-xs text-muted-foreground">
        {pct} ÷ {load} × 100{ceiling.rounded ? ', rounded down' : null}
      </p>
    </>
  )
}
