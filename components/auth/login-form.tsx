'use client'

import { useSearchParams } from 'next/navigation'
import { Suspense, useActionState, useState, type FormEvent } from 'react'
import { z } from 'zod'

import { signIn } from '@/app/(auth)/actions'
import { FormNotice } from '@/components/account/form-parts'
import { AccountTermsNotice } from '@/components/auth/account-terms-notice'
import { GoogleAuth } from '@/components/auth/google-button'
import { AuthPageLink, ReturnToField } from '@/components/auth/return-to'
import { TurnstileField } from '@/components/auth/turnstile'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { PasswordInput } from '@/components/ui/password-input'
import { Label } from '@/components/ui/label'
import {
  initialAuthFormState,
  returnPath,
  signInSchema,
  type AuthFieldErrors,
} from '@/lib/validation/auth'

/**
 * Sign-in (W3-A). A client component because the form checklist demands
 * interaction: inline errors on blur (not keystroke), an invalid submit
 * stopped with focus on the first error, a loading state while the action
 * runs. The server action re-parses
 * with the same schema (D6), so nothing here is load-bearing for safety.
 *
 * It lives here rather than in `app/(auth)/login/page.tsx` so that the page can
 * stay a Server Component and export `metadata` — `metadata` and
 * `generateMetadata` are Server-Component-only, and the split is the pattern
 * Next documents for exactly this case (node_modules/next/dist/docs/01-app/
 * 03-api-reference/04-functions/generate-metadata.md, "Why generateMetadata is
 * Server Component only"). Before the split both auth pages inherited the root
 * layout's bare "Perfumers Codex" title, which describes neither of them
 * (W7-B; WCAG 2.4.2).
 */

type Field = 'email' | 'password'

function clientErrorsFor(
  values: { email: string; password: string },
  field: Field
): string[] {
  const parsed = signInSchema.safeParse(values)
  if (parsed.success) return []
  return z.flattenError(parsed.error).fieldErrors[field] ?? []
}

const DEFAULT_LEAD = 'Pick up where you left off.'

/**
 * The line under the heading. A reader sent here from `/saved` is told why;
 * copy only, the return itself is `ReturnToField`'s.
 */
function LoginLead() {
  const next = returnPath(useSearchParams().get('next'))
  return next === '/saved'
    ? 'Sign in to see your saved materials.'
    : DEFAULT_LEAD
}

/**
 * Notice for an email link that came back through `/auth/confirm`: a failed
 * one (`?error=confirm`, `?error=reset`) or a confirmed one that could not
 * sign this browser in (`?notice=confirmed`). Separate component so the `useSearchParams` read
 * sits under its own Suspense boundary and the rest of the page stays
 * prerenderable.
 */
function ConfirmLinkNotice() {
  const searchParams = useSearchParams()
  const code = searchParams.get('error')

  // `/auth/confirm` sends `?notice=confirmed` when Supabase accepted the
  // link but it was opened in a different browser from the one that signed
  // up, so there is no session to hand over: the address is confirmed and
  // signing in is all that is left.
  if (!code && searchParams.get('notice') === 'confirmed') {
    return (
      <FormNotice tone="info">
        Your email address is confirmed. Sign in to continue.
      </FormNotice>
    )
  }
  if (code !== 'confirm' && code !== 'reset') return null

  return (
    <div
      role="alert"
      className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive"
    >
      {code === 'reset' ? (
        <>
          That password-reset link is invalid or has expired.{' '}
          <AuthPageLink
            href="/forgot-password"
            className="underline underline-offset-4"
          >
            Ask for a new one
          </AuthPageLink>
          .
        </>
      ) : (
        <>
          That confirmation link is invalid or has expired. Try signing in — or
          sign up again with the same email to get a fresh link.
        </>
      )}
    </div>
  )
}

