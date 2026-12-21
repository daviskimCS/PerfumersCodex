import { Suspense, ViewTransition, type ReactNode } from 'react'
import type { Metadata } from 'next'
import Link from 'next/link'
import { ChevronDown, FlaskConical, SearchX, X } from 'lucide-react'

import {
  FilterBar,
  FilterChips,
  FilterMenu,
} from '@/components/browse/filter-menu'
import { LimitGroups } from '@/components/browse/limit-groups'
import { EmptyState } from '@/components/empty-state'
import { About } from '@/components/fold'
import {
  MaterialCard,
  MaterialCardGrid,
  MaterialCardSkeleton,
  typesDiffer,
} from '@/components/material-card'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import {
  browseHref,
  NO_STANDARD_NO_CODES,
  readBrowseQuery,
  splitByCount,
  type BrowseQuery,
  type BrowseSort,
  type RawSearchParams,
} from '@/lib/browse'
import { indexOdorWords, type IndexedOdorWord } from '@/lib/cited-odors'
import { listChemicalClasses } from '@/lib/db/chemical-classes'
import { getFamilyBySlug, listFamilies } from '@/lib/db/families'
import { listMaterialsByLimit, listNoStandardNoCodeIds } from '@/lib/db/ifra'
import {
  DEFAULT_PAGE_SIZE,
  listMaterialIds,
  listMaterials,
} from '@/lib/db/materials'
import { listQuotedWords } from '@/lib/db/odor-words'
import type { IfraCategory } from '@/lib/ifra/categories'
import { cn } from '@/lib/utils'

/**
 * The browse index (W5-A / P2-H).
 *
 * **The URL is the state.** Sort, the four filters (odor word, olfactive
 * family, structural class and what the IFRA and GHS records hold, which
 * compose) and page all live in
 * `searchParams` and every control is a plain `<Link>`, so a filtered view is
 * a real address: sharable, bookmarkable, crawlable, and working with
 * scripting off. Nothing here fetches on the client. `lib/browse.ts` reads
 * and writes the address.
 *
 * So the IFRA category that the limit sort reads is in the address too. The
 * one a reader keeps for the material pages (`lib/ifra/product-store.ts`)
 * never leaves their browser, and the server cannot order by it.
 */

// Without this Next statically prerenders the segment and the DB query runs at
// build time, so `next build` starts depending on a live database (CI has
// none). The deliberate caching pass (`cacheLife`/`cacheTag`) comes after
// seeding settles — not this wave (wave-4.md, constraint 3).
export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Materials',
  description:
    'Browse every material in the Perfumers Codex by name, by odor word, by olfactive family or by structural class, or in order of IFRA limit.',
}

/** Label for each sort the URL accepts. Order here is the order rendered. */
const SORT_LABELS: Record<BrowseSort, string> = {
  name: 'Name',
  'recently-updated': 'Recently updated',
  limit: 'IFRA limit',
}

const OTHER_VIEWS = [
  { href: '/volatility', label: 'Volatility map' },
  { href: '/odor-map', label: 'Odor map' },
]

/**
 * Deliberately NOT async, and `searchParams` is passed down unawaited.
 *
 * Awaiting the promise here would suspend the page above its own
 * `<Suspense>`, and React would fall back to the nearest ancestor boundary —
 * `app/materials/loading.tsx`, which exists to stand in for the *detail*
 * route. Keeping this function synchronous is what guarantees the index
 * renders its own skeleton and the material page renders the detail one.
 */
export default function MaterialsPage({
  searchParams,
}: {
  searchParams: Promise<RawSearchParams>
}) {
  return (
    <div className="mx-auto w-full max-w-page px-gutter py-section md:px-gutter-lg">
      <h1 className="text-3xl">Materials</h1>
      <p className="mt-3 max-w-measure text-muted-foreground">
        Every published entry, each with its sources.
      </p>

      {/* Static, so it renders with the heading rather than waiting behind the
          Suspense boundary below. Other ways into the same materials;
          each page says what it is. */}
      <ul
        aria-label="Other ways to browse"
        className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm"
      >
        {OTHER_VIEWS.map(({ href, label }) => (
          <li key={href}>
            <Link
              href={href}
              className="text-brand underline underline-offset-4 hover:no-underline"
            >
              {label}
            </Link>
          </li>
        ))}
      </ul>

      {/*
        The data-dependent half sits behind its own boundary rather than
        behind `loading.tsx`. Two reasons, and the second is the important
        one:

        1. the title above renders immediately on a cold load instead of
           waiting for the database;
        2. a segment-level `loading.tsx` here ALSO wraps `/materials/[slug]`
           (Next's loading.js "wraps page.js and any children below it"), so
           the index's skeleton would flash on every material page. See the
           note in loading.tsx — that file is now the material page's shield,
           and this boundary is the index's own skeleton.

        No `key`: on a filter change React holds the current rows until the
        new ones arrive rather than blanking to the skeleton, which is the
        calmer swap for a list that is mostly the same rows reordered.
      */}
      <Suspense fallback={<BrowseSkeleton />}>
        <Browse searchParams={searchParams} />
      </Suspense>
    </div>
  )
}

