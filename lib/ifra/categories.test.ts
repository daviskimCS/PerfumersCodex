import { describe, expect, it } from 'vitest'

import { categoriesOf } from './categories'

const row = (categoryId: string) => ({
  categoryId,
  categoryName: `Category ${categoryId} products`,
})
const codes = (...args: Parameters<typeof categoriesOf>) =>
  categoriesOf(...args).map(({ categoryId }) => categoryId)

describe('categoriesOf', () => {
  it('lists IFRA’s codes by number, then letter', () => {
    expect(
      codes(['10B', '2', '11A', '5D', '1', '12', '10A', '5A', '9'].map(row))
    ).toEqual(['1', '2', '5A', '5D', '9', '10A', '10B', '11A', '12'])
  })

  it('lists a category once however many Standards have it', () => {
    expect(codes(['4', '9', '4', '9', '4'].map(row))).toEqual(['4', '9'])
  })

  it('keeps each name and nothing else of the row', () => {
    const limit = { ...row('4'), maxPct: 4.7, notes: 'Made up.' }
    expect(categoriesOf([limit])).toEqual([row('4')])
  })

  it('is empty for no rows', () => {
    expect(categoriesOf([])).toEqual([])
  })
})
