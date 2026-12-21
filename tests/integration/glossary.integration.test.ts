import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { listPublishedDefinitions } from '@/lib/db/odor-definitions'
import {
  listDefinitionStatus,
  publishDefinition,
  ReviewError,
  revokeDefinitions,
} from '@/lib/db/review'
import { shortFingerprint } from '@/lib/review/fingerprint'

import { sql } from './helpers'

/**
 * The cited glossary's review gate (migration 0018), through real Postgres:
 * a definition of an odor word reaches a reader only in the exact form the
 * maker published, and anything that changes what the word's list would
 * print of it (the quote, or the source row it cites) hides it again. The
 * unit suite proves the fingerprint and the file's validation; this proves
 * the read and the two writes agree with them.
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

/** Every fixture word and title starts with this, so cleanup never touches real rows. */
const PREFIX = 'glossary-it-'
const WORD = `${PREFIX}word`
const OTHER_WORD = `${PREFIX}other`

async function removeFixtures(): Promise<void> {
  await sql`delete from odor_word_definitions where word like ${`${PREFIX}%`}`
  await sql`delete from sources where title like ${`${PREFIX}%`}`
}

/** The fingerprint `db:review show-word` would print beside one definition. */
async function fingerprintOf(word: string, attribution: string) {
  const status = (await listDefinitionStatus(word)).find(
    ({ stored }) => stored.definition.attribution === attribution
  )
  if (status === undefined) throw new Error(`no definition by ${attribution}`)
  return shortFingerprint(status.stored.fingerprint)
}

const statesOf = async (word: string) =>
  (await listDefinitionStatus(word)).map(({ stored, state }) => [
    stored.definition.attribution,
    state,
  ])

beforeAll(async () => {
  await removeFixtures()
  await sql.begin(async (tx) => {
    const [body, house] = await tx`
      insert into sources (type, title, url, accessed_at)
      values
        ('other', ${`${PREFIX}body`}, 'https://example.com/glossary-it-body', '2026-12-20T00:00:00Z'),
        ('other', ${`${PREFIX}house`}, null, '2026-12-20T00:00:00Z')
      returning id`
    // Inserted out of order on purpose: the list follows `position`.
    await tx`
      insert into odor_word_definitions
        (word, position, term, quote, attribution, credit, source_id)
      values
        (${WORD}, 1, 'Glossary-it-word', 'Test definition two.', 'Test House', null, ${house.id}),
        (${WORD}, 0, 'GLOSSARY-IT-WORD', 'Test definition one.', 'Test Body',
         'Test credit line', ${body.id}),
        (${OTHER_WORD}, 0, 'Glossary-it-other', 'Test definition three.', 'Test Body', null, ${body.id})`
  })
})

afterAll(async () => {
  await removeFixtures()
  await sql.end()
})

describe('the glossary gate', () => {
  it('shows nothing that was only seeded', async () => {
    expect(await listPublishedDefinitions(WORD)).toEqual([])
    expect(await statesOf(WORD)).toEqual([
      ['Test Body', 'awaiting review'],
      ['Test House', 'awaiting review'],
    ])
  })

  it("refuses a fingerprint that is short, wrong, or another word's", async () => {
    const other = await fingerprintOf(OTHER_WORD, 'Test Body')

    await expect(publishDefinition(WORD, 'abc')).rejects.toThrow(ReviewError)
    await expect(publishDefinition(WORD, '0123456789abcdef')).rejects.toThrow(
      /no definition of it has that fingerprint now/
    )
    await expect(publishDefinition(WORD, other)).rejects.toThrow(ReviewError)
    await expect(publishDefinition(`${PREFIX}nobody`, other)).rejects.toThrow(
      /no definition is stored/
    )

    expect(await listPublishedDefinitions(WORD)).toEqual([])
    expect(await listPublishedDefinitions(OTHER_WORD)).toEqual([])
  })

  it('publishes the one definition whose fingerprint was given, with its source', async () => {
    const result = await publishDefinition(
      WORD,
      await fingerprintOf(WORD, 'Test Body')
    )
    expect(result.alreadyPublished).toBe(false)

    expect(await listPublishedDefinitions(WORD)).toEqual([
      {
        word: WORD,
        term: 'GLOSSARY-IT-WORD',
        quote: 'Test definition one.',
        attribution: 'Test Body',
        credit: 'Test credit line',
        source: {
          id: expect.any(String),
          type: 'other',
          title: `${PREFIX}body`,
          url: 'https://example.com/glossary-it-body',
          author: null,
          publishedAt: null,
          accessedAt: '2026-12-20T00:00:00.000Z',
        },
      },
    ])
    // The same source's definition of another word was not published with it.
    expect(await listPublishedDefinitions(OTHER_WORD)).toEqual([])

    const again = await publishDefinition(
      WORD,
      await fingerprintOf(WORD, 'Test Body')
    )
    expect(again.alreadyPublished).toBe(true)
  })

  it("lists a word's two definitions in the file's order once both are published", async () => {
    await publishDefinition(WORD, await fingerprintOf(WORD, 'Test House'))

    expect(
      (await listPublishedDefinitions(WORD)).map(
        (definition) => definition.attribution
      )
    ).toEqual(['Test Body', 'Test House'])
  })

  it('hides a definition when another file rewrites the source it cites', async () => {
    await sql`
      update sources set title = ${`${PREFIX}body, renamed`}
      where title = ${`${PREFIX}body`}`

    expect(
      (await listPublishedDefinitions(WORD)).map(
        (definition) => definition.attribution
      )
    ).toEqual(['Test House'])
    expect(await statesOf(WORD)).toEqual([
      ['Test Body', 'changed since review'],
      ['Test House', 'published'],
    ])

    // Read again and published again, it is back, citing the source as it is.
    await publishDefinition(WORD, await fingerprintOf(WORD, 'Test Body'))
    expect(
      (await listPublishedDefinitions(WORD)).map(
        (definition) => definition.source.title
      )
    ).toEqual([`${PREFIX}body, renamed`, `${PREFIX}house`])
  })

  it('hides a definition whose quote a seed changed, and no other', async () => {
    await sql`
      update odor_word_definitions set quote = 'Test definition two, edited.'
      where word = ${WORD} and attribution = 'Test House'`

    expect(
      (await listPublishedDefinitions(WORD)).map(
        (definition) => definition.attribution
      )
    ).toEqual(['Test Body'])
  })

  it('takes every definition of a word down on revoke', async () => {
    expect(await revokeDefinitions(WORD)).toBe(2)
    expect(await listPublishedDefinitions(WORD)).toEqual([])
    expect(await revokeDefinitions(WORD)).toBe(0)
  })
})
