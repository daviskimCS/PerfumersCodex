import { describe, expect, it } from 'vitest'

import { buildOdorMap, type OdorMapInput } from './map'

/** Made-up materials: one line per source, each a list of words. */
function material(slug: string, ...lines: string[][]): OdorMapInput {
  return {
    slug,
    canonicalName: slug.toUpperCase(),
    citedOdors: lines.map((descriptors, index) => ({
      attribution: `Source ${index}`,
      quote: descriptors.join(', '),
      descriptors,
      context: null,
      sourceId: `source-${index}`,
    })),
  }
}

const CORPUS = [
  material('a1', ['alpha', 'shared'], ['alpha']),
  material('a2', ['alpha', 'apex']),
  material('a3', ['alpha', 'apex', 'shared']),
  material('b1', ['beta', 'bravo']),
  material('b2', ['beta', 'bravo', 'shared']),
  material('b3', ['beta', 'bravo']),
  material('lone', ['unlike']),
]

const gap = (
  a: { x: number; y: number },
  b: { x: number; y: number }
): number => Math.hypot(a.x - b.x, a.y - b.y)

describe('buildOdorMap', () => {
  it('does not depend on the order the materials arrive in', () => {
    const forward = buildOdorMap(CORPUS)
    const backward = buildOdorMap([...CORPUS].reverse())
    expect(backward).toEqual(forward)
  })

  it('groups materials by shared words and names each group with one', () => {
    const { points, groups } = buildOdorMap(CORPUS)
    const named = groups.map(({ label, labelCount, members }) => ({
      label,
      labelCount,
      slugs: members.map((index) => points[index]!.slug),
    }))
    expect(named).toEqual([
      { label: 'alpha', labelCount: 3, slugs: ['a1', 'a2', 'a3'] },
      // beta and bravo tie on every count; the alphabet settles it.
      { label: 'beta', labelCount: 3, slugs: ['b1', 'b2', 'b3'] },
    ])
  })

  it('leaves a material that shares no word out of every group', () => {
    const { points } = buildOdorMap(CORPUS)
    expect(points.find(({ slug }) => slug === 'lone')!.group).toBeNull()
  })

  it('puts materials that share words nearer than those that do not', () => {
    const { points } = buildOdorMap(CORPUS)
    const at = (slug: string) => points.find((point) => point.slug === slug)!
    expect(gap(at('b1'), at('b3'))).toBeLessThan(gap(at('b1'), at('a2')))
    expect(gap(at('a2'), at('a3'))).toBeLessThan(gap(at('a2'), at('b3')))
  })

  it('leaves out a material with no quoted line', () => {
    const { points } = buildOdorMap([...CORPUS, material('silent')])
    expect(points.map(({ slug }) => slug)).not.toContain('silent')
  })

  it('rebuilds when a quote changes', () => {
    buildOdorMap(CORPUS)
    const changed = buildOdorMap([
      ...CORPUS.slice(0, -1),
      material('lone', ['other']),
    ])
    expect(changed.points.find(({ slug }) => slug === 'lone')!.terms).toEqual([
      'other',
    ])
  })

  it.each([0, 1, 2, 3, 4, 7])(
    'gives %i materials finite positions inside the map',
    (count) => {
      const { points, aspect } = buildOdorMap(CORPUS.slice(0, count))
      expect(points).toHaveLength(count)
      for (const { x, y } of points) {
        expect(x).toBeGreaterThanOrEqual(0)
        expect(x).toBeLessThanOrEqual(1)
        expect(y).toBeGreaterThanOrEqual(0)
        expect(y).toBeLessThanOrEqual(1)
      }
      if (count > 0) expect(aspect).toBeGreaterThanOrEqual(1)
      expect(Number.isNaN(aspect)).toBe(false)
    }
  )

  it('survives materials with identical words', () => {
    const twins = ['t1', 't2', 't3', 't4', 't5'].map((slug) =>
      material(slug, ['same'])
    )
    const { points, groups } = buildOdorMap(twins)
    expect(points.every(({ x, y }) => Number.isFinite(x + y))).toBe(true)
    expect(groups).toHaveLength(1)
  })
})
