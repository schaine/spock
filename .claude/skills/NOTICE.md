# Copied skills

The skills in `.claude/skills/` are copied unchanged from two source repos.
They are copied instead of installed as a plugin because Claude Code cloud
sessions load only the skills that are in the repository.

After any update, run `scripts/skills-checksums.sh`.

## Matt Pocock's skills

Every folder except `roast-my-chart` is copied unchanged from
[mattpocock/skills](https://github.com/mattpocock/skills), version 1.3.2
(commit `5863806dd4e15c63174bee4e7515a4256792ecfa`), under the MIT licence
(full text in `LICENSE-mattpocock-skills`).

Left out on purpose: `triage`, `grill-me`, `improve-codebase-architecture`,
`teach`, `handoff`, `wizard`. See `docs/setup-guide.md` for why.

To update: copy again the folders listed in `.claude-plugin/plugin.json` of
the source repo, except the ones left out above; update the version above.

## Yan Holtz's `roast-my-chart`

`roast-my-chart/` is copied unchanged from
[holtzy/dataviz-skills](https://github.com/holtzy/dataviz-skills)
(commit `22daf3642e9301f3a1af982101767ed879b3d33f`, 2026-11-10). It reviews a
finished chart against 61 common chart mistakes and reports what to fix.

Two licences, as `roast-my-chart/LICENSE.txt` says:

- `SKILL.md` and `README.md`: MIT (full text in
  `LICENSE-holtzy-dataviz-skills`).
- `references/caveats.md`, the checklist the skill reads: the Data to Viz
  caveat flashcards, under CC BY-NC 4.0. Free for non-commercial use, with
  credit to [Data to Viz](https://www.data-to-viz.com); the author asks to be
  contacted for commercial use. The Owner was told and chose on 2026-12-06 to
  install it in every project.

Only this skill is taken. Left out on purpose:

- `new-dataviz-project` and `d3`: they impose D3, GitHub Pages and their own
  look; Spock draws charts with TanStack Charts and follows `design-system/`.
- `ggplot2` and `matplotlib`: R and Python charting, not used here.
- `inspiration`: not used by the Owner's stacks.

When it disagrees with `design-system/`, the design system wins (`CLAUDE.md`).

To update: copy again `roast-my-chart/` of the source repo, unchanged, and
update the commit above.