/* ---------------------------------------------------------------------------
   The data-dependent half
   --------------------------------------------------------------------------- */

async function Browse({
  searchParams,
}: {
  searchParams: Promise<RawSearchParams>
}) {
  const requested = readBrowseQuery(await searchParams)

  // The word and the records asked for decide which materials every other
  // read may count, so those wait for them. With neither, nothing waits. One
  // promise for the two, so neither can fail with nobody listening.
  const reading = Promise.all([
    listQuotedWords().then(indexOdorWords),
    listNoStandardNoCodeIds(),
  ])
  const activeWord =
    requested.word === null
      ? undefined
      : (await reading)[0].find(({ word }) => word === requested.word)
  const wordIds =
    requested.word === null ? null : (activeWord?.materialIds ?? [])
  // A value this page does not know lists nothing, like an unknown family.
  const recordedIds =
    requested.recorded === null
      ? null
      : requested.recorded === NO_STANDARD_NO_CODES
        ? (await reading)[1]
        : []
  const materialIds = inBoth(wordIds, recordedIds)
  const filter = {
    familySlug: requested.family,
    classSlug: requested.class,
    materialIds,
  }
  const narrowedByTaxonomy =
    requested.family !== null || requested.class !== null

  // Each control counts within the other filters, so a number is always what
  // choosing it will list. The words and the records are counted here rather
  // than in SQL, and each needs the ids that the other filters leave.
  const [
    [words, noStandardNoCodes],
    results,
    countedFamilies,
    allClasses,
    idsForWords,
    idsForRecorded,
  ] = await Promise.all([
    reading,
    requested.sort === 'limit'
      ? listMaterialsByLimit({
          ...filter,
          categoryId: requested.category,
          page: requested.page,
        })
      : listMaterials({
          ...filter,
          sort: requested.sort,
          page: requested.page,
          withThumbnails: true,
        }),
    listFamilies({ classSlug: requested.class, materialIds }),
    listChemicalClasses({ familySlug: requested.family, materialIds }),
    narrowedByTaxonomy || recordedIds !== null
      ? listMaterialIds({ ...filter, materialIds: recordedIds })
      : null,
    narrowedByTaxonomy
      ? listMaterialIds({ ...filter, materialIds: wordIds })
      : wordIds,
  ])
  const byLimit = 'groups' in results ? results : null
  const recordedCount = countWithin(noStandardNoCodes, idsForRecorded)

  // A category that no limit is for falls back to another, and the links
  // below follow the one that is shown.
  const query: BrowseQuery = {
    ...requested,
    category: byLimit?.category?.categoryId ?? requested.category,
  }

  // A family the other filters leave nothing in is left out of the row, unless
  // it is the one the reader is filtering by (a shared or edited link).
  const missingFamily =
    query.family !== null &&
    !countedFamilies.some((family) => family.slug === query.family)
      ? await getFamilyBySlug(query.family)
      : null
  const families =
    missingFamily === null
      ? countedFamilies
      : [...countedFamilies, { ...missingFamily, materialCount: 0 }]

  const { total, thumbnails } = results
  const pageCount = Math.max(Math.ceil(total / DEFAULT_PAGE_SIZE), 1)
  const activeFamily = families.find((family) => family.slug === query.family)
  // Undefined for a slug that is not a class at all — the heading then says
  // only what it can vouch for, and the empty state below explains the rest.
  const activeClass = allClasses.find(
    (chemicalClass) => chemicalClass.slug === query.class
  )

  /** What the list holds, in one line. */
  const summary = (
    <>
      {total} {total === 1 ? 'material' : 'materials'}
      {activeFamily === undefined ? null : <> in {activeFamily.name}</>}
      {activeClass === undefined ? null : <> · {activeClass.name}</>}
      {activeWord === undefined ? null : <> · “{activeWord.forms[0]}”</>}
      {query.recorded === NO_STANDARD_NO_CODES ? (
        <> · no IFRA Standard, no GHS codes recorded</>
      ) : null}
      {byLimit === null || byLimit.category === null ? null : (
        <> · IFRA limit for category&nbsp;{byLimit.category.categoryId}</>
      )}
      {pageCount > 1 ? (
        <>
          {' · '}page {query.page} of {pageCount}
        </>
      ) : null}
    </>
  )

  // Under the summary, outside the controls: on a phone those are folded, and
  // the first line here is the one that limits what the list's heading
  // claims, so it is never folded either. How the list is made is method, and
  // waits behind `About` (components/fold.tsx).
  const recordsNote =
    query.recorded === NO_STANDARD_NO_CODES ? (
      <>
        <p className="mt-1 max-w-measure text-sm text-muted-foreground">
          That is what the records hold, not a statement that any of these is
          safe at any dose or free of hazards. Check the current IFRA Standard
          and the supplier&rsquo;s safety data sheet before you formulate.
        </p>
        <About label="How this list is made" className="mt-1">
          <p>
            &ldquo;No IFRA Standard&rdquo; means IFRA&rsquo;s complete index of
            Standards was checked and the material is not in it. A later
            amendment can add one. A material nobody has looked up yet is not
            listed.
          </p>
          <p>
            A GHS hazard code is recorded only when a cited safety data sheet or
            majority classification states it.
          </p>
          <p>
            Naturals are left out, because IFRA&rsquo;s limits on the molecules
            in them still apply.
          </p>
        </About>
      </>
    ) : null

  return (
    <>
      <Controls
        query={query}
        families={families}
        classes={allClasses}
        recordedCount={recordedCount}
        words={wordChoices(words, idsForWords, query.word)}
        activeWord={activeWord}
        categories={byLimit?.categories ?? []}
      />

      {/* Same place, different content: when the sort, a filter or the page
          changes, the old list crossfades into the new one (VIEW
          TRANSITIONS in app/globals.css). The key gives every view its own
          boundary, so a change pairs the old list with the new under the
          shared name instead of patching rows in place, and the pair is what
          animates. The Suspense boundary above still has no key, so the old
          rows hold until the new ones arrive and the crossfade runs between
          two finished lists. `default="none"`: nothing else animates — not
          the first load out of the skeleton, not leaving the page. */}
      <ViewTransition
        key={browseHref(query)}
        name="materials-results"
        share="crossfade"
        default="none"
      >
        {total === 0 || query.page > pageCount ? (
          <EmptyResults query={query} total={total} activeWord={activeWord} />
        ) : 'groups' in results ? (
          // The groups are this list's `h2`s, so its summary is not one.
          <div className="mt-8">
            <p className="text-sm text-muted-foreground">{summary}</p>
            <p className="mt-1 max-w-measure text-sm text-muted-foreground">
              Each limit is cited on its material&rsquo;s page. Check the
              current Standard before you formulate.
            </p>
            {recordsNote}
            <LimitGroups groups={results.groups} thumbnails={thumbnails} />
            <Pagination query={query} pageCount={pageCount} />
          </div>
        ) : (
          <section aria-labelledby="materials-results-heading" className="mt-8">
            <h2
              id="materials-results-heading"
              className="text-sm font-normal text-muted-foreground"
            >
              {summary}
            </h2>
            {recordsNote}

            <MaterialCardGrid className="mt-4">
              {results.items.map((material) => (
                <li key={material.id}>
                  <MaterialCard
                    material={material}
                    structureSvg={thumbnails.get(material.id) ?? null}
                    showType={typesDiffer(results.items)}
                  />
                </li>
              ))}
            </MaterialCardGrid>

            <Pagination query={query} pageCount={pageCount} />
          </section>
        )}
      </ViewTransition>
    </>
  )
}

