# Maps Rework Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** One "Maps" heading with a switch between the two map pages, one zoom shared by both maps, and dots and names in color on both.

**Architecture:** The odor map's pan, zoom, keys, buttons and hover card move into one client component, `MapFrame`, that both maps draw their SVG inside. Pure arithmetic both maps use lives in `lib/maps/`; what only one map uses stays in `lib/volatility/` or `lib/odor-map/`. The two routes, their data reads and their addresses stay.

**Tech Stack:** Next.js 16.5 App Router, React 19.2, TypeScript strict, Tailwind v4, Vitest (node only).

**Spec:** `docs/superpowers/specs/2026-12-28-maps-rework-design.md` (approved 2026-12-28). Read it with this plan.

## Global Constraints

- No new dependency, no migration, no change to `lib/types.ts`, `lib/odor-colors.ts`, `lib/db/`, `lib/odor-map/map.ts` or `lib/odor-map/umap.ts`.
- Read the guide in `node_modules/next/dist/docs/` before writing route or navigation code.
- Work on the local branch `feat/maps-rework`. Never push. Commit after each task, conventional prefix, with the attribution trailer the session gives.
- Addresses: `/volatility` and `/odor-map` stay; `family` is written before `highlight`.
- A slug or family that is not on the map is never named back to the reader.
- Zoom: 1× to 8×, step 1.6, pan step 60, click slop 4. A plain wheel or one-finger swipe scrolls the page until the map is zoomed in.
- Tag padding 5 across, 3 down, corner radius 4, edge in the text color at 35% opacity. Fill and ink come from `lib/odor-colors.ts` through CSS custom properties; no color is written in a component.
- Dots use the light fill in both themes. A colored dot is radius 5 with a 1.25 edge in the text color; a grey one stays radius 4.5 with a 2 edge in the card color. A marked one is radius 6 inside a brand ring of radius 10, with its name at weight 600.
- Faded means `opacity-40`, on both maps.
- UI copy is British ("colour"); AGENTS.md and code are American ("color").
- No component-render or E2E tests (AGENTS.md). Pure code gets Vitest; the rest gets the browser checks below.

## Review Focus

1. A drag that starts or ends on a name tag must pan, never open that material's page. (Task 4)
2. A name longer than a phone's plot must be hidden and counted, never run off the map. (Task 1)
3. Zoomed to 8× between two ticks, each axis must still print at least two values, without floating-point tails. (Task 4)
4. `?family=X&highlight=Y`, where Y is not in X: Y stays unfaded, keeps its own color and gets its name first. (Task 4)
5. Two groups whose dots share a spot must not print one word over the other. (Task 5)

## Browser checks

Used by Tasks 2 to 6. Serve the branch with `npm run build`, then `npm start -- -p 4317 -H 127.0.0.1`. It reads the live database the way the public pages do and writes nothing; leave `/search` alone, which logs queries. Drive it off screen with the Playwright browsers already cached on the maker's Mac, from a script outside the repo (install nothing, commit no script). Unless a step says otherwise: Chromium and WebKit, light and dark, 1280 and 375 wide. Every run also asserts no console or hydration error, and `scrollWidth === clientWidth` on `<html>`. Stop the server when done.

Already known: on today's live `/volatility`, choosing a family keeps the same `<svg>` element and shows no skeleton (tested 2026-12-28). So client state survives a `?family=` link.

## File structure

| File                                                | Responsibility                                                                              |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| `lib/maps/view.ts` (new)                            | `XY`, `Box`, `Size`, `View`, `WHOLE`, `MAX_ZOOM`, `clampView`, `zoomAt`, `viewOf`, `bounds` |
| `lib/maps/labels.ts` (new)                          | `placeLabels` with room for a tag, `hitRadii`, `overlaps`, `TAG_PAD`                        |
| `lib/maps/links.ts` (new)                           | The switch's two addresses                                                                  |
| `lib/odor-map/outline.ts` (new, replaces `view.ts`) | `convexHull`                                                                                |
| `lib/odor-map/group-labels.ts` (new)                | Where a group's word goes                                                                   |
| `lib/volatility/chart.ts`                           | Axis ticks and `scale` only                                                                 |
| `lib/volatility/families.ts`                        | First families, the picked one, the address                                                 |
| `components/maps/map-frame.tsx` (new, client)       | Pan, zoom, keys, buttons, drag or click, hover card position, hidden-names line             |
| `components/maps/map-marks.tsx` (new)               | `MapDot`, `MapName`: one dot, one name, on either map                                       |
| `components/maps/map-switch.tsx` (new, server)      | The Volatility / Odor switch                                                                |
| `components/volatility-chart.tsx`                   | Axes, grid, dots and names; becomes a client component                                      |
| `components/odor-map.tsx`                           | Areas, group words, dots, names, group buttons                                              |

