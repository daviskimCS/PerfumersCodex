/**
 * The review gate's command (migration 0008). The only way anything reaches
 * readers.
 *
 *   npm run db:review list                          # where everything stands
 *   npm run db:review show iso-e-super              # everything its page would show
 *   npm run db:review publish iso-e-super <fp>      # publish what `show` printed
 *   npm run db:review revoke civetone               # take it down again
 *   npm run db:review refresh                       # recompute stored fingerprints
 *
 * And for the cited glossary (migration 0018), whose definitions of odor
 * words have a gate of their own and show above a word's list, never on a
 * material page:
 *
 *   npm run db:review words                         # every stored definition
 *   npm run db:review show-word balsamic            # what the list would print
 *   npm run db:review publish-word balsamic <fp>    # publish the one `show-word` printed
 *   npm run db:review revoke-word balsamic          # take the word's definitions down
 *
 * The fingerprint covers what the page RENDERS (lib/review/fingerprint.ts):
 * the material's own rows and the shared ones it shows (family names, IFRA
 * category names, hazard statements, class names, full citation rows,
 * similar materials). `publish` refuses unless the fingerprint you pass is
 * still the current one, so what goes live is exactly what `show` showed you.
 * If anything changes afterwards, from any writer, the page hides itself.
 *
 * Verbs are positional, never flags (lib/review/args.ts): npm swallows
 * `--flags` typed without a separating `--`, which once turned a revoke into
 * a publish.
 *
 * Operator tool: it calls lib/db directly, like the seed.
 */
import { config as loadEnvFile } from 'dotenv'

import { wordHref } from '@/lib/browse'
import { combineCitedOdors, headWord } from '@/lib/cited-odors'
import { closeConnections } from '@/lib/db'
import {
  assertGlossaryMigrated,
  assertReviewGateMigrated,
  listDefinitionStatus,
  listReviewStatus,
  publishDefinition,
  publishMaterial,
  refreshFingerprints,
  ReviewError,
  revokeDefinitions,
  revokeMaterial,
  type DefinitionStatus,
  type ReviewStatus,
} from '@/lib/db/review'
import { loadMaterialForReview } from '@/lib/db/materials'
import { dosageRange } from '@/lib/dosage-range'
import { parseReviewArgs, ReviewUsageError } from '@/lib/review/args'
import { materialFingerprint, shortFingerprint } from '@/lib/review/fingerprint'
import { NEXT_STEP } from '@/lib/review/state'
import type { MaterialDetail } from '@/lib/types'

function printStatuses(statuses: ReviewStatus[]): void {
  if (statuses.length === 0) {
    console.log('no materials in the database')
    return
  }
  for (const status of statuses) {
    const fingerprint =
      status.fingerprint === null ? '' : shortFingerprint(status.fingerprint)
    console.log(
      `${status.slug.padEnd(28)} ${status.state.padEnd(22)} ${fingerprint.padEnd(17)} ${NEXT_STEP[status.state]}`
    )
  }
  const published = statuses.filter((status) => status.state === 'published')
  console.log(`\n${published.length} of ${statuses.length} visible to readers`)
}

/** What to do next about a definition, per state. */
const DEFINITION_NEXT_STEP: Record<DefinitionStatus['state'], string> = {
  published: 'visible to readers',
  'awaiting review':
    'npm run db:review show-word <word>, read it, then: npm run db:review publish-word <word> <fingerprint>',
  'changed since review':
    'it or its source changed after review: show-word it again, re-read, then publish-word',
}

function printDefinitionStatuses(statuses: DefinitionStatus[]): void {
  if (statuses.length === 0) {
    console.log('no definitions in the database')
    return
  }
  for (const { stored, state } of statuses) {
    console.log(
      `${stored.definition.word.padEnd(22)} ${stored.definition.attribution.padEnd(24)} ` +
        `${state.padEnd(22)} ${shortFingerprint(stored.fingerprint).padEnd(17)} ${DEFINITION_NEXT_STEP[state]}`
    )
  }
  const published = statuses.filter(({ state }) => state === 'published')
  console.log(
    `\n${published.length} of ${statuses.length} definitions visible to readers`
  )
}

/**
 * Every definition of one word, as the word's list would print it: the
 * heading and the quote exactly as stored, the credit, and the whole source
 * line. Each has its own fingerprint, which is what `publish-word` takes.
 */
