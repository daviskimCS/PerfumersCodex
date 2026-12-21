import { readFileSync } from 'node:fs'
import { beforeAll, describe, expect, it } from 'vitest'
import type { RDKitModule } from '@rdkit/rdkit'

import {
  clearOfLabels,
  drawableMatches,
  HIGHLIGHT_STROKE,
  isHighlighted,
  labelBoxes,
  type DrawnPath,
} from '@/lib/structure/highlight'
import type { ChemicalClassMatch, StructureDrawing } from '@/lib/types'
import { classifyMaterials, loadRdkit } from '@/scripts/classify'
import { drawMaterials } from '@/scripts/draw'

describe('isHighlighted', () => {
  const atoms = new Set([3, 4, 11])

  it.each([
    // A bond counts only when both of its atoms matched.
    ['bond-3 atom-3 atom-4', true],
    ['bond-10 atom-4 atom-11', true],
    ['bond-2 atom-2 atom-3', false],
    ['bond-0 atom-0 atom-1', false],
    // An atom label (one path per glyph: an OH is two).
    ['atom-11', true],
    ['atom-2', false],
    // Never a stereo note, an unclassed path or a malformed class.
    ['note', false],
    ['', false],
    ['bond-3 atom-3', false],
    ['bond-3 atom-3 atom-4 atom-11', false],
    ['atom-3 atom-4', false],
    ['bond-3 atom-3 atom-4 extra', false],
    ['atom-1x', false],
  ])('%j → %s', (classAttribute, expected) => {
    expect(isHighlighted(classAttribute, atoms)).toBe(expected)
  })

  it('highlights nothing for an empty atom set', () => {
    expect(isHighlighted('bond-3 atom-3 atom-4', new Set())).toBe(false)
    expect(isHighlighted('atom-11', new Set())).toBe(false)
  })
})

describe('drawableMatches', () => {
  const structure: StructureDrawing = {
    svg: '<svg></svg>',
    rdkitVersion: '2025.03.4',
  }
  const match = (
    slug: string,
    atoms: number[],
    rdkitVersion = '2025.03.4'
  ): ChemicalClassMatch => ({ slug, atoms, rdkitVersion })

  it('keeps matches computed by the RDKit that drew the structure', () => {
    const matches = [match('ester', [1, 2, 3]), match('ketone', [4, 5, 6])]
    expect(drawableMatches(structure, matches)).toEqual(matches)
  })

  it('drops a match from another RDKit, whose atom numbering may differ', () => {
    expect(
      drawableMatches(structure, [match('ester', [1, 2], '2024.09.1')])
    ).toEqual([])
  })

  it('drops an empty match and everything when there is no drawing', () => {
    expect(drawableMatches(structure, [match('ester', [])])).toEqual([])
    expect(drawableMatches(null, [match('ester', [1])])).toEqual([])
  })
})

describe('clearOfLabels', () => {
  // An oxygen's letter, as RDKit writes a glyph, and the two halves of the
  // bond that runs down to it from a carbon at (100, 0).
  const label: DrawnPath = {
    classAttribute: 'atom-2',
    d: 'M 90.0 110.0\nQ 90.0 100.0, 100.0 100.0\nQ 110.0 100.0, 110.0 110.0\nQ 110.0 120.0, 100.0 120.0\nQ 90.0 120.0, 90.0 110.0\nZ',
  }
  const boxes = labelBoxes([label])
  const bond = (d: string): DrawnPath => ({
    classAttribute: 'bond-1 atom-1 atom-2',
    d,
  })

  it('boxes a label by its points, and gives a carbon none', () => {
    expect(boxes.get(2)).toEqual({ minX: 90, minY: 100, maxX: 110, maxY: 120 })
    expect(
      labelBoxes([bond('M 100.0,0.0 L 100.0,48.0'), { ...label, d: '' }]).size
    ).toBe(0)
  })

  it('pulls back the end that stops at the letter, by half the stroke', () => {
    expect(clearOfLabels(bond('M 100.0,48.0 L 100.0,97.0'), boxes)).toBe(
      `M 100.0,48.0 L 100.0,${(97 - HIGHLIGHT_STROKE / 2).toFixed(1)}`
    )
    // Whichever way RDKit drew the line.
    expect(clearOfLabels(bond('M 100.0,97.0 L 100.0,48.0'), boxes, 4)).toBe(
      'M 100.0,93.0 L 100.0,48.0'
    )
  })

  it('leaves the half on the carbon side whole, so the halves still meet', () => {
    const d = 'M 100.0,0.0 L 100.0,48.0'
    expect(clearOfLabels(bond(d), boxes)).toBe(d)
  })

  it('leaves a bond between two carbons alone', () => {
    const path = { classAttribute: 'bond-0 atom-0 atom-1', d: 'M 0,0 L 100,0' }
    expect(clearOfLabels(path, boxes)).toBe(path.d)
  })

  it('pulls both ends of a bond between two letters', () => {
    const both = labelBoxes([
      label,
      {
        classAttribute: 'atom-1',
        d: 'M 90.0 20.0 L 110.0 20.0 L 100.0 40.0 Z',
      },
    ])
    expect(clearOfLabels(bond('M 100.0,43.0 L 100.0,97.0'), both, 5)).toBe(
      'M 100.0,48.0 L 100.0,92.0'
    )
  })

  it('never takes more than a third of a short bond from one end', () => {
    expect(clearOfLabels(bond('M 100.0,89.0 L 100.0,98.0'), boxes, 5)).toBe(
      'M 100.0,89.0 L 100.0,95.0'
    )
  })

  it('returns a wedge, or anything else that is not one line, as it is', () => {
    const wedge = 'M 100.0,48.0 L 96.0,97.0 L 104.0,97.0 Z'
    expect(clearOfLabels(bond(wedge), boxes)).toBe(wedge)
    expect(clearOfLabels(bond(''), boxes)).toBe('')
  })
})

