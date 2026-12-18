import type { Metadata } from 'next'
import Link from 'next/link'

import { AboutShell } from '@/components/about/about-shell'
import {
  LEGAL_LINK_CLASSNAME,
  LegalSection,
} from '@/components/legal/legal-page'

/**
 * Where the facts on a material page come from. One of the four About pages
 * (`components/about/about-shell.tsx`). Static text: no read, so no
 * `loading.tsx` or `error.tsx` (docs/architecture.md D4).
 *
 * Every claim describes what the code or the data rules do, so re-check it
 * when either changes: components/material/sources-panel.tsx,
 * docs/data-strategy.md, lib/db/published.ts.
 */

export const metadata: Metadata = {
  title: 'Sources and citations',
  description:
    'How citations work on Perfumers Codex, which facts must carry a source, and how each fact is checked and reviewed before a page is published.',
}

const CONTENTS = [
  { id: 'citations', label: 'Citations' },
  { id: 'required', label: 'What needs one' },
  { id: 'review', label: 'Research' },
  { id: 'corrections', label: 'Corrections' },
] as const

export default function AboutSourcesPage() {
  return (
    <AboutShell
      path="/about/sources"
      title="Sources and citations"
      lead="Where each fact on a material page comes from, and what happens before a page is published."
      sections={CONTENTS}
    >
      <LegalSection id="citations" heading="Citations">
        <p>
          The small numbers after a fact, like{' '}
          <span className="font-mono text-sm">[2]</span>, link to the Sources
          list at the foot of the page. Each entry gives the document’s title,
          what kind of source it is (an IFRA Standard, a safety data sheet,
          PubChem, a manufacturer’s page and so on), and the date it was
          accessed.
        </p>
      </LegalSection>

      <LegalSection id="required" heading="What must carry a source">
        <p>
          Identity, names, IFRA limits, “No IFRA Standard” findings, GHS hazards
          and landmark uses must each carry a source: the database refuses them
          without one. Olfactive descriptions and usage guidance may be uncited,
          and when they are, the page says they come from my own bench
          experience.
        </p>
      </LegalSection>

      <LegalSection id="review" heading="Research and review">
        <p>
          Cited facts are researched from primary sources with the help of AI
          agents. Each fact is then checked again against its source by two
          independent checks that try to disprove it, and is kept only if both
          confirm it; nothing is taken from an AI model’s memory. I review the
          whole page before it is published, and if anything it shows changes
          later, the page is hidden until I review it again.
        </p>
      </LegalSection>

      <LegalSection id="corrections" heading="Corrections">
        <p>
          If you find a mistake, corrections with a source behind them are
          welcome; the{' '}
          <Link href="/terms#corrections" className={LEGAL_LINK_CLASSNAME}>
            terms
          </Link>{' '}
          say how to send one.
        </p>
      </LegalSection>
    </AboutShell>
  )
}