/** The ids in both lists. Null is no list at all: every material. */
function inBoth(
  one: readonly string[] | null,
  other: readonly string[] | null
): readonly string[] | null {
  if (one === null) return other
  if (other === null) return one
  const kept = new Set(other)
  return one.filter((id) => kept.has(id))
}

/** How many of `ids` the other filters leave, where null leaves them all. */
function countWithin(
  ids: readonly string[],
  left: readonly string[] | null
): number {
  return inBoth(ids, left)?.length ?? 0
}

/** An odor word to filter by, and how many materials that will list. */
interface WordChoice {
  word: string
  /** The form to show it by, which is always one that a source prints. */
  term: string
  count: number
}

/**
 * The words to choose from. One that the other filters leave nothing of is
 * left out, like an empty family or class, unless it is the active one.
 */
function wordChoices(
  words: IndexedOdorWord[],
  materialIds: readonly string[] | null,
  active: string | null
): WordChoice[] {
  const counted = materialIds === null ? null : new Set(materialIds)
  return words
    .map(({ word, forms, materialIds: described }) => ({
      word,
      term: forms[0],
      count:
        counted === null
          ? described.length
          : described.filter((id) => counted.has(id)).length,
    }))
    .filter(({ word, count }) => count > 0 || word === active)
}

/* ---------------------------------------------------------------------------
   Controls — every one of them a link, so the browser does the work
   --------------------------------------------------------------------------- */

