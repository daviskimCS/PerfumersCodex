# Perfumers Codex

A curated, citation-driven aromachemical reference for working perfumers.

Checking one material means switching between IFRA Standards, supplier pages, safety data sheets and scent databases. Perfumers Codex aims to put that in one searchable reference. Identity, IFRA usage limits, GHS hazards and landmark uses each cite a source. Olfactive descriptions and usage guidance, as they are written, come from bench experience.

**Status:** live at [perfumerscodex.com](https://perfumerscodex.com), open to the public since October 2026. The database holds drafts researched by AI agents from primary sources, plus four synthetic test fixtures. Each one stays hidden from readers until the maker reviews it (see the review gate below). The first materials have been reviewed and published; the rest are waiting for that review.

## What exists today

- **Search:** a Cmd/Ctrl-K palette and a `/search` page. Exact CAS numbers short-circuit to their material. Names, synonyms and trade names match from their first letter, and trigram similarity tolerates typos.
- **Material pages:** citations as numbered superscripts that link to their sources, and an "On this page" list that marks the section being read.
  - **Structure:** a 2D drawing made once at seed time and inlined as SVG (no WebAssembly on the page). The material's structural classes sit under it as chips; pressing one tints the atoms and bonds that earned the class.
  - **View in 3D:** one low-energy conformer, computed at seed time with OpenChemLib and drawn by 3Dmol.js, which loads only when the button is pressed. Naturals (no single structure), macrocycles and molecules with more than five rotatable bonds get no model and no button.
  - **Data:** IFRA limits listed by IFRA's own category codes and readable on a phone, GHS hazards, landmark uses, structurally similar materials scored by Tanimoto similarity (matches below 0.3 are hidden, and the page says so), and computed properties (logP, TPSA, heavy atoms) that the seed derives from each structure. Long synonym lists fold away.
  - A clearly labeled experimental odor-prediction module is in place, but no model exists yet.
- **Compare:** `/compare` puts two to four published materials side by side: the IFRA limit for the reader's product category, typical use, GHS codes, and the words their sources share or use for only one of them. Every figure and word keeps its citation.
- **Volatility map:** `/volatility` plots every published material that has a structure, molecular weight against computed logP, each in the color of its first family, with pan, zoom and a table of the same points. A material page links to it with its own point marked; the chart is never embedded in a material page.
- **Odor map:** `/odor-map` places published materials by the words their sources use for how they smell (UMAP over cited descriptors), with groups in their words' colors, pan and zoom, and a table of the same materials and words.
- **Browsing:** by a word the sources use for a smell, by olfactive family and by structural class (for example macrocyclic ketone or lactone), or in order of IFRA limit for one product category, with every material that has no percentage listed apart under the reason. `/structure` accepts an arbitrary SMARTS pattern and loads RDKit's WebAssembly build only there.
- **About:** `/about` says what the site is; `/about/reading`, `/about/safety` and `/about/sources` explain a material page, the safety rules and the citations; `/about/example` shows one material page with a note on each part.
- **Accounts:** email/password sign-in, password reset, bookmarks, private per-material notes, changing email or password, a self-serve export of everything the account holds (`/account/export`), and account deletion that first re-checks the password (or, for a Google-only account, a Google sign-in within the last ten minutes) and then removes every row the account owns. A "Continue with Google" button is built but dormant: until the provider is configured, it shows an "unavailable" notice.
- **Draft privacy policy and terms**, with a few values left for the maker to fill in.
- **Production basics:** security headers on every response, including a per-request nonce script policy with no `'unsafe-inline'` (only `/structure` allows `'unsafe-eval'`, which RDKit needs); `robots.txt`; a sitemap that lists published materials only; a daily Vercel Cron call that keeps the free Supabase project from pausing; and cookieless Vercel Web Analytics.
- **CI:** typecheck, lint, unit tests and a production build on every pull request and every push to `main`, plus an integration job that runs the real account actions and the search SQL against a local Supabase stack.

## Design principles

- **Citations required by the schema.** Material identity, synonyms, IFRA limits, verified IFRA absences, GHS hazards and landmark uses each require a source (`NOT NULL` foreign keys). Olfactive descriptions and usage guidance may be uncited by design.
- **What sources say is quoted, never written.** Under the maker's olfactive description, and apart from it, a material page lists what published sources say it smells like: each source's own words, quoted word for word (in lower case, so they read alike) and cited. Their words, combined only where they are forms of one word (musk, musky), are the colored bands under the material's name; the colors are the site's own and claim nothing. A descriptor its quote does not print is refused before the seed writes (migration `0015`).
- **"No IFRA Standard" is its own fact.** A verified absence is a cited row, so the page can tell "checked: no Standard exists" apart from "not yet researched".
- **Amendment-stamped regulatory data.** Each IFRA limit row carries an amendment label and a verification timestamp, and rows for different amendments can sit side by side.
- **Computed values carry provenance, not citations.** Structural classes, similarity scores, computed properties, 2D drawings and 3D conformers are derived from each structure and stamped with the toolkit version that produced them (RDKit, or OpenChemLib for conformers). The browser never recomputes them.
- **Model output stays separate.** Odor predictions live in their own table with a model version, render only in the labeled experimental module, and never mix with editorial descriptions.
- **Row-level security on every table.** User-owned data (bookmarks, notes) is only read through the RLS-enforced client. A materialized view cannot carry row-level security, so views are closed to the public Data API by revoking access instead (migration `0007`).
- **Nothing is published unreviewed.** A material reaches readers only after the maker reviews everything its page would show (`npm run db:review show`) and publishes that exact version. Any later change to what the page shows, including shared data such as family names, IFRA category names, hazard statements or a citation, hides it again until it is re-reviewed. Families with no published material are hidden too.
- **Validate before writing.** The seed validates the whole input set before it opens a database connection.

## Known gaps

What is not built or not yet verified:

- **Performance is not measured in production.** The search budget is 150 ms p95. Signed-in page views make fewer Supabase Auth round trips than they did, but pages still render per request with no data cache: a cache could serve a page after the review gate has hidden it, because reviews run outside the Next.js runtime and cannot invalidate it.
- **The browser half of signed-in flows is unverified.** The integration suite proves the server side with real accounts (sign-up through deletion, and two-account isolation for bookmarks and notes), but it runs no browser, so the bookmark button, `/saved` and real Google sign-in are checked by hand only.
- **Rate limiting is partial.** The sign-in, sign-up and password-reset forms carry a Cloudflare Turnstile check and forward each reader's IP to Supabase so its per-IP limits apply per reader, but both stay off until the keys and the Supabase setting are in place. Search has no rate limit in code.
- **No admin dashboard, correction form or error monitoring** yet.
- **Search-log retention:** rows are kept indefinitely; the planned purge job is not built.
- **Search is tested against Postgres on synthetic rows, not the real corpus.** The ranking tests run on synthetic evidence and the integration job runs the search SQL on fixture materials. One gold-set case (the odour phrase "amber wood") depends on description text the live corpus does not contain, so it would not pass against it.
- **The structure–odor experiment is not built.**
- **A 3D model shows one stereoisomer.** Where a material's SMILES leaves a stereocentre open (Iso E Super, for example), the conformer search has to pick one arrangement, so the model shows one isomer of what may be a mixture. The viewer's caption says so.
- **Similarity scores do not record their own parameters.** A script in the data repository computes them for every material with a structure and writes them into the data files, and its settings (Morgan radius 2, 2048 bits) are written in that script. The stored rows carry only the RDKit version, so a run with other settings would look the same in the database.
- **Most pages show no similar materials.** A page lists only published neighbours scoring 0.3 or above, and few such pairs are published yet.
- **The review gate has edges.** It lives in app code, so an older deployment pointed at the live database would show unreviewed material. List entries rely on a stored fingerprint that the seed refreshes, so a writer that skips that refresh can leave a list entry stale until the next refresh; detail pages re-check on every request. Structural-class names and descriptions are shown on the class filter and `/structure` without review. The open engineering findings are ranked in [`docs/engineering-backlog.md`](./docs/engineering-backlog.md).

## How it's built

Built by one developer working with AI coding agents. [`AGENTS.md`](./AGENTS.md) is the rulebook every session starts from: architecture boundaries, data rules, and what must never be generated. Olfactive descriptions are written only by the maker. Cited facts are researched by agents from primary sources, each one confirmed by two independent checker agents, and are published only after the maker reviews them.

Work ships as reviewed pull requests with CI green (typecheck, lint, unit and integration tests). Agents check results against the build output and the database where they can; anything only a person can verify is recorded as unverified rather than claimed, and the maker's open items are in [`docs/maker-todo.md`](./docs/maker-todo.md).

## Stack

Node 24 · Next.js 16 (App Router) · TypeScript strict · Tailwind CSS v4 + shadcn/ui · Postgres on Supabase · Drizzle ORM · Supabase Auth (`@supabase/ssr`) · Postgres full-text search + pg_trgm · RDKit (WebAssembly) · OpenChemLib (seed only) · 3Dmol.js · Zod · Vitest · Vercel

Design documents live in [`docs/`](./docs/); start with [`docs/architecture.md`](./docs/architecture.md).

## Development

```bash
npm install
cp .env.example .env.local   # fill in Supabase project values
npm run dev
```

| Script                     | Purpose                                                                                                         |
| -------------------------- | --------------------------------------------------------------------------------------------------------------- |
| `npm run dev`              | Dev server (Turbopack)                                                                                          |
| `npm run typecheck`        | TypeScript, no emit                                                                                             |
| `npm run lint`             | ESLint                                                                                                          |
| `npm run test`             | Vitest unit tests (no database)                                                                                 |
| `npm run test:integration` | Account and RLS tests against a local Supabase stack; see [`tests/integration/`](./tests/integration/README.md) |
| `npm run db:generate`      | Generate Drizzle migration from schema                                                                          |
| `npm run db:migrate`       | Apply migrations (uses `DIRECT_URL`)                                                                            |
| `npm run db:seed -- <dir>` | Validate and seed a data directory; `--prune` soft-deletes materials absent from the input                      |
| `npm run db:review <verb>` | Review gate: `list`, `show <slug>`, `publish <slug> <fingerprint>`, `revoke <slug>`, `refresh`                  |
| `npm run db:studio`        | Drizzle Studio against `DIRECT_URL`                                                                             |

Environment variables (`.env.example` explains each one; server code reads them only through `lib/env.ts`):

| Variable                                                            | Needed for                                                                                           |
| ------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`  | Supabase Auth and user data. New-style `sb_publishable_` key only                                    |
| `SUPABASE_SECRET_KEY`                                               | Account deletion and the sign-in calls that forward the reader's IP. New-style `sb_secret_` key only |
| `DATABASE_URL`                                                      | The app's database connection: the pooled, transaction-mode string on port 6543                      |
| `DIRECT_URL`                                                        | Migrations and Drizzle Studio, on port 5432                                                          |
| `NEXT_PUBLIC_SITE_URL`                                              | Canonical and Open Graph URLs; falls back to `http://localhost:3000`                                 |
| `CRON_SECRET` (optional)                                            | The daily keep-alive cron; the route refuses every call while it is unset                            |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY` (optional) | The bot check on the sign-in forms. Set both or neither                                              |

For `DIRECT_URL`, prefer Supabase's session pooler (same host as `DATABASE_URL`, port 5432): the true direct host is IPv6-only.

Seeding validates the whole data directory first, then replaces each material's fact rows with what its data file says, so keep superseded IFRA amendments in the file if their history should stay in the database. The seed also draws each 2D structure, computes each 3D conformer (reusing a stored one while its SMILES, OpenChemLib version and method are unchanged) and derives the computed properties. `scripts/fixtures` is for empty databases only: it overwrites reference rows such as IFRA category names.

### Deploying

- **Migrations do not run on deploy.** Apply them with `npm run db:migrate` before merging code that reads a new table or column. The build checks it: on Vercel, `scripts/check-migrations.ts` runs before `next build` and fails when the database the deployment reads lacks a migration the checkout has (currently through `0017`), so the previous deployment keeps serving and a pull request with an unapplied migration shows a failed deployment.
- **Old preview deployments.** Branches cut before October 17, 2026 still carry the removed pre-launch password gate, and their Vercel previews read the live database, so keep `SITE_GATE_PASSWORD` set on the Preview environment.

## Licensing

- **Code:** [MIT](./LICENSE)
- **Material data published by this project:** [CC BY-SA 4.0](./LICENSE-DATA): attribute and share-alike. The source dataset lives in a separate repository, `PerfumersCodexData`.
- **Third-party code and fonts served to browsers:** RDKit.js and 3Dmol.js (BSD 3-Clause) and the JetBrains Mono and Roboto fonts (SIL OFL 1.1). Their licence texts are in [`public/licenses/`](./public/licenses/) and credited on `/terms`.

Security reports: see [`SECURITY.md`](./SECURITY.md).

## Author

Davis Kim
