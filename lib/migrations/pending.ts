/**
 * Which of this checkout's migrations a database has not had applied.
 *
 * Pure, so the rule is tested without a database. It is the rule Drizzle's
 * own migrator uses: a migration is applied when the newest row of
 * `drizzle.__drizzle_migrations` is at least as new as the migration's `when`
 * in `db/migrations/meta/_journal.json`.
 *
 * A database that is AHEAD of the checkout has nothing pending: an older
 * branch must still build after a newer migration went live, which is why
 * every migration has to leave the code before it working.
 */
export interface JournalEntry {
  tag: string
  when: number
}

export function pendingMigrations(
  journal: readonly JournalEntry[],
  /** `created_at` of the newest applied migration; null when none is. */
  lastAppliedAt: number | null
): string[] {
  return journal
    .filter((entry) => lastAppliedAt === null || entry.when > lastAppliedAt)
    .map((entry) => entry.tag)
}
