# Maps rework: one heading, shared zoom, color on both maps

Date: 2026-12-28. Status: draft, waiting for the maker's approval.

Each choice below is marked **[maker]** (decided by Davis Kim in the design
conversation) or **[call]** (proposed by the agent; correct any of them).

## Intent

The volatility map and the odor map are two entries in the header, are worked
differently (one zooms, one does not) and are mostly grey. The rework makes them
read as one place, and makes both readable at a glance where dots crowd.

This "why" is the agent's reading. The maker has seen it and not corrected it.

The request, in the maker's words: "one heading rather than two to navigate to,
zoom in and color labelling feature on volatility, colored labels on odour map".

## Goals

1. The header has one entry, "Maps". A switch at the top of each map page goes
   to the other.
2. The volatility map zooms and pans exactly as the odor map does.
3. Every dot and name on the volatility map is in its family's color at once.
4. On the odor map, group words, dots and names are in the group's color.
5. Every existing address keeps working and means what it meant, with one stated
   exception (`?family=`, below).

## Non-goals

- No single `/maps` route, and no redirect.
- No change to what is plotted, to the odor map's layout or grouping
  (`lib/odor-map/map.ts`, `umap.ts`), to the database reads, or to any color in
  `lib/odor-colors.ts`.
- No new filter, search box or saved view. No new dependency. No migration.
- No map on a material page (AGENTS.md).

## What would make it a failure

- A color that has to be recognized by hue alone to know what a dot is.
- The page failing to scroll on a phone because the map takes the swipe.
- The odor map handling worse than it does today.
- Two copies of the zoom code.

## Approaches

1. **One shared zoom, two pages (picked by the maker).** The odor map's zoom,
   drag, keys and buttons move into one shared piece that both maps draw inside.
   Costs a re-check of the odor map, whose working code moves.
2. **A second copy of the zoom for volatility.** Least risk to the odor map
   today, but the same few hundred lines live twice and drift apart.
3. **One Maps page holding both.** Instant switching, but every visit reads both
   maps' data and computes the odor layout, and the old addresses become
   redirects that must carry the marked material and the family.

## The design

The maker has seen this as a working mockup (private artifact "Maps rework
mockup", names set to "On tags"). Where this document and the mockup differ,
this document wins; the differences are listed at the end.

### Heading and switch

- The header's row and menu show **Maps**, leading to `/volatility` **[maker]**.
  The entry is marked current on both map pages: `page` on `/volatility`, `true`
  on `/odor-map`, as Materials is on a page inside it.
- Each map page starts with a switch, above the `h1`: two links in a bordered
  row, **Volatility** and **Odor**, the current one filled in brand brown with
  `aria-current="page"`, in a `<nav aria-label="Maps">` **[maker]** (look:
  **[call]**). Plain links, so it works without script. Minimum height 40px.
- The `h1`s, page titles and trail stay "Volatility map" and "Odor map"
  ("Home / Volatility map") **[call]**. There is no Maps page to link in a trail.
- If a material is marked on the map being left, the switch carries it
  (`?highlight=`) **[call]**. Only a slug that is actually marked is carried. A
  material the other map does not have gets that page's existing note. The
  family is not carried: the odor map has no families.
- `lib/navigation.ts`: `SECTIONS` gets one entry in place of two; `sectionFor`
  maps `/odor-map` to it; `PAGE_LABELS` keeps both pages' own names, so the trail
  and "back to" links still say which map. `ABOUT` is found by position in
  `SECTIONS` today and must not be after this.

### Shared zoom

One client-side piece owns: the view state, Ctrl or ⌘ with the wheel, trackpad
and touch pinch, dragging once zoomed in, the plus, minus, arrow and 0 keys, the
three buttons, telling a drag from a click, and the hover card's position. It
behaves exactly as the odor map does today:

- A plain wheel or one-finger swipe scrolls the page until the map is zoomed in.
- Up to 8×; dots and text keep their size while positions spread apart.
- The map cannot be dragged out of its frame.

Each map hands it a frame size and the area that pans. The odor map's area is
its whole frame. The volatility map's is the plot inside the axes, so the axes
stay put while the dots and grid move, and both are clipped at the plot's edge.

The arithmetic in `lib/odor-map/view.ts` that both maps use moves to a neutral
folder with its tests; group outlines stay with the odor map. File names and the
exact split between component and hook are left to the builder.

Both maps still arrive drawn from the server at whole-map view, so without
script every dot shows and links. Zoom, hover card and buttons need script.

### Name tags

A name on a tag is text on a rounded box of the color, with a thin edge in the
text color at 35% **[maker: tags; call: the edge]**. Fill and ink are the pair
`lib/odor-colors.ts` already makes for each theme (the tests hold them above
4.5:1): dark ink on most, light ink on the few dark colors (Animalic, Leather &
Tobacco, moss, leather, fecal). A dot uses the light fill in both themes with an edge in the text color,
as `.family-dot` does today. Classes go in `globals.css` beside `.family-dot`
and `.odor-group`; no color is written in a component.

`placeLabels` learns that a label can be larger than its text, so a tag is given
the room its box takes. Placing stays greedy, in priority order, clear of every
dot, tag and obstacle. The zoom buttons' corner is an obstacle on the volatility
map **[call]**. On the odor map it is not, as today.

A name with no room is hidden, and a line under the map counts them, as the odor
map does today: "28 names are hidden for room. Zoom in or pick a family to see
them."

A material marked by `?highlight=` keeps its color, and is told apart by the
brand ring, a larger dot and a bold name **[call]** (today its dot is brown). It
gets its name's place first, is drawn on top, and does not fade when another
family or group is selected, as on the odor map today.

### Volatility map

- **Color:** each dot and tag takes the material's **first** family's color, the
  first its own page lists **[maker]**. This reverses the maker's decision of
  2026-12-20 (one family at a time, the rest grey). A material with no family
  gets a grey dot and a plain name.
- **Legend:** today's "Colour one family" picker becomes the legend. Line above
  it: "Each material is in the colour of its first family. Select one to bring it
  forward." It lists only first families, each with its dot, name and number of
  dots, so the numbers add up to the colored dots on the map **[call]**. The first choice
  is "All" (was "None").
- **Selecting a family** stays a link that writes `?family=`, so a view can be
  shared **[call]**. Its dots stay as they are, the rest fade, and its names are
  placed first. It does not zoom. Selecting must not lose the reader's zoom.
- **`?family=` changes meaning slightly:** it now brings forward the materials
  whose _first_ family it is, not every material that lists it, so the faded and
  the colored dots agree. A family no dot has first (Sandalwood today) selects
  nothing, as an unknown one does already.
- **Axes:** ticks get finer while zooming, always steps of 1, 2 or 5 times a power
  of ten, and cover only what is in view **[call]**. The axis titles and the
  "tends to lift sooner / linger" hints stay put.
- **Hover card:** name, molecular weight, logP, and every family the material
  lists, each on its color **[call]**. Pointer only, hidden from assistive
  technology, as on the odor map.
- **Numbers and key removed** **[call]**. Zoom replaces them.
- **Size:** 900 × 560 wide, 340 × 420 on a phone (was 760 × 460 and 340 × 400).
- **Reset** (the button and the 0 key) shows the whole map. The family stays,
  because it is in the address; "All" clears it.
- **Table:** every row prints its first family beside the name with its dot, as
  the picked family's rows do today **[call]**. This is what says a dot's family
  in words, for anyone who cannot use its color.

### Odor map

- A group's word is on a tag of the color that word has on material pages (was
  brand brown), and its dots and names take the same color **[maker]**.