/** What the records filter is called wherever it is named. */
const RECORDED_LABEL = 'No IFRA Standard, no GHS codes'

/**
 * One line of menus, then what is chosen (maker's decision 2026-12-20; the
 * rows of every choice that stood open here put some thirty-five buttons
 * between the title and the first material). The same line on a phone, where
 * it wraps to two.
 */
function Controls({
  query,
  families,
  classes,
  recordedCount,
  words,
  activeWord,
  categories,
}: {
  query: BrowseQuery
  families: Awaited<ReturnType<typeof listFamilies>>
  classes: Awaited<ReturnType<typeof listChemicalClasses>>
  /** How many materials the records filter lists, within the other filters. */
  recordedCount: number
  words: WordChoice[]
  /** Undefined when none is chosen, or when no source prints it. */
  activeWord: IndexedOdorWord | undefined
  /** Empty for every sort but the limit's. */
  categories: IfraCategory[]
}) {
  // Empty classes are hidden like empty families: with a small corpus most of
  // the curated list is empty, and a row of "0" links that each lead to an
  // empty page reads as broken. The active class stays, so a shared ?class=
  // link still shows what it is filtering on.
  const visibleClasses = classes.filter(
    (chemicalClass) =>
      chemicalClass.materialCount > 0 || chemicalClass.slug === query.class
  )

  // A value this page does not know is named as it was asked for, so the
  // link that clears it is still there: the empty state below says the rest.
  const chosenWord = activeWord?.forms[0] ?? query.word
  const familyName =
    families.find((family) => family.slug === query.family)?.name ??
    query.family
  const className =
    classes.find((chemicalClass) => chemicalClass.slug === query.class)
      ?.name ?? query.class
  const recordedName =
    query.recorded === NO_STANDARD_NO_CODES ? RECORDED_LABEL : query.recorded

  /** What is chosen, each with the address that drops it alone. */
  const chosen = [
    chosenWord === null
      ? null
      : {
          key: 'word',
          label: `“${chosenWord}”`,
          clear: `Clear the word ${chosenWord}`,
          href: browseHref({ ...query, word: null, page: 1 }),
        },
    familyName === null
      ? null
      : {
          key: 'family',
          label: familyName,
          clear: `Clear the family ${familyName}`,
          href: browseHref({ ...query, family: null, page: 1 }),
        },
    className === null
      ? null
      : {
          key: 'class',
          label: className,
          clear: `Clear the class ${className}`,
          href: browseHref({ ...query, class: null, page: 1 }),
        },
    recordedName === null
      ? null
      : {
          key: 'recorded',
          label: recordedName,
          clear: `Clear ${recordedName}`,
          href: browseHref({ ...query, recorded: null, page: 1 }),
        },
  ].filter((chip) => chip !== null)

  return (
    <div className="mt-8">
      <FilterBar>
        <FilterMenu
          summary={
            <>
              <span className="text-muted-foreground">Sort:</span>{' '}
              {SORT_LABELS[query.sort]}
            </>
          }
        >
          <Choices label="Sort" columns={false}>
            {(Object.keys(SORT_LABELS) as BrowseSort[]).map((sort) => (
              <Choice
                key={sort}
                // Re-sorting from page 4 lands on page 4 of a different
                // order, which is nobody's intent — every control resets to
                // page 1.
                href={browseHref({ ...query, sort, page: 1 })}
                active={sort === query.sort}
              >
                {SORT_LABELS[sort]}
              </Choice>
            ))}
          </Choices>
        </FilterMenu>

        {categories.length > 0 ? (
          <CategoryMenu query={query} categories={categories} />
        ) : null}

        {words.length > 0 || query.word !== null ? (
          <WordMenu query={query} words={words} chosen={chosenWord} />
        ) : null}

        {families.length > 0 ? (
          <FilterMenu
            active={familyName !== null}
            summary={<Named name="Family" chosen={familyName} />}
          >
            <Choices label="Family">
              {families.map((family) => (
                <Choice
                  key={family.slug}
                  href={browseHref({ ...query, family: family.slug, page: 1 })}
                  active={family.slug === query.family}
                >
                  {family.name}
                  <Count value={family.materialCount} />
                </Choice>
              ))}
            </Choices>
          </FilterMenu>
        ) : null}

        {/* The structural axis, beside the olfactive one rather than nested in
            it: the two are independent and compose, so a reader can hold both
            ("woody" AND "macrocyclic") and drop either without losing the
            other. */}
        {visibleClasses.length > 0 ? (
          <FilterMenu
            active={className !== null}
            summary={<Named name="Class" chosen={className} />}
          >
            <Choices label="Class">
              {visibleClasses.map((chemicalClass) => (
                <Choice
                  key={chemicalClass.slug}
                  href={browseHref({
                    ...query,
                    class: chemicalClass.slug,
                    page: 1,
                  })}
                  active={chemicalClass.slug === query.class}
                >
                  {chemicalClass.name}
                  <Count value={chemicalClass.materialCount} />
                </Choice>
              ))}
            </Choices>
          </FilterMenu>
        ) : null}

        {/* What the IFRA and GHS records hold, as their own words for it: "No
            Standard" and "none recorded" are what a material's page prints.
            Never "safe", "unrestricted" or "clean": the list's own line (under
            its summary, outside these menus) says that it is none of those.
            Left out when it would list nothing, like an empty family. */}
        {recordedCount > 0 || query.recorded !== null ? (
          <FilterMenu
            active={recordedName !== null}
            summary={<Named name="More" chosen={recordedName} />}
          >
            <p className="px-2.5 pb-1 text-2xs tracking-wide text-muted-foreground uppercase">
              What the records hold
            </p>
            <Choices label="What the records hold" columns={false}>
              <Choice
                href={browseHref({
                  ...query,
                  recorded: NO_STANDARD_NO_CODES,
                  page: 1,
                })}
                active={query.recorded === NO_STANDARD_NO_CODES}
              >
                {RECORDED_LABEL}
                <Count value={recordedCount} />
              </Choice>
            </Choices>
          </FilterMenu>
        ) : null}
      </FilterBar>

      {chosen.length === 0 ? null : (
        <FilterChips>
          {chosen.map(({ key, label, clear, href }) => (
            <li key={key} className="max-w-full min-w-0">
              <Button
                asChild
                variant="secondary"
                size="lg"
                className="max-w-full min-w-0 shrink"
              >
                <Link href={href} scroll={false} aria-label={clear}>
                  <span className="min-w-0 truncate">{label}</span>
                  <X aria-hidden="true" className="text-muted-foreground" />
                </Link>
              </Button>
            </li>
          ))}
          {chosen.length < 2 ? null : (
            <li>
              <Link
                href={browseHref({
                  ...query,
                  word: null,
                  family: null,
                  class: null,
                  recorded: null,
                  page: 1,
                })}
                scroll={false}
                className="rounded-md px-1.5 py-1 text-sm text-brand underline underline-offset-4 outline-none hover:no-underline focus-visible:ring-3 focus-visible:ring-ring"
              >
                Clear all
              </Link>
            </li>
          )}
        </FilterChips>
      )}

      {/* Part of the filter, not decoration. It says which printed forms
          count as the word, and whose words they are: above a list of
          materials they would otherwise read as this site's description of
          them. */}
      {activeWord === undefined ? null : (
        <p className="mt-2 max-w-measure text-sm text-muted-foreground">
          Materials whose cited sources print {anyOf(activeWord.forms)}. The
          words are the sources&rsquo; own, not this site&rsquo;s description.
        </p>
      )}
    </div>
  )
}

