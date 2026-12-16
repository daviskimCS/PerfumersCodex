import { drizzle, type PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'

import * as schema from '@/db/schema'
import { env } from '@/lib/env'

// Pooled connection (port 6543, transaction mode): prepared statements
// don't survive transaction-mode pooling, so prepare must stay off.
//
// Boundary rule: this client connects as the postgres role and BYPASSES RLS.
// Editorial/public data only. User-owned tables (bookmarks, notes) must go
// through the Supabase client (lib/supabase/) so RLS is enforced.
//
// No pipelining either. With every connection busy, postgres.js sends the next
// query down one of them without waiting for its answer, and the transaction
// pooler can lose a query sent that way: no error, no timeout, and the page
// waits for good. Ten material pages opened at once did it on nearly every
// try, which is what a list of prefetched links amounts to; with 0, queries
// wait for a free connection, and 50 rounds of the same load all finished.
// (1 still lets a second query through.) Checked 2026-12-15, postgres 3.4.9
// against the live pooler. `max_pipeline` works but is missing from the
// package's types, hence the variable rather than an inline literal.
//
// Connected LAZILY, on first query rather than at import. `next build`
// imports every route module to read its segment config (`export const
// dynamic`), so a module-scope `postgres(env.DATABASE_URL)` would demand a
// database URL at build time — and fail the build wherever secrets are
// absent, which is every CI runner and any preview deploy without them
// configured. Route modules must stay importable without credentials;
// only actually querying needs them.
const POOL_OPTIONS = { prepare: false, max_pipeline: 0 }

type Db = PostgresJsDatabase<typeof schema>

let instance: Db | undefined

function connect(): Db {
  if (!instance) {
    instance = drizzle(postgres(env.DATABASE_URL, POOL_OPTIONS), { schema })
  }
  return instance
}

// A Proxy so callers keep writing `db.select(...)` — the connection is opened
// on the first property access, not when this module is imported.
export const db = new Proxy({} as Db, {
  get: (_target, property, receiver) =>
    Reflect.get(connect(), property, receiver),
})
