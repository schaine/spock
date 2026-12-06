# Chart card

Wraps one Indicator's chart with its name, frequency, latest values and Regions. No source line: sources live on the Sources page (spec #71, grill decision).

**Base:** shadcn `Card` (`CardHeader`, `CardContent`, `CardFooter`), `rounded-lg bg-card shadow-card` (no border class: the shadow carries a faint outline), `p-7 flex flex-col gap-5`. Spans 4, 6 or 12 columns.

## Anatomy

- Header row: Indicator name `font-display text-heading-3`; on the right, the frequency in `text-label-2 text-muted-foreground`, then the "i" button (`Info`) and the Expand button (`ArrowsOutSimple`), Phosphor bold 20 px, `muted-foreground`, in 32 px round hit areas.
- Optional **detection banner** inside the padding, under the header.
- Latest values: one column per Region shown (US, EU, FR), each headed by its Region tag (see Region tag), which also acts as the legend; then the value in `font-display text-metric-1` (`text-metric-2` on phones) as a number only, "%" included; any other unit on the line below in `text-label-2 text-muted-foreground` ("thousand people", "billion chained 2017 dollars, annual rate"), so a long unit fits its column; a long number wraps only after a thousands comma. Then its period in `text-label-2 text-muted-foreground` ("Oct 2026") and the change over a year in `text-label-2` ("+0.3 pts (1Y)", "−1.2% (1Y)"). The latest values are plain text: pointing at them or tapping them does nothing, and they never take focus (Owner, 2026-12-06; the "Checked on…" pop-over was removed).
- With a single Region chosen (spec #71, story 18): one larger block instead of three columns: its Region tag, then the value in `font-display text-metric-0` (`text-metric-1` on phones) with any unit beside it in `text-label-2 text-muted-foreground`, then its period and change over a year on one line. The chart takes the room left, so the card keeps the same height with All regions and with one Region.
- A single Region with no Series for the Indicator: the card keeps its place and height and says "No data for FR" in `text-label-1 text-muted-foreground` in place of the latest values and the chart.
- Header on phones: the frequency moves under the Indicator name, which keeps the width it needs.
- Chart: fills the height the card leaves it, so the card keeps one height whatever the units above. The y-axis ticks show numbers only ("%" included); any other unit is written once at the top of the y-axis in `text-label-2 text-muted-foreground`. Monochrome (see Data visualisation). Dashed `hairline` gridlines, episode bands, lines labelled at their end. At most one value put forward in `series-highlight` (cyan), labelled in text ("Peak · Apr 2020", "Max · 2024").
- No footer: no "Source", "Computed by Spock" or "Data coverage" line under the chart (spec #71, grill decision). The Sources page carries them.
- One fixed height in every state (loading, failed, loaded), so the grid does not jump. A card that fails says "Couldn't load this chart" in `text-label-1 text-muted-foreground` with a secondary cta "Reload data", which reloads this card only.

**Two chart forms:** lines over time (default) and grouped bars (yearly comparisons): bars `rounded-t-[3px]`, `silver` for the comparison series, `black` for the main one.

**The consumer provides:** Indicator name, Regions, frequency, series, latest values, optional Unusual value sentence and highlighted value.

**Don't:** put an Unusual value on the chart, colour Regions with hues, or highlight more than one value.
