import type { Metadata } from 'next'
import Link from 'next/link'
import { Search, SearchX } from 'lucide-react'

import { EmptyState } from '@/components/empty-state'
import { LEGAL_CONTACT_EMAIL } from '@/components/legal/legal-page'
import { SearchResultReason } from '@/components/search-result-reason'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { listMaterials } from '@/lib/db/materials'
import { searchMaterials } from '@/lib/search'

/**
 * The server-rendered results page (W4-B / P2-F).
 *
 * This is the sharable, no-JS half of search: `/search?q=…` is a real URL that
 * can be pasted into a message, and the form below is a plain GET form, so the
 * page works with scripting off. The palette in the header is the fast path,
 * not the only one — both call the same `searchMaterials` pipeline, so they can
 * never disagree about ranking.
 */

// Without this Next statically prerenders the segment and the DB query runs at
// build time, so `next build` starts depending on a live database (CI has
// none). The deliberate caching pass (`cacheLife`/`cacheTag`) comes after
// seeding settles — not this wave.
export const dynamic = 'force-dynamic'

/** Mirrors the cap in `app/api/search/route.ts` so both entry points agree. */
const MAX_QUERY_LENGTH = 200

type SearchPageProps = {
  searchParams: Promise<{ q?: string | string[] }>
}

/** `?q=a&q=b` is not a thing a person types; take the first and move on. */
function readQuery(params: { q?: string | string[] }): string {
  const raw = Array.isArray(params.q) ? (params.q[0] ?? '') : (params.q ?? '')
  return raw.slice(0, MAX_QUERY_LENGTH).trim()
}

export async function generateMetadata({
  searchParams,
}: SearchPageProps): Promise<Metadata> {
  const query = readQuery(await searchParams)

  return {
    title: query === '' ? 'Search' : `Search: ${query}`,
    description:
      'Search the Perfumers Codex by name, trade name, or CAS number.',
    // A result page per query string is an unbounded set of thin pages. The
    // material pages are what belongs in an index.
    robots: { index: false },
  }
}

export default async function SearchPage({ searchParams }: SearchPageProps) {
  const query = readQuery(await searchParams)

  // An empty or whitespace-only query never reaches the database. (The
  // pipeline guards this too — belt and braces at the page boundary.)
  const [results, examples] = await Promise.all([
    query === '' ? [] : searchMaterials(query),
    query === '' ? exampleQueries() : [],
  ])

  return (
    <div className="mx-auto w-full max-w-page px-gutter py-section md:px-gutter-lg">
      <h1 className="text-3xl">Search</h1>

      {/*
        A plain GET form: no client JS, no server action, nothing to validate
        beyond what the pipeline already normalizes — so no Zod schema (D6 is
        about forms that mutate). `key` remounts it after a client-side
        navigation so the field shows the query actually being displayed.
      */}
      <form
        key={query}
        action="/search"
        method="get"
        role="search"
        className="mt-6 flex w-full max-w-measure items-center gap-2"
      >
        <div className="relative min-w-0 flex-1">
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            type="search"
            name="q"
            defaultValue={query}
            maxLength={MAX_QUERY_LENGTH}
            placeholder="Search materials"
            aria-label="Search materials"
            autoComplete="off"
            spellCheck={false}
            className="h-9 pl-8"
          />
        </div>
        <Button type="submit" variant="outline" size="lg">
          Search
        </Button>
      </form>

      {query === '' ? (
        <EmptyState
          icon={Search}
          title="Search the reference"
          description="Look a material up by canonical name, trade name, IUPAC name, supplier name, CAS number, olfactive family, or a word its sources use for the smell."
          action={
            <div className="flex flex-col items-center gap-6">
              {examples.length === 0 ? null : (
                <div className="flex flex-col items-center gap-2">
                  <p className="text-xs text-muted-foreground">Try one:</p>
                  <ul className="flex flex-wrap justify-center gap-2">
                    {examples.map((example) => (
                      <li key={example}>
                        <Link
                          href={`/search?q=${encodeURIComponent(example)}`}
                          className="inline-flex h-7 items-center rounded-full border border-border bg-surface px-3 text-sm transition-colors hover:border-border-strong hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring focus-visible:outline-none"
                        >
                          {example}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              <Button asChild variant="outline" size="lg">
                <Link href="/materials">Browse all materials</Link>
              </Button>
            </div>
          }
        />
      ) : results.length === 0 ? (
        /*
          No guessed spellings: a guessed suggestion in a citation-driven
          reference is worse than none. The zero-result rows in
          `search_queries` are the improvement loop, and the mail link lets a
          reader ask for the material outright.
        */
        <EmptyState
          icon={SearchX}
          title={`No results for “${query}”`}
          description="No published material matches. It may not be published yet, or try another name or its CAS number."
          action={
            <div className="flex flex-wrap items-center justify-center gap-2">
              <Button asChild variant="outline" size="lg">
                <a
                  href={`mailto:${LEGAL_CONTACT_EMAIL}?subject=${encodeURIComponent(`Ask for a material: ${query}`)}`}
                >
                  Ask for this material
                </a>
              </Button>
              <Button asChild variant="ghost" size="lg">
                <Link href="/materials">Browse all materials</Link>
              </Button>
            </div>
          }
        />
      ) : (
        <section aria-labelledby="search-results-heading" className="mt-10">
          <h2
            id="search-results-heading"
            className="text-sm font-normal text-muted-foreground"
          >
            {results.length} {results.length === 1 ? 'result' : 'results'} for{' '}
            <span className="text-foreground">“{query}”</span>
          </h2>

          <ul className="mt-4 divide-y divide-border border-y border-border">
            {results.map((result) => (
              <li key={result.id}>
                <Link
                  href={`/materials/${result.slug}`}
                  className="flex flex-wrap items-baseline gap-x-4 gap-y-0.5 py-3"
                >
                  <span className="min-w-0 flex-1">
                    <span className="underline underline-offset-4 hover:no-underline">
                      {result.canonicalName}
                    </span>
                    {/* Naturals carry none, so its absence is not a gap. */}
                    {result.casNumber === null ? null : (
                      <span className="ml-3 font-mono text-xs text-muted-foreground">
                        CAS {result.casNumber}
                      </span>
                    )}
                  </span>
                  <SearchResultReason result={result} casShown />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}

/**
 * Something to click on an empty search page, taken from what is published
 * right now (so no example ever leads to "no results"): the three most
 * recently updated names and the first one's CAS number, which shows that a
 * CAS search works. Empty until something is published.
 */
async function exampleQueries(): Promise<string[]> {
  const { items } = await listMaterials({
    sort: 'recently-updated',
    page: 1,
    pageSize: 3,
  })
  const cas = items.find((material) => material.casNumber !== null)?.casNumber
  return [
    ...items.map((material) => material.canonicalName),
    ...(cas ? [cas] : []),
  ]
}