/** A menu's name, and for a listener what is chosen in it. */
function Named({ name, chosen }: { name: string; chosen: string | null }) {
  return (
    <>
      {name}
      {chosen === null ? null : <span className="sr-only">: {chosen}</span>}
    </>
  )
}

/** A menu's choices, one to a line, in columns where there is room. */
function Choices({
  label,
  columns = true,
  children,
}: {
  label: string
  /** False for a list too short to need them. */
  columns?: boolean
  children: ReactNode
}) {
  return (
    <ul
      aria-label={label}
      className={cn(
        'grid gap-x-6',
        columns ? 'sm:grid-cols-2 lg:grid-cols-3' : 'max-w-sm'
      )}
    >
      {children}
    </ul>
  )
}

function Choice({
  href,
  active,
  children,
}: {
  href: string
  active: boolean
  children: ReactNode
}) {
  return (
    <li>
      {/* aria-current="true" rather than "page": these change the current
          view, they are not links to a different page of the site. They stay
          put (`scroll={false}`): the list they change is right below. */}
      <Link
        href={href}
        scroll={false}
        aria-current={active ? 'true' : undefined}
        className="flex items-center justify-between gap-3 rounded-lg px-2.5 py-2 text-sm outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring focus-visible:ring-inset aria-[current]:bg-secondary aria-[current]:font-medium"
      >
        {children}
      </Link>
    </li>
  )
}

