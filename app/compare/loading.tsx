import { CompareHeading } from '@/components/compare/heading'
import { PAGE } from '@/components/compare/layout'

/**
 * The `/compare` loading boundary (docs/architecture.md D4). Next draws it
 * before it knows the address, so it holds only what every state of the page
 * shares. The skeleton for the materials asked for is the fallback of the
 * page's own Suspense boundary (page.tsx).
 */
export default function CompareLoading() {
  return (
    <div className="py-section">
      <div className={PAGE}>
        <CompareHeading />
      </div>
    </div>
  )
}
