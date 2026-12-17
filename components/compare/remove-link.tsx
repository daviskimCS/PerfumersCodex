'use client'

import Link, { useLinkStatus } from 'next/link'
import { X } from 'lucide-react'

import { cn } from '@/lib/utils'

import { focusHeading } from './focus'

/**
 * Takes one material out of a comparison. A plain link to the address
 * without it, so Back undoes it.
 */
export function RemoveLink({
  name,
  href,
  stay,
}: {
  name: string
  href: string
  /** Keeps the reader at the row they were comparing. */
  stay: boolean
}) {
  return (
    <Link
      href={href}
      scroll={!stay}
      prefetch={false}
      onNavigate={focusHeading}
      aria-label={`Remove ${name}`}
      title={`Remove ${name}`}
      className="-my-0.5 -me-1 inline-flex size-6 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring focus-visible:outline-none"
    >
      <RemoveIcon />
    </Link>
  )
}

/** Fades while the new page is on its way; the old one stays until then. */
function RemoveIcon() {
  const { pending } = useLinkStatus()
  return (
    <X
      aria-hidden="true"
      className={cn('size-4 transition-opacity', pending && 'opacity-30')}
    />
  )
}
