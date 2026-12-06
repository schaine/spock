# Detection banner

A quiet strip saying that an Unusual value, a Divergence or a Pattern is open. (The folder keeps its earlier name, `FlagBanner`.)

**Base:** custom. `bg-background text-foreground rounded-md px-4 py-3 flex items-baseline gap-3`, placed inside the card's padding, under the card header and above the chart. "Unusual value detected", "Divergence detected" or "Pattern detected" in `text-label-2`; for a Pattern, its Breadth as a visual level. The full factual sentence (ADR 0007), in `text-label-1 leading-[1.3]`, opens on demand. A colour per kind is approved but not yet chosen: see the Signals dashboard grill (#60); the preview still shows the earlier version.

**Rules:** one sentence, numbers with units and period, no icon, no interpretation, no exclamation. Never on the chart; the chart does not change when one opens. Fill `background` (the page colour, #F2F7F7), so the banner reads as a recess in the card rather than a highlight; text `foreground` (16.7:1). The words name the kind, so colour is never the only clue.