export function LoginForm() {
  const [values, setValues] = useState({ email: '', password: '' })
  // Written on blur only. For a given field, `undefined` defers to the
  // server's verdict; `[]` means "locally valid now" and clears a stale
  // server error the user has since fixed.
  const [localErrors, setLocalErrors] = useState<AuthFieldErrors>({})
  const [state, formAction, pending] = useActionState(
    signIn,
    initialAuthFormState
  )

  const errorsFor = (field: Field): string[] =>
    localErrors[field] ?? state.fieldErrors?.[field] ?? []

  const handleBlur = (field: Field) => () =>
    setLocalErrors((prev) => ({
      ...prev,
      [field]: clientErrorsFor(values, field),
    }))

  const handleChange = (field: Field) => (value: string) => {
    const next = { ...values, [field]: value }
    setValues(next)
    // Errors never appear mid-keystroke, but a visible one disappears the
    // moment the field becomes valid again.
    if (
      errorsFor(field).length > 0 &&
      clientErrorsFor(next, field).length === 0
    ) {
      setLocalErrors((prev) => ({ ...prev, [field]: [] }))
    }
  }

  // Submit stays enabled: a disabled button can't be focused, and a
  // screen-reader user is never told why it won't press. An invalid
  // submission is stopped here instead, every field's error shown, and focus
  // moved to the first one. A valid one drops stale local overrides so the
  // server's verdict is what shows.
  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    const errors = {
      email: clientErrorsFor(values, 'email'),
      password: clientErrorsFor(values, 'password'),
    }
    const firstInvalid = (['email', 'password'] as const).find(
      (field) => errors[field].length > 0
    )
    if (firstInvalid) {
      event.preventDefault()
      setLocalErrors(errors)
      document.getElementById(`login-${firstInvalid}`)?.focus()
      return
    }
    setLocalErrors({})
  }

  const emailError = errorsFor('email')[0]
  const passwordError = errorsFor('password')[0]

  return (
    <div className="flex flex-1 items-center justify-center px-gutter py-section md:px-gutter-lg">
      <div className="w-full max-w-sm">
        <h1 className="text-2xl">Sign in</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          <Suspense fallback={DEFAULT_LEAD}>
            <LoginLead />
          </Suspense>
        </p>

        <form
          action={formAction}
          // Fresh submission, fresh verdict: drop stale local overrides so
          // whatever the server returns is what shows.
          onSubmit={handleSubmit}
          noValidate
          aria-busy={pending}
          className="mt-8 flex flex-col gap-6"
        >
          <ReturnToField />

          {/* Form-level notices, distinct from per-field errors. */}
          <Suspense fallback={null}>
            <ConfirmLinkNotice />
          </Suspense>
          {state.formError ? (
            <div
              role="alert"
              className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive"
            >
              {state.formError}
            </div>
          ) : null}

          <div className="flex flex-col gap-2">
            <Label htmlFor="login-email">Email</Label>
            <Input
              id="login-email"
              name="email"
              type="email"
              autoComplete="email"
              value={values.email}
              onChange={(event) => handleChange('email')(event.target.value)}
              onBlur={handleBlur('email')}
              aria-invalid={emailError ? true : undefined}
              aria-describedby={emailError ? 'login-email-error' : undefined}
            />
            {/* `role="alert"` because the message is *inserted* on blur, once
                focus has already moved to the next control — an
                `aria-describedby` link alone is read only when the field it
                describes takes focus, so nothing would reach a screen-reader
                user who has moved on. Same mechanism as the form-level
                notices above. */}
            {emailError ? (
              <p
                id="login-email-error"
                role="alert"
                className="text-sm text-destructive"
              >
                {emailError}
              </p>
            ) : null}
          </div>

          <div className="flex flex-col gap-2">
            <div className="flex items-baseline justify-between gap-4">
              <Label htmlFor="login-password">Password</Label>
              <AuthPageLink
                href="/forgot-password"
                className="text-sm text-muted-foreground underline decoration-brand-muted underline-offset-4 hover:decoration-brand"
              >
                Forgot your password?
              </AuthPageLink>
            </div>
            <PasswordInput
              id="login-password"
              name="password"
              autoComplete="current-password"
              value={values.password}
              onChange={(event) => handleChange('password')(event.target.value)}
              onBlur={handleBlur('password')}
              aria-invalid={passwordError ? true : undefined}
              aria-describedby={
                passwordError ? 'login-password-error' : undefined
              }
            />
            {passwordError ? (
              <p
                id="login-password-error"
                role="alert"
                className="text-sm text-destructive"
              >
                {passwordError}
              </p>
            ) : null}
          </div>

          <TurnstileField action="sign-in" resetKey={state} />

          <Button type="submit" size="lg" disabled={pending} className="w-full">
            {pending ? 'Signing in…' : 'Sign in'}
          </Button>
        </form>

        <GoogleAuth notice={<AccountTermsNotice variant="google" />} />

        <p className="mt-6 text-sm text-muted-foreground">
          No account yet?{' '}
          <AuthPageLink
            href="/signup"
            className="font-medium text-brand underline decoration-brand-muted underline-offset-4 hover:decoration-brand"
          >
            Create one
          </AuthPageLink>
        </p>
      </div>
    </div>
  )
}
