import { Skeleton } from '@/components/ui/skeleton'

/**
 * The `/about/reading` loading boundary (docs/architecture.md D4). The page's one
 * database read streams behind its own fallback, so this shows only while a
 * navigation waits for the server's first byte. It claims the page's real
 * layout: title and lead, the "On this page" column (a single row on a
 * phone), and the first sections as a heading over lines of text. Heights
 * follow the type scale in globals.css (text-3xl is h-9, text-lg h-8, text-xl
 * h-7, body h-5).
 */
export default function AboutLoading() {
  return (
    <div className="mx-auto w-full max-w-page px-gutter py-section md:px-gutter-lg">
      <div className="mb-14 max-w-measure">
        <Skeleton className="h-9 w-96 max-w-full" />
        <Skeleton className="mt-8 h-8 w-full" />
        <Skeleton className="mt-1.5 h-8 w-full" />
        <Skeleton className="mt-1.5 h-8 w-2/3" />
        <Skeleton className="mt-8 h-5 w-80 max-w-full" />
      </div>

      <div className="md:grid md:grid-cols-[9rem_minmax(0,1fr)] md:gap-12">
        <div className="mb-10 flex gap-5 md:mb-0 md:flex-col md:gap-2">
          {Array.from({ length: 6 }, (_, row) => (
            <Skeleton key={row} className="h-5 w-20 shrink-0 md:w-28" />
          ))}
        </div>

        <div className="max-w-measure">
          {Array.from({ length: 3 }, (_, section) => (
            <div key={section} className="mt-12 first:mt-0">
              <Skeleton className="h-7 w-64 max-w-full" />
              <Skeleton className="mt-4 h-5 w-full" />
              <Skeleton className="mt-1.5 h-5 w-full" />
              <Skeleton className="mt-1.5 h-5 w-full" />
              <Skeleton className="mt-1.5 h-5 w-3/4" />
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
