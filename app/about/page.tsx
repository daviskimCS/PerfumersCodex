import type { Metadata } from 'next'
import Link from 'next/link'

import { ABOUT_PAGES, AboutShell } from '@/components/about/about-shell'
import {
  LEGAL_LINK_CLASSNAME,
  LegalList,
  LegalSection,
} from '@/components/legal/legal-page'

/**
 * The front of About: what the site is, the pages that explain it, and what
 * it is not. It was one long page until 2026-12-17; its sections now live in
 * `reading/`, `safety/` and `sources/`, and `example/` shows a material page
 * with notes on it (`components/about/about-shell.tsx` lists them).
 *
 * Static text: no read, so no `loading.tsx` or `error.tsx`
 * (docs/architecture.md D4). The example structure drawing, the one read
 * About makes, moved to `reading/` with its boundaries.
 */

export const metadata: Metadata = {
  title: 'About Perfumers Codex',
  description:
    'Perfumers Codex is a small, cited reference for the raw materials perfumers work with. What the site is, how to read it, and what it does not do.',
}

const CONTENTS = [
  { id: 'guides', label: 'How to read it' },
  { id: 'not', label: 'What it is not' },
  { id: 'account', label: 'Accounts' },
] as const

export default function AboutPage() {
  return (
    <AboutShell
      path="/about"
      title="About Perfumers Codex"
      lead="Perfumers Codex is a small reference for the raw materials perfumers work with, where each fact links to the document it came from."
      sections={CONTENTS}
    >
      <LegalSection id="guides" heading="How to read it">
        <p>
          The catalogue is small on purpose. A material appears only after I
          have reviewed everything its page shows, so it grows slowly, and depth
          comes before coverage. Four pages explain what a material page shows:
        </p>
        <LegalList>
          {ABOUT_PAGES.filter(({ href }) => href !== '/about').map(
            ({ href, label, summary }) => (
              <li key={href}>
                <Link href={href} className={LEGAL_LINK_CLASSNAME}>
                  {label}
                </Link>
                . {summary}
              </li>
            )
          )}
        </LegalList>
      </LegalSection>

      <LegalSection id="not" heading="What this site is not">
        <LegalList>
          <li>
            Not safety, regulatory or legal advice, and not a substitute for the
            current IFRA Standard or for your supplier’s safety data sheet for
            the batch you actually bought.
          </li>
          <li>
            Not a formula book. There are no formulas or accords here, and no
            doses beyond what a cited source states.
          </li>
          <li>
            Not complete. An empty section usually means not researched yet, and
            the page says which.
          </li>
          <li>Not a price list, a supplier directory or a ratings site.</li>
        </LegalList>
      </LegalSection>

      <LegalSection id="account" heading="Accounts">
        <p>
          You don’t need an account to read anything. With one, you can bookmark
          materials and keep a private note on each. Notes are visible only to
          you and never appear beside the cited facts. The{' '}
          <Link href="/privacy" className={LEGAL_LINK_CLASSNAME}>
            privacy policy
          </Link>{' '}
          and the{' '}
          <Link href="/terms" className={LEGAL_LINK_CLASSNAME}>
            terms
          </Link>{' '}
          cover the rest.
        </p>
      </LegalSection>
    </AboutShell>
  )
}
