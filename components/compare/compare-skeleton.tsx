import { Skeleton } from '@/components/ui/skeleton'
import { MAX_COMPARED, MIN_COMPARED } from '@/lib/compare/address'
import { cn } from '@/lib/utils'

import { CELLS, columnCount, PAGE, ROW } from './layout'

/**
 * Stands in for /compare while its materials load: the pinned names and the
 * rows under them, or the two fields that start a comparison. Which one is
 * known from the address alone, unless a material in it turns out not to be
 * published.
 *
 * Heights are line-heights off the type scale, as in the site's other
 * skeletons.
 */
export function CompareSkeleton({ columns }: { columns: number }) {
  if (columns < MIN_COMPARED) {
    return (
      <div className={PAGE}>
        <div className="mx-auto flex w-full max-w-measure flex-col items-center py-12">
          <Skeleton className="size-6" />
          <Skeleton className="mt-4 h-7 w-72 max-w-full" />
          <Skeleton className="mt-2 h-7 w-96 max-w-full" />
          <div className="mt-6 flex w-72 max-w-full flex-col gap-4">
            <Skeleton className="h-14 w-full rounded-lg" />
            <Skeleton className="h-14 w-full rounded-lg" />
            <Skeleton className="h-9 w-24 rounded-lg" />
          </div>
        </div>
      </div>
    )
  }

  const cells = Array.from({ length: columns }, (_, index) => index)
  return (
    <div style={columnCount(columns)}>
      <div className={cn(PAGE, 'my-6')}>
        {columns < MAX_COMPARED ? (
          <div className="flex items-end gap-2">
            <Skeleton className="h-14 w-56 rounded-lg" />
            <Skeleton className="h-9 w-12 rounded-lg" />
          </div>
        ) : (
          <Skeleton className="h-5 w-96 max-w-full" />
        )}
      </div>
      <div className="border-y border-t-border border-b-border-strong bg-background py-2.5">
        <div className={PAGE}>
          <div className={ROW}>
            <Skeleton className="h-5 w-24 max-lg:hidden" />
            <div className={cn(CELLS, 'gap-y-2')}>
              {cells.map((cell) => (
                <Skeleton key={cell} className="h-5" />
              ))}
            </div>
          </div>
        </div>
      </div>
      <div className={cn(PAGE, 'divide-y divide-border')}>
        {Array.from({ length: 6 }, (_, row) => (
          <div key={row} className={cn('py-5', ROW)}>
            <Skeleton className="h-5 w-32 max-lg:mb-3" />
            <div className={CELLS}>
              {cells.map((cell) => (
                <Skeleton key={cell} className="h-10" />
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
