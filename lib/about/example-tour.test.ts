import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

import {
  TOUR_PARTS,
  anchorFor,
  groupInView,
  groupsOf,
  readingLine,
} from './example-tour'

describe('TOUR_PARTS', () => {
  it('names every part once', () => {
    const ids = TOUR_PARTS.map(({ id }) => id)
    expect(new Set(ids).size).toBe(ids.length)
  })

  // A note's "More" link opens an About page at a section. The pages are
  // hand-written, so a renamed section would leave the link at the top of
  // the page with nothing to say so.
  it.each(TOUR_PARTS.map(({ id, more }) => [id, more.href] as const))(
    '%s links to a section that exists (%s)',
    (_id, href) => {
      const [path, section] = href.split('#')
      const source = readFileSync(
        join(process.cwd(), 'app', path, 'page.tsx'),
        'utf8'
      )
      expect(source).toContain(`id="${section}"`)
    }
  )
})

describe('groupsOf', () => {
  it('keeps neighbours of one group together and the rest apart', () => {
    expect(
      groupsOf([
        { group: 'top' },
        { group: 'top' },
        {},
        {},
        { group: 'end' },
        { group: 'end' },
      ])
    ).toEqual([[0, 1], [2], [3], [4, 5]])
  })

  it('does not join a group across a part that is not in it', () => {
    expect(groupsOf([{ group: 'top' }, {}, { group: 'top' }])).toEqual([
      [0],
      [1],
      [2],
    ])
  })

  it('puts the pieces at the top of a material page in one group', () => {
    expect(groupsOf(TOUR_PARTS)[0]).toEqual([0, 1, 2, 3, 4])
  })
})

describe('readingLine', () => {
  const page = { padding: 96, windowHeight: 900, scrollHeight: 6000 }

  it('is a third of the way down the window', () => {
    expect(readingLine({ ...page, scrollTop: 0 })).toBe(300)
    expect(readingLine({ ...page, scrollTop: 2000 })).toBe(300)
  })

  it('never sits above where a jump puts a part', () => {
    expect(readingLine({ ...page, windowHeight: 240, scrollTop: 0 })).toBe(104)
  })

  it('reaches the foot of the window as the page ends', () => {
    expect(readingLine({ ...page, scrollTop: 5100 })).toBe(900)
    const nearly = readingLine({ ...page, scrollTop: 4800 })
    expect(nearly).toBeGreaterThan(300)
    expect(nearly).toBeLessThan(900)
  })

  it('stays put on a page too short to scroll', () => {
    expect(readingLine({ ...page, scrollHeight: 900, scrollTop: 0 })).toBe(300)
  })
})

describe('groupInView', () => {
  it('is the last group whose top has passed the line', () => {
    expect(groupInView([-400, 120, 310, 900], 300)).toBe(1)
    expect(groupInView([-400, 120, 300, 900], 300)).toBe(2)
  })

  it('is the first group while none has reached the line', () => {
    expect(groupInView([466, 900, 1400], 300)).toBe(0)
  })
})

describe('anchorFor', () => {
  const top = [
    { top: 0, bottom: 130 },
    { top: 230, bottom: 290 },
    { top: 232, bottom: 244 },
    { top: 310, bottom: 470 },
  ]

  it('scrolls to the first piece when the wanted one still fits under it', () => {
    expect(anchorFor(top.slice(0, 2), 480)).toBe(0)
    expect(anchorFor(top, 480)).toBe(0)
  })

  it('scrolls to a later piece when the window is short', () => {
    expect(anchorFor(top, 300)).toBe(1)
  })

  it('never scrolls to a piece that starts below the wanted one', () => {
    // Two columns: the structure stands beside the name and runs past the
    // limits, which come before it in the list.
    const wide = [
      { top: 0, bottom: 130 },
      { top: 230, bottom: 290 },
      { top: 310, bottom: 470 },
      { top: 2, bottom: 520 },
    ]
    expect(anchorFor(wide, 600)).toBe(0)
    expect(anchorFor(wide, 470)).toBe(3)
  })

  it('scrolls to the wanted piece itself when nothing else fits', () => {
    expect(anchorFor(top, 100)).toBe(3)
    expect(anchorFor([{ top: 0, bottom: 2000 }], 500)).toBe(0)
  })
})