function printWord(word: string, statuses: DefinitionStatus[]): void {
  const lines: string[] = [
    `${word}  (${wordHref(word)})`,
    "Quoted from sources, not this site's wording, and not a description of any material.",
  ]
  for (const { stored, state } of statuses) {
    const { definition, fingerprint } = stored
    const source = definition.source
    lines.push(
      '',
      `${definition.attribution}, under "${definition.term}":`,
      `  "${definition.quote}"`,
      `  credit: ${definition.credit ?? '(none)'}`,
      `  source: ${source.title} — ${source.type}${source.author ? `, ${source.author}` : ''}` +
        `${source.publishedAt ? `, published ${source.publishedAt}` : ''}, accessed ${source.accessedAt}` +
        `${source.url ? `\n          ${source.url}` : ''}`,
      `  fingerprint: ${shortFingerprint(fingerprint)}  (${state})`,
      `  to publish exactly this: npm run db:review publish-word ${JSON.stringify(word)} ${shortFingerprint(fingerprint)}`
    )
  }
  console.log(lines.join('\n'))
}

/**
 * The head word a typed word belongs to: definitions are stored under it, so
 * `show-word musky` shows what is filed under "musk".
 */
function headWordOf(typed: string): string {
  const word = headWord(typed)
  if (word !== typed) console.log(`"${typed}" is filed under "${word}"\n`)
  return word
}

