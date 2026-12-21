import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

import {
  CHEMICAL_CLASSES_FILE,
  DEFINITION_QUOTE_MAX,
  FAMILIES_FILE,
  GLOSSARY_FILE,
  HAZARD_CODES_FILE,
  USAGE_CATEGORIES_FILE,
  validateMaterialData,
  type MaterialDataError,
  type MaterialDataFile,
  type MaterialDataInput,
} from '@/lib/validation/material-data'

/**
 * The cited glossary's file (`glossary/odor-words.json`): what a published
 * source says an odor word means. These are the rules that keep a definition
 * the source's own and tied to the word it was written for. The fixtures are
 * loudly synthetic, like every other one: no real word is defined here.
 */
const FIXTURES_DIR = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../scripts/fixtures'
)

const ALPHA = 'test-material-alpha.json'

function loadFixture(filename: string): MaterialDataFile {
  const raw = readFileSync(path.join(FIXTURES_DIR, filename), 'utf8')
  return { filename, data: JSON.parse(raw) as unknown }
}

const baseline: MaterialDataInput = {
  families: loadFixture(FAMILIES_FILE),
  usageCategories: loadFixture(USAGE_CATEGORIES_FILE),
  hazardCodes: loadFixture(HAZARD_CODES_FILE),
  chemicalClasses: loadFixture(CHEMICAL_CLASSES_FILE),
  // All four: they name each other as similar.
  materials: [
    loadFixture(ALPHA),
    loadFixture('test-material-beta.json'),
    loadFixture('test-material-gamma.json'),
    loadFixture('test-material-delta.json'),
  ],
  glossary: loadFixture(GLOSSARY_FILE),
}

interface LooseSource {
  key: string
  url: string | null
  title: string
}

interface LooseDefinition {
  word?: string
  term?: string
  quote?: string
  attribution?: string
  credit?: string | null
  source_key?: string
}

interface LooseGlossary {
  sources: LooseSource[]
  definitions: LooseDefinition[]
}

/** A fresh copy of the set and its glossary, for one case to break. */
function makeInput(): { input: MaterialDataInput; glossary: LooseGlossary } {
  const input = structuredClone(baseline)
  return { input, glossary: input.glossary?.data as LooseGlossary }
}

function errorsOf(input: MaterialDataInput): MaterialDataError[] {
  const result = validateMaterialData(input)
  return result.ok ? [] : result.errors
}

describe('the glossary file — fixture set', () => {
  it('validates, and comes back in file order with its defaults', () => {
    const result = validateMaterialData(structuredClone(baseline))
    expect(result.ok ? [] : result.errors).toEqual([])
    if (!result.ok) return

    expect(
      result.bundle.glossary?.definitions.map((definition) => [
        definition.word,
        definition.source_key,
        definition.credit,
      ])
    ).toEqual([
      [
        'synthetic-note',
        'test-glossary-source',
        "Test credit line, as a made-up source's terms would word it",
      ],
      ['synthetic-note', 'test-source-2', null],
      ['placeholder-accord', 'test-glossary-source', null],
    ])
  })

  it('is optional: a set without it validates and carries none', () => {
    const { input } = makeInput()
    delete input.glossary

    const result = validateMaterialData(input)
    expect(result.ok && result.bundle.glossary).toBeNull()
  })
})

interface FailureCase {
  name: string
  mutate: (glossary: LooseGlossary) => void
  path: string
  message: RegExp
}

