# Segmented control

A pill of two to four options, like the inspiration's "Visitors · Purchases · Revenue": switches Region or measure inside a card.

**Base:** shadcn `ToggleGroup` (type="single") for filters, or `Tabs` (`TabsList`, `TabsTrigger`) when it swaps content.

**Style:** track `inline-flex p-[3px] gap-0.5 rounded-full bg-muted`; option `h-[30px] px-3.5 rounded-full text-[15px] font-medium text-foreground`; selected `bg-white shadow-tab`. Focus ring 2 px `ring`, offset 2 px.

**States:** default; hover, on an option not selected, `bg-white/50` (half-way to selected); pressed `bg-white`; focus as above. Options are not disabled: an option with nothing to show stays choosable, and the cards say "No data for FR".

**Hit area:** each option is 30 px high but can be clicked or tapped over 40 px (44 px on a phone), invisibly: `hit-area relative` (README, Polish). It reaches 2 px (4 px) past the track, so keep 12 px between two controls stacked one above the other.

**Uses:** Region (All regions · US · EU · FR) and period (5Y · 10Y · 30Y · MAX), side by side on the line of the "Data" title, at the right (under it on a phone), as `ToggleGroup`s since they filter every card rather than swap content; Region (US · FR · EU) on a Watched relationship panel; measure (Level · 12-month change · Index 100) on a Chart card; the five Core family tabs of the Data dashboard (Jobs · Wages & productivity · Households · Finance & failures · AI investment), the one use with more than four options.

**When the options do not fit** (the Core family tabs on a phone), the track scrolls sideways (`overflow-x-auto`, no scrollbar) and the options keep their width. A box that scrolls clips what sticks out of it, so the pill and the scrolling row are two boxes: the pill (`data-slot="tabs-track"`) draws the track, and the row inside it (`TabsList`) reaches 5 px above and below it (7 px on a phone, `-my-[5px] py-[5px]`) to hold the options' hit areas. The focus ring sits inside the option (`-outline-offset-2`), since the row would clip one drawn outside at its ends.