- A material in no group keeps its grey dot and plain name **[maker]**.
- Areas, outlines, group buttons, hover card, focus, table and text are as today.
- A group's word may also be placed beside its area, because a tag hides what is
  under it. It never covers another group's word where any spot avoids that.

### Color rule

One meaning per color, on each map: a family on one, a source's word on the
other. No text says what a color means beyond naming the family or word it
belongs to. Nothing is colored by IFRA status, hazard or any figure.

## Known costs, shown to the maker before choosing

- At whole-map view, tags hide more names: 28 of 63 on volatility, 31 of 75 on
  the odor map (17 today).
- On a phone most names are hidden until the reader zooms (48 of 63, 71 of 75),
  and the odor map's group words nearly fill it. On volatility this replaces
  today's numbered key: a phone reader now zooms or uses the table to learn a
  dot's name.
- `/volatility` starts to load script for its chart. It had none.

## Constraints

- AGENTS.md throughout, and the Next.js guides in `node_modules/next/dist/docs/`
  before writing route or navigation code.
- Data stays read per request, only published materials, through `lib/db/`.
- A slug or family that is not on the map is never named back to the reader.
- `family` stays before `highlight` in addresses, for `app/robots.ts`.
- The table under each map remains the keyboard and screen-reader route; dots
  stay out of the tab order.
- Skeletons (`loading.tsx`) match the new layout: switch, legend, new chart size.

## Rules and docs to update in the same change

- `AGENTS.md`: the Aesthetic paragraph's two map exceptions (every dot in its
  first family's color; the odor map's groups, dots and names), dated as the
  maker's decision and replacing 2026-12-20 for the volatility map; the Odor map
  rule; a short rule for the switch and the shared zoom; and Navigation, if its
  wording no longer fits.
- `README.md` and `docs/cheminformatics.md` where they describe the volatility
  map as a chart without zoom; header comments in the files touched.

## Checking it

- **Unit tests** (no database): tick steps when zoomed; pan and zoom inside an
  offset area; tag-sized label placing, including obstacles; first-family counts
  and `?family=` choice; `sectionFor`, the trail and labels for both map pages;
  the switch's addresses.
- **In a browser, on real pages**, light and dark, at desktop and phone width, in
  Chromium and WebKit: the odor map against today's (zoom, drag, keys, group
  focus, click after a drag); the same on volatility; no sideways scroll; the
  page still scrolls over an unzoomed map; both maps with script off; forced
  colors; the zoom surviving a family being selected.
- `npm run typecheck`, lint, `npm test` and `npm run build` pass.

## Left to the builder

File names and module split, how the shared piece passes its state to each map,
the exact spots tried for tags, transitions, and the order of the work, provided
the odor map is moved onto the shared zoom and checked before its colors change.

## Differences from the mockup

- Family choice lives in the address, with an "All" choice; the mockup kept it in
  the page and cleared it on reset.
- The table names each material's family.
- The switch carries a marked material. The mockup had none marked.
- The mockup's black control bar and its "Changed from today" notes are not built.
