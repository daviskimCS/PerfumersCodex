import type { Metadata } from 'next'
import { cache, Suspense } from 'react'
import { notFound } from 'next/navigation'

import { MaterialArticle } from '@/components/material/material-article'
import { PageLocation } from '@/components/navigation/page-location'
import {
  NoteEditor,
  NoteEditorSkeleton,
  NoteEditorUnavailable,
} from '@/components/note-editor'
import { SaveButton, SaveButtonSkeleton } from '@/components/save-button'
import { getCurrentUserId, isMaterialSaved } from '@/lib/db/bookmarks'
import { getMaterialBySlug } from '@/lib/db/materials'
import { getNote } from '@/lib/db/notes'
import type { MaterialDetail } from '@/lib/types'
import { withReturnPath } from '@/lib/validation/auth'

// Without this, `next build` statically prerenders the route and the DB query
// runs at build time — so the build starts depending on a live database,
// which CI does not have. The deliberate caching pass (cacheLife/cacheTag)
// comes after seeding settles (wave-4.md, wave-specific constraint 3).
export const dynamic = 'force-dynamic'

// generateMetadata and the page body both need the material; React's cache()
// dedupes them to one DB read per request.
const getMaterial = cache(getMaterialBySlug)

interface MaterialRouteProps {
  params: Promise<{ slug: string }>
}

/**
 * Names only what this material's page actually carries: a fixed list would
 * promise IFRA limits, hazards and guidance to search results for materials
 * that have none.
 */
function metaDescription(material: MaterialDetail): string {
  const parts = ['identifiers']
  if (material.origin.length > 0) parts.push('botanical origin')
  if (material.usageLimits.length > 0) parts.push('IFRA limits')
  else if (material.ifraAbsences.length > 0) parts.push('IFRA status')
  if (material.hazards.length > 0) parts.push('GHS hazards')
  if (material.olfactive !== null) parts.push('an olfactive description')
  if (material.citedOdors.length > 0) {
    parts.push('what sources say it smells like')
  }
  if (material.usageGuidance !== null) parts.push('usage guidance')
  const list =
    parts.length === 1
      ? parts[0]
      : `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`
  return `${material.canonicalName} in the Perfumers Codex: cited ${list}.`
}

export async function generateMetadata({
  params,
}: MaterialRouteProps): Promise<Metadata> {
  const { slug } = await params
  const material = await getMaterial(slug)
  // The page owns the 404; this names the tab (see app/families/[slug]),
  // as its not-found.tsx does. Never by the slug: an unpublished material
  // must not be named.
  if (!material) return { title: 'Material not found' }

  const description = metaDescription(material)

  return {
    // Exercises the root layout's title.template ("%s · Perfumers Codex").
    title: material.canonicalName,
    description,
    alternates: { canonical: `/materials/${material.slug}` },
    openGraph: {
      type: 'article',
      title: material.canonicalName,
      description,
      url: `/materials/${material.slug}`,
    },
    twitter: {
      // Inherited from the layout would be enough, but `twitter` here
      // replaces the layout's object wholesale, so the card type is restated
      // (see app/layout.tsx on why not `summary`).
      card: 'summary_large_image',
      title: material.canonicalName,
      description,
    },
  }
}

export default async function MaterialPage({ params }: MaterialRouteProps) {
  const { slug } = await params
  const material = await getMaterial(slug)
  // A wrong slug is a 404, not an error state (docs/architecture.md D4).
  if (!material) notFound()

  // The page itself is `MaterialArticle`, which /about/example draws too.
  // What is the reader's own is wired here and passed in: the save button
  // and the private note, each behind its own Suspense boundary so the
  // session round trip stays off the critical path.
  return (
    <>
      <PageLocation name={material.canonicalName} />
      <MaterialArticle
        material={material}
        save={
          <Suspense fallback={<SaveButtonSkeleton />}>
            <SaveControl materialId={material.id} slug={material.slug} />
          </Suspense>
        }
        note={
          <Suspense fallback={<NoteEditorSkeleton />}>
            <NoteRegion materialId={material.id} />
          </Suspense>
        }
      />
    </>
  )
}

/**
 * Server-side data wiring for the save button (W5-B).
 *
 * Both facts the button renders from are settled here, on the server: whether
 * there is a session (`getUser()`, validated against the auth server, never
 * `getSession()`) and whether this material is already on that user's shelf
 * (read through the Supabase client, so RLS decides what is visible). The
 * client component is handed the answers; it never asks Supabase anything.
 */
async function SaveControl({
  materialId,
  slug,
}: {
  materialId: string
  slug: string
}) {
  let signedIn = false
  let saved = false

  try {
    signedIn = (await getCurrentUserId()) !== null
    if (signedIn) saved = await isMaterialSaved(materialId)
  } catch (error) {
    // A public reference page must survive an auth-service or bookmark hiccup.
    // This degrades one control — to the signed-out link, or to an unsaved
    // button whose save is an idempotent upsert either way — and logs the real
    // failure, rather than throwing the whole cited material page to
    // error.tsx over a feature nobody came here for.
    console.error('[bookmarks] save state unavailable:', error)
  }

  return (
    <SaveButton
      materialId={materialId}
      signInHref={withReturnPath('/login', `/materials/${slug}`)}
      signedIn={signedIn}
      initialSaved={saved}
    />
  )
}

/**
 * Server-side data wiring for the private note (W6-A).
 *
 * Both facts the editor renders from are settled here, on the server: whether
 * there is a session (`getUser()`, validated against the auth server, never
 * `getSession()`) and the note's current text (read through the Supabase
 * client, so RLS decides what is visible — `lib/db/notes.ts` never touches
 * Drizzle, which would bypass RLS). The client component is handed the answers;
 * it never asks Supabase anything.
 *
 * The two failure modes are deliberately not the same failure:
 *
 * - the *session* read failed, so the reader cannot be identified at all → the
 *   region renders nothing, exactly as it would for a signed-out visitor. A
 *   public reference page must survive an auth-service hiccup, and claiming a
 *   note problem to someone who may not even have an account would be noise.
 * - the *note* read failed for a reader we know is signed in → say so. An empty
 *   textarea here would read as "you have no note" and invite them to type over
 *   one that still exists (D4: never catch-and-render-blank).
 */
async function NoteRegion({ materialId }: { materialId: string }) {
  let signedIn = false
  let body: string | null = null
  let unavailable = false

  try {
    signedIn = (await getCurrentUserId()) !== null
    if (signedIn) body = await getNote(materialId)
  } catch (error) {
    console.error('[notes] private note unavailable:', error)
    // True only when the session resolved and the note read is what threw.
    unavailable = signedIn
  }

  if (unavailable) return <NoteEditorUnavailable />

  return (
    <NoteEditor
      materialId={materialId}
      signedIn={signedIn}
      initialBody={body ?? ''}
    />
  )
}
