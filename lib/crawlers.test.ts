import { NextRequest } from 'next/server'
import { describe, expect, it } from 'vitest'

import { browseHref, readBrowseQuery } from '@/lib/browse'
import {
  COMBINATION_PATTERNS,
  isCombinedListing,
  isCrawler,
} from '@/lib/crawlers'
import { volatilityHref } from '@/lib/volatility/families'
import { proxy } from '@/proxy'

const META =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36 (compatible; meta-webindexer/1.1 (+https://developers.facebook.com/docs/sharing/webmasters/crawler))'
const CHROME =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36'

describe('isCrawler', () => {
  it.each([
    META,
    'meta-externalagent/1.1',
    'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
    'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm) Chrome/116.0.1938.76 Safari/537.36',
    'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; GPTBot/1.2; +https://openai.com/gptbot)',
    'Mozilla/5.0 (compatible; Baiduspider/2.0; +http://www.baidu.com/search/spider.html)',
    'Mozilla/5.0 (compatible;PetalBot;+https://webmaster.petalsearch.com/site/petalbot)',
  ])('knows %s', (userAgent) => {
    expect(isCrawler(userAgent)).toBe(true)
  })

  it.each([
    ['a reader', CHROME],
    [
      'a Cubot phone',
      'Mozilla/5.0 (Linux; Android 13; CUBOT NOTE 21) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36',
    ],
    // These fetch one page because a person shared a link to it.
    [
      'a Facebook link preview',
      'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)',
    ],
    [
      'a Slack link preview',
      'Slackbot-LinkExpanding 1.0 (+https://api.slack.com/robots)',
    ],
    [
      'a Discord link preview',
      'Mozilla/5.0 (compatible; Discordbot/2.0; +https://discordapp.com)',
    ],
    ['a Twitter link preview', 'Twitterbot/1.0'],
    ['a Telegram link preview', 'TelegramBot (like TwitterBot)'],
    ['no user agent', null],
  ])('lets %s through', (_who, userAgent) => {
    expect(isCrawler(userAgent)).toBe(false)
  })
})

/** Matches a path the way robots.txt does: from the start, `*` for anything. */
function disallowed(path: string): boolean {
  return COMBINATION_PATTERNS.some((pattern) =>
    new RegExp(
      `^${pattern
        .split('*')
        .map((part) => part.replace(/[.+?^${}()|[\]\\]/g, '\\$&'))
        .join('.*')}`
    ).test(path)
  )
}

const SINGLE = [
  '/materials',
  ...[
    { word: 'musk' },
    { sort: 'limit', category: '5A' },
    { sort: 'recently-updated' },
    { recorded: 'no-standard-no-codes' },
    { family: 'woody' },
    { class: 'ester' },
    { page: '2' },
  ].map((params) => browseHref(readBrowseQuery(params))),
  volatilityHref({ family: 'woody' }),
  volatilityHref({ highlight: 'iso-e-super' }),
  '/materials/iso-e-super',
  '/compare?m=iso-e-super,ambroxan',
]

const COMBINED = [
  ...[
    { word: 'musk', family: 'woody' },
    { word: 'musk', page: '2' },
    { word: 'musk', sort: 'limit' },
    { sort: 'limit', category: '4', class: 'ester' },
    { sort: 'recently-updated', family: 'woody' },
    { recorded: 'no-standard-no-codes', class: 'ester' },
    { family: 'woody', class: 'ester' },
    { family: 'woody', page: '2' },
    { class: 'ester', page: '2' },
  ].map((params) => browseHref(readBrowseQuery(params))),
  volatilityHref({ family: 'woody', highlight: 'iso-e-super' }),
]

describe('the listings kept from crawlers', () => {
  // One rule in two forms: what robots.txt asks and what the proxy enforces.
  it.each(SINGLE)('leaves %s open', (path) => {
    expect(isCombinedListing(new URL(path, 'https://x.test'))).toBe(false)
    expect(disallowed(path)).toBe(false)
  })

  it.each(COMBINED)('closes %s', (path) => {
    expect(isCombinedListing(new URL(path, 'https://x.test'))).toBe(true)
    expect(disallowed(path)).toBe(true)
  })

  it('ignores parameters that are not filters', () => {
    const url = new URL('https://x.test/materials?utm_source=a&family=woody')
    expect(isCombinedListing(url)).toBe(false)
  })
})

describe('the proxy', () => {
  it('refuses a crawler on a combined listing', async () => {
    const response = await proxy(
      new NextRequest('https://x.test/materials?word=musk&family=woody', {
        headers: { 'user-agent': META },
      })
    )
    expect(response.status).toBe(403)
  })
})
