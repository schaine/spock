# When the first application code arrives

Instructions for the session that adds the first application code. Do all of
this in the same pull request as that code.

0. If `docs/adr/` has no tech stack ADR, stop. Make the stack decision first
   (`docs/agents/decisions.md`, section 9), and write no application code
   until the owner has merged that ADR.
1. Read the current documentation of each part of the stack you are about to
   use. If you cannot, follow `docs/agents/decisions.md`, section 10.
2. Choose the test tool for the stack (a technical decision: follow
   `docs/agents/decisions.md`) and add at least one test.
3. Add a `test` job to `.github/workflows/checks.yml` that installs
   dependencies and runs the tests on every pull request. If `main` is
   protected, ask the owner to add `test` to the required checks, with the
   exact clicks.
4. Write `docs/agents/coding-standards.md`: the conventions `/code-review`
   enforces. Start short; `/retro` adds rules over time.
5. Add a pointer to it in `CLAUDE.md`: "Before writing or reviewing code, read
   `docs/agents/coding-standards.md`."
6. If the project has web pages, add an automatic accessibility check with
   axe (`@axe-core/playwright`, free, only used by the tests). It needs
   Playwright browser tests: if step 2 chose another tool, add Playwright for
   this.
   - One test per page, on a computer and on a phone, plus one per kind of
     panel, menu or list that opens. Wait until the page has finished
     loading. The test fails on any violation, with no rule turned off. For
     what opens over a page, limit the check to it (`include`).
   - It runs in the `test` job, so a pull request that adds a problem gets a
     red check.
   - Write in `coding-standards.md` that a new page gets its line in this
     test, and that a problem is fixed, never hidden.
   - axe finds only part of the problems: also try each page with the
     keyboard alone.
   - A mobile app (Expo) cannot use axe: look for the current equivalent and
     propose it to the owner.
7. If the project has a visible interface, every PR that changes it shows
   before/after screenshots in its body (the `/pr` skill does this). The
   screenshots show the project's real data, never made-up test figures. If
   you could not open the PR's preview link yourself, say so plainly in the
   PR body and in your message, so the owner opens it before merging.
8. Hosting and releases are technical decisions: follow
   `docs/agents/decisions.md`, and prefer a setup where a merge to `main`
   publishes the new version and every PR gets a preview link the owner can
   open.
9. Tell the owner, in plain English, what changed in their routine (for
   example: "a red cross on a PR now means a test or the accessibility check
   failed; do not merge").
