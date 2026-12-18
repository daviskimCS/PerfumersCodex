import { spawnSync } from 'node:child_process'
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'

import { drizzle } from 'drizzle-orm/postgres-js'
import { migrate } from 'drizzle-orm/postgres-js/migrator'
import postgres from 'postgres'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { env, sql as server } from './helpers'

/**
 * The data loader (`npm run db:seed`) end to end, on the client it runs on in
 * production. The other suites replace `lib/db` with a client of their own, so
 * none of them saw `max_pipeline: 0` break every transaction (2026-12-15).
 *
 * It gets a database to itself, dropped afterwards: the fixtures rename the
 * eighteen IFRA categories, which are shared rows.
 */
const DATABASE = 'seed_integration_test'

const ROOT = process.cwd()
const FIXTURES = path.join(ROOT, 'scripts/fixtures')

// lib/env.ts refuses an address without the pooler's port, and the local stack
// runs no pooler. It looks for the text anywhere, so the connection's name
// carries it.
const address = new URL(env.databaseUrl)
address.pathname = `/${DATABASE}`
address.search = 'application_name=seed-it:6543'

const database = postgres(address.href, { max: 1, onnotice: () => {} })

/**
 * The loader reads `.env.local` from the folder it runs in, and on the maker's
 * machine that names the live database. From an empty folder it cannot learn
 * that address, whatever goes wrong here.
 */
const emptyFolder = mkdtempSync(path.join(tmpdir(), 'seed-it-'))

/** The real command, in a process that has to end by itself. */
function load() {
  const { status, stdout, stderr } = spawnSync(
    path.join(ROOT, 'node_modules/.bin/tsx'),
    [
      '--tsconfig',
      path.join(ROOT, 'tsconfig.json'),
      path.join(ROOT, 'scripts/seed.ts'),
      FIXTURES,
    ],
    {
      cwd: emptyFolder,
      env: { ...process.env, DATABASE_URL: address.href },
      encoding: 'utf8',
      timeout: 60_000,
    }
  )
  return { status, output: stdout + stderr }
}

/** One row per material: what a second load must leave exactly as it was. */
const stored = () => database`
  select m.slug, m.id, m.updated_at, m.content_hash,
    (select count(*)::int from material_synonyms where material_id = m.id) as synonyms,
    (select count(*)::int from material_usage_limits where material_id = m.id) as limits,
    (select count(*)::int from material_cited_odors where material_id = m.id) as odors,
    (select count(*)::int from landmark_uses where material_id = m.id) as uses,
    (select count(*)::int from material_similarity where material_id = m.id) as similar
  from materials m
  order by m.slug`

beforeAll(async () => {
  await server`drop database if exists ${server(DATABASE)} with (force)`
  await server`create database ${server(DATABASE)}`
  // What the migrations expect of Supabase, beyond the roles the server has.
  await database.unsafe(`
    create schema auth;
    create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql as 'select null::uuid';
  `)
  await migrate(drizzle(database), {
    migrationsFolder: path.join(ROOT, 'db/migrations'),
  })
})

afterAll(async () => {
  await database.end()
  await server`drop database if exists ${server(DATABASE)} with (force)`
  rmSync(emptyFolder, { recursive: true })
})

describe('the data loader', { timeout: 150_000 }, () => {
  it('writes every row of its files, and a second run changes nothing', async () => {
    const first = load()
    expect(first.status, first.output).toBe(0)

    const files = readdirSync(FIXTURES)
      .filter((name) => name.startsWith('test-material-'))
      .sort()
      .map((name) =>
        JSON.parse(readFileSync(path.join(FIXTURES, name), 'utf8'))
      )
    const rows = await stored()
    expect(rows).toMatchObject(
      files.map((file) => ({
        slug: file.slug,
        synonyms: file.synonyms?.length ?? 0,
        limits: file.usage_limits?.length ?? 0,
        odors: file.cited_odors?.length ?? 0,
        uses: file.landmark_uses?.length ?? 0,
        similar: file.similarity?.length ?? 0,
      }))
    )
    const children = await database`
      select slug from families where parent_family_id is not null`
    expect(children).toEqual([{ slug: 'test-subfamily' }])

    // A material's families keep the order of its file, which is what its
    // page leads with. Gamma lists its two against alphabetical order.
    const familyOrder = await database`
      select m.slug, array_agg(f.slug order by mf.position) as families,
        array_agg(mf.position::int order by mf.position) as positions
      from material_families mf
      join materials m on m.id = mf.material_id
      join families f on f.id = mf.family_id
      group by m.slug
      order by m.slug`
    expect(familyOrder).toEqual(
      files.map((file) => ({
        slug: file.slug,
        families: file.families,
        positions: file.families.map((_: string, index: number) => index),
      }))
    )

    const second = load()
    expect(second.status, second.output).toBe(0)
    expect(await stored()).toEqual(rows)
  })

  it('undoes a material whose write fails half-way', async () => {
    const before = await stored()
    // Refuses every new row but keeps the old ones, so the load fails on the
    // first material with a landmark use, after its old rows were deleted.
    await database`
      alter table landmark_uses add constraint refuse_new check (false) not valid`

    const failed = load()
    expect(failed.status, failed.output).toBe(1)
    expect(failed.output).toContain('refuse_new')
    expect(await stored()).toEqual(before)
  })
})
