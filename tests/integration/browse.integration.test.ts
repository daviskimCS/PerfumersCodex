import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { indexOdorWords } from '@/lib/cited-odors'
import { listChemicalClasses } from '@/lib/db/chemical-classes'
import { listFamilies } from '@/lib/db/families'
import { listMaterialsByLimit, listNoStandardNoCodeIds } from '@/lib/db/ifra'
import { listMaterialIds, listMaterials } from '@/lib/db/materials'
import { listQuotedWords } from '@/lib/db/odor-words'

import { sql } from './helpers'

/**
 * The reads behind `/materials`, through real Postgres. Each of them leaves
 * out a material the maker has not reviewed as it stands now; the word, the
 * family and the class narrow one list together; no ids at all match
 * nothing, not everything; and "no Standard, no codes" is only what was
 * looked up and found so. Which words are one word, and what order limits
 * come in, the unit suite proves without a database (lib/cited-odors.test.ts,
 * lib/ifra/limit-order.test.ts).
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
const PREFIX = 'browse-it-'
const FAMILY = `${PREFIX}family`
const OTHER_FAMILY = `${PREFIX}other-family`
const CLASS = `${PREFIX}class`
/** Codes the column allows and IFRA does not use, so no real row has one. */
const CATEGORY = '12C'
const HIDDEN_CATEGORY = '12D'
/** A code GHS does not have, so no real row carries it. */
const HAZARD = 'H999'

interface Fixture {
  name: string
  families: string[]
  inClass: boolean
  /** Percentage by category; none at all means a verified "no Standard". */
  limits: Record<string, number>
  /** No limits and no check either: nobody has looked. */
  unchecked?: boolean
  /** Carries one GHS code. */
  coded?: boolean
  natural?: boolean
  words: string[]
  /** A second quoted line. */
  moreWords?: string[]
  contentHash?: string | null
  reviewedHash?: string | null
  deleted?: boolean
}

const PUBLISHED: Fixture[] = [
  {
    name: 'high',
    families: [FAMILY],
    inClass: true,
    limits: { [CATEGORY]: 10 },
    words: ['fixture-word'],
  },
  {
    // In both families, so a join would list and count it twice.
    name: 'low',
    families: [FAMILY, OTHER_FAMILY],
    inClass: false,
    limits: { [CATEGORY]: 2.5 },
    words: ['Fixture-Word', 'fixture-other'],
  },
  {
    name: 'none',
    families: [FAMILY],
    inClass: true,
    limits: {},
    words: ['fixture-other'],
  },
  // Three that "no Standard, no codes" must leave out, each for one reason.
  // In the other family only, so the lists above stay three long.
  ...[
    { name: 'records-coded', coded: true },
    { name: 'records-natural', natural: true },
    { name: 'records-unchecked', unchecked: true },
    // A Standard, and no code.
    {
      name: 'records-limited',
      limits: { [CATEGORY]: 5 },
      moreWords: ['fixture-second', 'Fixture-Records'],
    },
  ].map((state) => ({
    families: [OTHER_FAMILY],
    inClass: false,
    limits: {},
    words: ['fixture-records'],
    ...state,
  })),
]

/** In every filter, first in every order, and not for readers. */
const HIDDEN: Fixture[] = [
  { name: 'hidden-unreviewed', reviewedHash: null },
  { name: 'hidden-changed-since', reviewedHash: 'before' },
  { name: 'hidden-deleted', deleted: true },
].map((state) => ({
  families: [FAMILY, OTHER_FAMILY],
  inClass: true,
  limits: { [CATEGORY]: 0.001, [HIDDEN_CATEGORY]: 0.001 },
  words: ['fixture-word', 'fixture-hidden'],
  ...state,
}))
// No Standard and no code, and not for readers either.
HIDDEN.push({
  name: 'hidden-records',
  families: [OTHER_FAMILY],
  inClass: false,
  limits: {},
  words: ['fixture-hidden'],
  reviewedHash: null,
})

const slugOf = (name: string) => `${PREFIX}${name}`
const slugs = (rows: { slug: string }[]) => rows.map(({ slug }) => slug)

