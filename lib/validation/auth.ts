import { z } from 'zod'

import { SIGN_IN_PAGES } from '@/lib/navigation'

/**
 * Auth form schemas (docs/architecture.md D6): one schema per form, imported
 * by BOTH the client form (inline errors on blur) and the server action
 * (`safeParse` before any effect) — "server matches client" holds by
 * construction.
 *
 * Deliberately thin. Supabase's own password policy is the authority on
 * password rules; the only client-side requirement is a minimum length, with
 * no strength theater (no digit/symbol/case regexes). The minimum here must
 * mirror the Supabase dashboard's "minimum password length" setting — if the
 * maker changes that setting, change this in the same breath.
 */

const emailSchema = z
  .string({ error: 'Enter your email address.' })
  .trim()
  .min(1, { error: 'Enter your email address.' })
  .pipe(z.email({ error: 'Enter a valid email address.' }))

/**
 * The most Supabase Auth accepts (bcrypt reads no further), counted in bytes as
 * it counts them: an accented letter is two. Without this, a longer password
 * passed the form and came back as a complaint about the email address.
 */
const MAX_PASSWORD_BYTES = 72

/** The check every new password gets: sign-up, change and reset. */
export function fitsPasswordLimit(password: string): boolean {
  return new TextEncoder().encode(password).length <= MAX_PASSWORD_BYTES
}

export const PASSWORD_TOO_LONG = 'Use at most 72 characters.'

export const signUpSchema = z.object({
  email: emailSchema,
  // Mirrors the Supabase password policy (minimum length 8). No trim —
  // leading/trailing spaces are legal password characters.
  password: z
    .string({ error: 'Enter a password.' })
    .min(8, { error: 'Use at least 8 characters.' })
    .refine(fitsPasswordLimit, { error: PASSWORD_TOO_LONG }),
})

export const signInSchema = z.object({
  email: emailSchema,
  // Sign-in never re-states the signup policy: an account created under an
  // older/looser policy must still be able to log in. Presence only.
  password: z.string({ error: 'Enter your password.' }).min(1, {
    error: 'Enter your password.',
  }),
})

export type SignUpInput = z.infer<typeof signUpSchema>
export type SignInInput = z.infer<typeof signInSchema>

/** Shape of `z.flattenError(...).fieldErrors` for both auth forms. */
export type AuthFieldErrors = {
  email?: string[]
  password?: string[]
}

/**
 * Result state returned by the auth server actions and consumed via
 * `useActionState`. Exactly one of the optional
 * members is set on any non-idle result:
 *
 * - `fieldErrors` — safeParse failure, rendered inline under each field (D6)
 * - `formError`  — the submission was valid but auth itself failed (wrong
 *   password, unconfirmed email …), rendered above the fields in plain
 *   language, never raw Supabase internals
 * - `sentTo`     — signup accepted with email confirmation ON: a
 *   confirmation link went to this address; render "check your email" and do
 *   not pretend a session exists
 *
 * Success on sign-in/sign-out never reaches this state — those actions
 * redirect instead.
 */
export type AuthFormState = {
  fieldErrors?: AuthFieldErrors
  formError?: string
  sentTo?: string
}

export const initialAuthFormState: AuthFormState = {}

/** Any origin works here; only "did resolving change it" matters. */
const PROBE_ORIGIN = 'https://same-site.invalid'

/**
 * Only same-site path targets — the one guard every auth redirect uses
 * (`app/auth/confirm/route.ts`, `app/auth/callback/route.ts`,
 * `signInWithGoogle`).
 *
 * An unvalidated `next` on an auth callback is an open redirect, not a lint
 * nit: `?next=//evil.com` is a protocol-relative URL the browser resolves to
 * another origin, which is why `startsWith('/')` alone is not enough.
 *
 * Nor is `startsWith('/') && !startsWith('//')`, which is what this was until
 * 2026-10-02. Browsers parse a Location header with the WHATWG URL parser,
 * which reads `\` as `/` and strips tab and newline, so `/\evil.com` and
 * `/<TAB>/evil.com` both pass that test and land on https://evil.com/. Two
 * layers now: refuse backslashes and control characters outright, then
 * resolve the path against a probe origin and require that the origin did
 * not change. The second catches whatever the first misses.
 *
 * A third since 2026-12-25: the path it resolves to must not start with `//`
 * either. `/.//evil.com` stays on this origin as written, but resolves to the
 * path `//evil.com`, and Next's client follows a server action's redirect by
 * that resolved path, where it is a protocol-relative address again.
 *
 * And no semicolon anywhere. Next sends that redirect to its client as
 * "<path>;<type>", unencoded, and the client keeps what is before the first
 * semicolon: of `/.//evil.com;/../../robots.txt`, which as a whole is
 * /robots.txt, it would resolve only `/.//evil.com`. No address this site
 * builds has one, and an encoded one (%3B) is not refused.
 */
export function safeInternalPath(path: string | null): string | null {
  if (path === null || !path.startsWith('/') || path.startsWith('//')) {
    return null
  }
  if (/[\\;\u0000-\u001f\u007f]/.test(path)) return null
  const resolved = new URL(path, PROBE_ORIGIN)
  if (resolved.origin !== PROBE_ORIGIN) return null
  return resolved.pathname.startsWith('//') ? null : path
}

/**
 * Where a reader goes after signing in, or null when `path` is not somewhere
 * to send them and the caller should use its default, /account.
 *
 * `safeInternalPath` plus one rule: never a sign-in page or an `/auth/` route.
 * Both are on this site, but someone who has just signed in would be shown a
 * sign-in form again, or handed to a route that expects a one-time code.
 * `/auth/confirm` does not use this: its reset links go to /reset-password.
 */
export function returnPath(path: string | null): string | null {
  const safe = safeInternalPath(path)
  if (safe === null) return null
  // Compared as the browser will resolve it, so `/x/../login` is /login.
  const pathname =
    new URL(safe, PROBE_ORIGIN).pathname.replace(/\/+$/, '') || '/'
  return SIGN_IN_PAGES.has(pathname) || pathname.startsWith('/auth/')
    ? null
    : safe
}

/** A sign-in page's address, carrying where to go afterwards when there is one. */
export function withReturnPath(
  page: '/login' | '/signup' | '/forgot-password' | `/login?${string}`,
  path: string | null
): string {
  const next = returnPath(path)
  if (next === null) return page
  return `${page}${page.includes('?') ? '&' : '?'}next=${encodeURIComponent(next)}`
}

/**
 * The `next` field the sign-in and sign-up forms submit, Google's too (D6: the
 * schema is shared — the client puts `next` in a hidden input, the server
 * re-parses it here before it is allowed anywhere near a redirect).
 *
 * Sanitizing rather than rejecting is the point. `next` is a URL parameter,
 * not something the reader typed, so an unsafe or absent value collapses to
 * `undefined` and the caller falls back to its own default. There is no field
 * error a reader could act on here, so this never produces one.
 */
export const returnToSchema = z.object({
  next: z
    .string()
    .refine((path) => returnPath(path) !== null)
    .optional()
    .catch(undefined),
})