/**
 * The seed's two passes, end to end: the atoms `classifyMaterials` stores
 * must pick out exactly the right paths of the drawing `drawMaterials`
 * stores, because the page tints by matching one against the other.
 */
describe('matched atoms on a real drawing', () => {
  let rdkit: RDKitModule
  beforeAll(async () => {
    rdkit = await loadRdkit()
  }, 60_000)

  /** The distinct `class` attributes a class's toggle would tint. */
  function tinted(slug: string, smiles: string, classSlug: string): string[] {
    const material = [{ slug, smiles }]
    const classes = classifyMaterials(rdkit, material, [
      { slug: classSlug, smarts: SMARTS[classSlug]! },
    ])
    const svg = drawMaterials(rdkit, material).svgByMaterial.get(slug)!
    const atoms = new Set(classes.atomsByMaterial.get(slug)?.get(classSlug))
    const classAttributes = [...svg.matchAll(/class='([^']*)'/g)].map(
      (found) => found[1]!
    )
    return [
      ...new Set(classAttributes.filter((c) => isHighlighted(c, atoms))),
    ].sort()
  }

  // The shipped patterns, as the seed reads them.
  const SMARTS: Record<string, string> = Object.fromEntries(
    (
      JSON.parse(
        readFileSync(
          new URL(
            '../../scripts/fixtures/chemical-classes.json',
            import.meta.url
          ),
          'utf8'
        )
      ) as { slug: string; smarts: string }[]
    ).map((entry) => [entry.slug, entry.smarts])
  )

  it("tints ethyl vanillin's aldehyde: C–C, C=O and the O label", () => {
    // CCOC1=C(C=CC(=C1)C=O)O: atom 9 is the formyl carbon, 10 its oxygen,
    // 7 the ring carbon it hangs from.
    expect(
      tinted('ethyl-vanillin', 'CCOC1=C(C=CC(=C1)C=O)O', 'aldehyde')
    ).toEqual(['atom-10', 'bond-8 atom-7 atom-9', 'bond-9 atom-9 atom-10'])
  })

  it("tints civetone's whole seventeen-membered ring, not its oxygen", () => {
    const paths = tinted(
      'civetone',
      'C1CCC/C=C\\CCCCCCCC(=O)CCC1',
      'macrocycle'
    )
    // A one-atom pattern has no bonds of its own; the ring shows through
    // the bonds between its matched atoms.
    const bonds = new Set(paths.map((path) => path.split(' ')[0]))
    expect(bonds.size).toBe(17)
    expect(paths.every((path) => path.startsWith('bond-'))).toBe(true)
  })

  it("keeps ambrettolide's bold ester clear of both oxygens", () => {
    // The page the maker reported (2026-12-21): at twice the weight, the
    // round ends of the bonds to the two oxygens ran into the letters.
    const slug = 'ambrettolide'
    const material = [{ slug, smiles: 'C1CCC/C=C/CCCCCCOC(=O)CCC1' }]
    const svg = drawMaterials(rdkit, material).svgByMaterial.get(slug)!
    const paths: DrawnPath[] = [
      ...svg.matchAll(/<path class='([^']*)' d='([^']*)'/g),
    ].map((found) => ({ classAttribute: found[1]!, d: found[2]! }))
    const boxes = labelBoxes(paths)
    expect([...boxes.keys()].sort()).toEqual([12, 14])

    const reach = HIGHLIGHT_STROKE / 2
    /** How near a line's ends come to its own atoms' letters. */
    const nearest = (path: DrawnPath, d: string): number => {
      const [x1, y1, x2, y2] = d.match(/-?\d+(?:\.\d+)?/g)!.map(Number)
      const atoms = [...path.classAttribute.matchAll(/atom-(\d+)/g)]
        .map((found) => boxes.get(Number(found[1])))
        .filter((box) => box !== undefined)
      return Math.min(
        ...atoms.flatMap((box) =>
          [
            [x1, y1],
            [x2, y2],
          ].map(([x, y]) =>
            Math.hypot(
              Math.max(box.minX - x!, 0, x! - box.maxX),
              Math.max(box.minY - y!, 0, y! - box.maxY)
            )
          )
        )
      )
    }

    const bonds = paths.filter((path) =>
      path.classAttribute.startsWith('bond-')
    )
    const toOxygen = bonds.filter((path) => nearest(path, path.d) < reach)
    // One end of C–O–C on each side of the ring oxygen, two of the C=O.
    expect(toOxygen).toHaveLength(4)
    for (const path of bonds) {
      const d = clearOfLabels(path, boxes)
      if (toOxygen.includes(path)) {
        // A round end of the bold stroke no longer reaches the letter's box.
        expect(nearest(path, d)).toBeGreaterThan(reach)
      } else {
        expect(d).toBe(path.d)
      }
    }
  })

  it("tints coumarin's lactone, including the ring oxygen's label", () => {
    const paths = tinted('coumarin', 'C1=CC=C2C(=C1)C=CC(=O)O2', 'lactone')
    expect(paths).toContain('atom-10')
    expect(paths).toContain('atom-9')
    expect(paths.filter((path) => path.startsWith('bond-'))).not.toHaveLength(0)
  })
})
