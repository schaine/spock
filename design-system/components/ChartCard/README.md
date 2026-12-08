# Chart card

Wraps one Indicator's chart with its name, frequency, Measure switch and Region tags, which carry the latest values. No source line: sources live on the Sources page (spec #71, grill decision).

**Base:** shadcn `Card` (`CardHeader`, `CardContent`, `CardFooter`), `rounded-lg bg-card shadow-card` (no border class: the shadow carries a faint outline), `p-7 flex flex-col gap-5`. Spans 4, 6 or 12 columns.

## Anatomy

- Header row: Indicator name `font-display text-heading-3`; on the right, the frequency in `text-label-2 text-muted-foreground`, then the "i" button (`Info`) and the Expand button (`ArrowsOutSimple`), Phosphor bold 20 px, `muted-foreground`, in 32 px round hit areas.
- **"i" panel** (spec #71, stories 40–43): the "i" button opens, on a computer, a shadcn `Popover` aligned to the button's end (`w-88 rounded-md bg-card p-5 shadow-overlay`); on a phone, a shadcn `Sheet` from the bottom (`rounded-t-lg bg-card p-6`, full width, a close button at the top right, the page dimmed behind). Inside, `flex flex-col gap-4`: the Indicator name in `font-display text-heading-3`; then in `text-p-md` what it measures (one line) and why it matters for AI (one line); "Leading." or "Lagging." in `font-medium` followed by what it means in `text-muted-foreground`; when the chart is Rebased only, "Rebased." and what it means, with the date every Region is set to 100; last, the link "Sources for" and the Indicator name in `text-label-2`, to that Indicator's section of the Sources page. Definitions only, never an interpretation (ADR 0001).
- Optional **detection banner** inside the padding, under the header.
- **Measure switch** (ADR 0008), under the header: a Segmented control "Level · 12-month change · Index 100". Defaults: with All regions, Level when the Regions are on the Same scale, Index 100 when they are not; with one Region, Level. With All regions and Regions not on the Same scale, Level is not offered. The choice belongs to this card, goes back to its default when the Region choice changes, and is not kept in the page address. 12-month change is in per cent for counts, money and indexes, in points for rates, percentages and survey balances (spec #71, story 20); on a card whose Regions are not on the Same scale, in per cent for every Region, so one axis serves them all.
- **Region tags with latest values** (ADR 0008), under the Measure switch, one per Region shown, wrapping to a second line when they do not fit: each Region tag (see Region tag) carries the Region's latest real figure, never Rebased, and its period: "US 4.1% · Oct 2026". The figure in `font-medium text-foreground`, its period in `text-muted-foreground`; any unit other than "%" follows the number in words in `text-muted-foreground`. They are the chart's legend. The same with one Region or with All regions. No big metric and no change over a year: the chart shows change. The tags are plain text: pointing at them or tapping them does nothing (Owner, 2026-12-06).
- A single Region with no Series for the Indicator: the card keeps its place and height and says "No data for FR" in `text-label-1 text-muted-foreground` in place of the Region tags and the chart.
- Header on phones: the frequency moves under the Indicator name, which keeps the width it needs.
- Chart: fills the height the card leaves it, so the card keeps one height whatever the Region tags above. The y-axis ticks show numbers only ("%" included); any other unit is written once at the top of the y-axis in `text-label-2 text-muted-foreground`. Monochrome (see Data visualisation). Dashed `hairline` gridlines, episode bands, lines labelled at their end. At most one value put forward in `series-highlight` (cyan), labelled in text ("Peak · Apr 2020", "Max · 2024").
- No footer: no "Source", "Computed by Spock" or "Data coverage" line under the chart (spec #71, grill decision). The Sources page carries them.
- One fixed height in every state (loading, failed, loaded), so the grid does not jump. A card that fails says "Couldn't load this chart" in `text-label-1 text-muted-foreground` with a secondary cta "Reload data", which reloads this card only.

**Two chart forms:** lines over time (default) and grouped bars (yearly comparisons): bars `rounded-t-[3px]`, `silver` for the comparison series, `black` for the main one.

**The consumer provides:** Indicator name, Regions, frequency, series, latest values, the default Measure, optional Unusual value sentence and highlighted value.

**Don't:** put an Unusual value on the chart, colour Regions with hues, or highlight more than one value.
