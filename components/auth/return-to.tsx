'use client'

import { Suspense, type ComponentProps } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'

import { withReturnPath } from '@/lib/validation/auth'

/**
 * Carries `?next=`, the page a reader came from, through the sign-in pages.
 * Each half reads the URL under its own Suspense boundary, so the pages stay
 * prerenderable, and until that resolves it is simply the form or link
 * without a return address.
 */

/** The hidden field the sign-in and sign-up forms submit. The server re-validates it. */
export function ReturnToField() {
  return (
    <Suspense fallback={null}>
      <FieldFromUrl />
    </Suspense>
  )
}

function FieldFromUrl() {
  const next = useSearchParams().get('next')
  return next === null ? null : <input type="hidden" name="next" value={next} />
}

type AuthPageLinkProps = Omit<ComponentProps<typeof Link>, 'href'> & {
  href: '/login' | '/signup' | '/forgot-password'
}

/** A link between the sign-in, sign-up and reset pages that keeps the return address. */
export function AuthPageLink(props: AuthPageLinkProps) {
  return (
    <Suspense fallback={<Link {...props} />}>
      <LinkFromUrl {...props} />
    </Suspense>
  )
}

function LinkFromUrl({ href, ...props }: AuthPageLinkProps) {
  return (
    <Link
      href={withReturnPath(href, useSearchParams().get('next'))}
      {...props}
    />
  )
}