async function removeFixtures(): Promise<void> {
  const ids = sql`select id from materials where slug like ${`${PREFIX}%`}`
  await sql`delete from material_cited_odors where material_id in (${ids})`
  await sql`delete from material_usage_limits where material_id in (${ids})`
  await sql`delete from material_hazards where material_id in (${ids})`
  await sql`delete from material_ifra_absences where material_id in (${ids})`
  await sql`delete from material_families where material_id in (${ids})`
  await sql`delete from material_chemical_classes where material_id in (${ids})`
  await sql`delete from materials where slug like ${`${PREFIX}%`}`
  await sql`delete from families where slug like ${`${PREFIX}%`}`
  await sql`delete from chemical_classes where slug like ${`${PREFIX}%`}`
  await sql`delete from usage_categories where id in (${CATEGORY}, ${HIDDEN_CATEGORY})`
  await sql`delete from hazard_codes where code = ${HAZARD}`
  await sql`delete from sources where title like ${`${PREFIX}%`}`
}

beforeAll(async () => {
  await removeFixtures()
  await sql.begin(async (tx) => {
    const [source] = await tx`
      insert into sources (type, title, accessed_at)
      values ('other', ${`${PREFIX}source`}, now()) returning id`
    await tx`
      insert into families (slug, name)
      values (${FAMILY}, ${FAMILY}), (${OTHER_FAMILY}, ${OTHER_FAMILY})`
    await tx`
      insert into chemical_classes (slug, name, smarts, description, sort_order)
      values (${CLASS}, 'Fixture class', '[#6]', 'Fixture.', 1)`
    await tx`
      insert into usage_categories (id, name, sort_order)
      values (${CATEGORY}, 'Fixture category', 901),
             (${HIDDEN_CATEGORY}, 'Fixture category, hidden', 902)`
    await tx`
      insert into hazard_codes (code, description, category)
      values (${HAZARD}, 'Fixture hazard', 'Health hazard')`

    for (const fixture of [...PUBLISHED, ...HIDDEN]) {
      const { name, reviewedHash = 'now', deleted = false } = fixture
      const [{ id }] = await tx`
        insert into materials (
          slug, canonical_name, material_type, identity_source_id,
          content_hash, reviewed_hash, reviewed_at, deleted_at
        )
        values (
          ${slugOf(name)}, ${slugOf(name)},
          ${fixture.natural ? 'natural' : 'synthetic'}, ${source.id},
          'now', ${reviewedHash}, ${reviewedHash === null ? null : new Date()},
          ${deleted ? new Date() : null}
        )
        returning id`
      await tx`
        insert into material_families (material_id, family_id)
        select ${id}, id from families where slug = any(${fixture.families})`
      if (fixture.inClass) {
        await tx`
          insert into material_chemical_classes
            (material_id, class_slug, rdkit_version)
          values (${id}, ${CLASS}, 'fixture')`
      }
      await tx`
        insert into material_cited_odors
          (material_id, position, attribution, quote, descriptors, source_id)
        values (${id}, 0, 'Fixture house', ${fixture.words.join(', ')},
                ${fixture.words}::text[], ${source.id})`
      if (fixture.moreWords) {
        await tx`
          insert into material_cited_odors
            (material_id, position, attribution, quote, descriptors, source_id)
          values (${id}, 1, 'Fixture house', ${fixture.moreWords.join(', ')},
                  ${fixture.moreWords}::text[], ${source.id})`
      }
      for (const [category, pct] of Object.entries(fixture.limits)) {
        await tx`
          insert into material_usage_limits
            (material_id, category_id, max_pct, source_id,
             ifra_amendment_version, verified_at)
          values (${id}, ${category}, ${pct}, ${source.id}, '51st', now())`
      }
      if (fixture.coded) {
        await tx`
          insert into material_hazards (material_id, hazard_code, source_id)
          values (${id}, ${HAZARD}, ${source.id})`
      }
      if (Object.keys(fixture.limits).length === 0 && !fixture.unchecked) {
        await tx`
          insert into material_ifra_absences
            (material_id, ifra_amendment_version, source_id, verified_at)
          values (${id}, '51st', ${source.id}, now())`
      }
    }
  })
})

afterAll(async () => {
  await removeFixtures()
})

/** The ids a word stands for, as `/materials?word=` finds them. */
async function idsFor(word: string): Promise<string[]> {
  const words = indexOdorWords(await listQuotedWords())
  return words.find((entry) => entry.word === word)?.materialIds ?? []
}

