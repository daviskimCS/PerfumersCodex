/**
 * Axis ticks and scales for the volatility map
 * (`components/volatility-chart.tsx`). Pure and database-free, so the layout
 * rules are tested without rendering.
 */

export interface Ticks {
  min: number
  max: number
  values: number[]
}

/**
 * "Nice" ticks: the step of 1, 2 or 5 times a power of ten nearest to an
 * even split into `target` parts, with the domain widened to whole steps so
 * the outermost gridlines frame the data.
 * `minSpan` stops a corpus of one or two close points from zooming in until
 * a hair's difference fills the plot.
 */
export function niceTicks(
  dataMin: number,
  dataMax: number,
  target: number,
  minSpan: number
): Ticks {
  let low = Math.min(dataMin, dataMax)
  let high = Math.max(dataMin, dataMax)
  if (high - low < minSpan) {
    const middle = (low + high) / 2
    low = middle - minSpan / 2
    high = middle + minSpan / 2
  }
  // A little air so no point sits on the frame.
  const pad = (high - low) * 0.06
  low -= pad
  high += pad

  const rough = (high - low) / Math.max(target, 1)
  const power = 10 ** Math.floor(Math.log10(rough))
  const fraction = rough / power
  const step =
    (fraction < 1.5 ? 1 : fraction < 3 ? 2 : fraction < 7 ? 5 : 10) * power

  const min = Math.floor(low / step) * step
  const max = Math.ceil(high / step) * step
  const values: number[] = []
  // Integer counting avoids 0.1 + 0.2 drift in the labels.
  const count = Math.round((max - min) / step)
  for (let index = 0; index <= count; index += 1) {
    values.push(Number((min + index * step).toFixed(10)))
  }
  return { min, max, values }
}

/** Maps a domain value onto a pixel range. `range` may run backwards (y). */
export function scale(
  value: number,
  domain: readonly [number, number],
  range: readonly [number, number]
): number {
  const [d0, d1] = domain
  const [r0, r1] = range
  if (d1 === d0) return (r0 + r1) / 2
  return r0 + ((value - d0) / (d1 - d0)) * (r1 - r0)
}
