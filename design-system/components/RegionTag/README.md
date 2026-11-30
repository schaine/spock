# Region tag

A chip naming a Region, with a small swatch in its chart series colour, so the tags double as the chart legend.

**Base:** shadcn `Badge` (static) or `Toggle` / `ToggleGroup` item (when it filters a chart).

**Style:** `inline-flex items-center gap-1.5 h-7 px-3 rounded-full bg-chip text-foreground text-[15px] font-medium`; swatch `size-2.5 rounded-[3px]` in `series-us` (black), `series-fr` (grey) or `series-eu` (silver).

- Off / hidden: `bg-transparent text-muted-foreground shadow-[inset_0_0_0_1px_var(--color-hairline)]`, no swatch.
- With a count, like the inspiration's referrer chips: the count in `text-muted-foreground` in brackets.

As a toggle it needs `aria-pressed` and a 44 px hit area (pad the button, not the chip).
