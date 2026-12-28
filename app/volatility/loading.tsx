import { Skeleton } from '@/components/ui/skeleton'

/**
 * The `/volatility` loading boundary (docs/architecture.md D4). The segment
 * has no children, so the skeleton claims the page's real layout: the
 * switch, heading, lead, legend, the chart's frame, the table heading and a
 * few rows.
 * Heights follow the type scale in globals.css (text-3xl is h-9, body h-5).
 */
export default function VolatilityLoading() {
  return (
    <div className="mx-auto w-full max-w-page px-gutter py-section md:px-gutter-lg">
      {/* The switch between the two maps. */}
      <Skeleton className="h-[50px] w-52 rounded-xl" />
      <Skeleton className="mt-6 h-9 w-56 max-w-full" />
      <div className="mt-3 max-w-measure">
        <Skeleton className="h-5 w-full" />
        <Skeleton className="mt-1.5 h-5 w-full" />
        <Skeleton className="mt-1.5 h-5 w-2/3" />
      </div>
      <Skeleton className="mt-3 h-5 w-32" />

      {/* The legend. */}
      <Skeleton className="mt-10 h-4 w-96 max-w-full" />
      <div className="mt-2 flex flex-wrap gap-2">
        {Array.from({ length: 15 }, (_, chip) => (
          <Skeleton key={chip} className="h-9 w-28 rounded-lg" />
        ))}
      </div>

      {/* The chart: the wide layout's 900 × 560 frame, the narrow one's
          340 × 420 on a phone. */}
      <Skeleton className="mt-6 hidden aspect-[900/560] w-full max-w-[900px] sm:block" />
      <Skeleton className="mt-6 aspect-[340/420] w-full max-w-[340px] sm:hidden" />
      <Skeleton className="mt-4 h-4 w-72 max-w-full" />

      <Skeleton className="mt-12 h-7 w-56 max-w-full" />
      <div className="mt-4 max-w-2xl">
        {Array.from({ length: 5 }, (_, row) => (
          <Skeleton key={row} className="mt-2 h-8 w-full" />
        ))}
      </div>
    </div>
  )
}
