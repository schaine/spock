# Watched relationship panel

The card for one Watched relationship on the Insights dashboard: its question and one Divergence or Pattern chart for the Region chosen for the whole page (ADR 0009).

**Base:** shadcn `Card`, `rounded-lg bg-card shadow-card` (no border class: the shadow carries a faint outline), `p-7 flex flex-col gap-5`. 12 columns when featured (W1), 6 otherwise.

## Anatomy

Simplified by the Owner on 2026-12-25 (grill #182); the Expand button (#184), a Pattern's bars (#185), the "i" (#153) and its Past list (#154) are built.

- **Header row**, as on the Chart card: the question in `font-display text-heading-2`; on the right, the "i" button (`Info`) and the Expand button (`ArrowsOutSimple`), Phosphor bold 20 px, `muted-foreground`, 32 px round, each in a 40 px hit area (44 px on a phone; README, Polish), `gap-2` apart (`gap-1` on a phone, each hit area leaning away from the other button).
- **"Linked to [X] Indicators"** with a caret down (`CaretDown`), a tertiary cta under the question. It opens a dropdown (shadcn `DropdownMenu`) listing each Indicator the card compares, by name; each opens the Data dashboard on that Indicator's card with the same Region and period.
- **Nothing else above the chart:** no id or kind chip, no status line and no Detection banner. One exception: W9 keeps its "Worldwide" chip on the card, since it explains why the Region choice does not change its chart; it sits at the right of the "Linked to" line, as on its Large view.
- **"i" panel**, opened by a click, a tap or the keyboard, never by hover (a `Popover` on a computer, a `Sheet` from the bottom on a phone, as on the Chart card). In this order:
  1. the chips: id (`W1`) and kind (Divergence or Pattern);
  2. the status, always exactly one and without its kind's marker, which belongs to the Status grid: "Divergence detected" or "Pattern detected", with its opening date, its full factual sentence (ADR 0007) and, where it applies, "Found on [date], from today's figures"; or "Nothing detected · checked [date]", "Too little history to check yet", "Not checked: missing data" or "Not checked yet". W8 gives one status per pair of Regions with an Open Divergence ("Divergence detected · US against FR · since Apr 2026"), the same whatever the Region, as in the Status grid;
  3. the **Past** list: each ended Divergence or Pattern of this Watched relationship in the chosen Region, newest first, with its opening and end dates and its sentence; one marked "No longer met after the Revision of [date]" is no longer Open (ADR 0007), so its mark shows here, and its dates read "Opened Jul 2026" when it never ended. One found on the checks' first run keeps its "Found on [date], from today's figures" (ADR 0007). W8's, between two Regions, show for both. With none: "Nothing has ended yet." A dashed `hairline` rule separates the list from the status; a panel taller than the room it has scrolls inside.
- **Chart:** one per card. A Divergence is drawn as a **Divergence chart** and a Pattern as the bars of a **Pattern chart** (`data-visualisation.md`).
- No Region switch and no Measure switch: the Region and period are chosen once for the page, under "Over time" (ADR 0009). W8 always shows the productivity of the three Regions, whatever the Region chosen.
- A Region with no data for the Watched relationship: the card keeps its place and height and says "No data for FR".
- No source line, Data-coverage notice or FRED attribution: they sit on the Sources page (spec #71, grill decision).

## Large view

The Expand button opens one Watched relationship on its own page, with its own address (`/insights/w6`), as an Indicator's Large view does (Chart card). Built in #184, with the card's own chart drawn larger, and a Pattern's with its grid (#186); its card is as tall as an Indicator's, and taller where a Pattern has many Indicators. On W8's, as on its card, changing the Region changes neither the chart nor the status (#158).

- It opens with the Region and period of the dashboard. Both can be changed there, for this page only, and are kept in the address.
- The title is a breadcrumb trail, "← Insights / Are households getting worried and cutting back?", back to the dashboard as the Visitor left it.
- **The status in words, with its sentence when something is Open, directly under the title.** The chips and the Past list stay behind the "i", at the right of the card's header (on a computer, a Pattern's sits beside the chart's caption).
- **A Pattern:** the bars, with the grid under them. Each Indicator's name in the grid links to its card on the Data dashboard, so there is no "Linked to" list.
- **A Divergence:** the same chart as on the card, larger, with "Linked to [X] Indicators".

**When it cannot load,** the Large view says "Couldn't load this Watched relationship", with "Reload data".

**Hit areas and states** (README, Polish): "Linked to [X] Indicators" answers over 40 px in height, 44 px on a phone; so does each line of its list, but each name in a Pattern's grid only over its row and the gap beside it, 36 px (32 px on a phone). While pressed, "Linked to" turns `foreground`, a line of the list `bg-chip` and a name in the grid `muted-foreground`.

The preview still shows the earlier version.