---

### Task 1: Shared arithmetic, and labels that leave room for a tag

**Files:**

- Create: `lib/maps/view.ts`, `lib/maps/view.test.ts`, `lib/maps/labels.ts`, `lib/maps/labels.test.ts`, `lib/odor-map/outline.ts`, `lib/odor-map/outline.test.ts`
- Delete: `lib/odor-map/view.ts`, `lib/odor-map/view.test.ts`
- Modify: `lib/volatility/chart.ts`, `lib/volatility/chart.test.ts`, and the imports in `components/odor-map.tsx` and `components/volatility-chart.tsx`

**Interfaces — Produces:**

- `lib/maps/view.ts`: everything `lib/odor-map/view.ts` exports except `convexHull`, signatures unchanged, plus `Box` (from `chart.ts`) and an exported `XY { x: number; y: number }`.
- `lib/maps/labels.ts`: `placeLabels` and `hitRadii` as today, plus:
  - `LabelInput.pad?: XY` — room around the text for a tag. Missing means none.
  - `PlacedLabel.box: Box` — the text's box grown by `pad`; always set, also when `visible` is false.
  - `TAG_PAD: XY = { x: 5, y: 3 }`
  - `overlaps(a: Box, b: Box): boolean`
- `lib/odor-map/outline.ts`: `convexHull(points: readonly XY[]): XY[]`

- [ ] **Step 1: Move, without changing behavior.** Use `git mv` where a file moves whole, split the tests to follow the code, update the imports. Run `npm test && npm run typecheck`. Expected: PASS, same number of tests as before.

- [ ] **Step 2: Write the failing tests** in `lib/maps/labels.test.ts`:

```ts
describe('placeLabels with a tag', () => {
  const bounds = { x0: 0, y0: 0, x1: 500, y1: 300 }

  it('gives the tag its padding, clear of its own dot', () => {
    const [label] = placeLabels(
      [{ x: 100, y: 100, r: 5, text: 'Coumarin', pad: TAG_PAD }],
      12,
      bounds
    )
    // The dot ends at 105, the gap is 4, and the text starts 5 inside the tag.
    expect(label!.box.x0).toBeCloseTo(109)
    expect(label!.box.x1).toBeCloseTo(109 + 8 * 7.2 + 10)
    expect(label!.box.y1 - label!.box.y0).toBeCloseTo(12 + 6)
    expect(label!.x).toBeCloseTo(114)
  })

  it('hides a tag where the plain name would just fit', () => {
    const tight = { x0: 0, y0: 0, x1: 62, y1: 100 }
    const point = { x: 31, y: 50, r: 5, text: 'Coumarin' }
    expect(placeLabels([point], 12, tight)[0]!.visible).toBe(true)
    expect(
      placeLabels([{ ...point, pad: TAG_PAD }], 12, tight)[0]!.visible
    ).toBe(false)
  })

  it('hides a name wider than the map instead of running off it', () => {
    const phone = { x0: 44, y0: 12, x1: 328, y1: 352 }
    const [label] = placeLabels(
      [{ x: 186, y: 180, r: 7, text: 'x'.repeat(60), pad: TAG_PAD }],
      11,
      phone,
      [],
      { clearance: 5.5, shiftIntoBounds: true }
    )
    expect(label!.visible).toBe(false)
  })

  it('never lets two tags touch', () => {
    const placed = placeLabels(
      Array.from({ length: 8 }, (_, index) => ({
        x: 200 + index * 12,
        y: 150 + (index % 3) * 14,
        r: 6.5,
        text: `Material ${index}`,
        pad: TAG_PAD,
      })),
      12,
      bounds
    ).filter(({ visible }) => visible)
    expect(placed.length).toBeGreaterThan(1)
    placed.forEach((a, index) =>
      placed.slice(index + 1).forEach((b) => {
        expect(overlaps(a.box, b.box)).toBe(false)
      })
    )
  })
})
```

