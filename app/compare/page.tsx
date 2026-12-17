import { cache, Suspense, type ReactNode } from 'react'
import type { Metadata } from 'next'
import Link from 'next/link'
import { Columns2 } from 'lucide-react'

import { CompareSkeleton } from '@/components/compare/compare-skeleton'
import { Comparison } from '@/components/compare/comparison'
import { CompareHeading } from '@/components/compare/heading'
import { PAGE } from '@/components/compare/layout'
import { MaterialChooser } from '@/components/compare/material-chooser'
import { EmptyState } from '@/components/empty-state'
import { Button } from '@/components/ui/button'
import {
  compareHref,
  MAX_COMPARED,
  MIN_COMPARED,
  readCompared,
} from '@/lib/compare/address'
import { getMaterialBySlug, listMaterialNames } from '@/lib/db/materials'
import type { MaterialDetail } from '@/lib/types'

/**
 * Two to four published materials side by side.
 *
 * **The URL is the state**, as on /materials: `?m=iso-e-super,ambroxan` names
 * the columns in order, and adding or removing a material is a visit to
 * another address. A comparison can be shared, kept and gone back to, and
 * nothing about it is stored.
 *
 * Every column is read through `getMaterialBySlug`, the read behind the
 * material's own page, so the review gate and its fingerprint check hold
 * here too. Linked to from material pages, never embedded in one: a material
 * page's fingerprint covers only its own data.
 */

// Reads the database on every request, like every page of published data: a
// prerendered copy would need a database at build time, and would go on
// showing a material after the review gate had hidden it.
export const dynamic = 'force-dynamic'

interface ComparePageProps {
  searchParams: Promise<{ m?: string | string[] }>
}

// generateMetadata and the page body both need the materials; React's cache()
// dedupes them to one read of each per request.
const getMaterial = cache(getMaterialBySlug)

/** The published ones among them, in the order asked for. */
async function getCompared(slugs: string[]): Promise<MaterialDetail[]> {
  const found = await Promise.all(slugs.map((slug) => getMaterial(slug)))
  return found.filter((material) => material !== null)
}

export async function generateMetadata({
  searchParams,
}: ComparePageProps): Promise<Metadata> {
  const { slugs } = readCompared((await searchParams).m)
  const materials = await getCompared(slugs)

  // No `openGraph` of its own in either case: setting one would drop the
  // site's share card (app/families/[slug]/page.tsx).
  if (materials.length < MIN_COMPARED) {
    return {
      title: 'Compare materials',
      description:
        'Put two to four materials from the Perfumers Codex side by side: IFRA limits, typical use, GHS codes and the words their sources use, each with its citation.',
      alternates: { canonical: '/compare' },
    }
  }

  const names = new Intl.ListFormat('en-GB').format(
    materials.map(({ canonicalName }) => canonicalName)
  )
  return {
    title: `${names} compared`,
    description: `${names} side by side: what the Perfumers Codex has on record for their IFRA limits, typical use, GHS codes and the words their sources use, each with its citation.`,
    alternates: {
      // The same materials in another order are the same comparison.
      canonical: compareHref(materials.map(({ slug }) => slug).sort()),
    },
  }
}

export default async function ComparePage({ searchParams }: ComparePageProps) {
  const { slugs, tooMany } = readCompared((await searchParams).m)

  return (
    <div className="py-section">
      <div className={PAGE}>
        <CompareHeading />
      </div>
      {/* No `key`: when the materials change, React holds the old columns
          until the new ones arrive instead of blanking to the skeleton. */}
      <Suspense fallback={<CompareSkeleton columns={slugs.length} />}>
        <Compared slugs={slugs} tooMany={tooMany} />
      </Suspense>
    </div>
  )
}

async function Compared({
  slugs,
  tooMany,
}: {
  slugs: string[]
  tooMany: boolean
}) {
  const [materials, names] = await Promise.all([
    getCompared(slugs),
    listMaterialNames(),
  ])
  const left = slugs.length - materials.length
  const compared = materials.map(({ slug }) => slug)

  const enough = materials.length >= MIN_COMPARED

  return (
    <>
      <div className={PAGE}>
        {left > 0 ? (
          // Names nothing, so the page never confirms what an unpublished
          // slug is.
          <Notice>
            {left === 1
              ? 'One of the materials asked for isn’t published here, so it is left out.'
              : `${left} of the materials asked for aren’t published here, so they are left out.`}
          </Notice>
        ) : null}
        {tooMany ? (
          <Notice>
            No more than four fit side by side, so the rest are left out.
          </Notice>
        ) : null}
        {!enough ? (
          <Chooser names={names} first={materials[0]} />
        ) : materials.length < MAX_COMPARED ? (
          <div className="my-6">
            <MaterialChooser
              names={names.filter(({ slug }) => !compared.includes(slug))}
              compared={compared}
            />
          </div>
        ) : (
          <p className="my-6 text-sm text-muted-foreground">
            Four is as many as fit. Remove one to add another.
          </p>
        )}
      </div>
      {enough ? <Comparison materials={materials} /> : null}
    </>
  )
}

function Notice({ children }: { children: ReactNode }) {
  return (
    <p
      role="status"
      className="mt-6 max-w-measure border-l-2 border-border-strong pl-3 text-sm text-muted-foreground"
    >
      {children}
    </p>
  )
}

function Chooser({
  names,
  first,
}: {
  names: Awaited<ReturnType<typeof listMaterialNames>>
  first: MaterialDetail | undefined
}) {
  if (names.length < MIN_COMPARED) {
    return (
      <EmptyState
        icon={Columns2}
        title="Nothing to compare yet"
        description="A comparison needs at least two published materials. Every entry is reviewed by hand first."
        action={
          <Button asChild variant="outline" size="lg">
            <Link href="/materials">Browse materials</Link>
          </Button>
        }
      />
    )
  }
  return (
    <EmptyState
      icon={Columns2}
      title={
        first === undefined
          ? 'Choose two materials'
          : `Compare ${first.canonicalName} with another`
      }
      description="Then add up to two more. The page’s address keeps the choice, so you can share it."
      action={
        <MaterialChooser
          // Its fields start from the address, so a new address starts them
          // again.
          key={first?.slug}
          names={names}
          compared={first === undefined ? [] : [first.slug]}
        />
      }
    />
  )
}
