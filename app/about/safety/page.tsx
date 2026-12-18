import type { Metadata } from 'next'
import type { ReactNode } from 'react'

import { AboutShell } from '@/components/about/about-shell'
import { WorkedExample } from '@/components/about/reading-aids'
import {
  LEGAL_LINK_CLASSNAME,
  LegalList,
  LegalSection,
} from '@/components/legal/legal-page'
import { Field, FieldList } from '@/components/material/section'

/**
 * What a material page's safety section means, and what lies outside it. One
 * of the four About pages (`components/about/about-shell.tsx`). Static text:
 * no read, so no `loading.tsx` or `error.tsx` (docs/architecture.md D4).
 *
 * The first two sections describe what the code and the data rules do, so
 * re-check them when either changes:
 *
 *   IFRA, GHS   components/material/safety-panel.tsx; one row per IFRA code
 *               (5A, 10B, 12): data repo DATA-DECISIONS D19 and
 *               usage-categories.SOURCE.md. Majority GHS only: D14a
 *   naturals    components/material/constituents.tsx
 *
 * `#ifra` is linked from the limit calculator on a material page, for the
 * worked example.
 *
 * The last two sections are the only place the site states facts about the
 * world outside its own pages without a numbered citation, so each figure
 * links to the document it was read from, and was read there on 2026-12-17:
 *
 *   "about 260 Standards"   the 263 entries of IFRA's Index of IFRA
 *                           Standards, 51st Amendment (30 June 2023), counted
 *                           by publication year from the PDF's text. Written
 *                           as "about" because the count is this site's, not
 *                           a total IFRA prints. A new amendment changes it:
 *                           the 52nd is expected in January 2027
 *   3,691 ingredients       "About the IFRA Transparency List", 2025 edition,
 *                           which also prints "perfumer's palette"
 *   RIFM                    rifm.org/safety-assessment-program ("each
 *                           fragrance-producing ingredient in use by the
 *                           industry"; the Expert Panel "reviews, approves,
 *                           and co-authors" the assessments)
 *   Annex II, Annex III     the annex titles of Regulation (EC) No 1223/2009
 *   allergen labelling      Regulation (EU) 2023/1545: recitals 5 to 7 (24
 *                           named already, 56 more, 0,001 % and 0,01 %) and
 *                           the annex's footnotes (31 July 2026 and 2028)
 *
 * Nothing here says what a perfumer should do about a material, and nothing
 * may: the page describes the rules and points at them.
 */

export const metadata: Metadata = {
  title: 'Safety and standards',
  description:
    'How to read IFRA limits and GHS hazard codes on Perfumers Codex, why most fragrance materials have no IFRA Standard, and which rules the site does not record.',
}

const CONTENTS = [
  { id: 'ifra', label: 'IFRA limits' },
  { id: 'ghs', label: 'GHS hazards' },
  { id: 'no-standard', label: 'No Standard' },
  { id: 'other-rules', label: 'Other rules' },
] as const

const SOURCES = {
  index:
    'https://d3t14p1xronwr0.cloudfront.net/docs/Standards-Documentation/ifra-51st-amendment-index-of-ifra-standards.pdf',
  transparency:
    'https://ifrafragrance.org/transparency-list/about-the-ifra-transparency-list',
  rifmProgram: 'https://rifm.org/safety-assessment-program/',
  rifmAssessments: 'https://fragrancematerialsafetyresource.elsevier.com/',
  cosmetics: 'https://eur-lex.europa.eu/eli/reg/2009/1223/oj',
  allergens: 'https://eur-lex.europa.eu/eli/reg/2023/1545/oj',
} as const

/** A link to a document on another site, in the prose link treatment. */
function Outside({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} rel="noreferrer noopener" className={LEGAL_LINK_CLASSNAME}>
      {children}
    </a>
  )
}

