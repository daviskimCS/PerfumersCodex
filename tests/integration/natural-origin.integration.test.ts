import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import {
  getMaterialBySlug,
  listMaterialsByIds,
  loadMaterialForReview,
} from '@/lib/db/materials'
import { materialFingerprint } from '@/lib/review/fingerprint'

import { sql } from './helpers'

/**
 * Where a mixture comes from, and the restricted molecules in it (migration
 * 0016), through real Postgres: the steps in the enum's order and the
 * constituents in `position` order, whatever order they were inserted in;
 * numerics as numbers; their sources right after identity in the citation
 * walk; the origin on list cards too; and a constituent's link there only
 * while its own page can be opened, without touching the review fingerprint.
 *
 * `lib/db` is pointed at the local database, as in the search suite.
 */
vi.mock('@/lib/db', async () => {
  const { drizzle } = await import('drizzle-orm/postgres-js')
  const { default: postgres } = await import('postgres')
  const schema = await import('@/db/schema')
  const { integrationEnv } = await import('./env')
  const client = postgres(integrationEnv().databaseUrl, {
    prepare: false,
    max: 2,
    onnotice: () => {},
  })
  return { db: drizzle(client, { schema }) }
})

/** Every fixture slug and title starts with this, so cleanup never touches real rows. */
const PREFIX = 'natural-origin-it-'
const MIXTURE = `${PREFIX}mixture`
const MOLECULE = `${PREFIX}molecule`
/** CAS-shaped, and no real number: the check digit is wrong. */
const MOLECULE_CAS = '99-99-0'

async function removeFixtures(): Promise<void> {
  const ids = sql`select id from materials where slug like ${`${PREFIX}%`}`
  await sql`delete from material_origin_steps where material_id in (${ids})`
  await sql`delete from material_constituents where material_id in (${ids})`
  await sql`delete from material_synonyms where material_id in (${ids})`
  await sql`delete from materials where slug like ${`${PREFIX}%`}`
  await sql`delete from sources where title like ${`${PREFIX}%`}`
}

/** What `npm run db:review publish` writes, for a fixture. */
async function publish(slug: string): Promise<void> {
  const loaded = await loadMaterialForReview(slug)
  if (loaded === null) throw new Error(`no fixture ${slug}`)
  const hash = materialFingerprint(loaded.detail)
  await sql`
    update materials set content_hash = ${hash}, reviewed_hash = ${hash}, reviewed_at = now()
    where slug = ${slug}`
}

let mixtureId: string

beforeAll(async () => {
  await removeFixtures()
  await sql.begin(async (tx) => {
    const source = async (name: string): Promise<string> => {
      const [row] = await tx`
        insert into sources (type, title, accessed_at)
        values ('other', ${PREFIX + name}, now()) returning id`
      return row.id
    }
    const identity = await source('identity')
    const producer = await source('producer')
    const sheet = await source('sheet')
    const annex = await source('annex')
    const structure = await source('structure')
    const supplier = await source('supplier')
    const names = await source('names')

    const [mixture] = await tx`
      insert into materials (slug, canonical_name, material_type, identity_source_id)
      values (${MIXTURE}, 'Origin Fixture', 'natural', ${identity})
      returning id`
    mixtureId = mixture.id
    await tx`
      insert into materials (slug, canonical_name, material_type, cas_number, identity_source_id)
      values (${MOLECULE}, 'Molecule Fixture', 'synthetic', ${MOLECULE_CAS}, ${identity})`

    // Both out of order on purpose.
    await tx`
      insert into material_origin_steps (material_id, kind, value, source_id)
      values
        (${mixtureId}, 'carrier', 'In test solvent', ${sheet}),
        (${mixtureId}, 'product', 'Test extract', ${producer}),
        (${mixtureId}, 'plant', 'Testus fictus', ${producer})`
    await tx`
      insert into material_constituents
        (material_id, position, name, cas_number, share_pct, source_id,
         reported_max_pct, reported_max_source_id,
         smiles, structure_source_id, svg, rdkit_version)
      values
        (${mixtureId}, 1, 'Fixture (unspecified)', '99-99-1', 0.05, ${annex},
         null, null, null, null, null, null),
        (${mixtureId}, 0, 'Fixture molecule', ${MOLECULE_CAS}, 12.5, ${annex},
         20, ${supplier}, 'CC', ${structure}, '<svg x="1"></svg>', 'test')`
    await tx`
      insert into material_synonyms (material_id, name, synonym_type, source_id)
      values (${mixtureId}, ${`${PREFIX}synonym`}, 'common_name', ${names})`
  })
})

afterAll(async () => {
  await removeFixtures()
})

describe('origin and constituents', () => {
  it('reach MaterialDetail in order, shares as numbers', async () => {
    const detail = (await loadMaterialForReview(MIXTURE))?.detail
    expect(detail?.origin.map(({ kind, value }) => [kind, value])).toEqual([
      ['plant', 'Testus fictus'],
      ['product', 'Test extract'],
      ['carrier', 'In test solvent'],
    ])
    expect(
      detail?.constituents.map(
        ({ name, sharePct, reportedMax, structure }) => ({
          name,
          sharePct,
          reported: reportedMax?.pct ?? null,
          drawn: structure !== null,
        })
      )
    ).toEqual([
      { name: 'Fixture molecule', sharePct: 12.5, reported: 20, drawn: true },
      {
        name: 'Fixture (unspecified)',
        sharePct: 0.05,
        reported: null,
        drawn: false,
      },
    ])
  })

  it('number their sources after identity and before the synonyms', async () => {
    const detail = (await loadMaterialForReview(MIXTURE))?.detail
    expect(detail?.sources.map((source) => source.title)).toEqual(
      [
        'identity',
        'producer',
        'sheet',
        'annex',
        'structure',
        'supplier',
        'names',
      ].map((name) => PREFIX + name)
    )
  })

  it('link a constituent only while its own page is published', async () => {
    await publish(MIXTURE)
    const before = await getMaterialBySlug(MIXTURE)
    expect(before?.constituents.map((row) => row.slug)).toEqual([null, null])

    // Publishing the molecule adds the link and leaves the mixture published.
    await publish(MOLECULE)
    const after = await getMaterialBySlug(MIXTURE)
    expect(after?.constituents.map((row) => row.slug)).toEqual([MOLECULE, null])
  })

  it('put the origin on list cards', async () => {
    await publish(MIXTURE)
    const [card] = await listMaterialsByIds([mixtureId])
    expect(card.origin.map((step) => step.value)).toEqual([
      'Testus fictus',
      'Test extract',
      'In test solvent',
    ])
  })
})

describe('the database refuses', () => {
  it.each([
    ['a share of zero', { share_pct: 0 }],
    ['a maximum with no source', { reported_max_pct: 50 }],
    ['a structure with no drawing', { smiles: 'CC' }],
  ])('%s', async (_name, change) => {
    await expect(
      sql`update material_constituents set ${sql(change)}
          where material_id = ${mixtureId} and position = 1`
    ).rejects.toMatchObject({ code: '23514' })
  })
})
