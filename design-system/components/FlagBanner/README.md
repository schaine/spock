# Detection banner

A quiet strip on an Indicator's card of the Data dashboard, saying that an Unusual value is open. The Insights dashboard has no banner: a Divergence or a Pattern is said in the Status grid and behind its card's "i" (Owner, 2026-12-25, grill #182). (The folder keeps its earlier name, `FlagBanner`.)

**Base:** custom. `w-full bg-background text-foreground rounded-md px-4 py-3 flex items-baseline gap-3`, placed inside the card's padding, under the Measure switch and above the Region tiles and the chart, on the card and on the Indicator's Large view. "Unusual value detected" in `text-label-2`. A small marker in the kind's colour, `kind-unusual-value` (README, Colour), sits before the words: a diamond, sized as in the Status grid.

**Regions** (Owner, 2026-12-27): with All regions, one banner names the Regions that have one open, in the order US, FR, EU: "Unusual value detected · US, FR, EU". With one Region chosen, the banner is for that Region only and reads "Unusual value detected". A worldwide Indicator's shows whatever the Region and reads "Unusual value detected · Worldwide".

**Opening it:** the banner is a button (`hover:bg-muted`, `active:bg-chip`, the usual focus ring; hit area 41 px high, 44 px on a phone). By tap or by keyboard it opens a box the way the card's "i" panel opens (a `Popover` on a computer, lined up with the banner's start; a `Sheet` from the bottom on a phone), so the card never changes height. Under the title "Unusual value detected", one item per Region, 20 px apart: the Region and its opening date, "US · since Sep 2026" (`text-label-2`, the date in `text-muted-foreground`; "since Q2 2026" or "since 2025" for a quarterly or yearly figure); the full factual sentence (ADR 0007) in `text-label-1 leading-[1.3]`; and, where it applies, "Found on [date], from today's figures" in `text-label-2 text-muted-foreground`.

**Leaving:** the banner leaves the day the Unusual value ends or is marked "No longer met". A card without one has no banner and no empty place for it; the chart takes the room.

**Rules:** one sentence, numbers with units and period, no icon, no interpretation, no exclamation. Never on the chart; the chart does not change when one opens. Fill `background` (the page colour, #F2F7F7), so the banner reads as a recess in the card rather than a highlight; text `foreground` (16.7:1). The words name the kind, so colour is never the only clue.
