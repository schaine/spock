# Chart card

Wraps one Indicator's chart with its name, frequency, latest values, Regions and source.

**Base:** shadcn `Card` (`CardHeader`, `CardContent`, `CardFooter`), `rounded-lg bg-card shadow-card` (no border class: the shadow carries a faint outline), `p-7 flex flex-col gap-5`. Spans 4, 6 or 12 columns.

## Anatomy

- Header row: Indicator name `font-display text-heading-3`; frequency right-aligned in `text-label-2 text-muted-foreground`.
- Optional **Flag banner** inside the padding, under the header.
- Latest values: one column per Region shown, label `text-label-2 text-muted-foreground` ("US · latest") above `font-display text-metric-1`.
- Region tags as chips (see Region tag), which also act as the legend.
- Chart: monochrome (see Data visualisation). Dashed `hairline` gridlines, episode bands, lines labelled at their end. At most one value put forward in `series-highlight` (cyan), labelled in text ("Peak · Apr 2020", "Max · 2024").
- Footer: "Source: …" in `text-label-2 text-muted-foreground`; a Data-coverage notice when data is missing or limited. No divider line.

**Two chart forms:** lines over time (default) and grouped bars (yearly comparisons): bars `rounded-t-[3px]`, `silver` for the comparison series, `black` for the main one.

**The consumer provides:** Indicator name, Regions, frequency, series, latest values, source, optional Flag sentence, coverage notice and highlighted value.

**Don't:** put the Flag on the chart, colour Regions with hues, or highlight more than one value.
