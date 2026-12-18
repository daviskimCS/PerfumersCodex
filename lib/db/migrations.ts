import { sql } from 'drizzle-orm'

import { db } from '@/lib/db'

/**
 * When the newest migration applied to this database was generated: the
 * `created_at` Drizzle's migrator stores, which is the migration's `when` in
 * the journal. Null when no migration has been applied.
 *
 * For `scripts/check-migrations.ts`, which refuses to build code for a
 * database that is behind it.
 */
export async function lastAppliedMigrationAt(): Promise<number | null> {
  const rows = await db.execute<{ last: string | null }>(
    sql`select max(created_at)::text as last from drizzle.__drizzle_migrations`
  )
  const last = rows[0]?.last ?? null
  return last === null ? null : Number(last)
}
