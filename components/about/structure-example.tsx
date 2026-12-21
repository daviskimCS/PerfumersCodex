import type { ReactNode } from 'react'
import Link from 'next/link'

import { LEGAL_LINK_CLASSNAME } from '@/components/legal/legal-page'
import { Field, FieldList } from '@/components/material/section'
import { MaterialStructure } from '@/components/material/structure'
import { StructurePlate } from '@/components/material/structure-plate'
import { Skeleton } from '@/components/ui/skeleton'
import { getMaterialBySlug } from '@/lib/db/materials'

/**
 * /about's one picture: a published material's structure drawing beside the
 * SMILES it was drawn from, in place of two glossary rows that described
 * them in words.
 *
 * The drawing, the SMILES and the name come through `getMaterialBySlug`, the
 * same reviewed, fingerprint-checked read a material page makes, so this
 * shows nothing a reader could not already see on that page. The page
 * streams it behind `AboutStructureFallback`, as the homepage does its plate,
 * so the text never waits for the database.
 *
 * Iso E Super because /about already names it as its example of a synthetic.
 * `/about/example` shows the same material's whole page (`EXAMPLE_SLUG`).
 * If it is not published (the review gate hides a page whenever its data
 * changes) or has no drawing, the two definitions return as text: the
 * section must never lose them. A failed read is not caught here; it reaches
 * `app/about/error.tsx` (docs/architecture.md D4).
 */
export const EXAMPLE_SLUG = 'iso-e-super'

/*
 * One frame for the figure and for its placeholder, so that nothing under it
 * moves when the drawing arrives. From `lg` the drawing stands beside the
 * text and needs a width of its own, because an empty plate has none. 75 is
 * the 300px an SVG takes by itself.
 */
const FRAME = 'flex flex-col gap-6 lg:flex-row lg:items-center'
const DRAWING = 'shrink-0 lg:w-75'
const TEXT = 'min-w-0 space-y-4'

export async function AboutStructure() {
  const material = await getMaterialBySlug(EXAMPLE_SLUG)

  if (
    material === null ||
    material.smiles === null ||
    material.structure === null
  ) {
    return (
      <FieldList>
        <Field
          term="Structure drawing"
          value="A two-dimensional drawing of the molecule, made by the RDKit chemistry software from the material's SMILES string. It is a picture of the chemistry, not a cited fact."
        />
        <Field
          term="SMILES"
          value="A line of text that spells out a molecule's structure so software can read it. The drawing, the computed values and the similarity scores are all worked out from it."
        />
      </FieldList>
    )
  }

  return (
    <figure className={FRAME}>
      <div className={DRAWING}>
        <MaterialStructure
          smiles={material.smiles}
          structure={material.structure}
          // The 3D model is a material-page feature; this stays a picture
          // with no client JavaScript.
          conformer={null}
          name={material.canonicalName}
        />
      </div>
      <figcaption className={TEXT}>
        <div>
          <p className="text-sm text-muted-foreground">SMILES</p>
          <p className="mt-1 font-mono text-sm break-all">{material.smiles}</p>
        </div>
        <Caption
          name={
            <Link
              href={`/materials/${material.slug}`}
              className={LEGAL_LINK_CLASSNAME}
            >
              {material.canonicalName}
            </Link>
          }
        />
      </figcaption>
    </figure>
  )
}

function Caption({ name }: { name: ReactNode }) {
  return (
    <p className="text-sm text-muted-foreground">
      The structure drawing of {name}, and its SMILES: a line of text that
      spells out a molecule’s structure so software can read it. The RDKit
      chemistry software draws the picture from it, and the computed values and
      the similarity scores are worked out from it too. The drawing is a picture
      of the chemistry, not a cited fact. On a material page the SMILES is under
      Names and identifiers.
    </p>
  )
}

/**
 * The figure's shape while the drawing streams in: no layout shift. The
 * caption holds its own place, unseen, because the number of lines it takes
 * changes with the screen and with its wording. The SMILES is not known yet
 * and is given one line.
 */
export function AboutStructureFallback() {
  return (
    <div aria-hidden="true" className={FRAME}>
      <div className={DRAWING}>
        <StructurePlate>{null}</StructurePlate>
      </div>
      <div className={TEXT}>
        <div>
          <Skeleton className="h-5 w-16" />
          <Skeleton className="mt-1 h-5 w-full" />
        </div>
        <Skeleton>
          <div className="invisible">
            <Caption name="Iso E Super" />
          </div>
        </Skeleton>
      </div>
    </div>
  )
}
