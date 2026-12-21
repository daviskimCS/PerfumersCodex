import { MaterialSkeleton } from '@/components/material/material-skeleton'
import { Skeleton } from '@/components/ui/skeleton'

/**
 * The `/about/example` loading boundary (docs/architecture.md D4). The page's
 * read streams behind the same material skeleton, so this shows only while a
 * navigation waits for the server's first byte. It claims the page's real
 * layout: title, one line of lead and the row of About links, then a
 * material page without the reader's save button and note. Heights follow
 * the type scale in globals.css (text-3xl is h-9, text-lg h-8, text-sm h-5).
 */
export default function AboutExampleLoading() {
  return (
    <>
      <div className="mx-auto w-full max-w-page px-gutter pt-section pb-10 md:px-gutter-lg">
        <div className="max-w-measure">
          <Skeleton className="h-9 w-96 max-w-full" />
          <Skeleton className="mt-8 h-8 w-full" />
          <Skeleton className="mt-8 h-5 w-full" />
        </div>
      </div>
      <MaterialSkeleton reader={false} />
    </>
  )
}