- [ ] **Step 3: Run** `npx vitest run lib/maps/labels.test.ts`. Expected: FAIL (`TAG_PAD` and `box` do not exist).

- [ ] **Step 4: Implement `pad` and `box`.** Every candidate's box is the text's box grown by `pad` on each side, and the 4-unit gap runs from the dot to that box, so `x` and `y` (the text's own place) move out by the padding. Without `pad` every result is what it was.

- [ ] **Step 5: Run** `npm test && npm run typecheck && npm run lint`. Expected: PASS, with every moved test unchanged.

- [ ] **Step 6: Commit** `refactor: share the maps' arithmetic and give labels room for a tag`

---

### Task 2: The shared frame, with the odor map moved onto it

Nothing a reader can see changes in this task.

**Files:**

- Create: `components/maps/map-frame.tsx`
- Modify: `components/odor-map.tsx`

**Interfaces:**

- Consumes: Task 1.
- Produces:

```ts
export interface PanArea extends Size, XY {} // in the SVG's own units

export function MapFrame(props: {
  /** The focusable frame's name: what it is, and its keys. */
  label: string
  /** The SVG's own label, read as one image. */
  description: string
  size: Size
  /** What pans: the whole SVG for the odor map, the plot for volatility. */
  area: PanArea
  /** Relative to the area's top left corner. */
  view: View
  onView: (update: (current: View) => View) => void
  canReset: boolean
  onReset: () => void
  /** From the frame's right and bottom, in the SVG's units. Default: 12px. */
  buttonInset?: XY
  /** The hover card and the dot it belongs to, in the SVG's units. */
  card: { at: XY; content: ReactNode } | null
  children: ReactNode
}): ReactNode

/** Nothing when count is 0. `pick` is 'group' or 'family'. */
export function HiddenNames(props: { count: number; pick: string }): ReactNode

export const ZOOM_STEP = 1.6
```

- [ ] **Step 1: Move into `MapFrame`** from `components/odor-map.tsx`, with their comments: `toFrame` (now relative to `area`), the wheel listener, the pointer handlers, `onClickCapture`, `onKeyDown`, the three buttons, the bordered card frame, the hover card's box and position, and the hidden-names line. The odor map keeps `useState<View>(WHOLE)`, its focused group, its hovered dot, the group buttons, and everything inside the SVG. It passes `area = { x: 0, y: 0, width, height }`.
- [ ] **Step 2: Run** `npm run typecheck && npm run lint && npm test && npm run build`. Expected: PASS.
- [ ] **Step 3: Browser check against the live `/odor-map`**, same steps on both. The positions may differ, because the layout computed on this Mac differs from the live one (known, not part of this work), so compare behavior, not pixels:
  - The + button twice, then −, then reset. `+`, `-`, `0` and the arrows with the frame focused. Arrows at whole-map view scroll the page.
  - Ctrl with the wheel zooms about the pointer; a plain wheel scrolls the page.
  - Dragging when zoomed pans; ending the drag on a dot opens nothing; a plain click on a dot opens its page.
  - A group button zooms to the group and fades the rest; pressing it again resets.
  - The hover card shows the name and words, and stays inside the frame at all four corners.
  - At 375 with touch: a one-finger swipe over the unzoomed map scrolls the page.
  - With JavaScript off: every dot is drawn and links.
- [ ] **Step 4: Commit** `refactor: move the odor map's zoom into a frame both maps can use`

---

### Task 3: One heading and the switch

**Files:**

- Create: `lib/maps/links.ts`, `lib/maps/links.test.ts`, `components/maps/map-switch.tsx`
- Modify: `lib/navigation.ts`, `lib/navigation.test.ts`, `app/volatility/page.tsx`, `app/odor-map/page.tsx`, `app/volatility/loading.tsx`, `app/odor-map/loading.tsx`

**Interfaces:**

- Consumes: `volatilityHref` (`lib/volatility/families.ts`).
- Produces: `type MapName = 'volatility' | 'odor'`; `mapLinks(highlight: string | null): { map: MapName; label: string; href: string }[]`; `<MapSwitch current={MapName} highlight={string | null} />`.

- [ ] **Step 1: Write the failing tests.** `lib/maps/links.test.ts`:

```ts
it('leads to both maps, volatility first', () => {
  expect(mapLinks(null)).toEqual([
    { map: 'volatility', label: 'Volatility', href: '/volatility' },
    { map: 'odor', label: 'Odor', href: '/odor-map' },
  ])
})

it('carries a marked material to the other map', () => {
  expect(mapLinks('iso-e-super').map(({ href }) => href)).toEqual([
    '/volatility?highlight=iso-e-super',
    '/odor-map?highlight=iso-e-super',
  ])
})
```

In `lib/navigation.test.ts`, change the `/odor-map` row of `sectionFor` and add the rest:

```ts
    ['/odor-map', '/volatility'],
    ['/odor-mapish', null],
```

```ts
it('has one entry for the two maps', () => {
  expect(SECTIONS.map(({ label }) => label)).toEqual([
    'Materials',
    'Maps',
    'IFRA amendments',
    'About',
  ])
})

it('still calls each map by its own name', () => {
  expect(trailFor('/odor-map').current).toBe('Odor map')
  expect(trailFor('/volatility').current).toBe('Volatility map')
  expect(labelFor(new URL(at('/odor-map')), nameOf)).toBe('Odor map')
})
```

- [ ] **Step 2: Run** `npx vitest run lib/maps/links.test.ts lib/navigation.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.** In `lib/navigation.ts`, one `SECTIONS` entry `{ label: 'Maps', href: '/volatility' }`; `MATERIALS` and `ABOUT` become named constants that `SECTIONS` lists, not positions in it; `PAGE_LABELS` names `/volatility` "Volatility map" and `/odor-map` "Odor map" after the sections are spread in. `section-nav.tsx` needs no change: it marks `/volatility` as `page` and `/odor-map` as `true`.
- [ ] **Step 4: Build `MapSwitch`**, a server component: `<nav aria-label="Maps">` holding two `<Link>`s in a bordered row (`rounded-xl border bg-card p-1`), each at least 40px high, the current one `aria-current="page"` with a brand fill and background-colored text, both with the site's focus ring. In forced colors the current one must still be told apart (an underline is enough). Put it first on both pages, above "Marked on the map" and the `h1`, passing the slug only when it is actually marked. Add its shape to both skeletons.
- [ ] **Step 5: Run** `npm test && npm run typecheck && npm run lint && npm run build`. Expected: PASS.
- [ ] **Step 6: Browser check:** the header row (1280) and the menu (375) show Maps once, marked current on both pages; the switch works by mouse, by Tab and Enter, and with JavaScript off; `/volatility?highlight=iso-e-super` carries the mark to the odor map; `/volatility?highlight=nope` carries nothing; forced colors show which map is current.
- [ ] **Step 7: Commit** `feat: one Maps heading, with a switch between the two maps`

---

### Task 4: The volatility map in color, with zoom

**Files:**

- Create: `components/maps/map-marks.tsx`
- Modify: `lib/volatility/chart.ts`, `lib/volatility/families.ts` and their tests, `lib/maps/labels.ts` and its test, `components/volatility-chart.tsx`, `app/volatility/page.tsx`, `app/volatility/loading.tsx`, `app/globals.css`

**Interfaces:**

- Consumes: `MapFrame`, `HiddenNames`, `placeLabels`, `TAG_PAD`, `hitRadii`.
- Produces:
  - `chart.ts`: `Ticks` gains `step: number`; `ticksInView(low: number, high: number, baseStep: number, zoom: number): number[]`
  - `families.ts`: `firstFamily(point: { families: readonly FamilyRef[] }): FamilyRef | undefined`; `familiesOnMap` counts first families only; `pickedFamily` and `volatilityHref` unchanged.
  - `labels.ts`: `namingOrder<T extends { slug: string }>(points: readonly T[], marked: string | null, isFront: (point: T) => boolean): number[]` — indexes, the marked one first, then the front ones, then the rest, each in the order given.
  - `map-marks.tsx`, used by Task 5. `swatch` is what `fieldStyle` or `termStyle` returns, or null for grey and plain:

```ts
interface Mark {
  href: string
  title: string // the native tooltip
  swatch: CSSProperties | null
  marked: boolean
  faded: boolean
  onHover: (over: boolean) => void
}
export function MapDot(props: Mark & { at: XY; reach: number }): ReactNode
export function MapName(
  props: Mark & { label: PlacedLabel; text: string; fontSize: number }
): ReactNode // null when the label is not visible
```

- [ ] **Step 1: Write the failing tests.**

```ts
// chart.test.ts
describe('ticksInView', () => {
  it('keeps the whole map’s steps when it is not zoomed', () => {
    expect(ticksInView(80, 300, 20, 1)).toEqual([
      80, 100, 120, 140, 160, 180, 200, 220, 240, 260, 280, 300,
    ])
  })
  it('steps finer as the map zooms, only over what is in view', () => {
    expect(ticksInView(131, 158, 20, 4)).toEqual([135, 140, 145, 150, 155])
  })
  it('still prints several values, without drift, at the closest zoom', () => {
    const values = ticksInView(2.03, 2.78, 1, 8)
    expect(values).toEqual([2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 2.7])
  })
})

// families.test.ts, replacing the first familiesOnMap test
it('lists first families only, so the counts are the dots', () => {
  expect(
    familiesOnMap([
      { families: [woody, amber] },
      { families: [woody] },
      { families: [] },
      { families: [musk, woody] },
    ])
  ).toEqual([
    { ...musk, count: 1 },
    { ...woody, count: 2 },
  ])
})
it('picks nothing for a family no material has first', () => {
  const families = familiesOnMap([{ families: [woody, amber] }])
  expect(pickedFamily('amber', families)).toBeUndefined()
})

// labels.test.ts
it('names the marked material first, also when it is not in front', () => {
  const points = [{ slug: 'a' }, { slug: 'b' }, { slug: 'c' }, { slug: 'd' }]
  const inFront = ({ slug }: { slug: string }) => slug === 'c'
  expect(namingOrder(points, 'd', inFront)).toEqual([3, 2, 0, 1])
  expect(namingOrder(points, null, inFront)).toEqual([2, 0, 1, 3])
})
```

Change the existing `pickedFamily` test so the family it expects to find second ("amber") is some material's first.

- [ ] **Step 2: Run** `npx vitest run lib/volatility lib/maps`. Expected: FAIL.
- [ ] **Step 3: Implement the pure parts.** `ticksInView` uses the same 1, 2, 5 rounding as `niceTicks` on `baseStep / zoom` (share it as one function) and counts in whole steps, as `niceTicks` does, to avoid drift.
- [ ] **Step 4: Run** the same command. Expected: PASS.
- [ ] **Step 5: Build `map-marks.tsx` and its CSS.** Each is a `<Link prefetch={false} draggable={false} tabIndex={-1} aria-hidden="true">` with a `<title>`. A map draws every dot first and every name after, so a name's press is never taken by a neighbour's hit circle. Beside `.family-dot` in `globals.css`, add `.name-tag`: `--swatch` and `--swatch-ink` from the light pair, or the dark pair under `.dark`; its `rect` filled with the swatch and edged in `--foreground` at 0.35; its `text` filled with the ink. Colored dots reuse `.family-dot`; widen its comment to cover the odor map's words. Without a swatch, a name is today's plain text with its halo in the card color.
- [ ] **Step 6: Rebuild `volatility-chart.tsx`** as a client component inside `MapFrame`. Values:

|                              | Wide                   | Narrow                 |
| ---------------------------- | ---------------------- | ---------------------- |
| Size                         | 900 × 560              | 340 × 420              |
| Margin top/right/bottom/left | 16 / 24 / 72 / 60      | 12 / 12 / 68 / 44      |
| Target ticks x / y           | 7 / 6                  | 4 / 5                  |
| Tick font / name font        | 12 / 12                | 11 / 11                |
| Room kept for the buttons    | 180 × 68, bottom right | 140 × 50, bottom right |

- The hint texts, axis titles and `niceTicks` minimum spans (40 and 2) stay as they are. `area` is the plot; grid, dots and names are clipped to it, each layout with its own clip id.
- Names: `pad: TAG_PAD` for a material with a family, bounds 2 inside the plot, `clearance` half the name font, `shiftIntoBounds: true`, order from `namingOrder` over the dots now in the plot.
- Fading: a dot is faded when a family is picked, it is not that first family, and it is not the marked one.
- Hover card: name; `{molecularWeight} g/mol · logP {formatLogP(logp)}`; every family as a `swatch` chip (`fieldStyle`), styled as the odor map's word chips are.
- Reset puts the view back to `WHOLE` and leaves the family.
- `buttonInset` keeps the buttons inside the plot, not over the axis.
- The frame's label: "Volatility map. Plus and minus zoom, the arrow keys move, 0 shows the whole map." The SVG's description keeps today's axis sentences and the highlighted one, drops the family one, and ends "The table after the chart lists every point with its family."
- [ ] **Step 7: Remove what this replaces:** the numbers and their key, and `shortText`, `short`, `ringFor` and their test in `lib/maps/labels.ts`.
- [ ] **Step 8: Change the page.** The line above the legend: "Each material is in the colour of its first family. Select one to bring it forward." The first choice is "All"; the `nav` is labelled "Bring one family forward". Every table row prints its first family with its dot beside the name, in the markup the picked rows use today. Caption, lead and "How to read it" stay, with one sentence added to the fold: "Drag to move once zoomed in; pinch, or hold Ctrl or ⌘ and scroll, to zoom." Update the skeleton to the new sizes, with a row for the legend.
- [ ] **Step 9: Run** `npm test && npm run typecheck && npm run lint && npm run build`. Expected: PASS.
- [ ] **Step 10: Browser check:**
  - Every check of Task 2 step 3 that is not about groups, on `/volatility`.
  - A drag that starts on a name tag, and one that ends on one, pans and opens nothing; a click on a tag opens its page.
  - Zoom in twice, choose Musk: the zoom stays, the others fade, more Musk names show. "All" brings them back. `?family=sandalwood` fades nothing.
  - `?family=musk&highlight=iso-e-super`: Iso E Super is unfaded, ringed, in its own color, and named.
  - At 8×, both axes print at least two values, and no dot, name or gridline is drawn outside the plot.
  - The legend's counts add up to the colored dots.
  - Forced colors: names can be read.
- [ ] **Step 11: Commit** `feat: every dot in its family's color on the volatility map, with zoom`

---

### Task 5: The odor map in color

**Files:**

- Create: `lib/odor-map/group-labels.ts`, `lib/odor-map/group-labels.test.ts`
- Modify: `components/odor-map.tsx`

**Interfaces:**

- Consumes: `MapDot`, `MapName`, `namingOrder`, `TAG_PAD`, `overlaps`.
- Produces: `placeGroupLabels(groups: readonly { text: string; dots: readonly XY[] }[], style: { font: number; outset: number }, frame: Box, obstacles: readonly Box[]): { text: string; box: Box }[]`. The box includes `TAG_PAD`.

- [ ] **Step 1: Write the failing tests:**

```ts
const frame = { x0: 4, y0: 4, x1: 896, y1: 636 }
const style = { font: 15, outset: 18 }
const at = [{ x: 200, y: 200 }]

it('puts a word over its group', () => {
  const [word] = placeGroupLabels(
    [{ text: 'musk', dots: at }],
    style,
    frame,
    []
  )
  expect(word!.box.y1).toBeLessThanOrEqual(200 - 18)
})

it('goes beside the group when above and below are taken', () => {
  const [word] = placeGroupLabels([{ text: 'musk', dots: at }], style, frame, [
    { x0: 0, y0: 150, x1: 900, y1: 180 },
    { x0: 0, y0: 220, x1: 900, y1: 250 },
  ])
  expect(word!.box.y0).toBeGreaterThan(180)
  expect(word!.box.y1).toBeLessThan(220)
})

it('never prints one word over another, even with no spot clear of dots', () => {
  const [rose, jasmine] = placeGroupLabels(
    [
      { text: 'rose', dots: at },
      { text: 'jasmine', dots: at },
    ],
    style,
    frame,
    [{ x0: 0, y0: 0, x1: 900, y1: 640 }]
  )
  expect(overlaps(rose!.box, jasmine!.box)).toBe(false)
})

it('leaves the word of a group out of view out of view', () => {
  const [word] = placeGroupLabels(
    [{ text: 'musk', dots: [{ x: -500, y: -500 }] }],
    style,
    frame,
    []
  )
  expect(word!.box.y1).toBeLessThan(frame.y0)
})
```

- [ ] **Step 2: Run** `npx vitest run lib/odor-map/group-labels.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement**, moving `placeGroupLabels` out of the component. Spots, in order: over the topmost dot; under the lowest; centred over; centred under; left of the group; right of it; over its left end, over its right end; under its left end, under its right end. Each stands `outset + 4` off the dots. Take the first spot in the frame and clear of dots and words; else the first in the frame and clear of words; else the first spot. A group with no dot in view is not pulled into the frame.
- [ ] **Step 4: Run** the same command. Expected: PASS.
- [ ] **Step 5: Color the map.** A grouped material's swatch is `termStyle(group.label)`; an ungrouped one's is null, so it keeps a grey dot and a plain name. Group words are drawn last, as `.name-tag` in `termStyle(label)`, weight 700, `pointer-events-none`, faded with their group. Names take `TAG_PAD` only when grouped; `clearance` stays 0.75 of the name font. Rewrite the header comment's color paragraph: the maker's decision of 2026-12-28.
- [ ] **Step 6: Run** `npm test && npm run typecheck && npm run lint && npm run build`. Expected: PASS.
- [ ] **Step 7: Browser check:** every check of Task 2 step 3 again; no two group words overlap at 1280 or 375; a dot, its name and its group's word share one color; ungrouped names are plain; `?highlight=iso-e-super` keeps its color, with the ring; a drag from a tag pans.
- [ ] **Step 8: Commit** `feat: group words, dots and names in color on the odor map`

---

### Task 6: Rules, docs and the whole check

**Files:**

- Modify: `AGENTS.md`, `README.md`, `docs/cheminformatics.md`, and any header comment that still describes the old maps

- [ ] **Step 1: `AGENTS.md`, Aesthetic.** Replace "the volatility map's family picker (`?family=`, `lib/volatility/families.ts`: one family's dots in its color at a time, the rest grey), and the odor map's groups and hover card" with:

> the volatility map's dots and names, each in its first family's color at once (maker's decision 2026-12-28, replacing one family at a time), and the odor map's group words, dots, names, areas and hover card (names and dots since 2026-12-28)

- [ ] **Step 2: `AGENTS.md`, Odor map.** Replace "A group's area takes the color its word has on material pages, and the hover card prints the material's words in their band colors (maker's decision 2026-12-20); everything else is brand brown." with:

> A group's area, word, dots and names take the color its word has on material pages (maker's decision 2026-12-28), and the hover card prints the material's words in their band colors; a material in no group stays grey, with a plain name.

- [ ] **Step 3: `AGENTS.md`, a new rule after Odor map:**

> - **Maps (`components/maps/`, `lib/maps/`, maker's decision 2026-12-28):** the header has one entry, Maps, and each map page starts with a switch to the other that carries a marked material. They stay two routes with their own addresses. Pan, zoom, keys, buttons and the hover card live once, in `MapFrame`: never give one map its own copy. A name sits on a tag of its color (`.name-tag`), and one with no room is hidden and counted under the map, never shrunk. On `/volatility`, `?family=` brings forward the materials whose first family it is, and the table names every material's first family, so no color has to be told by hue.

- [ ] **Step 4:** In `README.md` and `docs/cheminformatics.md`, the volatility map is no longer "a server-rendered SVG, no script": it is an SVG drawn on the server that zooms and pans, colored by first family. Then `grep -rn "one family\|Colour one family\|no script" app components lib docs README.md AGENTS.md` and fix what still describes the old maps. Leave the dated design documents alone.
- [ ] **Step 5: Run** `npx prettier --check` on every file changed since `origin/main`, then `npm test && npm run typecheck && npm run lint && npm run build`. Expected: PASS.
- [ ] **Step 6: Whole-branch browser check:** the browser checks of Tasks 2 to 5 once more on the final build, plus: a material page's links to both maps still mark it; `/robots.txt` and `/sitemap.xml` are the same as the live site's; pinch zoom in the iOS Simulator's Safari on both maps. Report anything not checked as not checked.
- [ ] **Step 7: Commit** `docs: the maps' new rules`

Pushing and opening a pull request wait for the maker's word.
