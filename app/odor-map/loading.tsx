import { Skeleton } from '@/components/ui/skeleton'

/**
 * The `/odor-map` loading boundary (docs/architecture.md D4). The segment
 * has no children, so the skeleton claims the page's real layout: heading,
 * the lead and the folded line under it, the chart's frame and the two folded
 * sections.
 * Heights follow the type scale in globals.css (text-3xl is h-9, body h-5).
 */
export default function OdorMapLoading() {
  return (
    <div className="mx-auto w-full max-w-page px-gutter py-section md:px-gutter-lg">
      {/* The switch between the two maps. */}
      <Skeleton className="h-[50px] w-52 rounded-xl" />
      <Skeleton className="mt-6 h-9 w-56 max-w-full" />
      <div className="mt-3 max-w-measure">
        <Skeleton className="h-5 w-full" />
        <Skeleton className="mt-1.5 h-5 w-2/3" />
      </div>
      <Skeleton className="mt-3 h-5 w-32" />

      {/* The chart: the wide layout's 900 × 640 frame, the narrow one's
          340 × 440 on a phone. */}
      <Skeleton className="mt-10 hidden aspect-[900/640] w-full max-w-[900px] sm:block" />
      <Skeleton className="mt-10 aspect-[340/440] w-full max-w-[340px] sm:hidden" />
      <Skeleton className="mt-4 h-4 w-72 max-w-full" />

      <div className="mt-12 w-full">
        {Array.from({ length: 2 }, (_, row) => (
          <Skeleton key={row} className="mt-2 h-10 w-full" />
        ))}
      </div>
    </div>
  )
}
