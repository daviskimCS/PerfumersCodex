/**
 * Refuses to build code for a database that is behind it. Runs before
 * `next build` (package.json).
 *
 * Twice the code that reads a new column or table was deployed before its
 * migration was applied, and every material page failed until it was
 * (migration 0015 on 2026-12-14, migration 0017 on 2026-12-18). Both times a
 * written rule said to apply the migration first. This is that rule as a
 * check: on Vercel, where the build knows which database the deployment will
 * read, a migration in this checkout that the database lacks fails the build.
 * A failed production build leaves the previous deployment serving, so
 * merging too early no longer takes the site down, and a pull request that
 * adds a migration shows a failed deployment until the migration is live.
 *
 * It fails only on what it finds. Everywhere else (CI, a laptop) it does
 * nothing, because `next build` needs no database there. If the database
 * cannot be asked, it warns and lets the build go on: a deploy that fixes an
 * outage must not wait for the database it is fixing.
 */
import journal from '@/db/migrations/meta/_journal.json'
import { closeConnections } from '@/lib/db'
import { lastAppliedMigrationAt } from '@/lib/db/migrations'
import { pendingMigrations } from '@/lib/migrations/pending'

const DEPLOYED = new Set(['production', 'preview'])

async function main(): Promise<void> {
  const target = process.env.VERCEL_ENV
  if (target === undefined || !DEPLOYED.has(target)) {
    console.log('migrations: not a deployment, nothing to check')
    return
  }
  if (!process.env.DATABASE_URL) {
    console.warn('migrations: NOT CHECKED, this build has no DATABASE_URL')
    return
  }

  let lastAppliedAt: number | null
  try {
    lastAppliedAt = await lastAppliedMigrationAt()
  } catch (error) {
    console.warn(
      'migrations: NOT CHECKED, the database did not answer:',
      error instanceof Error ? error.message : error
    )
    return
  }

  const pending = pendingMigrations(journal.entries, lastAppliedAt)
  if (pending.length === 0) {
    console.log(
      `migrations: all ${journal.entries.length} are applied to the database this ${target} deployment reads`
    )
    return
  }

  console.error(
    [
      `migrations: the database this ${target} deployment reads is missing ${pending.join(', ')}.`,
      'This code may read what they add, and every page that does would fail.',
      'Nothing was deployed. Take a backup, run `npm run db:migrate`, then redeploy.',
    ].join('\n')
  )
  process.exitCode = 1
}

main()
  .catch((error: unknown) => {
    console.error(error)
    process.exitCode = 1
  })
  .finally(closeConnections)