/**
 * The product category the limits are for. IFRA's code and its whole name for
 * it, in IFRA's order: nobody knows by heart what "5C" covers.
 */
function CategoryMenu({
  query,
  categories,
}: {
  query: BrowseQuery
  categories: IfraCategory[]
}) {
  const name = categories.find(
    ({ categoryId }) => categoryId === query.category
  )?.categoryName

  return (
    <FilterMenu
      summary={
        <>
          <span className="text-muted-foreground">Limit for:</span>{' '}
          <span className="sr-only">IFRA category </span>
          {query.category}
          {name === undefined ? null : ` · ${name}`}
        </>
      }
    >
      <ul aria-label="IFRA product category" className="gap-x-6 md:columns-2">
        {categories.map(({ categoryId, categoryName }) => (
          <li key={categoryId} className="break-inside-avoid">
            <Link
              href={browseHref({ ...query, category: categoryId, page: 1 })}
              scroll={false}
              prefetch={false}
              aria-current={categoryId === query.category ? 'true' : undefined}
              className="grid grid-cols-[2.5rem_minmax(0,1fr)] rounded-lg px-2.5 py-2 text-sm outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring focus-visible:ring-inset aria-[current]:bg-secondary"
            >
              <span className="font-mono text-muted-foreground">
                {categoryId}
              </span>
              <span>{categoryName}</span>
            </Link>
          </li>
        ))}
      </ul>
    </FilterMenu>
  )
}

/**
 * The odor words: there are a few for every material, so the menu leads with
 * the ones that list the most materials and folds the long tail under them
 * (`splitByCount`).
 *
 * Its first line says whose words they are, here and under the chips once
 * one is chosen: above a list of materials they would otherwise read as this
 * site's description of them.
 */
function WordMenu({
  query,
  words,
  chosen,
}: {
  query: BrowseQuery
  words: WordChoice[]
  /** The word chosen, by a form some source prints, or as it was asked for. */
  chosen: string | null
}) {
  const { first, rest } = splitByCount(words)
  const wordLink = ({ word, term, count }: WordChoice) => (
    <FilterLink
      key={word}
      href={browseHref({ ...query, word, page: 1 })}
      active={word === query.word}
      prefetch={false}
    >
      {term}
      <Count value={count} />
    </FilterLink>
  )

  return (
    <FilterMenu
      active={chosen !== null}
      summary={<Named name="Word" chosen={chosen} />}
    >
      <p className="max-w-measure text-sm text-muted-foreground">
        What published sources say a material smells like, in their words, not
        this site&rsquo;s.
      </p>
      <ul aria-label="Word" className="mt-2 flex flex-wrap items-center gap-1">
        {first.map(wordLink)}
      </ul>
      {rest.length === 0 ? null : (
        <details className="disclosure group/rest mt-2">
          <summary className="inline-flex cursor-pointer list-none items-center gap-1.5 rounded-md py-1 text-sm text-brand underline underline-offset-4 outline-none hover:no-underline focus-visible:ring-3 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
            {rest.length} more {rest.length === 1 ? 'word' : 'words'}, used for
            fewer materials
            <ChevronDown
              aria-hidden="true"
              className="disclosure-marker size-4 shrink-0 group-open/rest:rotate-180"
            />
          </summary>
          <div className="pt-2">
            <ul
              aria-label="More words"
              className="flex flex-wrap items-center gap-1"
            >
              {rest.map(wordLink)}
            </ul>
          </div>
        </details>
      )}
    </FilterMenu>
  )
}

const EITHER = new Intl.ListFormat('en-GB', { type: 'disjunction' })

