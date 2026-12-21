import { MaterialSkeleton } from '@/components/material/material-skeleton'

// The material page's loading boundary (docs/architecture.md D4). The
// skeleton is a component because /about/example shows the same page.
export default function MaterialLoading() {
  return <MaterialSkeleton />
}
