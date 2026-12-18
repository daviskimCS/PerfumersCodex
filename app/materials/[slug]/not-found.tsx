import Link from 'next/link'
import { FileQuestionMark } from 'lucide-react'

import { EmptyState } from '@/components/empty-state'
import { PageLocation } from '@/components/navigation/page-location'
import { Button } from '@/components/ui/button'

// A material address that names nothing published: the page's `notFound()`
// lands here rather than on the site's generic 404, so the reader learns that
// the material is what is missing, and how to look for it. The slug may name
// a material still in review, so nothing here says whether one exists.
//
// No props (a not-found file receives none), so the title comes from the
// page's own `generateMetadata`. No <main>: the root layout owns it.
export default function MaterialNotFound() {
  return (
    <div className="flex flex-1 items-center justify-center px-gutter py-section md:px-gutter-lg">
      <PageLocation name="Material not found" returnable={false} />
      <EmptyState
        headingLevel={1}
        icon={FileQuestionMark}
        title="Material not found"
        description="No published material has this name. Search by another name or its CAS number, or browse what is published."
        action={
          <div className="flex flex-wrap items-center justify-center gap-2">
            <Button asChild variant="outline" size="lg">
              <Link href="/search">Search materials</Link>
            </Button>
            <Button asChild variant="ghost" size="lg">
              <Link href="/materials">Browse all materials</Link>
            </Button>
          </div>
        }
      />
    </div>
  )
}
