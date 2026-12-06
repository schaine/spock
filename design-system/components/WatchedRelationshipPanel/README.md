# Watched relationship panel

The headline card for one Watched relationship: its question, its Divergence or Pattern chart, and supporting Indicators on demand.

**Base:** shadcn `Card` + `Collapsible`, `rounded-lg bg-card shadow-card` (no border class: the shadow carries a faint outline), `p-7 flex flex-col gap-5`. 12 columns when featured (W1), 6 otherwise.

## Anatomy

- Meta chips: id (`W1`) and kind (Divergence or Pattern) as chips; frequency in `text-label-2 text-muted-foreground`.
- The question `font-display text-heading-2`; the Indicators compared `text-p-xl text-muted-foreground`.
- Region switch top-right: a Segmented control (US · FR · EU).
- Optional detection banner.
- Chart: headline Indicator `black` 2 px, second `grey` 2 px, the gap filled `gap-wash`; end dots and end labels; dashed gridlines; episode bands.
- Footer: `CollapsibleTrigger` as a secondary cta ("Show supporting Indicators" / "Hide supporting Indicators", `showIcon={false}`). `CollapsibleContent` holds supporting Chart cards in a 2-column grid.
- No source line, Data-coverage notice or FRED attribution: they sit on the Sources page (spec #71, grill decision).
