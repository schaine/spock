# Segmented control

A pill of two to four options, like the inspiration's "Visitors · Purchases · Revenue": switches Region or measure inside a card.

**Base:** shadcn `ToggleGroup` (type="single") for filters, or `Tabs` (`TabsList`, `TabsTrigger`) when it swaps content.

**Style:** track `inline-flex p-[3px] gap-0.5 rounded-full bg-muted`; option `h-[30px] px-3.5 rounded-full text-[15px] font-medium text-foreground`; selected `bg-white shadow-tab`. Focus ring 2 px `ring`, offset 2 px.

**Uses:** Region (All regions · US · EU · FR) and period (5Y · 10Y · 30Y · MAX), side by side on the line of the "Data" title, at the right (under it on a phone), as `ToggleGroup`s since they filter every card rather than swap content; Region (US · FR · EU) on a Watched relationship panel; measure (Level · 12-month change · Index 100) on a Chart card, its options `px-2.5` on a phone so all three fit; the five Core family tabs of the Data dashboard (Jobs · Wages & productivity · Households · Finance & failures · AI investment), the one use with more than four options.

**When the options do not fit** (the Core family tabs on a phone), the track scrolls sideways (`overflow-x-auto`, no scrollbar) and the options keep their width. The focus ring then sits inside the option (`-outline-offset-2`), since a scrolling track would clip one drawn outside.

**Hit area** (README, Polish): each 30 px option answers over 40 px in height, 44 px on a phone (`relative hit-area`). A track that scrolls is drawn behind a taller list, which would otherwise cut the hit areas.

**States:** an option not selected is `hover:bg-chip` and `active:bg-hairline`; the selected one stays white.
