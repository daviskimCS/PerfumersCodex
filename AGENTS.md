<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# Perfumers Codex — agent rules

This file defines the rules of this codebase. When in doubt, follow these rules over general best practices.

## Project context

A curated, public, open-source aromachemical reference web app for working perfumers. Citation-driven, editorially curated, polished. Solo-built by Davis Kim. Deployed at perfumerscodex.com. Deeper design docs live in `/docs`.

## Stack

- Node 24 (`engines.node: "24.x"` in package.json — Vercel and CI both read it; odd-numbered releases like 23 are EOL and unsupported on Vercel)
- Next.js 16 (App Router, Turbopack), TypeScript strict
- Tailwind CSS v4 (design tokens in `@theme` in globals.css — no tailwind.config.js) + shadcn/ui (components copied to /components/ui — they are owned, not vendored)
- Postgres on Supabase + Drizzle ORM (table definitions in `db/schema.ts`; all access via `lib/db/` — see below)
- Supabase Auth via `@supabase/ssr` (email/password + Google OAuth) — never use the deprecated auth-helpers packages
- Supabase API keys: new-style `sb_publishable_` / `sb_secret_` only
- Row-Level Security on **every** public table (deny-by-default since migration 0002, 2026-08-30) — Supabase grants anon full DML over PostgREST by default, so a table without RLS is world-writable once the site is live. Editorial tables carry no policies (the app reads them through Drizzle, which bypasses RLS); user tables carry owner-scoped policies. Views and materialized views cannot carry RLS, so every one created in `public` must `REVOKE ALL … FROM anon, authenticated` in the same migration (`material_search_view`: migration 0007, applied live 2026-10-03)
- Vercel deployment (function region matches Supabase region)
- Vitest for unit tests (node environment, colocated `*.test.ts`)
- Zod for validation — one schema per form, shared by client and server
- GitHub Actions on every PR and push to main: typecheck, lint, unit tests, and an `integration` job against a local Supabase stack
- Material data lives in a separate repo, daviskimCS/PerfumersCodexData: cited JSON files plus research dossiers, read by `npm run db:seed -- <dir>`. Its `tools/` hold the build and check scripts, including `similarity.cjs`, which writes every structured material's `similarity` list into the files (RDKit.js 2025.03.4 loaded from this repo's `node_modules`, Morgan radius 2, 2048 bits, Tanimoto); rerun it whenever a structured material is added. The seed only stores those rows. Computed properties (logP, TPSA, heavy atoms) are derived by the seed for every structure (`scripts/properties.ts`); a file block that disagrees is refused. `/volatility` plots published materials by molecular weight against logP: never embed it on a material page, whose fingerprint covers only its own data
- Vercel Cron calls `/api/keep-alive` daily (`vercel.json`, `CRON_SECRET`) so the free Supabase project never pauses; security headers on every response in `next.config.ts`
- RDKit.js (WASM): the seed draws each 2D structure once in Node (`scripts/draw.ts` → `material_structure_drawings`, stamped with rdkit_version, migration 0009) and material pages inline that SVG server-side. No page loads the WASM in the browser while the structure search is withdrawn (below). Never load it on a material page to redraw what the seed stored
- 3D model: the seed computes one conformer per material with OpenChemLib (dev dependency, `scripts/conformer.ts` → `material_conformers`, stamped with openchemlib_version, migration 0014; macrocycles and molecules with more than five rotatable bonds are skipped; a stored conformer is reused while its SMILES, version and method are unchanged). The material page's "View in 3D" button dynamic-imports 3Dmol.js (`components/material/viewer-3d.ts`) only on press. Never compute conformers in the browser, and never import 3Dmol.js statically

## Architectural rules