export default function AboutSafetyPage() {
  return (
    <AboutShell
      path="/about/safety"
      title="Safety and standards"
      lead="How to read the limits and hazard codes on a material page, what it means when a material has none, and which rules this site does not record."
      sections={CONTENTS}
    >
      <LegalSection id="ifra" heading="Safety: IFRA limits">
        <p>
          IFRA, the International Fragrance Association, is the fragrance
          industry’s self-regulatory body. Its Standards limit how much of an
          ingredient may be used, ban it, or set conditions on it, depending on
          the kind of product it goes into.
        </p>
        <p>
          <strong>Categories.</strong> IFRA sorts products by how they touch the
          body: lip products are Category 1, deodorants Category 2, fine
          fragrance (perfume, eau de toilette, cologne) Category 4, rinse-off
          soaps and shampoos Category 9, and products not meant to touch the
          skin, such as candles, Category 12. Some categories are split into
          lettered subcategories with limits of their own: 5A to 5D, 7A and 7B,
          10A and 10B, 11A and 11B. Body lotions (5A) and baby creams (5D), for
          example, can carry very different limits for the same material.
        </p>
        <p>
          The table has one row for each category or subcategory, under the code
          IFRA prints in the Standard, with IFRA’s description of the products
          it covers. Use the row for the product you are actually making. The
          highlighted row is the one for the product category you choose above
          the table. Until you choose one, it is Category 4, fine fragrance.
        </p>
        <p>
          <strong>The limit</strong> is the highest share of the material
          allowed in the <em>finished product</em>: the perfume or lotion as it
          is sold, not your fragrance concentrate.
        </p>
        <WorkedExample />
        <FieldList>
          <Field
            term="“5% maximum”"
            value="A restriction: no more than that share in the finished product for that category."
          />
          <Field
            term="Prohibited"
            value="The material must not be used in that category at all."
          />
          <Field
            term="Specification"
            value="IFRA sets a condition on the material itself, such as a purity requirement, rather than only a percentage."
          />
        </FieldList>
        <p>
          <strong>Amendment and verified date.</strong> IFRA revises its
          Standards in numbered amendments. The badge names the amendment that
          issued the Standard. A Standard stays in force through later
          amendments until IFRA revises it, so an older number is not
          necessarily out of date. The verified date is when the limit was last
          checked against IFRA’s own documents.
        </p>
        <p>
          <strong>“No IFRA Standard”</strong> means the complete index of
          Standards for the named amendment was checked and this material is not
          in it. It is a statement about that amendment, not a statement that
          the material is safe at any dose.{' '}
          <strong>“No IFRA limits recorded yet”</strong> is different: it means
          nobody has checked.
        </p>
      </LegalSection>

      <LegalSection id="ghs" heading="Safety: GHS hazards">
        <p>
          GHS, the Globally Harmonized System, gives each kind of hazard a code,
          such as H317, “may cause an allergic skin reaction”. Each code on a
          page cites the safety data sheet or classification it came from. When
          companies classify a material differently, only the classification
          most of them agree on is recorded.
        </p>
        <p>
          “No GHS hazard codes recorded” does not mean a material is free of
          hazards. Every safety section ends with the same line, and it is the
          most important one on the site:
        </p>
        {/* Quoted verbatim from components/material/safety-panel.tsx, as
            /terms does: if one is reworded, reword the others with it. */}
        <p className="border-l-2 border-brand pl-4 text-lg">
          This page is a reference, not a regulatory authority. Check the
          current IFRA standard and the supplier’s safety data sheet before you
          formulate.
        </p>
      </LegalSection>

      <LegalSection id="no-standard" heading="Most materials have no Standard">
        <p>
          Most fragrance materials have no IFRA Standard. The{' '}
          <Outside href={SOURCES.index}>index for the 51st Amendment</Outside>{' '}
          lists about 260 Standards, and some of those ban a material outright.
          IFRA’s{' '}
          <Outside href={SOURCES.transparency}>Transparency List</Outside>, its
          overview of the ingredients used to make fragrances, counted 3,691 in
          its 2025 edition.
        </p>
        <p>
          So “No IFRA Standard” on a material page is the ordinary case, not a
          gap in the research. It is also not a clearance. It says that IFRA has
          issued no limit, ban or condition for the material under that
          amendment, and nothing more.
        </p>
        <p>
          It does not mean nobody has looked. RIFM, the Research Institute for
          Fragrance Materials, runs a{' '}
          <Outside href={SOURCES.rifmProgram}>
            safety assessment program
          </Outside>{' '}
          that it says covers each fragrance ingredient the industry uses, and
          an Expert Panel reviews and approves each assessment. The published
          assessments are{' '}
          <Outside href={SOURCES.rifmAssessments}>free to read</Outside>. This
          site does not record them yet.
        </p>
        <p>Three things still apply to a material with no Standard:</p>
        <LegalList>
          <li>
            <strong>Its hazard classification.</strong> The GHS codes on its
            page and the supplier’s safety data sheet do not depend on IFRA.
          </li>
          <li>
            <strong>The Standards of what it contains.</strong> A natural is a
            mixture, and the restricted molecules in it count toward those
            molecules’ limits. Where IFRA publishes the shares it assumes, the
            material’s page lists them.
          </li>
          <li>
            <strong>The law where the product is sold.</strong> The next section
            names the rules a perfumer meets most often.
          </li>
        </LegalList>
      </LegalSection>

      <LegalSection id="other-rules" heading="Rules this site does not record">
        <p>
          IFRA Standards are rules the fragrance industry sets for itself. A
          finished product also has to meet the law where it is sold. None of
          what follows is on a material page yet, so read it at the source.
        </p>
        <p>
          <strong>EU Cosmetics Regulation.</strong>{' '}
          <Outside href={SOURCES.cosmetics}>
            Regulation (EC) No 1223/2009
          </Outside>{' '}
          is the law for cosmetic products sold in the European Union. Its Annex
          II lists substances prohibited in cosmetic products, and its Annex III
          lists substances a product may contain only within the restrictions it
          states.
        </p>
        <p>
          <strong>EU allergen labelling.</strong> Under the same Regulation,
          certain fragrance substances must be named in a product’s ingredient
          list when it contains more than 0.001% of one in a leave-on product,
          or 0.01% in a rinse-off product.{' '}
          <Outside href={SOURCES.allergens}>Regulation (EU) 2023/1545</Outside>{' '}
          lengthened that list: it counts 24 allergens that already had to be
          named and 56 more. Products that do not follow the longer list could
          be placed on the EU market until 31 July 2026, and may stay on sale
          until 31 July 2028. The labelling rule names a substance. It is not a
          limit on how much may be used.
        </p>
        <p>
          <strong>IFRA Transparency List.</strong> The{' '}
          <Outside href={SOURCES.transparency}>list</Outside> IFRA calls the
          “perfumer’s palette”. Being on it says a material is in use. It is not
          a Standard and sets no limit.
        </p>
        <p>
          Other countries have rules of their own, and this page does not cover
          them.
        </p>
      </LegalSection>
    </AboutShell>
  )
}