/** Everything the page would render, in page order, as plain text. */
function printDetail(detail: MaterialDetail, unpublished: Set<string>): void {
  const sourceNumber = (id: string): number =>
    detail.sources.findIndex((source) => source.id === id) + 1
  const cite = (id: string | null): string => {
    if (id === null) return ' [uncited]'
    const number = sourceNumber(id)
    return number === 0 ? ' [?]' : ` [${number}]`
  }
  const lines: string[] = []
  const section = (title: string, rows: string[]): void => {
    lines.push(`\n${title}`)
    lines.push(
      ...(rows.length === 0 ? ['  (none)'] : rows.map((row) => `  ${row}`))
    )
  }

  lines.push(`${detail.canonicalName}  (/materials/${detail.slug})`)
  section('Identity', [
    `type: ${detail.materialType}`,
    `CAS: ${detail.casNumber ?? '—'}${cite(detail.identitySourceId)}`,
    `IUPAC: ${detail.iupacName ?? '—'}`,
    `formula: ${detail.molecularFormula ?? '—'}   MW: ${detail.molecularWeight ?? '—'}`,
    `SMILES: ${detail.smiles ?? '—'}`,
  ])
  section(
    'Families (names are shared reference data)',
    detail.families.map((f) => `${f.name}  (${f.slug})`)
  )
  section(
    'Where it comes from',
    detail.origin.map(
      (step) => `${step.kind}: ${step.value}${cite(step.sourceId)}`
    )
  )
  section(
    'Restricted molecules in it (the shares IFRA assumes)',
    detail.constituents.map(
      (row) =>
        `${row.name}  CAS ${row.casNumber}: ${row.sharePct} %${cite(row.sourceId)}` +
        `${row.reportedMax ? `, reported up to ${row.reportedMax.pct} %${cite(row.reportedMax.sourceId)}` : ''}` +
        `, ${row.structureSourceId === null ? 'no drawing' : `drawn${cite(row.structureSourceId)}`}` +
        `${row.slug === null ? '' : `, links to ${row.slug}${unpublished.has(row.slug) ? ' once it is published' : ''}`}`
    )
  )
  section(
    'Structural classes (computed)',
    detail.chemicalClasses.map((c) => {
      // The atoms its chip tints on the page, as RDKit numbers them.
      const atoms = detail.classMatches.find((m) => m.slug === c.slug)?.atoms
      return `${c.name}  (${c.slug})  ${atoms ? `tints atoms ${atoms.join(', ')}` : 'no highlight'}`
    })
  )
  section(
    'Synonyms',
    detail.synonyms.map((s) => `${s.name}  — ${s.type}${cite(s.sourceId)}`)
  )
  section(
    'IFRA limits (category names are shared reference data)',
    detail.usageLimits.map(
      (l) =>
        `Cat ${l.categoryId} ${l.categoryName}: ${l.restrictionType}` +
        `${l.maxPct === null ? '' : ` ${l.maxPct}%`}, ${l.ifraAmendmentVersion} amendment, ` +
        `verified ${l.verifiedAt}${l.notes ? ` — ${l.notes}` : ''}${cite(l.sourceId)}`
    )
  )
  section(
    'Verified IFRA absences',
    detail.ifraAbsences.map(
      (a) =>
        `no Standard as of ${a.ifraAmendmentVersion}, verified ${a.verifiedAt}${a.notes ? ` — ${a.notes}` : ''}${cite(a.sourceId)}`
    )
  )
  section(
    'GHS hazards (statements are shared reference data)',
    detail.hazards.map(
      (h) => `${h.code} ${h.description} (${h.category})${cite(h.sourceId)}`
    )
  )
  section(
    'Olfactive description',
    detail.olfactive === null
      ? []
      : [
          `${detail.olfactive.description}${cite(detail.olfactive.sourceId)}`,
          `tenacity ${detail.olfactive.tenacity ?? '—'}, projection ${detail.olfactive.projection ?? '—'}, facets ${detail.olfactive.keyFacets.join(', ') || '—'}`,
        ]
  )
  // Quoted, never written: each line is a source's own words, and the page
  // combines their terms under the maker's description, apart from it.
  section(
    "What sources say (quoted from sources, not the maker's description)",
    detail.citedOdors.length === 0
      ? []
      : [
          `combined: ${combineCitedOdors(detail.citedOdors)
            .map(
              // Ascending, as the page prints them.
              ({ term, sourceIds }) =>
                `${term}${[...sourceIds]
                  .sort((a, b) => sourceNumber(a) - sourceNumber(b))
                  .map(cite)
                  .join('')}`
            )
            .join(' · ')}`,
          ...detail.citedOdors.map(
            (line) =>
              `${line.attribution}: "${line.quote}"` +
              `${line.context ? ` (${line.context})` : ''}${cite(line.sourceId)}` +
              ` — terms: ${line.descriptors.join(' | ')}`
          ),
        ]
  )
  // The page's labels, and its one citation on the first field that prints.
  const usage = detail.usageGuidance
  section(
    'Usage guidance',
    usage === null
      ? []
      : [
          ['Typical use', dosageRange(usage)],
          ['Note', usage.thresholdNote],
          ['Dilution', usage.dilutionNote],
        ]
          .filter(([, value]) => value)
          .map(
            ([term, value], index) =>
              `${term}: ${value}${index === 0 ? cite(usage.sourceId) : ''}`
          )
  )
  section(
    'Landmark uses',
    detail.landmarkUses.map(
      (u) =>
        `${u.perfumeName}${u.house ? `, ${u.house}` : ''}${u.year ? ` (${u.year})` : ''}${u.notes ? ` — ${u.notes}` : ''}${cite(u.sourceId)}`
    )
  )
  section(
    'Computed properties',
    detail.computed === null
      ? []
      : [
          `logP ${detail.computed.logp ?? '—'}, TPSA ${detail.computed.tpsa ?? '—'}, heavy atoms ${detail.computed.heavyAtomCount ?? '—'} (RDKit ${detail.computed.rdkitVersion})`,
        ]
  )
  // The drawing is markup, so the review prints its provenance, not the SVG.
  // It is drawn from the SMILES above; checking that is checking the drawing.
  section(
    'Structure diagram (drawn from the SMILES)',
    detail.structure === null
      ? []
      : [
          `drawn by RDKit ${detail.structure.rdkitVersion} (${detail.structure.svg.length} bytes of SVG)`,
        ]
  )
  // Coordinates are not reviewable as text either. The model on the page is
  // this molfile; look at it there before publishing.
  section(
    '3D model (computed from the SMILES)',
    detail.conformer === null
      ? []
      : [
          `one low-energy conformer, ${conformerAtomCount(detail.conformer.molfile)} atoms including hydrogens, computed by OpenChemLib ${detail.conformer.openchemlibVersion}: press "View in 3D" on the page to check it`,
        ]
  )
  section(
    'Similar materials',
    detail.similar.map(
      (n) =>
        `${n.canonicalName} (${n.slug}) Tanimoto ${n.tanimoto}` +
        `${unpublished.has(n.slug) ? '   [not published: hidden from the page until it is]' : ''}`
    )
  )
  section(
    'Odor predictions (experimental module)',
    detail.odorPredictions.map(
      (p) => `${p.descriptor} ${p.probability} (model ${p.modelVersion})`
    )
  )
  section(
    'Sources (as cited, numbered)',
    detail.sources.map(
      (s, i) =>
        `[${i + 1}] ${s.title} — ${s.type}${s.author ? `, ${s.author}` : ''}` +
        `${s.publishedAt ? `, published ${s.publishedAt}` : ''}, accessed ${s.accessedAt}` +
        `${s.url ? `\n      ${s.url}` : ''}`
    )
  )
  console.log(lines.join('\n'))
}

