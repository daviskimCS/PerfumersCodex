import { describe, expect, it } from 'vitest'

import {
  labelFor,
  previousIndex,
  sectionFor,
  SECTIONS,
  trailFor,
  type PageName,
} from './navigation'

const NAMES: Record<string, PageName> = {
  '/materials/iso-e-super': { name: 'Iso E Super' },
  '/materials/nope': { name: 'Page not found', returnable: false },
}
const nameOf = (pathname: string) => NAMES[pathname]
const at = (path: string) => `https://example.test${path}`

describe('sectionFor', () => {
  it.each([
    ['/materials', '/materials'],
    ['/materials/iso-e-super', '/materials'],
    ['/families/woody', '/materials'],
    ['/volatility', '/volatility'],
    ['/odor-map', '/volatility'],
    ['/odor-mapish', null],
    ['/about/safety', '/about'],
    ['/', null],
    ['/materialsish', null],
    ['/account', null],
  ])('%s belongs to %s', (pathname, section) => {
    expect(sectionFor(pathname)).toBe(section)
  })
})

describe('SECTIONS', () => {
  it('has one entry for the two maps', () => {
    expect(SECTIONS.map(({ label }) => label)).toEqual([
      'Materials',
      'Maps',
      'IFRA amendments',
      'About',
    ])
  })
})

describe('trailFor', () => {
  it('puts a material under Materials', () => {
    const trail = trailFor('/materials/iso-e-super', { name: 'Iso E Super' })
    expect(trail.parents.map((crumb) => crumb.href)).toEqual([
      '/',
      '/materials',
    ])
    expect(trail.current).toBe('Iso E Super')
  })

  it('keeps the links while a name is still unknown', () => {
    const trail = trailFor('/materials/iso-e-super')
    expect(trail.parents).toHaveLength(2)
    expect(trail.current).toBeNull()
  })

  it('places a family under its parent', () => {
    const trail = trailFor('/families/amber-woods', {
      name: 'Amber woods',
      parents: [{ label: 'Woody', href: '/families/woody' }],
    })
    expect(trail.parents.map((crumb) => crumb.label)).toEqual([
      'Home',
      'Materials',
      'Woody',
    ])
  })

  it('puts an About page under About', () => {
    const trail = trailFor('/about/safety')
    expect(trail.parents.map((crumb) => crumb.href)).toEqual(['/', '/about'])
    expect(trail.current).toBe('Safety and standards')
  })

  it('names a fixed page by itself', () => {
    expect(trailFor('/volatility')).toEqual({
      parents: [{ label: 'Home', href: '/' }],
      current: 'Volatility map',
    })
  })
})

describe('labelFor', () => {
  it('calls each map by its own name, not by their shared section', () => {
    expect(trailFor('/odor-map').current).toBe('Odor map')
    expect(trailFor('/volatility').current).toBe('Volatility map')
    expect(labelFor(new URL(at('/odor-map')), nameOf)).toBe('Odor map')
  })

  it.each([
    ['/', 'Home'],
    ['/materials/iso-e-super', 'Iso E Super'],
    ['/materials/unvisited', null],
    ['/search', 'Search'],
    ['/search?q=%20musk%20', 'results for “musk”'],
    ['/materials?sort=recently-updated', 'Materials'],
    ['/materials?sort=limit&category=4', 'Materials'],
    ['/materials?family=woody', 'filtered materials'],
    ['/materials?word=musk', 'filtered materials'],
    ['/materials?family=', 'Materials'],
    ['/compare', 'Compare'],
    ['/compare?m=iso-e-super', 'Compare'],
    ['/compare?m=iso-e-super,ambroxan', 'your comparison'],
  ])('%s is called %s', (path, label) => {
    expect(labelFor(new URL(at(path)), nameOf)).toBe(label)
  })
})

describe('previousIndex', () => {
  const previous = (paths: (string | null)[], current = paths.length - 1) =>
    previousIndex(
      paths.map((path) => (path === null ? null : at(path))),
      current,
      nameOf
    )

  it('is the page before', () => {
    expect(previous(['/', '/search?q=musk', '/materials/iso-e-super'])).toBe(1)
  })

  it('passes over in-page links and filters on the same page', () => {
    expect(previous(['/about', '/materials', '/materials?family=woody'])).toBe(
      0
    )
    expect(
      previous(['/', '/materials/iso-e-super', '/materials/iso-e-super#safety'])
    ).toBe(0)
    expect(
      previous(['/materials/iso-e-super', '/compare?m=a,b', '/compare?m=a,b,c'])
    ).toBe(0)
  })

  it('passes over sign-in pages and pages that were not found', () => {
    expect(previous(['/materials/iso-e-super', '/login', '/account'])).toBe(0)
    expect(previous(['/search', '/materials/nope', '/materials'])).toBe(0)
  })

  it('looks behind the current entry, not at the end of the list', () => {
    expect(previous(['/', '/about', '/materials'], 1)).toBe(0)
  })

  it('finds nothing on a first page, or past an unreadable entry', () => {
    expect(previous(['/materials'])).toBe(-1)
    expect(previous([null, '/materials'])).toBe(-1)
    expect(previous([], -1)).toBe(-1)
  })
})
