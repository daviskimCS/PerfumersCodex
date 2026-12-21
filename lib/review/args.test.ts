import { describe, expect, it } from 'vitest'

import { parseReviewArgs, ReviewUsageError } from '@/lib/review/args'

/**
 * The first version of this CLI took `--revoke` as a flag, and
 * `npm run db:review --revoke civetone` (no `--`) reached the script as just
 * `civetone`, which PUBLISHED it. Every case below that is not a clean verb
 * must be a usage error, never a publish.
 */
describe('parseReviewArgs', () => {
  it.each([
    [['list'], { verb: 'list' }],
    [['refresh'], { verb: 'refresh' }],
    [['show', 'iso-e-super'], { verb: 'show', slug: 'iso-e-super' }],
    [['revoke', 'civetone'], { verb: 'revoke', slug: 'civetone' }],
    [
      ['publish', 'javanol', '0123456789abcdef'],
      { verb: 'publish', slug: 'javanol', fingerprint: '0123456789abcdef' },
    ],
    [['words'], { verb: 'words' }],
    [['show-word', 'balsamic'], { verb: 'show-word', word: 'balsamic' }],
    // One quoted argument: a word of several words stays whole.
    [
      ['show-word', 'new mown hay'],
      { verb: 'show-word', word: 'new mown hay' },
    ],
    [['revoke-word', 'balsamic'], { verb: 'revoke-word', word: 'balsamic' }],
    [
      ['publish-word', 'balsamic', '0123456789abcdef'],
      {
        verb: 'publish-word',
        word: 'balsamic',
        fingerprint: '0123456789abcdef',
      },
    ],
  ])('parses %j', (argv, expected) => {
    expect(parseReviewArgs(argv)).toEqual(expected)
  })

  it.each([
    [['civetone'], 'a bare slug (what npm leaves after eating --revoke)'],
    [['publish', 'javanol'], 'publish without the fingerprint that was shown'],
    [['--revoke', 'civetone'], 'the old flag form'],
    [['revoke', '--', 'civetone'], 'a stray separator'],
    [['show'], 'show without a slug'],
    [['list', 'extra'], 'list with an argument'],
    [['revoke', 'a', 'b'], 'two slugs'],
    [[], 'nothing'],
    [['publish-word', 'balsamic'], 'a word published without a fingerprint'],
    [['show-word'], 'show-word without a word'],
    [['show-word', 'new', 'mown', 'hay'], 'an unquoted word of several words'],
    [
      ['--publish-word', 'balsamic', '0123456789abcdef'],
      'a word verb as a flag',
    ],
    [['words', 'balsamic'], 'words with an argument'],
  ])('refuses %j (%s)', (argv) => {
    expect(() => parseReviewArgs(argv)).toThrow(ReviewUsageError)
  })

  it('refuses when npm swallowed one of our flags', () => {
    expect(() =>
      parseReviewArgs(['civetone'], { npm_config_revoke: 'true' })
    ).toThrow(/npm consumed --revoke/)
  })

  it('refuses when npm swallowed a word verb typed as a flag', () => {
    // npm names the variable with underscores.
    expect(() =>
      parseReviewArgs(['balsamic', '0123456789abcdef'], {
        npm_config_publish_word: 'true',
      })
    ).toThrow(/npm consumed --publish-word/)
  })
})
