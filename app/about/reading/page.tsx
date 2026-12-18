import type { Metadata } from 'next'
import Link from 'next/link'
import { Suspense } from 'react'

import { AboutShell } from '@/components/about/about-shell'
import { LogPScale, SimilarityBands } from '@/components/about/reading-aids'
import {
  AboutStructure,
  AboutStructureFallback,
} from '@/components/about/structure-example'
import {
  LEGAL_LINK_CLASSNAME,
  LegalList,
  LegalSection,
} from '@/components/legal/legal-page'
import { Field, FieldList } from '@/components/material/section'

/**
 * How to read a material page, for new readers and beginner perfumers. One of
 * the four About pages (`components/about/about-shell.tsx`); the safety
 * section and the Sources list have pages of their own.
 *
 * Every claim here describes what the code or the data rules actually do, so
 * re-check it against these when either changes:
 *
 *   material types        lib/types.ts `MaterialType`
 *   hero, families        app/materials/[slug]/page.tsx; families carry no
 *                         source (docs/data-strategy.md, "Olfactive" layer)
 *   names and identifiers components/material/identity.tsx
 *   olfactive             components/material/olfactive-panel.tsx,
 *                         components/material/cited-odors.tsx, scent-bands.tsx
 *   usage                 components/material/usage-panel.tsx; what "typical
 *                         use" is a share of is not recorded, per
 *                         docs/database-schema.md `material_usage_guidance`
 *   computed, similar     components/material/computed-properties.tsx,
 *                         components/material/similar-materials.tsx (the 0.3
 *                         floor and the band words come from there)
 *   predictions           components/material/odor-predictions.tsx
 *   finding materials     app/materials/page.tsx, lib/browse.ts
 *
 * One database read: the example structure drawing under "The top of a
 * page" (`components/about/structure-example.tsx`), which comes through the
 * same reviewed read a material page makes and streams behind its own
 * fallback. Everything else is static text. Because of that read the segment
 * ships `loading.tsx` and `error.tsx` (docs/architecture.md D4); the other
 * three About pages read nothing and have neither.
 *
 * `#logp` is linked from a material page's Computed properties, from
 * `/compare` and from the volatility map, so keep the id if the passage
 * moves.
 */

// Without this Next prerenders the page and the structure read runs at build
// time, so `next build` would need a live database (CI has none). Same reason
// as the homepage.
export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Reading a material page',
  description:
    'What each part of a Perfumers Codex material page means: names and identifiers, olfactive notes, usage, computed values and similarity scores, and how to find a material.',
}

const CONTENTS = [
  { id: 'material', label: 'Materials' },
  { id: 'top', label: 'Top of a page' },
  { id: 'olfactive', label: 'Olfactive' },
  { id: 'usage', label: 'Usage' },
  { id: 'computed', label: 'Computed values' },
  { id: 'finding', label: 'Find materials' },
] as const

