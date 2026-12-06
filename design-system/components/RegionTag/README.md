# Region tag

A chip naming a Region, with a small sample of its chart mark, so the tags double as the chart legend.

**Base:** shadcn `Badge` (static) or `Toggle` / `ToggleGroup` item (when it filters a chart).

**Style:** `inline-flex items-center gap-1.5 h-7 px-3 rounded-full bg-chip text-foreground text-[15px] font-medium`.

- Above a line chart, the sample is a 16 × 10 px line drawn like the Region's line: US solid black 2 px, EU **dashed black** 5/4 at 1.5 px, FR solid grey 2 px. EU's line is black and dashed (Data visualisation, Series), so a silver swatch would match nothing on the chart. The sample has an accessible name ("Dashed black line").
- Above a bar chart, the sample is a swatch `size-2.5 rounded-[3px]` in `series-us` (black), `series-fr` (grey) or `series-eu` (silver), the bars' colours.
- Pointing at a Region's tag or column (focusing it, or tapping it on a phone) fades the other Regions' lines (Data visualisation, Hover highlight).

- Off / hidden: `bg-transparent text-muted-foreground shadow-[inset_0_0_0_1px_var(--color-hairline)]`, no swatch.
- With a count, like the inspiration's referrer chips: the count in `text-muted-foreground` in brackets.

As a toggle it needs `aria-pressed` and a 44 px hit area (pad the button, not the chip).
