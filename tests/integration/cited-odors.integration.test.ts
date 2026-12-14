import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { loadMaterialForReview } from '@/lib/db/materials'

import { sql } from './helpers'

/**
 * What sources say a material smells like (migration 0015), through real
 * Postgres: the `text[]` descriptors must reach `MaterialDetail.citedOdors`
 * as strings, in the `position` order the seed wrote (not insertion order),
 * and each line's source must join the citation walk right after the maker's
 * description, so its superscript numbers the same source the Sources list
 * shows. The unit suite proves validation and combining; this proves the
 * rows survive the database.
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
const PREFIX = 'cited-odor-it-'
const SLUG = `${PREFIX}material`

async function removeFixtures(): Promise<void> {
  const ids = sql`select id from materials where slug like ${`${PREFIX}%`}`
  await sql`delete from material_cited_odors where material_id in (${ids})`
  await sql`delete from material_usage_guidance where material_id in (${ids})`
  await sql`delete from materials where slug like ${`${PREFIX}%`}`
  await sql`delete from sources where title like ${`${PREFIX}%`}`
}

beforeAll(async () => {
  await removeFixtures()
  await sql.begin(async (tx) => {
    const [identity, house, register, guide] = await tx`
      insert into sources (type, title, accessed_at)
      values
        ('other', ${`${PREFIX}identity`}, now()),
        ('other', ${`${PREFIX}house`}, now()),
        ('other', ${`${PREFIX}register`}, now()),
        ('other', ${`${PREFIX}guidance`}, now())
      returning id`
    const [material] = await tx`
      insert into materials (slug, canonical_name, material_type, identity_source_id)
      values (${SLUG}, 'Cited Odor Fixture', 'synthetic', ${identity.id})
      returning id`
    // Inserted out of order on purpose: the page follows `position`.
    await tx`
      insert into material_cited_odors
        (material_id, position, attribution, quote, descriptors, context, source_id)
      values
        (${material.id}, 1, 'Test Register', 'Fixture-note aroma',
         ${['Fixture-note']}::text[], null, ${register.id}),
        (${material.id}, 0, 'Test House', 'fixture-note, other-note',
         ${['fixture-note', 'other-note']}::text[],
         'at 1.00 % in test solvent', ${house.id})`
    await tx`
      insert into material_usage_guidance (material_id, threshold_note, source_id)
      values (${material.id}, 'Fixture guidance.', ${guide.id})`
  })
})

afterAll(async () => {
  await removeFixtures()
})

describe('cited odors', () => {
  it('reach MaterialDetail in position order, descriptors as strings', async () => {
    const detail = (await loadMaterialForReview(SLUG))?.detail
    expect(
      detail?.citedOdors.map(
        ({ attribution, quote, descriptors, context }) => ({
          attribution,
          quote,
          descriptors,
          context,
        })
      )
    ).toEqual([
      {
        attribution: 'Test House',
        quote: 'fixture-note, other-note',
        descriptors: ['fixture-note', 'other-note'],
        context: 'at 1.00 % in test solvent',
      },
      {
        attribution: 'Test Register',
        quote: 'Fixture-note aroma',
        descriptors: ['Fixture-note'],
        context: null,
      },
    ])
  })

  it('number their sources after the description and before guidance', async () => {
    const detail = (await loadMaterialForReview(SLUG))?.detail
    expect(detail?.sources.map((source) => source.title)).toEqual([
      `${PREFIX}identity`,
      `${PREFIX}house`,
      `${PREFIX}register`,
      `${PREFIX}guidance`,
    ])
    expect(detail?.citedOdors.map((line) => line.sourceId)).toEqual([
      detail?.sources[1].id,
      detail?.sources[2].id,
    ])
  })
})
