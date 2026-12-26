# Status grid

The grid at the top of the Insights dashboard, titled "What's open now?": for each Watched relationship and each Region, whether a Divergence or a Pattern is Open, and if not, why (`GLOSSARY.md`, ADR 0009).

**Base:** custom, in a Card (`rounded-lg bg-card shadow-card p-7`), 12 columns. Under the title (`font-display text-heading-2`), "Checked [date]" in `text-label-2 text-muted-foreground`: the date the checks last ran, not the date of the latest figure.

## Anatomy

- Columns: US · FR · EU, always all three, whatever Region the charts below show.
- Rows: the nine Watched relationships by their question, grouped under the four section titles, in the page's order.
- Each cell, exactly one status: "Divergence detected" or "Pattern detected", with a marker in the kind's colour before the words (`size-2.5`, `size-2` on a phone: a square `rounded-[1px]` in `kind-divergence`, a circle in `kind-pattern`), "since [month year]" and, for a Pattern, its Breadth as a visual level; else "Nothing detected", "Too little history to check yet", "Not checked: missing data" or "Not checked yet" in `text-muted-foreground`. An item stays as long as it is Open and leaves the day it ends: no "New" mark, no recently-ended list.
- W8 (compares Regions in pairs) and W9 (worldwide figures only): one cell across the three columns, its words on one line (#158). W8 names the pair with an Open Divergence ("Divergence detected · US against FR · since Apr 2026"), several pairs one under the other, or says "Nothing detected"; W9 is labelled "Worldwide" ("Worldwide · Nothing detected").
- Only Divergences and Patterns. Unusual values live on the Data dashboard.
- Tapping a cell chooses that Region for the charts and scrolls to its card. Tapping W8's or W9's wide cell only scrolls: the Region stays as it was.

**Phone:** the three columns stay. Each cell shows its marker and a short word ("Divergence", "Pattern 3/4", "—" for nothing detected, "n/a" for not checked); a tap opens the full words. The two wide cells have the room for their full words, which wrap between two parts, never inside one; a tap goes straight to the card.

**Rules:** no icon, no pulse, no interpretation. The words always name the kind, so colour is never the only clue.
