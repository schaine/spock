# Status grid

The grid at the top of the Insights dashboard, titled "What's open now?": for each Watched relationship and each Region, whether a Divergence or a Pattern is Open, and if not, why (`GLOSSARY.md`, ADR 0009).

**Base:** custom, in a Card (`rounded-lg bg-card shadow-card p-7`), 12 columns. Under the title (`font-display text-heading-2`), "Checked [date]" in `text-label-2 text-muted-foreground`: the date the checks last ran, not the date of the latest figure.

## Anatomy

- Text: the questions in `text-body font-medium`, the statuses in `text-label-1`, the section titles and the Region names in `text-label-2 text-muted-foreground`.
- Columns: US · FR · EU, always all three, whatever Region the charts below show.
- Rows: the nine Watched relationships by their question, grouped under the four section titles, in the page's order.
- Each cell, exactly one status: "Divergence detected" or "Pattern detected", with a marker in the kind's colour before the words (`size-2.5`, `size-2` on a phone: a square `rounded-[1px]` in `kind-divergence`, a circle in `kind-pattern`), "since [month year]" and, for a Pattern, its Breadth as a visual level; else "Nothing detected", "Too little history to check yet", "Not checked: missing data" or "Not checked yet" in `text-muted-foreground`. An item stays as long as it is Open and leaves the day it ends: no "New" mark, no recently-ended list.
- **Breadth level** (#155), between a Pattern's words and its "since": one part per Indicator the Region has, `h-2 w-4 rounded-full`, 2 px apart. A part is filled in `foreground` for each Indicator that points the same way and outlined in `muted-foreground` for the others, so the level reads without colour. It shows the latest Breadth while the Pattern is Open, and is named "3 of 4 Indicators" for a screen reader; on screen it never becomes a sentence or a score.
- W8 (compares Regions in pairs) and W9 (worldwide figures only): one cell across the three columns, its words on one line (#158). W8 names the pair with an Open Divergence ("Divergence detected · US against FR · since Apr 2026"), several pairs one under the other, or says "Nothing detected"; W9 is labelled "Worldwide" ("Worldwide · Nothing detected").
- Only Divergences and Patterns. Unusual values live on the Data dashboard.
- Tapping a cell chooses that Region for the charts and scrolls to its card. Tapping W8's or W9's wide cell only scrolls: the Region stays as it was.

**Phone:** the three columns stay. Each cell shows its marker and a short word ("Divergence", "Pattern 3/4", "—" for nothing detected, "n/a" for not checked); a tap opens the full words. For a screen reader or voice control, a cell's name is its full words, then the short ones when they differ ("Not checked: missing data, n/a"). The two wide cells have the room for their full words, which wrap between two parts, never inside one; a tap goes straight to the card.

**Rules:** no icon, no pulse, no interpretation. The words always name the kind, so colour is never the only clue.

**Hit area** (README, Polish): each cell answers over at least 40 px in height, 44 px on a phone (`relative hit-area`); the cell itself is at least 36 px high (`min-h-9`), so two rows never overlap. **States:** `hover:bg-background`, `active:bg-muted`. When the grid cannot be read, the page says "Couldn't load the Watched relationships" in its place, with "Reload data". Questions break evenly (`text-balance`).
