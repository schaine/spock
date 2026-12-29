# Region tag

A chip naming a Region, with a small sample of its chart mark, so the tags double as the chart legend.

**Base:** shadcn `Badge` (static) or `Toggle` / `ToggleGroup` item (when it filters a chart).

**Style:** `inline-flex items-center gap-1.5 h-7 px-3 rounded-full bg-chip text-foreground text-[15px] font-medium`.

- Above a line chart, the sample is a 16 × 10 px line drawn like the Region's line: US solid black 2 px, EU **dashed black** 5/4 at 1.5 px, FR solid grey 2 px. EU's line is black and dashed (Data visualisation, Series), so a silver swatch would match nothing on the chart. The sample has an accessible name ("Dashed black line").
- Above a bar chart, the sample is a swatch `size-2.5 rounded-[3px]` in `series-us` (black), `series-fr` (grey) or `series-eu` (silver), the bars' colours.

- Off / hidden: `bg-transparent text-muted-foreground shadow-[inset_0_0_0_1px_var(--color-hairline)]`, no swatch.
- No data (Chart card, All regions): the hidden style, reading "No data for FR" (spec #71, story 36).
- With a count, like the inspiration's referrer chips: the count in `text-muted-foreground` in brackets.
- On a Chart card, with the latest value (ADR 0008): after the Region, its latest real figure in `font-medium` and its period in `text-muted-foreground`, separated by a middle dot: "US 4.1% · Oct 2026". The chip grows to fit; on a narrow card the tags wrap to a second line.

As a toggle it needs `aria-pressed` and a 44 px hit area (pad the button, not the chip); 40 px where chips wrap onto several rows (the hyperscalers, see Chart card), so their hit areas do not overlap. Those chips name companies whose lines look alike, so they carry no line sample: the names at the end of the lines are the key.

**States of a toggle:** hover, `bg-hairline` when on and `text-foreground` when off; pressed, 70% opacity; disabled (no line to hide), its words in `text-muted-foreground` and `cursor-not-allowed`.
