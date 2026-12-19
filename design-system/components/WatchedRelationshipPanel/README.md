# Watched relationship panel

The card for one Watched relationship on the Signals dashboard: its question, its status, and one Divergence or Pattern chart for the Region chosen for the whole page (ADR 0009).

**Base:** shadcn `Card`, `rounded-lg bg-card shadow-card` (no border class: the shadow carries a faint outline), `p-7 flex flex-col gap-5`. 12 columns when featured (W1), 6 otherwise.

## Anatomy

- Meta chips: id (`W1`) and kind (Divergence or Pattern) as chips; frequency in `text-label-2 text-muted-foreground`.
- The question `font-display text-heading-2`.
- **"Linked to [X] Indicators"** with a caret down (`CaretDown`), a tertiary cta under the question. It opens a dropdown (shadcn `DropdownMenu`) listing each Indicator the card compares, by name; each opens the Data dashboard on that Indicator's card with the same Region and period.
- No Region switch and no Measure switch: the Region and period are chosen once for the page, under "Over time" (ADR 0009). W8 always shows the three Regions. W9 carries a "Worldwide" tag.
- **Status slot**, always filled with exactly one of: the Detection banner (Divergence or Pattern only, never an Unusual value); or, in `text-label-2 text-muted-foreground`, "Nothing detected · checked [date]", "Too little history to check yet", "Not checked: missing data" or "Not checked yet". A card without a banner never stays silent.
- Chart: one per card. A Divergence is drawn as a **Divergence chart** (`data-visualisation.md`; Owner, 2026-12-12): two lines, the gap shaded, with their tags above it. A Pattern is drawn as a **Pattern chart** (`data-visualisation.md`; Owner, 2026-12-19): how many of its Indicators point the worrying way against the count it needs, over one strip per Indicator, with its legend under it.
- No "Show supporting Indicators" fold (dropped, ADR 0009): the "Linked to [X] Indicators" list leads to each Indicator's full chart.
- "i" panel, as on the Chart card, ending with a **Past** list: each ended Divergence or Pattern of this Watched relationship in the chosen Region, with its opening and end dates and its sentence.
- A Region with no data for the Watched relationship: the card keeps its place and height and says "No data for FR".
- No source line, Data-coverage notice or FRED attribution: they sit on the Sources page (spec #71, grill decision).
