import { describe, expect, it } from 'vitest'

import {
  FINGERPRINT_VERSION,
  materialFingerprint,
  shortFingerprint,
  stableStringify,
} from '@/lib/review/fingerprint'
import type { MaterialDetail } from '@/lib/types'

/**
 * The fingerprint is the review gate's only memory of what the maker
 * approved. A reader-visible change that does not move it would publish
 * unreviewed data, so the change table is the important half of this file.
 *
 * Loudly synthetic, like every fixture in this repo: nothing here may look
 * like a real material, CAS number or safety value.
 */
function detail(): MaterialDetail {
  return {
    id: '00000000-0000-0000-0000-00000000000a',
    slug: 'test-material-alpha',
    canonicalName: 'Test Material Alpha',
    materialType: 'synthetic',
    casNumber: '00-00-0',
    families: [{ slug: 'test-family', name: 'Test Family' }],
    chemicalClasses: [{ slug: 'ester', name: 'Ester' }],
    iupacName: 'test-iupac-name-alpha',
    smiles: 'CC(=O)OC',
    molecularFormula: 'C3H6O2',
    molecularWeight: 74.08,
    identitySourceId: 's1',
    // No real material has a SMILES beside these two; the fingerprint does
    // not care, and one fixture covers every field.
    origin: [
      { kind: 'plant', value: 'Testus fictus', sourceId: 's1' },
      { kind: 'product', value: 'Test extract', sourceId: 's2' },
    ],
    constituents: [
      {
        name: 'Test constituent',
        casNumber: '00-00-1',
        sharePct: 12.5,
        sourceId: 's1',
        reportedMax: { pct: 20, sourceId: 's2' },
        structure: {
          svg: '<svg viewBox="0 0 1 1"></svg>',
          rdkitVersion: 'test',
        },
        structureSourceId: 's2',
        slug: 'test-material-beta',
      },
    ],
    synonyms: [
      { name: 'Test Alpha One', type: 'trade_name', sourceId: 's1' },
      { name: 'Test Alpha Two', type: 'common', sourceId: 's2' },
    ],
    usageLimits: [
      {
        categoryId: '5A',
        categoryName: 'Test Category 5A',
        restrictionType: 'restriction',
        maxPct: 50,
        notes: null,
        ifraAmendmentVersion: 'test-amendment',
        verifiedAt: '2026-01-01T00:00:00.000Z',
        sourceId: 's1',
      },
    ],
    ifraAbsences: [],
    hazards: [
      {
        code: 'H000',
        description: 'Test hazard statement zero',
        category: 'Health hazard',
        sourceId: 's2',
      },
    ],
    olfactive: null,
    citedOdors: [
      {
        attribution: 'Test House',
        quote: 'test-note, other-note',
        descriptors: ['test-note', 'other-note'],
        context: null,
        sourceId: 's2',
      },
      {
        attribution: 'Test Author',
        quote: 'Other-note',
        descriptors: ['Other-note'],
        context: 'at 1.00 % in test solvent',
        sourceId: 's1',
      },
    ],
    usageGuidance: null,
    landmarkUses: [],
    computed: { logp: 1, tpsa: 2, heavyAtomCount: 5, rdkitVersion: 'test' },
    structure: {
      svg: "<svg viewBox='0 0 640 480'><path d='M 0,0 L 1,1' /></svg>",
      rdkitVersion: 'test',
    },
    conformer: {
      molfile:
        '\n  OpenChemLib\n\n  1  0  0  0  0  0  0  0  0  0999 V2000\nM  END\n',
      openchemlibVersion: 'test',
    },
    classMatches: [{ slug: 'ester', atoms: [1, 2, 3], rdkitVersion: 'test' }],
    similar: [
      {
        slug: 'test-material-beta',
        canonicalName: 'Test Material Beta',
        tanimoto: 0.5,
        rdkitVersion: 'test',
      },
    ],
    odorPredictions: [],
    sources: [
      {
        id: 's1',
        type: 'book',
        title: 'Test Source One',
        url: null,
        author: 'Test Author',
        publishedAt: null,
        accessedAt: '2026-01-01T00:00:00.000Z',
      },
      {
        id: 's2',
        type: 'website',
        title: 'Test Source Two',
        url: 'https://example.com/test-source-2',
        author: null,
        publishedAt: null,
        accessedAt: '2026-01-01T00:00:00.000Z',
      },
    ],
  } as MaterialDetail
}

