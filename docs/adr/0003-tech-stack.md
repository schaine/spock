# Tech stack

Spock is a web application, so it uses the Owner's SaaS profile (`docs/agents/decisions.md`, section 8), with two adjustments: the daily data collection runs in Supabase rather than Cloudflare, and the Owner's private connector runs on Cloudflare. Monthly cost at launch: €0.

Approved by the Owner, `schaine`, on 2026-11-18, during the first grill (issue #2).

## Stack

Versions are the latest stable releases on npm on 2026-11-18.

| Part | Choice | Version |
| --- | --- | --- |
| Language | TypeScript | 7.0.2 |
| UI | React | 19.3.1 |
| Framework | TanStack Start (with TanStack Router), on Vite | 1.169.5 (Router 1.170.46), Vite 8.3.8 |
| Styling | Tailwind CSS | 4.3.5 |
| Components | shadcn/ui, fully restyled to the Owner's design system | CLI 4.23.0 |
| Data fetching | TanStack Query | 5.108.0 |
| Tables | TanStack Table | 9.3.1 |
| Forms | TanStack Form | 1.33.5 |
| Charts | TanStack Charts (`@tanstack/charts`, `@tanstack/react-charts`) | 1.5.0 |
| Database, Owner login, scheduled jobs | Supabase (Postgres, Auth, Cron, Edge Functions), `supabase-js` | 2.119.1, CLI 3.2.0 |
| Hosting | Cloudflare Workers, deployed with Wrangler | 4.165.0 |
| Owner's private connector | MCP server on Cloudflare Workers, `@modelcontextprotocol/sdk`, `agents`, `@cloudflare/workers-oauth-provider` | 1.32.2, 0.33.0, 1.2.4 |

### Versions added with the first code (2026-11-23, ticket #16)

Latest stable releases on npm and JSR that day. Small choices under
`docs/agents/decisions.md` section 4, listed here so the versions stay in
one place.

| Part | Choice | Version |
| --- | --- | --- |
| Edge Functions runtime and test tool | Deno, with its built-in test runner and `@std/assert` | 2.9.6, `@std/assert` 1.0.19 |
| Supabase client and CLI | `supabase-js`, Supabase CLI (replace 2.119.1 and 3.2.0 above) | 2.119.2, 3.3.0 |
| Edge Function key check | `@supabase/server` | 1.9.2 |
| Test database cleanup | `postgres` (npm) | 4.1.1 |

### Versions added with the web app (2026-12-01, ticket #75)

Latest stable releases on npm that day, pinned in `web/package.json`. Small
choices under `docs/agents/decisions.md` section 4.

| Part | Choice | Version |
| --- | --- | --- |
| Framework (replace the line above) | TanStack Start, TanStack Router, Vite | 1.170.0, 1.170.46, 8.4.0 |
| Vite's React plugin | `@vitejs/plugin-react` | 6.3.0 |
| Tailwind CSS in Vite | `@tailwindcss/vite` | 4.3.5 |
| shadcn/ui parts | `radix-ui`, `clsx`, `tailwind-merge` | 1.8.1, 2.1.1, 3.7.2 |
| Icons (design system) | `@phosphor-icons/react` | 2.1.10 |
| Browser test tool | Playwright (`@playwright/test`), Chromium | 1.65.1 |
| Node.js in CI | Node.js | 22 |

### Versions added to publish Spock (2026-12-02, ticket #76)

Latest stable releases on npm that day, pinned in `web/package.json`. Small
choices under `docs/agents/decisions.md` section 4.

| Part | Choice | Version |
| --- | --- | --- |
| Cloudflare's Vite plugin | `@cloudflare/vite-plugin` | 1.70.2 |
| Hosting (replace 4.165.0 in the Stack table) | Wrangler | 4.170.0 |

### Versions added with the first Indicator card (2026-12-05, ticket #77)

Latest stable releases on npm that day, pinned in `web/package.json`. Small
choices under `docs/agents/decisions.md` section 4.

| Part | Choice | Version |
| --- | --- | --- |
| Charts (replace the line in the Stack table) | `@tanstack/charts`, with its React entry `@tanstack/charts/react`; `@tanstack/react-charts` is only a compatibility package | 1.5.0 |
| Data fetching (replace the line in the Stack table) | TanStack Query | 5.108.5 |
| Reading the database from the browser | `supabase-js` | 2.120.0 |
| The cta's variants (design system) | `class-variance-authority` | 0.7.1 |
| Loading the test database in browser tests | `postgres` (npm) | 4.2.0 |

Cards read the database straight from the Visitor's browser with the
publishable key, so the Worker only sends the page and stays far under
Cloudflare's free CPU limit. The database's address and publishable key are
written in the code (`web/src/lib/supabase.ts`): both are public by design,
and a Cloudflare build variable did not reach preview builds (pull
request #102). Approved by the Owner on 2026-12-06.

## Where data is stored

- Supabase project in the **West EU (Ireland)** region, `eu-west-1`, in the Owner's `sch-design` organization. It holds Indicators, Flags and Insights. The only personal data is the Owner's own login: Visitors have no accounts. Corrected on 2026-11-28: this line first said Paris (`eu-west-3`), but the project's settings show Ireland. Both are in the European Union, so the data-location rule holds.
- Cloudflare serves the pages worldwide. The connector's login tokens, for the Owner only, are stored in Cloudflare Workers KV.

## Choices within the profile

- **Daily data collection** is a Supabase Cron job calling an Edge Function, not a Cloudflare Cron Trigger. Cloudflare's free plan allows 10 ms of CPU time per run; a Supabase Edge Function allows 2 s, which large statistical files need. The checks (ADR 0007) run ten minutes later in an Edge Function call of their own, so that neither uses up the other's 2 s of computing or 150 s in all (free plan limits per run). Approved by the Owner on 2026-12-29, after the evening run of 2026-12-14 stopped before its last Patterns.
- **Cloudflare Workers Free plan at launch.** The free plan allows 10 ms of CPU time per request, and Cloudflare's docs say server-rendered pages often use 10 to 20 ms. Pages therefore send data and let the browser draw charts, keeping server work small. If requests fail on that limit, the Owner moves to Workers Paid ($5 per month), which the Owner accepted in advance.
- **Publishing the web app** goes through Cloudflare's GitHub connection (Workers Builds), not a GitHub job. Cloudflare builds `web/` on each push: `main` is published with `wrangler deploy`, any other branch becomes a Preview with `wrangler preview`, and Cloudflare posts the preview link on the pull request. No Cloudflare key is stored in GitHub. The free plan allows 3,000 build minutes a month, one build at a time, and 100 Previews per Worker (the oldest is deleted first). Preview links are public but not indexed by search engines; Spock holds only public data. Request logs (Workers Logs) are left off, so Cloudflare keeps no log of Visitors' requests. Cloudflare's GitHub connection publishes the web app separately from the GitHub job that publishes the database and Edge Functions, in no fixed order: a change where the web app needs a new migration must work with the old database for a few minutes. Chosen by Claude on 2026-12-02 (section 4: free, and easy to undo by disconnecting the repository in Cloudflare), from Cloudflare's docs read that day: [Builds](https://developers.cloudflare.com/workers/ci-cd/builds/), [Builds limits](https://developers.cloudflare.com/workers/ci-cd/builds/limits-and-pricing/), [Previews](https://developers.cloudflare.com/workers/previews/) and [TanStack Start](https://developers.cloudflare.com/workers/framework-guides/web-apps/tanstack-start/).
- **Supabase Free plan.** A free project is paused after a week of low database activity; the daily data collection is expected to keep it active.
- **Designs**: screens are built directly in code from the spec and the design system in `design-system/` (exported from Claude Design, PR #73), without mockups. Each pull request that changes a screen shows computer and phone screenshots, and a preview link once one exists, so the Owner judges the look before merging. Changed by the Owner on 2026-11-30; this line first said designs came from Claude Design through its handoff bundle to Claude Code.

## Considered options

- Cloudflare Workers Paid from day one ($5 per month): rejected until the free limit proves to be a real problem.
- Pre-building the public pages once a day: rejected as an extra step that can break.

Note of 2026-12-06: a "Flag" is now called an **Unusual value** (`GLOSSARY.md`, ADR 0007). This record keeps the word used at the time.

Note of 2026-12-26: the "Signals dashboard" is now called the **Insights dashboard**, and an "Insight" is now called a **Note** (`GLOSSARY.md`, issue #191). This record keeps the words used at the time.
