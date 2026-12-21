# Maker to-do

Open work only Davis can do: dashboards, accounts, editorial judgment. Item
numbers are stable because code comments cite them; finished items are
removed (their history is in git). The ordered launch sequence, with exact
clicks and values, is kept outside the repository in the project's launch
checklist; this file holds what the code depends on.

## Publishing

- **Review and publish.** `npm run db:review show <slug>`, read the page it
  prints, then `npm run db:review publish <slug> <fingerprint>` with the
  fingerprint _your_ screen printed. Run `db:` commands only from a checkout
  that matches `origin/main`.
- **Publish again after every seed that changes a public page.** Which
  pages are public: `npm run db:review list`. A seed that changes what one
  shows hides it until you run `show` and `publish` for it again. IFRA's 52nd
  Amendment forces a round for all of them in mid-January 2027.
- **Publish five pages again after the next seed.** A page now leads with
  the family its data file lists first, not the alphabetically first
  (`material_families.position`, migration 0017, live since 2026-12-18).
  Nothing changes until the next seed; that seed turns Javanol, Ebanol and
  Sandalore to Woody, Sandalwood, Damascenone to Fruity, Floral and Black tea
  extract to Tea, Leather & Tobacco, each on its first family's color, and
  hides all five until you run `show` and `publish` for them.
- **Apply a migration before you merge its pull request.** Back up, run
  `npm run db:migrate`, then mark the pull request ready and merge. Until the
  migration is live, the pull request's Vercel deployment fails
  (`scripts/check-migrations.ts`), and so would the production deploy: the
  site keeps serving the previous one. After the first deploy of that check,
  look for a line starting `migrations:` in the Vercel build log; if it is not
  there, the project's Build Command in Vercel is not `npm run build` and the
  check is not running.
- **Cited glossary: three things before a definition can show.** Write to
  IFRA and ask whether the definitions of descriptor terms in its Fragrance
  Ingredient Glossary (April 2020) may be quoted, with its credit line, on a
  public reference site: nothing of IFRA's is collected until it answers. Back up and apply migration 0018
  (`odor_word_definitions`), then mark its pull request ready. After a seed
  brings definitions: `npm run db:review words`, then `show-word <word>` and
  `publish-word <word> <fingerprint>` for each one you have read against its
  source. Still open from `docs/proposals/cited-glossary.md`: the quote's cap
  (400 characters) and two definitions a word at most.
- **Retire the PROPOSED families.** Fifteen `proposed-*` family rows remain
  in the live database. No live material sits in one (checked 2026-12-14),
  and `publish` refuses any material that does.
- **Write the remaining olfactive descriptions.** Only Iso E Super and
  Javanol have one. A description is optional for publishing.
- **Check the colors.** `lib/odor-colors.ts` gives each of the 15 families
  and each of the 175 words sources use a color. The first pass was picked by
  an agent; change any line you disagree with. Contrast adjusts itself, and a
  word the list does not know shows as grey, so add new ones after a seed.
- **Check which words share a band.** `lib/odor-words.ts` lists the forms of
  one word that are combined, such as musk/musky. Anything not listed stays
  apart; add or split a line as you see fit. The same list decides which
  materials `/materials?word=` shows together.
- **Choose landmark uses.** None is recorded yet. The steps are in
  [data-strategy.md](./data-strategy.md#adding-a-landmark-use). Adding one to a
  public page hides it until you publish it again, so add them in the same
  round as the January IFRA changes.
- **Choose a licence file for the data repository.** The site publishes the
  data under CC BY-SA 4.0 (`LICENSE-DATA` here), but `PerfumersCodexData` has
  no licence file.

### 4. Configure Google as a sign-in provider

The button ships dormant: until this is done it says "Google sign-in isn't
available right now".

1. Google Cloud Console → APIs & Services → Credentials → create an OAuth
   client ID (Web application). Authorized redirect URI, exactly:
   `https://mwqaakwwpbmjejbfzbxj.supabase.co/auth/v1/callback` (Supabase's
   callback, not the app's; a mismatch is the usual `redirect_uri_mismatch`).
2. OAuth consent screen: default `email` and `profile` scopes only. While it
   is in "Testing" only listed accounts can sign in; publishing it needs
   `/privacy` public. Consent-screen values: `docs/legal/account-data.md`.
3. Supabase → Authentication → Providers → Google: enable, paste the client
   ID and secret.
4. Supabase → Authentication → URL Configuration → Redirect URLs: the entry
   must be `https://perfumerscodex.com/auth/callback**`. Without the `**`, a
   reader who came from a material is refused on the way back to it, because
   the page to return to travels in the query string.

Supabase links accounts by verified email, so Google sign-in with an address
that already has a password account joins that account. Test it once.

### 8. Prune the four synthetic fixtures before launch

`Test Material Alpha` to `Delta` are in the live database (hidden by the
review gate). Prune with `npm run db:seed -- <data-repo> --prune`, which
soft-deletes materials absent from the input and refuses if the input is
under half the live corpus without `--force-prune`. **Never seed
`scripts/fixtures` into the live database:** its usage categories share
codes with the real IFRA list and would rename every real category.

## Supabase and Vercel settings

### 6b. Decide the search-log retention

`search_queries` rows are kept indefinitely; no purge job exists, and
`/privacy` says so. Either schedule a daily `pg_cron` delete of rows older
than 90 days and update `/privacy`, `db/schema.ts` and
`docs/database-schema.md` together, or keep the log (it holds no user id, IP
or session).

### 7. Make the apex the primary domain in Vercel

`NEXT_PUBLIC_SITE_URL` and `og:url` advertise `perfumerscodex.com`, but
Vercel serves `www` as primary and redirects the apex to it.

### 10. Supabase minimum password length: 8

The forms require 8 (`lib/validation/auth.ts`); set the dashboard to match so
flows that bypass the forms agree.

### 11. Turn on asymmetric JWT signing keys

Project Settings → JWT Keys → create an ECC P-256 key → Rotate. Until then
`getClaims()` falls back to an auth-server round trip on every signed-in
read. Check: a session token's header reads `"alg":"ES256"` with a `"kid"`.
Revoked sessions then stay verifiable for up to an hour; the sensitive writes
still call `getUser()`.

### 12. Account data before launch

Details and exact values: `docs/legal/account-data.md` section 3.

1. Configure a custom SMTP sender; the built-in one reaches only the project
   team.
2. Point all three email templates at `/auth/confirm`, then turn on Confirm
   email and Secure email change, and limit redirect URLs to the two site
   domains.
3. Accept Supabase's and Vercel's data processing agreements. (`/privacy`
   and `/terms` were read and the draft notice removed on 2026-12-14.)
4. One lawyer review of the items marked ⚖️ there.

## Later

- **IFRA 52nd Amendment** (expected mid-January 2027): re-check every
  limit and every verified absence; add rows stamped "52nd", never overwrite.
  `/ifra` and each safety section then show what changed by themselves. Three
  things they depend on:
  - the 52nd index's source needs `published_at` set to the notification day.
    Until a published material has an absence citing it, `/ifra` has no date
    and lists every older Standard as "not checked yet";
  - a Standard the 52nd leaves alone keeps its old stamp ("49th") and gets a
    new `verified_at`, which is what moves it to "unchanged";
  - only published materials count, so publish the changed pages again.
- **Structure–odor training data:** review the licences before any use.
- **Settle the data-shape backlog** (S1–S5 in the data repo's
  `DATA-DECISIONS.md`) before the corpus grows; each change to what a page
  renders re-fingerprints every material.
