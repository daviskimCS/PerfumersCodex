import { describe, expect, it } from 'vitest'

import {
  returnPath,
  returnToSchema,
  safeInternalPath,
  withReturnPath,
} from '@/lib/validation/auth'

/**
 * The open-redirect guard on every auth redirect. The rejection table is the
 * point: each entry is an input a browser would resolve to another origin if
 * it reached a Location header, or that Next's client would after a server
 * action's redirect. Inputs are JS string literals, so `'\\'` is
 * one backslash and `'\t'` is a real tab — what `searchParams.get()` returns
 * for `%5C` and `%09`.
 */
describe('safeInternalPath', () => {
  it.each([
    '/',
    '/account',
    '/materials/iso-e-super',
    '/search?q=iso%20e',
    '/materials?family=amber&class=ketone',
    '/saved#top',
    '/materials/%5Cnot-a-backslash',
    '/a/./b',
    '/a//b',
    '/search?q=a%3Bb',
  ])('keeps the same-site path %j', (path) => {
    expect(safeInternalPath(path)).toBe(path)
  })

  it.each([
    // The cases the old `startsWith('/') && !startsWith('//')` let through.
    ['/\\evil.com', 'backslash after the slash'],
    ['/\\\\evil.com', 'two backslashes'],
    ['/\t/evil.com', 'tab between the slashes'],
    ['/\n/evil.com', 'newline between the slashes'],
    ['/\r/evil.com', 'carriage return between the slashes'],
    // Same origin as written, but the path they resolve to is //evil.com: a
    // protocol-relative address to whatever serialises the resolved path.
    ['/.//evil.com', 'dot segment before an empty one'],
    ['/..//evil.com', 'double-dot segment before an empty one'],
    ['/x/..//evil.com', 'a segment and its double-dot before an empty one'],
    ['/%2e//evil.com', 'encoded dot segment before an empty one'],
    ['/%2E%2E//evil.com', 'encoded double-dot segment before an empty one'],
    ['/.//', 'dot segment that resolves to // alone'],
    // Next sends a server action's redirect as "<path>;<type>" and its client
    // keeps what is before the first semicolon, so it resolves less than was
    // checked here: /.//evil.com, of a path that as a whole is /robots.txt.
    ['/.//evil.com;/../../robots.txt', 'semicolon hiding a // path'],
    ['/account;x', 'semicolon in the path'],
    ['/search?q=a;b', 'semicolon in the query'],
    ['/saved#a;b', 'semicolon in the hash'],
    // The cases the old guard already refused, kept so they stay refused.
    ['//evil.com', 'protocol-relative'],
    ['///evil.com', 'triple slash'],
    ['https://evil.com', 'absolute URL'],
    ['\\\\evil.com', 'leading backslashes'],
    ['javascript:alert(1)', 'javascript: URL'],
    ['data:text/html,hi', 'data: URL'],
    ['evil.com', 'bare host'],
    ['', 'empty string'],
  ])('refuses %j (%s)', (path) => {
    expect(safeInternalPath(path)).toBeNull()
  })

  it('refuses null', () => {
    expect(safeInternalPath(null)).toBeNull()
  })

  it('keeps every accepted path on the same origin', () => {
    // The property the guard exists for, checked directly for a spread of
    // accepted inputs rather than trusted from the implementation.
    const site = 'https://www.perfumerscodex.com'
    for (const path of ['/account', '/a/b/../c', '/%2F%2Fevil.com']) {
      const safe = safeInternalPath(path)
      expect(safe).not.toBeNull()
      expect(new URL(safe as string, site).origin).toBe(site)
    }
  })
})

describe('returnPath', () => {
  it.each([
    '/materials/iso-e-super',
    '/saved',
    '/account#delete-account',
    '/search?q=/login',
    '/materials/login',
  ])('returns to %j', (path) => {
    expect(returnPath(path)).toBe(path)
  })

  it.each([
    '/login',
    '/login/',
    '/login?next=/login',
    '/signup',
    '/forgot-password',
    '/reset-password',
    '/materials/../login',
    '/auth/confirm?token_hash=x&type=email',
    '/auth/callback?code=x',
    '//evil.com',
    'https://evil.com',
    '/\\evil.com',
    '/.//evil.com',
    '/.//evil.com;/../../robots.txt',
    '/login;/../account',
    '/auth/callback;/../../account',
  ])('refuses %j', (path) => {
    expect(returnPath(path)).toBeNull()
  })
})

describe('withReturnPath', () => {
  it('carries a path so that it reads back unchanged', () => {
    const path = '/search?q=iso e&x=1#top'
    const href = withReturnPath('/login?error=google_failed', path)
    const url = new URL(href, 'https://site.test')
    expect(url.pathname).toBe('/login')
    expect(url.searchParams.get('error')).toBe('google_failed')
    expect(url.searchParams.get('next')).toBe(path)
  })

  it('is the bare page when there is nowhere to return to', () => {
    expect(withReturnPath('/login', null)).toBe('/login')
    expect(withReturnPath('/signup', '//evil.com')).toBe('/signup')
    expect(withReturnPath('/login', '/.//evil.com')).toBe('/login')
  })
})

/**
 * The only way a `next` reaches `redirect()` in the sign-in, sign-up and
 * Google actions, which hand it `formData.get('next')`: a string, or null
 * when the form had no such field.
 */
describe('returnToSchema', () => {
  it.each(['/materials/iso-e-super', '/saved', '/search?q=iso%20e#top'])(
    'keeps the path %j to return to',
    (next) => {
      expect(returnToSchema.safeParse({ next })).toEqual({
        success: true,
        data: { next },
      })
    }
  )

  it.each<[unknown, string]>([
    ['//evil.com', 'another site'],
    ['https://evil.com', 'an absolute URL'],
    ['/\\evil.com', 'a backslash'],
    ['/.//evil.com', 'a path that resolves to //'],
    ['/.//evil.com;/../../robots.txt', 'a semicolon'],
    ['/login', 'a sign-in page'],
    ['/auth/callback?code=x', 'an /auth/ route'],
    ['', 'an empty field'],
    [null, 'a form with no such field'],
    [undefined, 'no value at all'],
    [42, 'something that is not text'],
  ])('reads %j (%s) as nowhere to return to, without an error', (next) => {
    expect(returnToSchema.safeParse({ next })).toEqual({
      success: true,
      data: { next: undefined },
    })
  })

  it('reads an object with no next as nowhere to return to', () => {
    expect(returnToSchema.safeParse({})).toEqual({ success: true, data: {} })
  })
})
