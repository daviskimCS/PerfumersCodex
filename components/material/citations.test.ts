import { describe, expect, it } from 'vitest'

import { materialColumn } from '@/lib/compare/columns'

import { citationMark, sourceAnchorId } from './citations'

describe('a citation mark', () => {
  it('is the bare number on a material’s own page', () => {
    expect(citationMark(4)).toBe('4')
    expect(sourceAnchorId(4)).toBe('source-4')
  })

  it('is never the same for source 4 of two materials side by side', () => {
    const columns = [0, 1].map((index) =>
      materialColumn({ slug: 'test-x', canonicalName: 'Test X' }, index)
    )
    expect(columns.map((column) => citationMark(4, column))).toEqual([
      'A4',
      'B4',
    ])
    expect(columns.map((column) => sourceAnchorId(4, column))).toEqual([
      'source-a-4',
      'source-b-4',
    ])
  })
})