const failureCases: FailureCase[] = [
  {
    name: 'a word that is a form of another word, not the head word',
    // "musky" is a form of "musk" (lib/odor-words.ts).
    mutate: (glossary) => {
      glossary.definitions[0].word = 'musky'
      glossary.definitions[0].term = 'Musky'
    },
    path: 'definitions[0].word',
    message: /not a head word.*"musk"/,
  },
  {
    name: 'a word not written in lower case',
    mutate: (glossary) => {
      glossary.definitions[0].word = 'Synthetic-note'
    },
    path: 'definitions[0].word',
    message: /not a head word/,
  },
  {
    name: 'an entry headed by a different word',
    // The definition of one word never serves another.
    mutate: (glossary) => {
      glossary.definitions[0].term = 'Placeholder-accord'
    },
    path: 'definitions[0].term',
    message: /does not list as a form of "synthetic-note"/,
  },
  {
    name: 'an entry headed by the word and something more',
    mutate: (glossary) => {
      glossary.definitions[0].term = 'Synthetic-note notes'
    },
    path: 'definitions[0].term',
    message: /does not list as a form/,
  },
  {
    name: 'a quote longer than the cap',
    mutate: (glossary) => {
      glossary.definitions[0].quote = 'x'.repeat(DEFINITION_QUOTE_MAX + 1)
    },
    path: 'definitions[0].quote',
    message: /at most 400 characters/,
  },
  {
    name: 'a quote cut with an ellipsis character',
    mutate: (glossary) => {
      glossary.definitions[0].quote = 'Test definition one … defines nothing.'
    },
    path: 'definitions[0].quote',
    message: /ellipsis/,
  },
  {
    name: 'a quote cut with three dots',
    mutate: (glossary) => {
      glossary.definitions[0].quote = 'Test definition one... defines nothing.'
    },
    path: 'definitions[0].quote',
    message: /ellipsis/,
  },
  {
    name: 'a definition with no source',
    mutate: (glossary) => {
      delete glossary.definitions[0].source_key
    },
    path: 'definitions[0].source_key',
    message: /./,
  },
  {
    name: 'a source the file does not declare',
    mutate: (glossary) => {
      glossary.definitions[0].source_key = 'test-source-missing'
    },
    path: 'definitions[0].source_key',
    message: /matches no source declared in this file/,
  },
  {
    name: 'a definition with nobody named as its writer',
    mutate: (glossary) => {
      delete glossary.definitions[0].attribution
    },
    path: 'definitions[0].attribution',
    message: /./,
  },
  {
    name: 'one document defining a word twice',
    mutate: (glossary) => {
      glossary.definitions[1].source_key = 'test-glossary-source'
    },
    path: 'definitions[1].source_key',
    message: /one document defines a word once/,
  },
  {
    name: 'a third definition of one word',
    mutate: (glossary) => {
      glossary.sources.push({
        key: 'test-glossary-source-3',
        url: 'https://example.com/test-glossary-3',
        title: 'Test Glossary Three',
        ...{ type: 'other', accessed_at: '2026-12-20T00:00:00Z' },
      })
      glossary.definitions.push({
        word: 'synthetic-note',
        term: 'synthetic-note',
        quote: 'Test definition four.',
        attribution: 'Test Glossary Three',
        source_key: 'test-glossary-source-3',
      })
    },
    path: 'definitions[3].word',
    message: /already has 2 definitions/,
  },
  {
    name: 'a source key declared twice in the file',
    mutate: (glossary) => {
      glossary.sources.push({ ...glossary.sources[1] })
    },
    path: 'sources[2].key',
    message: /duplicate source key/,
  },
  {
    name: "a key shared with a material file, under another document's title",
    // One key names one document across the whole set, the glossary included.
    mutate: (glossary) => {
      glossary.sources[0].title = 'Some Other Document'
    },
    path: 'sources[0].title',
    message: /shared with test-material-alpha\.json but the title differs/,
  },
  {
    name: "a material file's document under a second key",
    mutate: (glossary) => {
      glossary.sources[1].url = 'https://example.com/test-source-2'
    },
    path: 'sources[1].url',
    message: /already declared under source key "test-source-2"/,
  },
]

describe('the glossary file — rejections', () => {
  it.each(failureCases)('$name', ({ mutate, path: at, message }) => {
    const { input, glossary } = makeInput()
    mutate(glossary)

    const errors = errorsOf(input)
    const hit = errors.find(
      (error) => error.file === GLOSSARY_FILE && error.path === at
    )
    expect(
      hit,
      `expected an error at ${GLOSSARY_FILE}:${at}, got ${JSON.stringify(errors)}`
    ).toBeDefined()
    expect(hit?.message).toMatch(message)
  })

  it('accepts a form the maker listed: "Animal-like" heads a definition of "animal"', () => {
    const { input, glossary } = makeInput()
    glossary.definitions[0].word = 'animal'
    glossary.definitions[0].term = 'ANIMAL-LIKE'

    expect(errorsOf(input)).toEqual([])
  })

  it('refuses the whole set when the glossary is malformed, materials and all', () => {
    const { input } = makeInput()
    input.glossary = { filename: GLOSSARY_FILE, data: [] }

    expect(validateMaterialData(input).ok).toBe(false)
  })
})