describe('stableStringify', () => {
  it('sorts keys at every depth and keeps array order', () => {
    expect(stableStringify({ b: 1, a: { d: [3, 1], c: null } })).toBe(
      '{"a":{"c":null,"d":[3,1]},"b":1}'
    )
  })

  it('drops undefined keys, as JSON.stringify does', () => {
    expect(stableStringify({ a: undefined, b: 'x' })).toBe('{"b":"x"}')
  })
})

describe('materialFingerprint', () => {
  it('is deterministic, versioned, and has a typeable short form', () => {
    const fingerprint = materialFingerprint(detail())
    expect(fingerprint).toBe(materialFingerprint(detail()))
    expect(fingerprint).toMatch(
      new RegExp(`^${FINGERPRINT_VERSION}:sha256:[0-9a-f]{64}$`)
    )
    expect(shortFingerprint(fingerprint)).toMatch(/^[0-9a-f]{16}$/)
    expect(
      fingerprint.split(':')[2].startsWith(shortFingerprint(fingerprint))
    ).toBe(true)
  })

  // Migration 0014 added `conformer`. A material without one must keep the
  // fingerprint the maker approved before the field existed, or deploying
  // the field would have hidden every published page at once.
  it('hashes a material with no conformer as if the field did not exist', () => {
    const without = detail()
    without.conformer = null
    const legacy: Partial<MaterialDetail> = { ...without }
    delete legacy.conformer
    expect(materialFingerprint(without)).toBe(
      materialFingerprint(legacy as MaterialDetail)
    )
  })

  // Migration 0015 added `citedOdors`, under the same rule: deploying the
  // field hides no page; only the seed that adds lines to one does.
  it('hashes a material with no cited odours as if the field did not exist', () => {
    const without = detail()
    without.citedOdors = []
    const legacy: Partial<MaterialDetail> = { ...without }
    delete legacy.citedOdors
    expect(materialFingerprint(without)).toBe(
      materialFingerprint(legacy as MaterialDetail)
    )
  })

  // Migration 0016 added both, under the same rule.
  it('hashes a material with no origin or constituents as if neither field existed', () => {
    const without = detail()
    without.origin = []
    without.constituents = []
    const legacy: Partial<MaterialDetail> = { ...without }
    delete legacy.origin
    delete legacy.constituents
    expect(materialFingerprint(without)).toBe(
      materialFingerprint(legacy as MaterialDetail)
    )
  })

  // The link appears when the molecule's own page is published, which must
  // not send this page back for review.
  it('ignores whether a constituent has a page of its own', () => {
    const unlinked = detail()
    unlinked.constituents[0].slug = null
    expect(materialFingerprint(unlinked)).toBe(materialFingerprint(detail()))
  })

  it('ignores key order', () => {
    const reordered = Object.fromEntries(
      Object.entries(detail()).reverse()
    ) as unknown as MaterialDetail
    expect(materialFingerprint(reordered)).toBe(materialFingerprint(detail()))
  })

  // Every row is something a reader sees. The shared ones are the reason the
  // fingerprint hashes the rendered detail rather than the seed file: each of
  // them can change without the material's own file changing.
  const changes: Array<[string, (d: MaterialDetail) => void]> = [
    ['the name', (d) => (d.canonicalName = 'Test Material Alpha II')],
    ['the atoms a class tints', (d) => d.classMatches[0].atoms.push(4)],
    ['the CAS number', (d) => (d.casNumber = '000-00-1')],
    ['a synonym', (d) => (d.synonyms[0].name = 'Renamed')],
    ['synonym order', (d) => d.synonyms.reverse()],
    ['an IFRA limit value', (d) => (d.usageLimits[0].maxPct = 0.123)],
    [
      'an IFRA category NAME (shared)',
      (d) => (d.usageLimits[0].categoryName = 'Renamed Category'),
    ],
    [
      'a hazard statement TEXT (shared)',
      (d) => (d.hazards[0].description = 'Edited statement'),
    ],
    [
      'a family NAME (shared)',
      (d) => (d.families[0].name = 'PROPOSED — maker to replace'),
    ],
    [
      'a structural class (derived)',
      (d) => d.chemicalClasses.push({ slug: 'lactone', name: 'Lactone' }),
    ],
    [
      'a citation author (shared source)',
      (d) => (d.sources[0].author = 'Another file'),
    ],
    [
      'a citation url (shared source)',
      (d) => (d.sources[1].url = 'https://example.com/moved'),
    ],
    ['an IFRA category code', (d) => (d.usageLimits[0].categoryId = '5B')],
    ['computed properties', (d) => (d.computed = null)],
    [
      'the structure drawing (derived)',
      (d) => (d.structure!.svg = d.structure!.svg.replace('1,1', '2,2')),
    ],
    [
      'the RDKit version that drew the structure',
      (d) => (d.structure!.rdkitVersion = 'next'),
    ],
    ['the structure drawing going missing', (d) => (d.structure = null)],
    [
      'the 3D conformer (derived)',
      (d) => (d.conformer!.molfile = d.conformer!.molfile.replace('1', '2')),
    ],
    [
      'the OpenChemLib version that computed the conformer',
      (d) => (d.conformer!.openchemlibVersion = 'next'),
    ],
    ['the 3D conformer going missing', (d) => (d.conformer = null)],
    ['a cited odour quote', (d) => (d.citedOdors[0].quote = 'test-note')],
    [
      'a cited descriptor',
      (d) => (d.citedOdors[0].descriptors = ['test-note']),
    ],
    [
      'who a cited line is attributed to',
      (d) => (d.citedOdors[0].attribution = 'Another House'),
    ],
    [
      'how a source smelled it',
      (d) => (d.citedOdors[1].context = 'at 10.00 % in test solvent'),
    ],
    ['cited line order', (d) => d.citedOdors.reverse()],
    ['cited lines going missing', (d) => (d.citedOdors = [])],
    ['an origin step', (d) => (d.origin[0].value = 'Testus alter')],
    ['the source of an origin step', (d) => (d.origin[0].sourceId = 's2')],
    ['the origin going missing', (d) => (d.origin = [])],
    ['a constituent share', (d) => (d.constituents[0].sharePct = 13)],
    ['a reported maximum', (d) => (d.constituents[0].reportedMax!.pct = 21)],
    [
      'the source of a constituent share',
      (d) => (d.constituents[0].sourceId = 's2'),
    ],
    [
      'a constituent drawing (derived)',
      (d) => (d.constituents[0].structure = null),
    ],
  ]

  it.each(changes)('changes when %s changes', (_name, mutate) => {
    const changed = detail()
    mutate(changed)
    expect(materialFingerprint(changed)).not.toBe(materialFingerprint(detail()))
  })

  // Neighbours are links to pages that pass the gate on their own, and their
  // scores are recomputed, not cited (fingerprint.ts). Renaming a draft or
  // seeding a new one must not hide a published page that lists it.
  const ignored: Array<[string, (d: MaterialDetail) => void]> = [
    [
      'a similar material name (another material)',
      (d) => (d.similar[0].canonicalName = 'Renamed Beta'),
    ],
    [
      'a new similar material',
      (d) =>
        d.similar.push({
          slug: 'test-material-gamma',
          canonicalName: 'Test Material Gamma',
          tanimoto: 0.4,
          rdkitVersion: 'test',
        }),
    ],
    ['no similar materials', (d) => (d.similar = [])],
  ]

  it.each(ignored)('does not change when %s', (_name, mutate) => {
    const changed = detail()
    mutate(changed)
    expect(materialFingerprint(changed)).toBe(materialFingerprint(detail()))
  })
})