export default function AboutReadingPage() {
  return (
    <AboutShell
      path="/about/reading"
      title="Reading a material page"
      lead="What you are looking at on a material page, part by part, and how to find the material you want."
      sections={CONTENTS}
    >
      <LegalSection id="material" heading="What a material is here">
        <p>
          A material is one ingredient you can buy and weigh out at the bench.
          Each one has its own page, and the small label above its name says
          which of three kinds it is:
        </p>
        <FieldList>
          <Field
            term="Synthetic"
            value="A molecule made by chemical synthesis, such as Iso E Super."
          />
          <Field
            term="Natural"
            value="An extract of a plant or other natural source, such as an absolute. A natural is a mixture of many molecules, so it has no single structure. Its page shows the plant, the part used and what it is made into, and the molecules IFRA restricts in it where IFRA lists them. It has no similar materials and no computed values."
          />
          <Field
            term="Isolate"
            value="A single molecule separated out of a natural material."
          />
        </FieldList>
      </LegalSection>

      <LegalSection id="top" heading="The top of a page">
        <FieldList>
          <Field
            term="CAS number"
            value="The registry number the Chemical Abstracts Service gives a substance. Trade names vary from supplier to supplier; the CAS number is the surest way to tell whether two products are the same material. Typing one into search goes straight to its page."
          />
          <Field
            term="Formula and weight"
            value="The molecular formula (which atoms, and how many of each) and the molecular weight in grams per mole."
          />
          <Field
            term="Families"
            value="The olfactive group I place a material in, such as Woody. Families are my own editorial grouping, not a cited fact, and the set of families is still being settled, so treat them as a way to browse rather than a classification."
          />
        </FieldList>
        {/* The structure drawing and the SMILES, shown rather than
            described; their two definitions return as text if the example
            material is not published. */}
        <Suspense fallback={<AboutStructureFallback />}>
          <AboutStructure />
        </Suspense>
        <p>
          Below that, <strong>Names and identifiers</strong> folds away the
          rest: trade names, supplier names, other names, abbreviations and
          systematic names. One molecule is often sold under many names, and
          each name here cites the document it came from. No name is added
          without one.
        </p>
        <FieldList>
          <Field
            term="IUPAC name"
            value="The systematic chemical name, built by fixed rules from the structure."
          />
        </FieldList>
      </LegalSection>

      <LegalSection id="olfactive" heading="Olfactive">
        <p>
          A description of how the material smells, written by hand at the
          bench. Descriptions are never generated by software.
        </p>
        <FieldList>
          <Field
            term="Key facets"
            value="A few words that sum up the material's character."
          />
          <Field
            term="Tenacity"
            value="How long the material lasts, from low to very high."
          />
          <Field
            term="Projection"
            value="How far it carries from the skin or blotter, from low to high."
          />
        </FieldList>
        <p>
          Not every page has all of these yet. When a description carries no
          citation, the page says it was written from my own bench experience.
          Read it as one perfumer’s impression, not a measurement: noses differ,
          and a material can smell quite different at different dilutions and in
          different company.
        </p>
        <p>
          <strong>“What sources say”</strong> is separate from that description.
          It quotes the odor words published sources use: producers, sellers and
          The Good Scents Company. Each line keeps its source’s own words, names
          the page it was read from and cites it. A producer’s line describes
          its own product, which may be sold under another name than the one at
          the top of the page.
        </p>
        <p>
          The <strong>colored bands</strong> under a material’s name collect
          those words. A wider band (a taller one on a phone) means more of the
          sources use that word, not that the smell is stronger. The colors only
          tell the words apart. Choose a word to see every material whose
          sources use it.
        </p>
      </LegalSection>

      <LegalSection id="usage" heading="Usage">
        <FieldList>
          <Field
            term="Typical use"
            value="The range the cited source gives for how much of the material is commonly used. Producers often do not say whether the figure is a share of the fragrance concentrate or of the finished product, so do not compare it with the IFRA limits, which apply to the finished product."
          />
          <Field
            term="Note"
            value="Other guidance, such as a manufacturer's recommended level, quoted from its source. A manufacturer's level is not an IFRA limit, and the page says so where it applies. Where the two differ, the IFRA limit is the one that binds."
          />
          <Field
            term="Dilution"
            value="How the material is usually diluted to work with."
          />
          <Field
            term="Landmark uses"
            value="Well-documented perfumes known to use the material, each cited from an interview, a book or a perfumer's own account. A short list of examples, not a complete one."
          />
        </FieldList>
      </LegalSection>

      <LegalSection
        id="computed"
        heading="Computed values and similar materials"
      >
        <p>
          Below the main sections, some pages show values worked out from the
          structure by RDKit, labelled with the RDKit version that produced
          them. They are calculations, not measurements and not cited facts, and
          none of them tells you how a material smells or how long it lasts.
        </p>
        <FieldList>
          <Field
            term="logP"
            value="How strongly the molecule prefers oil to water, on a log scale. Explained in full below."
          />
          <Field
            term="TPSA"
            value="Polar surface area: the part of the molecule's surface made up of oxygen and nitrogen atoms and their hydrogens. Lower is less polar."
          />
          <Field
            term="Heavy atoms"
            value="Every atom except hydrogen, a rough measure of the molecule's size."
          />
        </FieldList>
        <div id="logp" className="space-y-4">
          <p>
            <strong>What logP means.</strong> Shake a material with equal parts
            water and octanol, an oily alcohol chemists use to stand in for fats
            and oils, and let the two layers separate. The P in logP is how
            concentrated the material is in the octanol divided by how
            concentrated it is in the water. Those ratios run from fractions to
            millions, so they are written as powers of ten: each step of 1 is
            ten times more.
          </p>
          <LogPScale />
          <p>
            <strong>What it is useful for.</strong> A high logP suggests a
            material that mixes easily into oils and poorly into water, so a
            water-based product will probably need a solubilizer to hold it.
            Oil-loving molecules also tend to hold on to skin and fabric rather
            than rinse away.
          </p>
          <p>
            <strong>What it does not tell you.</strong> logP is not a measure of
            evaporation, strength or smell. The{' '}
            <Link href="/volatility" className={LEGAL_LINK_CLASSNAME}>
              volatility map
            </Link>{' '}
            plots it beside molecular weight for context, and how long a
            material lasts still has to be found out on a blotter.
          </p>
          <p>
            <strong>Where the number comes from.</strong> RDKit estimates it
            with the Crippen method, which gives each atom a value according to
            its neighbours and adds them up. A laboratory measurement can differ
            by half a unit or more, and half a unit is already a factor of
            three. Read 4.5 as “strongly oil-loving”, not as an exact figure,
            and do not read much into a small gap between two materials.
          </p>
        </div>
        <p>
          <strong>Structurally similar</strong> compares the molecule with the
          other published materials and scores how many structural fragments
          they share, from 0 (none) to 1 (identical).
        </p>
        <SimilarityBands />
        <p>
          With a small catalogue, most pages have no neighbour above 0.3, so the
          section does not appear.
        </p>
        <p>
          Similar structure does not mean similar smell. Molecules that look
          almost identical on paper can smell nothing alike, and molecules that
          smell alike can look nothing alike.
        </p>
        <p>
          A page may one day carry a box labelled <strong>Experimental</strong>{' '}
          with predicted odor descriptors. That would be the output of a
          computer model, kept apart from the description and never presented as
          one. No page shows it today.
        </p>
      </LegalSection>

      <LegalSection id="finding" heading="Finding materials">
        <LegalList>
          <li>
            <strong>Search</strong> (the search box, or Cmd-K / Ctrl-K) matches
            names, trade names and other synonyms, and forgives small typos. A
            CAS number goes straight to its material. A family, such as “woody”,
            or a word the sources use for a smell, such as “marine”, lists the
            materials it fits.
          </li>
          <li>
            <Link href="/materials" className={LEGAL_LINK_CLASSNAME}>
              Materials
            </Link>{' '}
            lists everything published, and filters by a word the sources use,
            by family or by structural class, such as lactone or macrocyclic
            ketone. Structural classes are worked out from the structure, not
            assigned by hand. The list can also be put in order of IFRA limit
            for one product category. A material with no percentage there is
            listed apart, under the reason.
          </li>
          <li>
            <Link href="/structure" className={LEGAL_LINK_CLASSNAME}>
              Structure search
            </Link>{' '}
            matches a pattern written in SMARTS, a notation for parts of a
            molecule. It is for readers who already know some chemistry.
          </li>
        </LegalList>
      </LegalSection>
    </AboutShell>
  )
}
