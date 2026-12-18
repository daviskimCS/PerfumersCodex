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
// Transactions (the data loader's) run on a client of their own. With
// `max_pipeline` at 0, postgres.js never claims the connection its `begin`
// went to and refuses every transaction with UNSAFE_TRANSACTION; 1 is the
// least that works. Nothing is sent ahead there either: a transaction keeps
// its connection to itself until it ends, and the loader waits for each
// statement's answer.
//
// Connected LAZILY, on first query rather than at import. `next build`
// imports every route module to read its segment config (`export const
// dynamic`), so a module-scope `postgres(env.DATABASE_URL)` would demand a
// database URL at build time — and fail the build wherever secrets are
// absent, which is every CI runner and any preview deploy without them
// configured. Route modules must stay importable without credentials;
// only actually querying needs them.
//
// Few connections, and none kept idle. The pooler admits 200 client
// connections for the whole project, counting every one of every Vercel
// instance. postgres.js opens up to 10 per instance and by default never
// closes an idle one, so twenty warm instances can hold all 200 for as long
// as they live: on 2026-12-17 every page on the site failed with EMAXCONN.
// Without pipelining a busy instance does open every connection it may, so
// the cap is what bounds it: queries past it wait their turn. A connection
// idle for 20 seconds is closed, and none lives past 5 minutes, so a burst
// gives its connections back.
const POOL_OPTIONS = { max: 3, idle_timeout: 20, max_lifetime: 60 * 5 }
const QUERY_OPTIONS = { ...POOL_OPTIONS, prepare: false, max_pipeline: 0 }
const TRANSACTION_OPTIONS = { ...POOL_OPTIONS, prepare: false, max_pipeline: 1 }

type Db = PostgresJsDatabase<typeof schema>

const opened: postgres.Sql[] = []

function connectLazily(options: typeof QUERY_OPTIONS): () => Db {
  let instance: Db | undefined
  return () => {
    if (!instance) {
      const client = postgres(env.DATABASE_URL, options)
      opened.push(client)
      instance = drizzle(client, { schema })
    }
    return instance
  }
}

const forQueries = connectLazily(QUERY_OPTIONS)
const forTransactions = connectLazily(TRANSACTION_OPTIONS)

// A Proxy so callers keep writing `db.select(...)` — the connection is opened
// on the first property access, not when this module is imported.
export const db = new Proxy({} as Db, {
  get: (_target, property, receiver) => {
    if (property === 'transaction') {
      // Bound, because Drizzle reads `this.session`, which through this Proxy
      // is the other client's.
      const own = forTransactions()
      return own.transaction.bind(own)
    }
    return Reflect.get(forQueries(), property, receiver)
  },
})

/**
 * Ends every connection this process opened. For the scripts: one left open
 * keeps the process running after its last query.
 */
export async function closeConnections(): Promise<void> {
  await Promise.all(opened.map((client) => client.end()))
}
