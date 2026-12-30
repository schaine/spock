# Coding standards

The conventions `/code-review` enforces. Start short; `/retro` adds rules.

## Language and words

- Code, comments, test names and messages are in English.
- Name domain things with the words of `GLOSSARY.md` (Series, Publisher,
  Update log, Visitor...), never the words it lists under "Avoid".
- A comment says why, not what.

## Stack

- The stack and its versions are in `docs/adr/0003-tech-stack.md`. Before
  using a library, read its current docs (`docs/agents/decisions.md`,
  section 10).
- TypeScript everywhere. Edge Functions run on Deno: import packages with a
  pinned version (`npm:@supabase/supabase-js@2.119.2`, `jsr:@std/assert@1.0.19`).
- Database changes are SQL files in `supabase/migrations/`, one per change,
  never edited once merged. Reference rows every environment needs (a
  Region, an Indicator, a Series) go in a migration too; `seed.sql` is for
  local-only data.

## Data collection

- One collector per Publisher, behind the `Collector` interface in
  `supabase/functions/_shared/collectors/collector.ts`. Storing values, the
  Update log and check status are shared code; a collector only fetches and
  reads its Publisher's answer. One exception: when a Publisher's service
  gives only its latest period and its own files give the past (BLS's OEWS
  survey, `bls_oews_history.ts`), the past years are read once from those
  files, kept beside the collector, and given with the service's answer.
- Never invent or fill in a value: a period without a value is left out.
- Keys come from Edge Function secrets (`secret("FRED_API_KEY")`), never from
  the code. An error message must never contain a key or a URL holding one.

## Database access

- Every table has row level security on. Visitors (`anon`) may only read,
  through a select policy; no table has a write policy for `anon` or
  `authenticated`. Only the collection, with the secret key, writes.
- A column with technical detail (error text) is hidden from Visitors with
  column grants.

## Tests

- Tests use the one seam approved by the Owner (spec #15, Testing
  Decisions): a whole nightly run, Publishers replaced by saved answers in
  `supabase/functions/tests/saved_answers/`, a test database, and checks on
  what a Visitor or the Owner can see. No test of inner functions, no mock of
  the database.
- Saved answers are real Publisher answers, trimmed; say how each was made
  in the folder's `README.md`.
- Test names describe behaviour in plain words: "the 05:30 retry does nothing
  after a successful night".
- Run the tests with `scripts/test.sh` after `supabase start`. CI runs them on
  every pull request, shared between machines (`scripts/test-group.sh`); the
  `test` check passes only if every machine did. A test file must therefore
  pass on its own, on a fresh test database.

## Web app

- The web app lives in `web/` (TanStack Start, React, Tailwind CSS,
  shadcn/ui). Node packages are pinned to exact versions in
  `web/package.json`.
- Values the browser needs that are public by design (the database's
  address and publishable key) are written in the code, not in Cloudflare's
  settings, so every build and preview works with no setup. Secret keys never
  are.
- Styles come only from the design system: `web/src/styles/app.css` imports
  `design-system/code/app.css`; never copy tokens or write a hex value in a
  component.
- shadcn/ui components go in `web/src/components/ui/`, copied from shadcn's
  source and restyled; keep shadcn's props and slot names.
- Browser tests use the seam approved by the Owner (spec #71): Spock in a real
  browser (Playwright), checking only what a Visitor sees, on a computer and on
  a phone. Find elements by role and visible text, never by CSS class.
- Every public page, and each kind of panel, menu or list that opens on one,
  has a line in `web/tests/accessibility.spec.ts`, which runs axe
  (`@axe-core/playwright`), an automatic accessibility check. When it fails,
  fix the page; never turn a rule off or leave an element out without the
  Owner's agreement. If the fix changes what a Visitor sees, ask the Owner
  first. axe finds only part of the problems: also use a new control with the
  keyboard alone, and check contrast by hand where text sits over a chart.
- Spock runs on Cloudflare Workers. `web/wrangler.jsonc` holds its Worker
  settings; Cloudflare's GitHub connection builds and publishes it (ADR 0003).
  `vite dev` and `vite preview` run in Cloudflare's own runtime, so the
  browser tests check what Visitors get. Keep `compatibility_date` no newer
  than the pinned Wrangler supports, or the tests cannot start.
- In `web/`: `npm run check` checks types, `npm test` builds Spock and runs the
  browser tests. In a cloud session, set `PLAYWRIGHT_CHROMIUM_PATH` to the
  pre-installed Chromium instead of downloading one.
