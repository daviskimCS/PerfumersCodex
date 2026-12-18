import { Skeleton } from '@/components/ui/skeleton'

/**
 * The `/ifra` loading boundary (docs/architecture.md D4): heading, the two
 * paragraphs, the amendment row, the saved-materials box, the category picker
 * under its label and one group.
 */
export default function IfraLoading() {
  return (
    <div className="mx-auto w-full max-w-page px-gutter py-section md:px-gutter-lg">
      <Skeleton className="h-9 w-64 max-w-full" />
      <div className="mt-3 max-w-measure">
        <Skeleton className="h-5 w-full" />
        <Skeleton className="mt-1.5 h-5 w-2/3" />
      </div>
      <div className="mt-3 max-w-measure">
        <Skeleton className="h-4 w-full" />
        <Skeleton className="mt-1.5 h-4 w-5/6" />
      </div>

      <div className="mt-8 flex gap-2">
        <Skeleton className="h-9 w-16" />
        <Skeleton className="h-9 w-16" />
      </div>
      <Skeleton className="mt-8 h-8 w-56 max-w-full" />
      <Skeleton className="mt-6 h-24 w-full rounded-xl" />

      <Skeleton className="mt-8 h-3.5 w-36" />
      <Skeleton className="mt-1.5 h-8 w-64 max-w-full rounded-lg" />

      <Skeleton className="mt-12 h-7 w-40" />
      <div className="mt-4">
        {Array.from({ length: 6 }, (_, row) => (
          <Skeleton key={row} className="mt-2 h-8 w-full" />
        ))}
      </div>
    </div>
  )
}