/** “musk”, “musky” or “slightly musk”. */
function anyOf(forms: string[]): string {
  return EITHER.format(forms.map((form) => `“${form}”`))
}

/** How many materials a choice lists. Sighted shorthand: the list says it. */
function Count({ value }: { value: number }) {
  return (
    <span aria-hidden="true" className="text-muted-foreground tabular-nums">
      {value}
    </span>
  )
}

function FilterLink({
  href,
  active,
  prefetch,
  children,
}: {
  href: string
  active: boolean
  /** False where a fold opens on a hundred of these at once. */
  prefetch?: false
  children: ReactNode
}) {
  return (
    <li>
      {/* The highlight fades from the old option to the new one as the list
          crossfades below it. Plain CSS on purpose, not a view transition:
          an element named in a view transition is skipped by hit-testing
          while it runs, and these are the links a reader clicks in quick
          succession. Colours only, so the focus ring still appears at once;
          with reduced motion, nothing fades. */}
      <Button
        asChild
        variant={active ? 'secondary' : 'ghost'}
        size="lg"
        className="transition-none motion-safe:transition-colors motion-safe:duration-200"
      >
        {/* aria-current="true" rather than "page": these change the current
            view, they are not links to a different page of the site. */}
        {/* Stay put: these sit right above the list, and jumping back to the
            top left a phone looking at the introduction, with the changed
            list a screen below and no sign that anything had happened. */}
        <Link
          href={href}
          scroll={false}
          prefetch={prefetch}
          aria-current={active ? 'true' : undefined}
        >
          {children}
        </Link>
      </Button>
    </li>
  )
}

function Pagination({
  query,
  pageCount,
}: {
  query: BrowseQuery
  pageCount: number
}) {
  if (pageCount <= 1) return null

  const previous = query.page > 1 ? query.page - 1 : null
  const next = query.page < pageCount ? query.page + 1 : null

  return (
    <nav
      aria-label="Pagination"
      className="mt-10 flex items-center justify-between gap-4 border-t border-border pt-6"
    >
      {/* Empty spans hold the ends of the row so the page counter stays
          centred whether or not both links exist. */}
      {previous === null ? (
        <span />
      ) : (
        <Button asChild variant="outline" size="lg">
          <Link href={browseHref({ ...query, page: previous })} rel="prev">
            Previous
          </Link>
        </Button>
      )}

      <p className="text-sm text-muted-foreground tabular-nums">
        Page {query.page} of {pageCount}
      </p>

      {next === null ? (
        <span />
      ) : (
        <Button asChild variant="outline" size="lg">
          <Link href={browseHref({ ...query, page: next })} rel="next">
            Next
          </Link>
        </Button>
      )}
    </nav>
  )
}

/* ---------------------------------------------------------------------------
   The ways this list can be empty — all through the one EmptyState
   --------------------------------------------------------------------------- */