- All DB access goes through `lib/db/`. No inline SQL in route handlers or components.
- **Module layout (docs/architecture.md D1):** `db/` declares the database shape (`schema.ts`, generated `migrations/`); `lib/db/` is the only place that imports the Drizzle client, a Supabase client, or `db/schema.ts` — except `scripts/` build tooling, which may import `db/schema.ts` directly (it still takes its client from `lib/db/`), and the auth and account flows (`app/(auth)/`, `app/auth/`, `app/account/`), which call Supabase Auth through `lib/supabase/` directly. Their data rows still go through `lib/db/`. Pages and components call `lib/db/` functions and receive `lib/types.ts` shapes — never raw Drizzle rows. Imports use the `@/` alias.
- **Type contracts:** `lib/types.ts` is contract-locked. It is hand-written from `docs/database-schema.md`, not inferred from Drizzle, so UI and schema work stay decoupled. Conform to it; don't edit it.
- **Search boundary (docs/architecture.md D2):** SQL returns _evidence_ (match flags, similarities, ts_rank), TypeScript assigns _rank_. `lib/search/{normalize,rank}.ts` stay pure and database-free so the gold set runs without Postgres.
- **Page states (docs/architecture.md D4):** every data-fetching route segment ships `loading.tsx` (skeleton matching final layout) and `error.tsx` (plain language + `retry()` — not `reset()`, which re-renders without re-fetching; it was `unstable_retry()` before Next 16.3 — never a raw error or stack trace). Unknown slugs call `notFound()`. Empty states are content passed to the shared `components/empty-state.tsx`, never new bespoke components. Never catch-and-render-blank — a silent empty section lies about the data.
- **Navigation (`components/navigation/`, rules in `lib/navigation.ts`):** the root layout draws the header's sections, the location bar (trail plus a link back to the page that led here) and `PageMain`, which fades a new page in. A new page with a fixed name gets an entry in `lib/navigation.ts`; a route named by the database renders `<PageLocation name={…} />`. Never animate page changes with React's `<ViewTransition>`: it holds a page's content back until the animation ends. In-page `#` links stay plain `<a>`; `HashHistory` is what keeps Back working after one. A `<Link>` to a section of another page (`/materials/iso-e-super#safety`) is finished by `landOnSection`: Next drops the scroll when that page shows its skeleton first.
- **About (`/about`, `components/about/about-shell.tsx`, maker's decision 2026-12-17):** a short front page and four under it (`/about/reading`, `/about/safety`, `/about/sources`, `/about/example`), listed once in `ABOUT_PAGES`. Only `/about/reading` and `/about/example` read the database. `/about/safety` ends with the two sections that state facts about the world outside the site (how many Standards IFRA lists, EU law, RIFM): each figure links to the document it was read from, and the file's header says where. Re-read them when IFRA notifies an amendment. They describe rules and never say what a perfumer should do.
- **Example page (`/about/example`, `components/about/page-tour.tsx`, `lib/about/example-tour.ts`, maker's decision 2026-12-21):** one material's page with a note on each part of it. The page is the real one: read through `getMaterialBySlug` and drawn by `MaterialArticle` (`components/material/material-article.tsx`), the component `/materials/[slug]` is drawn by, without the reader's save button and private note. Never copy a material page's markup for it, and anything added to a material page goes in `MaterialArticle` so both show it. When the material is not published the page says the example is hidden and does not name it. A note at the foot of the screen follows the scroll; the number on each part and the left and right arrow keys jump to a part (up and down stay the browser's own scroll), and the note's buttons show the keys. Parts are found by `data-part` and by the sections' ids, and one the page does not have is left out. A note describes the page in words cut from the other About pages, which it links to: never a smell, never a fact about the material. Re-check a note when its passage or its part changes.
- **Folded context (`components/fold.tsx`, maker's decision 2026-12-17):** a page leads with one short line, and its method and background sit in a closed native `<details>`: `About` for the line under a lead ("How to read it"), `Fold` for a whole section under its heading and count. Never fold a line that limits what a figure or a heading claims ("not a statement that a material is safe at any dose", whose words a list is, "nearness is the only thing the map means", "check the current Standard"): it stays in view, or goes in the fold's `note`, which shows open or closed. No link or citation inside a `<summary>`. `/ifra` keeps only "Changed" open; `/odor-map` opens its word table for `?highlight=`. A material page's sections keep theirs behind `PanelSection`'s `info` button, and an empty one says only that it is empty (what a section holds goes in its `info`); the bands keep "in their words, not this site's" in view.
- **Data-access boundary:** editorial/public data (materials, families, sources, search) is read through Drizzle. User-owned data (bookmarks, notes) goes through the Supabase client so RLS is enforced — Drizzle connects as the `postgres` role and silently bypasses RLS. Never touch user tables through Drizzle.
- Drizzle migrations run against the direct connection (5432); the app runs against the pooled connection (6543, `prepare: false`, `max_pipeline: 0`: pipelined queries can vanish in the pooler and hang a page). Transactions (the data loader's) run on a second client at `max_pipeline: 1`, because postgres.js cannot start one at 0: `lib/db/index.ts` needs both.
- Server components by default. Client components only when needed (interaction, browser APIs).
- Every fact-bearing row in materials data has a `source_id`. Non-nullable. Enforced at schema level.
- URLs use slugs, not IDs. e.g. `/materials/iso-e-super` not `/materials/uuid`.
- Citations display as numbered superscripts linking to source URLs.
- Database constraints (NOT NULL, FK, CHECK) liberally applied. They are documentation the DB enforces.
- All schema changes are migrations. No ad-hoc DB edits.
- **A migration goes live before the code that reads it (`scripts/check-migrations.ts`, `lib/migrations/pending.ts`):** the written rule failed twice (migration 0015 on 2026-12-14, 0017 on 2026-12-18: every material page and list of cards failed until the migration was applied), so the build enforces it. `npm run build` runs the check before `next build`. On Vercel it fails when the database the deployment reads lacks a migration this checkout has: a production deploy is refused and the previous one keeps serving, and a pull request that adds a migration shows a failed Vercel deployment until the migration is live. Never merge past that failed check, and never remove, skip or loosen the check to get a deploy through. Everywhere else it does nothing, and it only warns when the database does not answer. Because a migration is applied while the code before it is still serving, it must leave that code working: add a column with a default or a new table, never rename or drop what live code reads in the same step. A pull request that adds a migration says so in the first line of its description and is opened as a draft; the maker applies the migration (backup first, D5), and only then is it marked ready. An agent never reports such a pull request as ready to merge.
- Soft-delete (deleted_at) for editorial content. Hard-delete for user data (GDPR).
- **IFRA changes (`/ifra`, `lib/ifra/changes.ts`):** compares each published material's dated rows between amendments, and lists a signed-in reader's saved materials first. Its limits are those for the reader's own category, under the rules of the bench facts below and one picker for the page (`components/ifra/page-category.tsx`, shared with `/compare`): every line names its category, cites its Standard and says when the row has a note, and a changed table marks the reader's row or says that their category is unchanged. Never call a Standard "unchanged" because no newer row exists: it must have been verified on or after the amendment's notice date (the `published_at` of its cited index), otherwise it is "not checked yet". A safety section tabulates only the newest Standard and shows older ones as what changed. Never embed `/ifra` data on a material page, whose fingerprint covers only its own.
- **Bench facts (`components/material/bench-facts.tsx`, `lib/ifra/product.ts`):** a material's hero leads with the IFRA limit for the reader's product category, the typical use level and the GHS codes, each with its citation and saying nothing the sections below do not. The category (fine fragrance until they choose) and the fragrance percentage typed for each one stay in `localStorage` (`lib/ifra/product-store.ts`), never in an account or the search log, and `/privacy` lists both. The server can only render fine fragrance, so whatever prints a figure by category carries `data-unsettled` until the stored choice is read: without it, a soap maker sees the fine-fragrance limit first (PRODUCT CATEGORY in globals.css). The concentrate sum divides only a restriction's percentage, rounds down, prints the division and the row's note, and says the limit counts the material from every source in the formula. Never suggest a usual percentage for a kind of product: that is an uncited claim. One material at a time: checking a whole formula is v2.
- **Pinned bar (`components/material/pinned-bar.tsx`, PINNED BAR in globals.css):** once the name in the hero has scrolled away, a material's name and the same IFRA limit stay pinned under the site header on the family's color (maker's decision 2026-12-16). It follows the bench-facts rules: the limit always with its citation and category, never "No Standard" on its own (it links to the safety section instead). The scent bands' colors never go in it: a band prints its word and citations, and there is no room. Anything else pinned under the header adds `--pinned-bar` to its offset. A block the "On this page" list links to goes inside `MaterialSections`, because the list stays on screen only beside what it contains.
- **Compare (`/compare`, `components/compare/`, `lib/compare/`):** two to four published materials side by side, one column each. The address is the state (`?m=iso-e-super,ambroxan`: read it with `readCompared`, write it with `compareHref`). Each material is read through `getMaterialBySlug`, and one that is not published is left out with a line that never names it. Citation numbers start again at 1 for every material, so every mark on this page carries its column's letter ("A4"): pass `column` to whatever cites, and name every source a column can cite in `citedSources`, or its link leads nowhere. The limit, the use level and the GHS codes are the hero's own pieces (`bench-facts.tsx`), caveats included, under one category picker. Words match only through `wordOf` (`lib/odor-words.ts`): never call two different words alike, never write a sentence about how two materials smell, and never sort, score or color the columns, which would call one of them better or safer. Brand brown only. Link to it from a material page; never embed it there.
- **Odor map (`/odor-map`, `lib/odor-map/`):** places published materials by the words their sources print, combined as a material page combines them (`lib/cited-odors.ts`, `lib/odor-words.ts`), with a UMAP written out in `umap.ts` (no package) and seeded, so one corpus always gives one map. Two different words are never treated as alike, a group is named only by a word its members' sources print, and the copy says that nearness is the only thing the map means. A group's area, word, dots and names take the color its word has on material pages (maker's decision 2026-12-28), and the hover card prints the material's words in their band colors; a material in no group stays grey, with a plain name. Link to it from a material page (`?highlight=<slug>`); never embed it there.
- **Maps (`components/maps/`, `lib/maps/`, maker's decision 2026-12-28):** the header has one entry, Maps, and each map page starts with a switch to the other that carries a marked material. They stay two routes with their own addresses. Pan, zoom, keys, buttons and the hover card live once, in `MapFrame`: never give one map its own copy. A name sits on a tag of its color (`.name-tag`), and one with no room is hidden and counted under the map, never shrunk. On `/volatility`, `?family=` brings forward the materials whose first family it is, and the table names every material's first family, so no color has to be told by hue.
- **Browsing (`/materials`, `lib/browse.ts`, `components/browse/`):** the address is the page's whole state, and every control is a plain `<Link>` from `browseHref`. It writes its parameters in one fixed order, because the crawler rule below tells a combination by it. Every filter narrows through `materialMatches` (`lib/db/filters.ts`), in the list and in the counts, so the number beside a choice is what the choice lists.
  - **Crawlers get one filter at a time (`lib/crawlers.ts`):** `app/robots.ts` asks them to stay off combinations of filters, here and on `/volatility`, and `proxy.ts` answers 403 to one that asks anyway, before the database is read. In December 2026 Meta's search crawler loaded tens of thousands of combinations and took the Supabase project over its monthly egress. A new filter goes into `LISTING_PARAMS` and `COMBINATION_PATTERNS`. Link previews (Slack, Facebook and the like) are let through.
  - Every view reads the word list and the "no Standard, no codes" count, so those two reads select only what they use: never whole rows of limits, notes or quotes.
  - The controls are one line of menus (`components/browse/filter-menu.tsx`, maker's decision 2026-12-20): Sort, Word, Family, Class and More, the same at every width, each a native `<details>` whose panel opens across the bar, one at a time. What is on shows as chips under the bar, each a link that clears it. The Word menu leads with the words most materials share (`splitByCount` in `lib/browse.ts`, which never cuts between two words with the same count) and folds the rest; its line that the words are the sources' own, not this site's, stays in view. A menu's panel is positioned, so it never takes the `disclosure` class, whose clip would cut it off.
  - `?word=` (`indexOdorWords` in `lib/cited-odors.ts`) matches whole stored descriptors, never a piece of a quote, and joins two words only where the bands do: in `lib/odor-words.ts`. It calls a word by a form some source prints, and says that the words are the sources' own and not this site's description. The bands link to it with `wordHref`.
  - `?sort=limit&category=4` (`lib/ifra/limit-order.ts`) puts percentages in order and nothing else. Prohibited, under a specification, no restriction, no Standard and not recorded are labelled groups after them, never a number; "No Standard" always keeps the line that it does not mean safe at any dose. Every card prints its limit with the category and the amendment that issued it. The category is in the address because the server cannot see the one a reader keeps in the browser.
  - `?recorded=no-standard-no-codes` (`listNoStandardNoCodeIds` in `lib/db/ifra.ts`, maker's decision 2026-12-20) lists what the records hold: the newest check found no IFRA Standard (`ifraStanding`, so never a material nobody has looked up) and no GHS code is stored. Naturals are left out, because IFRA's limits on the molecules in them still apply. Its label uses only the words a material's page prints ("No Standard", "no GHS codes"), never "safe", "unrestricted" or "clean", and the line under the list's summary, that this is not a statement that any of them is safe at any dose or free of hazards, stays in view outside every fold. An unknown value lists nothing.
- **Structure search withdrawn (`/structure`, maker's decision 2026-12-20):** the route is deleted and `next.config.ts` redirects it to `/materials` (temporary, 307). Its client code stays in `components/structure-search/` and `listStructureCandidates` in `lib/db/materials.ts`, unused, so it can return. To bring it back: restore `app/structure/` from git (`git show 77ab336:app/structure/page.tsx`), drop the redirect, put `'/structure'` back in `EVAL_PATHNAMES` (`lib/csp.ts`), and restore its links (header `SECTIONS`, sitemap, `/materials`' other views, `/about/reading`) and its RDKit.js credit on `/terms`. Structural classes on `/materials?class=` are unaffected.
- **Review gate (migration 0008):** nothing reaches readers unreviewed. A material is public only when `deleted_at IS NULL AND reviewed_hash = content_hash` — use `materialIsPublished()` from `lib/db/published.ts` in every public read of `materials`, never a bare `deleted_at IS NULL`. Both hold a fingerprint of what the page renders (`lib/review/fingerprint.ts`, over `MaterialDetail`), so anything a page shows must come through `MaterialDetail` or it is not covered. The seed refreshes `content_hash`; only `npm run db:review publish` (the maker, with the fingerprint `db:review show` printed) writes `reviewed_hash`; `getMaterialBySlug` re-checks the fingerprint on every request. No agent, seed flag or data file may publish a material. Families with no published material are hidden.
- Model output (odor predictions) lives in `odor_predictions` with a `model_version`, renders only in a clearly-labeled experimental module, and never mixes with `material_descriptions`.
- **Cited odor descriptors (migration 0015, maker's decision 2026-12-13):** what published sources say a material smells like lives in `material_cited_odors`, one row per source line: `quote` exactly as the source prints it, `descriptors` taken whole from it (validation refuses a term the quote does not print, out of order or cut from a longer word), `attribution` (who wrote it), `context` (how it was smelled, as printed) and a mandatory `source_id`. Lines come only from the page of whoever wrote them, never from a site relaying other houses' blurbs, and never taste descriptions (data repo D21, `method/cited-odors.md`). They reach the page through `MaterialDetail.citedOdors` and render in `components/material/cited-odors.tsx` under the maker's description as "What sources say": each line in quotation marks with its citation, its descriptors marked, its capitals set in lower case (maker's decision 2026-12-15: display only; the stored `quote` keeps them). The same terms, combined by `lib/cited-odors.ts` (which merges only spellings that differ in case or spacing, and forms of one word that the maker lists in `lib/odor-words.ts`, such as musk/musky, or a word with its strength, such as green/intensely green: maker's decision 2026-12-15; the band prints the form most of the material's sources use), are the bands under the hero (`components/material/scent-bands.tsx`), captioned as the sources' words and not the maker's. One band is open at a time (`scent-bands-list.tsx`, SCENT BANDS in globals.css, maker's decision 2026-12-20): it prints its word upright over the lines that print it, each quoted and cited as in the panel, and the link to `?word=`; the closed ones print their word sideways with its citations. An open band says nothing the panel does not: no meaning of the word, no count of other materials. Never reword, summarize or paraphrase them, never present them as the maker's description, and never mix them with `material_descriptions` or `odor_predictions`.
- **Origin and constituents (migration 0016, maker's decision 2026-12-16):** a material with no SMILES shows where it comes from in the place a molecule shows its drawing: `material_origin_steps` (plant, part, what it is made into, what it is sold in; each step cited) in the hero (`components/material/origin-plate.tsx`), and the part and product in a list card's box. Under it, `material_constituents` lists only the molecules IFRA restricts in it, at the shares IFRA's annex on contributions from other sources assumes (`components/material/constituents.tsx`): never call that list the makeup or the shares measurements. A constituent links to its own page only when that page is published, matched by CAS number when the page is read; the link stays out of the fingerprint. For a natural with no Standard, the hero's IFRA line says the limits on the molecules in it still apply.
- Computed values (logP, similarity) carry `rdkit_version` as provenance — they are deterministic recomputations, not cited facts.
- `smiles` is nullable — naturals are mixtures and carry none. Every cheminformatics feature (similarity, substructure, computed properties, 2D render) skips NULL-SMILES materials rather than erroring.
- Structure–odor training data (Leffingwell / GoodScents-derived) stays under its own license in the experiment repo. Review the license before use; never redistribute it as project data.

## Search philosophy

- Postgres full-text search with synonym table + materialized view + pg_trgm.
- Name matches always rank above description matches.
- Search must feel instant: <150ms p95.
- Synonym table covers: trade names, IUPAC, common names, abbreviations, supplier names.
- CAS number search is an exact-match short-circuit on the `cas_number` column — CAS numbers are never in the tsvector.
- FTS config: `'simple'` for names/synonyms (no English stemming of trade names), `'english'` for descriptions only.
- Prefix and typo matching via pg_trgm trigram indexes, not FTS.
- Every query is logged to `search_queries` (query + result_count only — no user_id, no IP).

## Auth and security

- Supabase Auth handles auth flows. Don't roll custom auth.
- Server-side, verify the caller with `supabase.auth.getClaims()` for reads and gating (the proxy's session refresh, the header, "is this reader signed in", bookmark and note reads): it verifies the token's signature locally against the project's JWKS, no auth-server round trip. Use `supabase.auth.getUser()` before sensitive writes (account deletion, email and password changes): it asks the auth server, so a session revoked elsewhere is refused at once, where a locally-verified token stays valid until it expires (an hour at most). Never `getSession()`, which trusts unvalidated cookie data. `/account` and `/account/export` also use `getUser()`, so they show the account as the auth server holds it. The local check needs asymmetric signing keys (maker-todo item 11); until then `getClaims()` falls back to a round trip on its own.
- **Returning after sign-in:** a link that asks a reader to sign in carries the page to come back to: `withReturnPath('/login', path)` (`lib/validation/auth.ts`). Every redirect after sign-in goes through `returnPath` or `returnToSchema`, which refuse other sites, the sign-in pages and `/auth/` routes; the default is `/account`. Never save or change anything because of where a link returned someone.
- All user-data tables have RLS policies. Test with multiple accounts before merging.
- Account deletion _actually deletes_ data. No soft-deletes for user-owned rows. It runs through the Supabase admin API with the secret key in a server action (the logged-in client cannot delete itself); `ON DELETE CASCADE` on user tables does the cleanup — verify it with a throwaway account.
- Sign-up, sign-in, password reset and the current-password check on `/account` pass Cloudflare Turnstile (`lib/turnstile.ts`, verified in the server action, fails closed) and call Supabase Auth through `createAuthClient()` (`lib/supabase/auth-server.ts`), which sends the reader's IP as `Sb-Forwarded-For` so Supabase's per-IP limits count readers rather than Vercel. That client holds the secret key: auth calls only, never data. Both are dormant until the Turnstile keys are set and Supabase's IP Address Forwarding is on. Search is not rate-limited in code (no Redis: see Forbidden).
- No secrets in client bundle. Verify before deploy.
- **Script CSP:** `proxy.ts` gives every page a fresh nonce and a `script-src 'nonce-…' 'strict-dynamic'` policy (`lib/csp.ts`). A raw inline `<script>` runs only with `nonce` from the `x-nonce` request header (see the theme script in `app/layout.tsx`); scripts added by trusted code (`next/script`, Turnstile, RDKit.js) need nothing. No page is allowed `'unsafe-eval'` (`EVAL_PATHNAMES` is empty since `/structure` was withdrawn). Never add `'unsafe-inline'`.
- **Validation (docs/architecture.md D6):** one Zod schema per form/domain in `lib/validation/`, imported by both the client form and the server action — "server matches client" holds by construction. Server actions always re-parse with `safeParse`; a parse failure returns field-keyed errors, never a thrown 500.
- Server-side environment variables are read only through `lib/env.ts` (Zod, parsed per variable on first access, then cached), so a missing var fails loudly where it is first needed while `next build` needs none. Exceptions: the literal `process.env.NEXT_PUBLIC_*` reads in the browser Supabase client and `components/auth/turnstile.tsx` (inlined at build) and build tooling (`drizzle.config.ts`, `scripts/`, `tests/integration/`).

## Aesthetic

- Minimalist, editorial. Reference: Apple developer docs, not a startup landing page.
- Generous whitespace. Thoughtful typography hierarchy.
- Imagery is limited to chemical structure diagrams, drawn by RDKit at seed time.
- Color belongs to the material (maker's decision 2026-12-15): a material page puts its name and molecule on a field of its first family's color (the first its data file lists: `material_families.position`, migration 0017), and each word its sources use is a band in that word's color. Everywhere else the brand brown is the only hue, except where a material's colors mark something printed beside them (maker's decision 2026-12-20): a dot of the family's color on each family chip of a card, the volatility map's dots and names, each in its first family's color at once (maker's decision 2026-12-28, replacing one family at a time), and the odor map's group words, dots, names, areas and hover card (names and dots since 2026-12-28). One meaning per color: never color by IFRA status, hazard or any other figure. On a material's page a word far in hue from the field is quieter (same hue, less chroma: pass the first family to `termStyle`), and dark mode keeps every field and band a light piece, about 5% and 10% dimmer, with the ink it has in light mode (maker's decision 2026-12-20): never darken them to match a dark page, because a dark yellow is olive and Citral's page turned mustard; `lib/odor-colors.test.ts` refuses a yellow that loses its lightness. A reader may still choose a quieter field for themself (maker's decision 2026-12-21): the palette button on the theme switch (`components/material-color-menu.tsx`, `lib/material-color.ts`) sets Full, Soft, Low or Tint once for day and once for night, kept in `localStorage` and listed on `/privacy`. Only a material page's field and pinned bar follow it (`materialFieldStyle`); the bands, cards, maps and every other swatch do not, and Full stays the default. The colors live in `lib/odor-colors.ts`, which the maker owns; they are decoration and never a claim, so every band prints its word and its citations, and no text may say what a color means.
- Light + dark mode, both first-class.
- Consistent spacing scale, type scale, color tokens. No one-off styles.

## Forbidden

- Don't add new dependencies without asking the maker first.
- Don't write inline SQL in route files.
- Don't skip RLS policies on new user-data tables.
- Don't add features marked v2 (formulation logs, stock tracking, session journal, real-time collaboration).
- Don't generate olfactive descriptions or cited safety data — those are human-written. Two schema-separated exceptions, neither ever presented as the maker's description: model odor predictions (`odor_predictions`, clearly labeled experimental), and cited odor descriptors (`material_cited_odors`): a source's own odor words, quoted exactly from a page that prints them and cited, combined on the page but never reworded. Agents may collect and check those quotes. They may not write an odor description, a summary of the sources, or a term no source printed.
- Don't add pgvector/embeddings retrieval, or the MCP server in v1 without asking — deferred, see docs/cheminformatics.md.
- Don't add Storybook, GraphQL, Redis, microservices, Docker, or PWA in v1.
- Don't add E2E tests in v1 (Vitest unit tests only on core logic).

## Testing philosophy

Test the parts that benefit from tests:

- Search ranking and synonym resolution
- Data normalization
- Citation handling
- Auth-adjacent business logic

Skip tests for:

- Trivial component renders
- Plain CRUD endpoints
- Anything that's just "calls the database and returns it"

## Boring quality essentials (always check)

- Empty / loading / error state on every page
- Form validation (client + server, inline messages)
- Keyboard navigation (tab order, focus indicators, Cmd-K patterns)
- ARIA labels and color contrast
- Mobile responsive on real devices, not just devtools
- Real metadata: Open Graph, favicon, descriptions
- Lighthouse >90 on key pages

## Current state

- **Built (2026-10-18):** every v1 route except the admin dashboard, correction form, blog and the structure–odor experiment; search rate limiting and error monitoring are not built (sign-in forms have Turnstile and per-reader IP limits, dormant until configured). Status by area: `docs/overview.md`.
- **Maker's open items live in `docs/maker-todo.md`** — human-only work (dashboards, editorial). Check it before assuming something is unfinished for a code reason.
- **Pre-launch password gate REMOVED (2026-10-17):** the app-level fence (`proxy.ts` rewrite, `lib/gate.ts`, `/coming-soon`, `/unlock`, the `pc_gate` cookie, `SITE_GATE_*` env vars) is deleted; git history has it (`f67399b` added it). The site is public, and the review gate (`lib/db/published.ts`) is what keeps unreviewed material off it. Old branches still contain the gate code, so keep `SITE_GATE_PASSWORD` set on **Preview** in Vercel: their previews read the live database. With D4 (perfumerscodex.com in the environment's Allowed domains) agents can probe production directly.
- **Live database (checked 2026-12-16 UTC):** 54 materials (50 researched, 4 synthetic fixtures). Publishing changes by the hour, so read it from `npm run db:review list`, never from this file; everything not published there is hidden. Migrations 0000–0017 are applied live (0016 on 2026-12-18 UTC, after an encrypted backup; its tables are empty until the data repo's origin facts are seeded). Migration 0017 (`material_families.position`, the order of a material's families) was applied on 2026-12-18 UTC, after a backup and about five minutes after the code that reads it had been deployed; every material page and list of cards failed in between. Until the next seed every row holds 0 and reads alphabetically, as before; that seed changes the family order of Javanol, Ebanol, Sandalore, Damascenone and Black tea extract and hides them until they are published again. The last seed, on 2026-12-16 UTC, added five molecules, and the live row counts match PerfumersCodexData `94e820e`. Take an encrypted backup before every production seed or migration (decision D5). Only Iso E Super and Javanol carry the maker's olfactive descriptions. 15 `PROPOSED — maker to replace` family rows remain, though no live material sits in one; `publish` refuses a material whose family is PROPOSED.
- **Never run `npm run db:seed -- scripts/fixtures` against the live database:** `usage_categories` upserts by code, and the fixture file would rename all eighteen real IFRA categories "Test Category N". Prune the four fixtures with `--prune` when the maker says so (maker-todo item 8).
- **Renaming a source key** in the data repo collides on `sources_url_uniq` until the live row is renamed to match: the seed adopts a same-URL row only when its key is NULL.
- **Seed input rules:** every material needs `identity_source_key` and a `source_key` per synonym; validation refuses a Standard and a verified absence for the same amendment, and one URL under two keys. Class membership is derived by the seed, never authored.
- **No data cache over editorial reads:** the review gate hides a changed page at once, and `npm run db:review` runs outside the Next runtime, where it could not invalidate a cache.
- **Cited odor descriptors (live since 2026-12-14):** migration 0015 is applied and 179 lines are seeded for the 50 researched materials (2026-12-16). The code was deployed a few minutes before the migration was applied, and every material page failed until it was: a migration that new code reads goes live before that code merges.
- **Structurally similar shows on few pages:** every structured material has scores, but a page lists only published neighbours at 0.3 or above, so most show no section until more of the corpus is published. That is the design, not a fault.
- **Landmark uses: none recorded yet** in any researched file. How to add one: `docs/data-strategy.md`, "Adding a landmark use".
- **Engineering backlog:** `docs/engineering-backlog.md` holds the open findings of the October 2026 code review, ranked; check it before re-auditing.
- **Tests:** `npm test` is database-free; `npm run test:integration` runs the real auth and account actions, the search SQL and a full `db:seed` of the fixtures against a local Supabase stack (CI job `integration`; `tests/integration/README.md`).
- **Unverified:** the browser half of notes and of removing a bookmark (saving one and `/saved` were checked in a browser against a local stack, 2026-12-15), and real Google sign-in (manual check in `tests/integration/README.md`). Account deletion leaves Supabase's auth audit log rows behind for up to 30 days: a nightly `pg_cron` job in the live database, `purge-auth-audit-log`, deletes older entries (scheduled 2026-12-14 by SQL, as `docs/legal/account-data.md` prescribes; no migration carries it, so a rebuilt database needs it scheduled again).
- **Blockers:** none

## Known issues / debt

- **Canonical-domain mismatch:** `NEXT_PUBLIC_SITE_URL` and og:url advertise the apex (`perfumerscodex.com`), but Vercel has `www` as the primary domain and 308-redirects apex → www. Fix in the Vercel dashboard (make the apex primary so www redirects to it) — no code change. Until then the site advertises a URL that redirects.
- No custom SMTP sender yet: Supabase's built-in sender reaches only the project team, so sign-up and reset emails cannot reach the public until it exists (maker-todo item 12).

## V2 backlog (do not implement now)

- Formulation logs
- Stock / inventory tracking
- Session journal
- Trusted contributor permissions
- Public discussion threads per material
- Real-time collaboration
- Optional embedded bench companion
- Internationalization
- Native mobile app
- MCP server (v1.1)
- Embeddings / pgvector hybrid retrieval

## Useful prompts (reusable)

- "Audit this page for missing empty/loading/error states. Fix what's missing."
- "Review this RLS policy by simulating queries from two different user accounts. Find any leaks."
- "Generate a Vitest table for this search ranking function. Cover happy path, edge cases, 2 adversarial inputs."
- "Audit this form for accessibility (focus indicators, ARIA labels, keyboard navigation). Fix issues found."
- "Run EXPLAIN ANALYZE on the queries in this file. Suggest indexes if any plan shows sequential scans on big tables."

## When in doubt

- Defer to the rules above
- Use plan mode for schema, auth, RLS, or multi-file changes
- Ask the maker before adding dependencies or features
- Prefer fewer changes that are correct over many changes that are nearly correct

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
