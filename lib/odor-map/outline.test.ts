import { describe, expect, it } from 'vitest'

import { convexHull } from './outline'

describe('convexHull', () => {
  it('drops the points inside', () => {
    const corners = [
      { x: 0, y: 0 },
      { x: 4, y: 0 },
      { x: 4, y: 4 },
      { x: 0, y: 4 },
    ]
    const hull = convexHull([...corners, { x: 2, y: 2 }, { x: 2, y: 0 }])
    expect(hull).toHaveLength(4)
    expect(hull).toEqual(expect.arrayContaining(corners))
  })

  it('returns a pair as it is', () => {
    expect(
      convexHull([
        { x: 3, y: 1 },
        { x: 1, y: 2 },
      ])
    ).toHaveLength(2)
  })
})