function EmptyResults({
  query,
  total,
  activeWord,
}: {
  query: BrowseQuery
  total: number
  activeWord: IndexedOdorWord | undefined
}) {
  // Past the last page. Reachable only by editing the URL, but a blank grid
  // there would look like a broken filter.
  if (total > 0) {
    return (
      <EmptyState
        className="mt-6"
        icon={SearchX}
        title="Nothing on this page"
        description="This page number is past the end of the list."
        action={
          <Button asChild variant="outline" size="lg">
            <Link href={browseHref({ ...query, page: 1 })}>
              Back to the first page
            </Link>
          </Button>
        }
      />
    )
  }

  // A word no published material's sources print. First, because then no
  // other filter is the reason. An unknown word is never matched to a near
  // one: which words belong together is the maker's list (lib/odor-words.ts).
  if (query.word !== null && activeWord === undefined) {
    return (
      <EmptyState
        className="mt-6"
        icon={SearchX}
        title="No source here uses that word"
        description={`No cited source of a published material prints “${query.word}”. Words are matched whole, as sources print them, and the menu above lists every one.`}
        action={
          <Button asChild variant="outline" size="lg">
            <Link href={browseHref({ ...query, word: null, page: 1 })}>
              Clear this word
            </Link>
          </Button>
        }
      />
    )
  }

  // A value of `?recorded=` this page does not have. Reachable only by editing
  // the URL, and never widened to the whole list.
  if (query.recorded !== null && query.recorded !== NO_STANDARD_NO_CODES) {
    return (
      <EmptyState
        className="mt-6"
        icon={SearchX}
        title="No such filter"
        description="The address asks for a filter this page does not have. The ones it has are listed above."
        action={
          <Button asChild variant="outline" size="lg">
            <Link href={browseHref({ ...query, recorded: null, page: 1 })}>
              Clear it
            </Link>
          </Button>
        }
      />
    )
  }

  // A word that sources do print, about materials the other filters leave
  // out. Dropping those is what brings the list back.
  if (activeWord !== undefined) {
    return (
      <EmptyState
        className="mt-6"
        icon={SearchX}
        title="No materials match every filter"
        description={`Sources print “${activeWord.forms[0]}” about other published materials, but not about any that the other filters chosen above leave.`}
        action={
          <Button asChild variant="outline" size="lg">
            <Link
              href={browseHref({
                ...query,
                recorded: null,
                family: null,
                class: null,
                page: 1,
              })}
            >
              Show every material with this word
            </Link>
          </Button>
        }
      />
    )
  }

  // The records before the class and the family: clearing them drops back to
  // the family and class the reader chose.
  if (query.recorded !== null) {
    return (
      <EmptyState
        className="mt-6"
        icon={SearchX}
        title="No materials match every filter"
        description="No published material has both no IFRA Standard and no GHS hazard codes recorded, at least not with the other filters applied."
        action={
          <Button asChild variant="outline" size="lg">
            <Link href={browseHref({ ...query, recorded: null, page: 1 })}>
              Clear this filter
            </Link>
          </Button>
        }
      />
    )
  }

  // Class before family when both are set. Either message would be half-true
  // for a two-filter view, so the tie goes to the action that recovers the
  // most: clearing the class drops back to the family the reader chose, while
  // clearing the family would leave them staring at the class that emptied
  // the list. An unknown class slug lands here too — it matches nothing, and
  // "empty" is the honest answer rather than silently widening the corpus.
  if (query.class !== null) {
    return (
      <EmptyState
        className="mt-6"
        icon={SearchX}
        title="No materials in this class"
        description="Nothing published carries this structure — at least not with the other filters applied."
        action={
          <Button asChild variant="outline" size="lg">
            <Link href={browseHref({ ...query, class: null, page: 1 })}>
              Clear this class
            </Link>
          </Button>
        }
      />
    )
  }

  // A filter that matches nothing — an empty family, or a slug that is not a
  // family at all. Both are the same thing to a reader: this view is empty.
  if (query.family !== null) {
    return (
      <EmptyState
        className="mt-6"
        icon={SearchX}
        title="No materials in this family"
        description="Nothing has been published under this family yet. The families with entries are listed above."
        action={
          <Button asChild variant="outline" size="lg">
            <Link href={browseHref({ ...query, family: null, page: 1 })}>
              Show all materials
            </Link>
          </Button>
        }
      />
    )
  }

  // The honest state of a reference that is still being written — the corpus
  // is curated by hand and simply has no published entries yet.
  return (
    <EmptyState
      className="mt-6"
      icon={FlaskConical}
      title="The reference is being curated"
      description="Every entry is researched from primary sources and reviewed by hand before it's published, and the first materials haven't been published yet. Check back soon."
    />
  )
}

/* ---------------------------------------------------------------------------
   Skeleton — matches Browse block for block so the swap does not jump
   --------------------------------------------------------------------------- */

function BrowseSkeleton() {
  return (
    <>
      {/* On a phone, the closed "Filters" line (FiltersFold, h-12). */}
      <div className="mt-8 flex h-12 items-center border-y border-border md:hidden">
        <Skeleton className="h-4 w-20" />
      </div>
      <div className="mt-8 flex flex-col gap-4 border-y border-border py-4 max-md:hidden">
        {/* Five control rows — sort, word, family, class, recorded: a label
            (text-2xs → 1rem) plus buttons at h-9. */}
        {Array.from({ length: 5 }, (_, row) => (
          <div key={row} className="flex flex-wrap items-center gap-3">
            <Skeleton className="h-4 w-12" />
            <Skeleton className="h-9 w-24" />
            <Skeleton className="h-9 w-32" />
          </div>
        ))}
      </div>

      <div className="mt-8">
        {/* The "N materials" line (text-sm → 1.25rem). */}
        <Skeleton className="h-5 w-40 max-w-full" />
        <MaterialCardGrid className="mt-4">
          {Array.from({ length: 6 }, (_, card) => (
            <li key={card}>
              <MaterialCardSkeleton />
            </li>
          ))}
        </MaterialCardGrid>
      </div>
    </>
  )
}