describe('the materials index', () => {
  it('shows nothing of a material that is not published', async () => {
    const { items, total } = await listMaterials({ familySlug: FAMILY })
    expect(slugs(items)).toEqual(['high', 'low', 'none'].map(slugOf))
    expect(total).toBe(3)
    expect(await listMaterialIds({ familySlug: FAMILY })).toHaveLength(3)

    expect(await idsFor('fixture-word')).toHaveLength(2)
    expect(await idsFor('fixture-hidden')).toEqual([])

    const byLimit = await listMaterialsByLimit({
      familySlug: FAMILY,
      categoryId: CATEGORY,
      page: 1,
    })
    expect(byLimit.total).toBe(3)
    const categories = byLimit.categories.map(({ categoryId }) => categoryId)
    expect(categories).toContain(CATEGORY)
    expect(categories).not.toContain(HIDDEN_CATEGORY)
  })

  it('orders by the limit for one category, with the rest in groups', async () => {
    const { groups, category } = await listMaterialsByLimit({
      familySlug: FAMILY,
      categoryId: CATEGORY,
      page: 1,
    })
    expect(category?.categoryId).toBe(CATEGORY)
    expect(
      groups.map(({ kind, entries }) => [
        kind,
        entries.map(({ material, place }) => [
          material.slug,
          place.kind === 'percentage' ? place.pct : null,
        ]),
      ])
    ).toEqual([
      [
        'percentage',
        [
          [slugOf('low'), 2.5],
          [slugOf('high'), 10],
        ],
      ],
      ['no-standard', [[slugOf('none'), null]]],
    ])
  })

  it('narrows by word, family and class together, and counts to match', async () => {
    const materialIds = await idsFor('fixture-word')

    const both = await listMaterials({ materialIds, classSlug: CLASS })
    expect(slugs(both.items)).toEqual([slugOf('high')])
    // Two families, one material.
    const low = await listMaterials({ materialIds, familySlug: OTHER_FAMILY })
    expect(slugs(low.items)).toEqual([slugOf('low')])
    expect(low.total).toBe(1)
    expect((await listMaterials({ materialIds })).total).toBe(2)

    const families = await listFamilies({ materialIds })
    expect(families.map((row) => [row.slug, row.materialCount])).toEqual([
      [FAMILY, 2],
      [OTHER_FAMILY, 1],
    ])
    const counted = await listChemicalClasses({
      materialIds,
      familySlug: FAMILY,
    })
    expect(counted.find(({ slug }) => slug === CLASS)?.materialCount).toBe(1)
  })

  it('lists under "no Standard, no codes" only what was checked and found so', async () => {
    const fixtures = await sql<{ id: string; slug: string }[]>`
      select id, slug from materials where slug like ${`${PREFIX}%`}`
    const slugById = new Map(fixtures.map(({ id, slug }) => [id, slug]))
    const materialIds = await listNoStandardNoCodeIds()

    // Not the one with a code, the natural, the one nobody looked up, the one
    // with a Standard, or the one that is not published.
    expect(materialIds.flatMap((id) => slugById.get(id) ?? [])).toEqual([
      slugOf('none'),
    ])

    // It narrows with the other filters, and the counts follow.
    const inFamily = await listMaterials({ materialIds, familySlug: FAMILY })
    expect(slugs(inFamily.items)).toEqual([slugOf('none')])
    const elsewhere = await listMaterials({
      materialIds,
      familySlug: OTHER_FAMILY,
    })
    expect(elsewhere.total).toBe(0)
    const families = await listFamilies({ materialIds, classSlug: CLASS })
    expect(families.find(({ slug }) => slug === FAMILY)?.materialCount).toBe(1)
    expect(families.some(({ slug }) => slug === OTHER_FAMILY)).toBe(false)
  })

  it('reads the words of one material in one row, in the order of its lines', async () => {
    const [{ id }] = await sql<{ id: string }[]>`
      select id from materials where slug = ${slugOf('records-limited')}`
    const rows = (await listQuotedWords()).filter(
      ({ materialId }) => materialId === id
    )
    expect(rows).toEqual([
      {
        materialId: id,
        descriptors: ['fixture-records', 'fixture-second', 'Fixture-Records'],
      },
    ])
  })

  it('lists nothing for a word that no source prints', async () => {
    const materialIds = await idsFor('fixture-unheard-of')
    expect(materialIds).toEqual([])
    expect((await listMaterials({ materialIds })).total).toBe(0)
    expect(await listMaterialIds({ materialIds })).toEqual([])
    expect(await listFamilies({ materialIds })).toEqual([])
    const byLimit = await listMaterialsByLimit({
      materialIds,
      categoryId: CATEGORY,
      page: 1,
    })
    expect(byLimit.total).toBe(0)
    expect(byLimit.groups).toEqual([])
  })
})