async function main(): Promise<void> {
  const command = parseReviewArgs(process.argv.slice(2), process.env)
  // tsx is not Next.js: load .env.local the same way the seed does.
  loadEnvFile({ path: '.env.local', quiet: true })
  loadEnvFile({ quiet: true })

  switch (command.verb) {
    case 'words':
    case 'show-word':
    case 'publish-word':
    case 'revoke-word':
      await assertGlossaryMigrated()
      break
    default:
      await assertReviewGateMigrated()
  }

  switch (command.verb) {
    case 'list':
      printStatuses(await listReviewStatus())
      return
    case 'refresh':
      printStatuses(await refreshFingerprints())
      return
    case 'show': {
      const loaded = await loadMaterialForReview(command.slug)
      if (loaded === null) {
        throw new ReviewError(
          `${command.slug}: no live material with that slug`
        )
      }
      printDetail(loaded.detail, loaded.unpublishedLinks)
      const fingerprint = materialFingerprint(loaded.detail)
      const live = loaded.reviewedHash === fingerprint
      console.log(
        `\nfingerprint: ${shortFingerprint(fingerprint)}  (${live ? 'published in exactly this form' : 'not published in this form'})` +
          `\nto publish exactly this: npm run db:review publish ${command.slug} ${shortFingerprint(fingerprint)}`
      )
      return
    }
    case 'publish': {
      const result = await publishMaterial(command.slug, command.fingerprint)
      console.log(
        result.alreadyPublished
          ? `${command.slug}: already published in this form`
          : `${command.slug}: published — ${result.loaded.detail.canonicalName} (${shortFingerprint(result.fingerprint)})`
      )
      return
    }
    case 'words':
      printDefinitionStatuses(await listDefinitionStatus())
      return
    case 'show-word': {
      const word = headWordOf(command.word)
      const statuses = await listDefinitionStatus(word)
      if (statuses.length === 0) {
        throw new ReviewError(`${word}: no definition is stored for that word`)
      }
      printWord(word, statuses)
      return
    }
    case 'publish-word': {
      const word = headWordOf(command.word)
      const result = await publishDefinition(word, command.fingerprint)
      const { attribution } = result.stored.definition
      console.log(
        result.alreadyPublished
          ? `${word}: ${attribution}'s definition is already published in this form`
          : `${word}: published ${attribution}'s definition (${shortFingerprint(result.stored.fingerprint)})`
      )
      return
    }
    case 'revoke-word': {
      const word = headWordOf(command.word)
      const revoked = await revokeDefinitions(word)
      console.log(
        revoked === 0
          ? `${word}: no published definition; nothing to revoke`
          : `${word}: ${revoked === 1 ? '1 definition' : `${revoked} definitions`} revoked — hidden from readers`
      )
      return
    }
    case 'revoke': {
      const outcome = await revokeMaterial(command.slug)
      console.log(
        outcome === 'revoked'
          ? `${command.slug}: review revoked — hidden from readers`
          : `${command.slug}: was not reviewed; nothing to revoke`
      )
      return
    }
  }
}

main()
  .then(closeConnections)
  .catch(async (error: unknown) => {
    if (error instanceof ReviewUsageError || error instanceof ReviewError) {
      console.error(`review: ${error.message}`)
    } else {
      console.error(error)
    }
    process.exitCode = 1
    await closeConnections()
  })

/** The atom count from a V2000 molfile's counts line (line 4). */
function conformerAtomCount(molfile: string): number {
  return Number.parseInt(molfile.split('\n')[3]?.slice(0, 3) ?? '', 10)
}
