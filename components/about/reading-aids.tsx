import { SIMILARITY_BAND_LABELS } from '@/components/material/format'

/**
 * Two places where /about set a small calculation or a scale out as a
 * sentence, drawn instead. Type and rules only: no imagery, so nothing here
 * touches the rule that the site's pictures are structure drawings.
 *
 * Both read in order as plain text, so a screen reader gets the sum and the
 * bands without a second, hidden wording to keep in step.
 */

/**
 * The share of a material in a finished product, worked through once: the
 * number an IFRA limit is compared with. One row on a wide screen; on a
 * phone the three terms stack, each operator beside the term it applies to.
 */
export function WorkedExample() {
  return (
    <div className="rounded-lg border border-border bg-card p-4">
      <p className="font-mono text-xs tracking-widest text-muted-foreground uppercase">
        Worked example
      </p>
      <div className="mt-3 grid grid-cols-[1rem_minmax(0,1fr)] gap-3 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)_auto_minmax(0,1fr)]">
        {/* Keeps the first term in the second column while stacked. */}
        <span aria-hidden="true" className="sm:hidden" />
        <Term value="20%" label="concentrate in the finished perfume" />
        <Operator>×</Operator>
        <Term value="10%" label="material in the concentrate" />
        <Operator>=</Operator>
        <Term
          value="2%"
          label="in the finished perfume: compare this with the limit"
          result
        />
      </div>
    </div>
  )
}

function Term({
  value,
  label,
  result = false,
}: {
  value: string
  label: string
  result?: boolean
}) {
  return (
    <div>
      <p
        className={
          result ? 'font-display text-2xl text-brand' : 'font-display text-2xl'
        }
      >
        {value}
      </p>
      <p className="text-xs text-muted-foreground">{label}</p>
    </div>
  )
}

function Operator({ children }: { children: string }) {
  return (
    <span className="font-display text-2xl text-muted-foreground">
      {children}
    </span>
  )
}

/**
 * What a similarity score means, as bands on its 0 to 1 scale. The floor and
 * the band words are the material page's own (`similarityBand` in
 * components/material/format.ts, `MIN_TANIMOTO` in similar-materials.tsx):
 * change them there and here together.
 *
 * Each band is a tenth of the scale per grid column on a wide screen, with
 * the boundaries printed beneath. On a phone the words do not fit a bar, so
 * the bands stack and each prints its own range, which is also what a screen
 * reader hears at any width.
 */
const BANDS = [
  {
    from: '0',
    to: '0.3',
    span: 'sm:col-span-3',
    tint: 'bg-background text-muted-foreground',
    label: 'Noise, not shown',
  },
  {
    from: '0.3',
    to: '0.5',
    span: 'sm:col-span-2',
    tint: 'bg-brand/10',
    label: SIMILARITY_BAND_LABELS.distant,
  },
  {
    from: '0.5',
    to: '0.7',
    span: 'sm:col-span-2',
    tint: 'bg-brand/20',
    label: SIMILARITY_BAND_LABELS.related,
  },
  {
    from: '0.7',
    to: '1',
    span: 'sm:col-span-3',
    tint: 'bg-brand/30',
    label: SIMILARITY_BAND_LABELS.close,
  },
]

export function SimilarityBands() {
  return (
    <div>
      <ol className="grid divide-y divide-border overflow-hidden rounded-md border border-border text-xs sm:grid-cols-10 sm:divide-x sm:divide-y-0">
        {BANDS.map(({ from, to, span, tint, label }) => (
          <li
            key={from}
            className={`flex justify-between gap-3 p-2 ${span} ${tint}`}
          >
            {label}
            <span className="font-mono text-muted-foreground sm:sr-only">
              {from} to {to}
            </span>
          </li>
        ))}
      </ol>
      <div
        aria-hidden="true"
        className="mt-1 hidden grid-cols-10 font-mono text-xs text-muted-foreground sm:grid"
      >
        <span className="col-span-3">0</span>
        <span className="col-span-2">0.3</span>
        <span className="col-span-2">0.5</span>
        <span className="col-span-2">0.7</span>
        <span className="text-right">1</span>
      </div>
    </div>
  )
}
