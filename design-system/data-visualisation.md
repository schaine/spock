# Data visualisation

Fixed by the product decisions in `schaine/spock` (ADR 0004, starter-indicators decision 11). Build with TanStack React Charts; read colours from the CSS tokens, never hard-code them.

## Rules

1. **Time series by default.** Every Indicator is a line over time. Bars and other forms come later.
2. **Historical episodes are always shaded** when the series reaches back far enough: Internet wave 1995–2005, Global financial crisis 2008–2010, Covid shock 2020–2021. Fill `--color-episode` (chip grey at 55%), no border, drawn under the lines and gridlines, labelled just above the plot in `label-2`, `muted-foreground`, so a peak never runs into the name.
3. **Watched relationship charts overlay two or more Indicators** on one time axis. A Divergence is drawn as a **Divergence chart** and a Pattern as a **Pattern chart** (both below).
4. **Unusual values, Divergences and Patterns are said in words, never marked on the chart**: an Unusual value in a banner above its Indicator's chart on the Data dashboard; a Divergence or a Pattern in the Status grid and behind its card's "i" (Owner, 2026-12-25). The chart does not change when one opens. One exception: the **Pattern chart** draws a bar in `black` when the Pattern's conditions are met, and in grey otherwise, since that is the question its card asks (Owner, 2026-12-25; the earlier exception of 2026-12-19 let it count its Indicators but not mark the Pattern).
5. **Missing data is left empty, never joined or filled.** A Region with no data says "No data for FR" on the card; one whose last value is older than the period shown keeps it on its tile, with its period, and has no line (see Chart card); why, and any limited coverage, is on the Sources page. Nothing is written under the chart (spec #71).
6. **Label lines directly at their end** in `label-1`, in the line's colour (EU in black), wherever space allows (480 px of chart and wider), pushed apart so two names never touch; the Region chips above the chart are the legend. Where lines look alike (a total and its companies), names are the only key: they stay at every width, in `label-2`, in one column at the right, each led to by a 1 px `heat-3` line from its last point.
7. **Charts stay readable on a 375 px phone screen.** Fewer ticks as the chart narrows (about one x-axis label per 60 px), years shortened ("’08") before labels collide, and end-of-line labels dropped for the Region chips when they no longer fit. Check every chart at 375 px wide.
8. **Motion is feedback, not decoration.** Every chart animation follows **Motion and interaction** below.
9. **SVG by default, Canvas for dense charts.** Draw marks in SVG. Switch a chart's marks to TanStack Charts' Canvas renderer only when it draws thousands of marks (for example a dense heatmap); axes, labels and tooltips stay in SVG or HTML on top.

## Choosing a chart form

**Understand before you draw.** Before drawing any chart, understand the data to display (its shape, units and coverage) and the question the chart must answer. Only then choose the form. If one form clearly fits, use it; if several fit, ask the Owner, with your recommendation. The list of chart types to avoid at the end of this section only helps you decide faster: it never replaces this thinking.

Lines over time and grouped bars are the two forms in use (see Chart card). Use this routine before proposing any other form. It uses two references, filtered through Spock's rules: the *FT Visual Vocabulary* (the Financial Times' chart poster, github.com/Financial-Times/chart-doctor, English edition `visual-vocabulary/Visual-vocabulary-en.pdf`), which sorts forms by the message they carry, and the decision tree of *From Data to Viz* (data-to-viz.com, Yan Holtz and Conor Healy), which sorts them by the shape of the data. Link to the FT poster; do not copy it into the repository, as its content is the FT's copyright.

1. **Start from the message.** Write the one question the chart answers, in plain words ("Are young people hit first?"), and name the kind of message with the FT Visual Vocabulary's word for it: Change over time, Deviation, Correlation, Ranking, Magnitude, Distribution or Part-to-whole. The form serves that question, not the other way round.
2. **Name the data's shape.** How many Indicators (one, two, more)? How many Regions? Over time, or at one date?
3. **Find the branch** in the table below and take its candidate forms.
4. **Filter the candidates** through the rules on this page: monochrome with one highlight, readable at 375 px, Regions never stacked.
5. **Decide, or ask.** If one form clearly fits, take it and say which one or two forms you dropped and why. If several fit, ask the Owner, recommending one. A form not yet in this design system is a product decision: propose it to the Owner before building it, and add it here once approved.

| Data shape | Message (FT) | Candidates | Spock's choice |
| --- | --- | --- | --- |
| One Indicator, one to three Regions, over time | Change over time | Line, area, heatmap | **Line** (rule 1) |
| Two Indicators, one Region, over time (a Divergence) | Deviation | Two lines with the gap shaded, one line for the gap, 12-month changes, connected scatter | **Divergence chart** (below; Owner, 2026-12-12). The other three were dropped in the brainstorm of #156 (`docs/research/divergence-charts.md`). |
| One Indicator, three Regions compared with each other, over time (W8) | Deviation | Three lines with the gaps shaded, three lines alone, one line per pair's gap | **Divergence chart** (below), with a line per Region (#158): the form the Owner approved for two lines in #156, extended to three, so every Divergence card reads the same way. Lines alone would not show how far apart the Regions are; a line per pair hides which Region moved. |
| More than two Indicators, one Region, over time (a Pattern) | Change over time | Bars, lollipop, heatmap, small multiples, overlaid 12-month changes, a line of the Breadth | **Pattern chart** (below): bars that count, and on the Large view a black-or-grey grid under them (Owner, 2026-12-25, grill #182). It replaces the count line over strips of 2026-12-19, which showed too much on one card. Lollipops were dropped because their heads overlap; a numbered, shaded grid because its zeros add clutter and its numbers run together on a phone. Earlier rounds are in `docs/research/pattern-charts.md`. |
| One Indicator, three Regions, compared year by year | Magnitude | Grouped bars, lollipop | **Grouped bars** (Chart card) |
| One Indicator, three Regions, two dates ("2019 against now") | Change over time | Slope chart, grouped bars | Grouped bars until a slope chart is approved |
| Latest values ranked across Regions | Ranking | Bars, lollipop | Bars, when ranking is added |
| Many Indicators or Regions across time, at a glance | Change over time | Heatmap, small multiples | Heatmap with the `--color-heat-1…5` ramp, or small multiples (the same small chart repeated, one per Region) |
| Parts that add up to a whole (for example, employment split by industry) | Part-to-whole | Stacked bars, stacked area | Stacked bars, only for true shares |

**Avoid these chart types.** Each one comes with its reason, so you can rule it out quickly; it is a shortcut for the routine above, not a substitute for it.

- **Stacked area or stream graphs for Regions.** Regions do not add up to a total, and France is inside the European Union, so stacking counts France twice.
- **Maps.** Three Regions are too few to be worth a map.
- **Pie, doughnut, treemap, word cloud, spider, chord, network or Sankey diagrams.** Few Indicators have their shape, and none stays readable on a 375 px screen.
- **Level for Regions not on the Same scale, with All regions** (ADR 0008). Three lines in different units, or of very different sizes, on one axis mislead; the chart is Rebased instead. Exception: a survey balance can be zero or negative, so it is never Rebased; next to a percentage (unemployment expectations), both are shown as they are, the ticks are plain numbers and the top of the y-axis names each unit with its Regions ("US: percent · EU, FR: balance of answers").
- **Dual axes** (a second scale on the right of the chart). Two scales can be stretched to suggest any link between two lines. Put Indicators on one scale instead: index = 100 or 12-month growth rates (rule 3).
- **Fan charts** (a forecast whose band of uncertainty widens with time). Spock shows official figures, never forecasts.
- **The posters' colour coding.** The FT Visual Vocabulary and *From Data to Viz* colour their charts by purpose (distribution, ranking, evolution and so on). Spock's charts stay black, grey and silver.

## Divergence chart

How a Divergence card draws its two Indicators (approved by the Owner on 2026-12-12, after the brainstorm of #156, `docs/research/divergence-charts.md`). It answers "Have these two figures drifted apart, and since when?", a Deviation.

- **Two lines, the gap between them shaded.** The headline Indicator `black` 2 px, the second `grey` 2 px, the area between them `--color-gap-wash`, under the lines and above the Historical episodes. Each line ends on a 4 px dot.
- **One scale, never two.** Two rates are shown as they are ("%" on the ticks). Two counts of people or job openings are shown as they are, in thousands, or in millions once a line reaches a million ("Thousand" or "Million" at the top of the y-axis). Anything else (indexes, money, a mix) is **Rebased to 100 at the first date both lines share in the period**, with "Index, Q1 2017 = 100" at the top of the y-axis and the index-100 line.
- **Different frequencies:** both lines are drawn at the slower one, the faster averaged over each of its periods, as the check compares them (ADR 0007). Only complete periods count: a quarter with one month published is left out.
- **Tags above the chart** are its legend, as Region tags are: a sample of each line, its short name, then its latest value and period ("Under 25 9.3% · Nov 2026"), or, when Rebased, how far it moved ("Productivity +23.0% since Q1 2017"). A long tag breaks between its name and its value on a narrow card. Lines are also named at their end from 480 px of chart (rule 6).
- **The tooltip** lists both lines on the date under the pointer; a Rebased line shows its value on the chart and its real figure ("Productivity 123.0 · 122.3 index (2017 = 100)").
- **Unchanged by the status:** no Measure switch, and the chart is the same whether or not a Divergence is Open (rule 4).
- **Regions compared** (W8): productivity in the three Regions, the same chart whatever the Region chosen. Each Region keeps its own line style (US `black`, FR `grey`, EU `black` dashed), and the wash fills the place between the highest line and the lowest, at the same strength as between two lines. The tags name the Regions ("US +23.0% since Q1 2017"), so the top of the y-axis names what is compared: "Productivity index, Q1 2017 = 100". A Region without data leaves the others drawn, and a line beside the tags says "No data for FR".
- **Worldwide figures** (W9) draw the same chart whatever the Region, and the card carries a "Worldwide" chip. Several companies' figures are added up only on the periods where every one has published, so the line never jumps when a company starts reporting.
- **No data:** when the Region lacks one of the two lines, the chart's place keeps its height and says "No data for FR".

## Pattern chart

How a Pattern is drawn (approved by the Owner on 2026-12-25, in the grill of #182, `docs/research/pattern-charts.md`, section 9). It answers "Are several of these Indicators moving unusually at the same time, and since when?". The card on the Insights dashboard shows the bars only; the Large view shows the same bars with a grid under them that says which Indicators make each bar.

### What counts

- **The checks' own rule** (ADR 0007): an Indicator counts while it has an Unusual value open in the direction the Pattern watches, from the release that opened it to the one that ended it; one no longer met does not count. So the chart never disagrees with the Status grid.
- **One column per month, quarter or year:** a month for 5Y, a quarter for 10Y, a year for 30Y and Max. The bars and the grid share the same columns. The chart starts and ends on whole columns, so the first bar is never cut to part of its quarter or year.

### The bars (card and Large view)

- **Title:** "How many show an unusual rise or fall?", followed by "· of 5", in `label-2` (600 `black`, then `muted-foreground`). Under it, for a quarter or a year, "Each bar: the highest month of the quarter" (or "of the year").
- **Height:** the highest count reached in any single month of the column, never a sum. No bar where the count is zero.
- **Colour:** `black` when the Pattern's conditions are met in at least one month of the column: the count reaches the number needed, with the required Indicator among them (W2's AI-exposed occupations). `heat-3` grey otherwise. A bar exactly on the line is black.
- **The number needed:** a `black` line, 1.5 px, dashed 4/3, named at its left end in `label-2` `muted-foreground`: "Pattern needs 3", and on a chart 480 px wide or more, "Pattern needs 3, AI-exposed occupations among them" for W2.
- The y-axis numbers each whole count, from zero, with `hairline` gridlines dashed 3/4. On the time axis, a year's bar has its year under its middle.
- Words on the chart have a 3 px outline in the card's colour, so the number needed stays readable over a tall black bar.
- **A calm card has no black bar.** That is the accurate picture, not a fault.

### The grid (Large view only)

- One row per Indicator, in the Pattern's order, its required Indicator first. Its name in `label-2` 600 `black`, then the direction watched: "Saving rate · up", "Lending standards · tighter", "Hyperscaler spending (worldwide) · up". The name links to that Indicator's card on the Data dashboard, with the same Region and period. On a computer it sits left of its row; on a phone, above it. Rows are 40 px apart on a computer (32 px cells, 8 px gap) and a name has 40 px above its 28 px cells on a phone, so each name is easy to hit (README, Polish).
- Above the chart, under what each bar is: "Only the direction shown beside each Indicator counts."
- **Two states and two gaps, no shades and no numbers.** `black` if the Indicator counted at any time in the column; `chip` if it was judged and did not; hatched in `heat-3` where there is too little history to judge (under 5 years, or fewer than 20 past values); empty where there is no release, or where a change over a year cannot be worked out (it spans a major Break, or the year before is missing). An Indicator still counting stays `black` until its next release, as in the bars. A row the Region lacks says "No data for FR". A yearly release fills every column of its year.
- A row sits on the card's colour, so a Historical episode's shade shows between the rows only: under an empty place, it would pass for a grey cell.
- The black cells of a column explain the bar above it. Rarely, there are more black cells than the bar is high, when Indicators took turns within one quarter or year (W6, United States, 2009): the tooltip gives the number of months.
- **Legend** under the grid, in `label-2` `muted-foreground`: "Unusual rise or fall", "None in the direction shown", "Too little history to judge".

### Words

- "An unusual rise" or "an unusual fall" for an Indicator judged on its change over a year; "unusually high", or "unusually tight" for lending standards, for one judged on its level (unemployment fears, lending standards, financial stress). Never "the worrying way": it is a judgement, it does not say what is worrying, and it is wrong for W2, where more AI investment is not worrying in itself. Never the term "Unusual value" on the Insights dashboard (ADR 0009).

### Chart tooltips (pointer, tap or arrow keys)

- **A bar:** its period and count, then the Indicators that count in its highest month, each with its value and that value's own period: "Q2 2020 · 3 of 4 show an unusual rise or fall", then "Saving rate +11.2 points over a year · Jun 2020". On a phone, a long value goes under the name.
- **A cell:** the Indicator, the period, what it shows, for how many months, and its value. Black: "Saving rate · Q2 2020: unusual rise, 3 of 3 months. +11.2 points over a year". Grey: "no unusual rise" (or "no unusual fall") and its value. Hatched: "Too little history to judge", with no value.
- **The value** is the latest in that column, as the checks judge it: a level, or a change over a year. In a cell, it says its own period when that is not within the column's: "40.0% · Q3 2026" in Q4 2026, or a yearly figure in one of its quarters.
- **Arrow keys:** left and right follow the bars or a row; up and down go from a bar to the cells under it.
- A screen-reader list gives the count now and each row's latest release in words.

**Also:** Historical episodes shaded behind the bars and the grid, and named above them (a name that would run into the next one ends at its band's end instead); no Measure switch; SVG, like the other charts.

## Motion and interaction

Motion confirms what the user did and helps the eye follow the data. It never performs. Approved by the Owner on 2026-12-04; sources: NN/g (animation duration, animation in UX, microinteractions, tooltips), WCAG 2.2 (2.2.2, 2.3.3), MDN `prefers-reduced-motion`, Bostock "Object Constancy", TanStack Charts motion and tooltip docs.

### Principles

1. **Every motion answers a user action or a real change on screen.** Nothing moves for show.
2. **Motion keeps object constancy.** On a data change, the same line moves to its new place, keyed by a stable id (Region, Indicator), never by array index. Switching to an unrelated Indicator cross-fades instead of morphing.
3. **One movement at a time per card.**
4. **The more frequent, the shorter and subtler.** Hover on a control is near-instant; a period change can take longer. Fading whole lines is the exception: at ~100 ms it reads as a jump, so it is slower (Hover highlight).

### Timing and easing

| Situation | Duration |
| --- | --- |
| Feedback: hover, press, a chip switched on | ~100 ms (the cta's 120 ms is in range) |
| Lines fading on hover (Hover highlight) | after the mouse rests 80 ms; fade out 250 ms ease-out, back in 150 ms ease-in-out |
| Data change: Region, period, Indicator | 200–300 ms |
| Element entering / leaving | 300 ms / 200 ms |
| Absolute maximum | 400 ms |

- Moving and entering elements use ease-out; leaving elements use ease-in. Never linear.
- TanStack Charts' `motion()` defaults to a 1,100 ms tween: always set Spock's durations explicitly.

### Micro-interactions on charts

- **Cursor:** on pointer devices, a thin vertical crosshair follows the pointer and snaps to the nearest date; a shared tooltip lists every Region's value on that date. No show delay.
- **Touch:** tap a point to pin its tooltip; tap elsewhere to close.
- **Keyboard:** the same tooltip by keyboard: arrow keys move date to date, Home and End jump to the ends, Escape closes.
- **The tooltip is extra, never essential.** The latest value stays in the Region tags. On a Rebased chart or a 12-month change, the tooltip shows each Region's value on the chart and its real figure: "US 112.4 · 31.2 million people" (ADR 0008). On the Data dashboard, the real figure uses the words of its Region tile: "62.8% of GDP", "122.3 (22% above 2017)". A Rebased chart's tooltip may take the chart's full width, so a Region's name stays on one line on a phone.
- **Region on or off:** the chip fills in ~100 ms; the line fades in or out while the y-axis rescales in the same movement; the other lines slide, never jump.
- **Period change:** lines and axes move together to the new range (200–300 ms).
- **Hover highlight:** pointing at a line (the mouse within 16 px of it) fades the other lines, their latest points and names to 20%, so the focused one stands out (#109). The fade starts once the mouse has rested 80 ms on a line, so sweeping across the chart does not flicker; it takes 250 ms (ease-out), and the lines come back in 150 ms (Owner, 2026-12-06: ~100 ms felt instant). Pointing at a Region tag, which carries the latest value, does nothing (Owner, 2026-12-06). TanStack Charts has no built-in for this: the chart compares the pointer's height with each Region's point at the date under it.
- **Historical episodes:** hovering a band darkens it slightly and shows its name and dates.
- **Numbers do not roll.** A changed header value cross-fades; no counting animation.
- **Watched relationship panel:** the supporting charts unfold with a height animation (~250 ms).

### What never moves

- **Detection banners never pulse, shake or flash.** A banner that appears after a user action fades in (~200 ms).
- **Nothing loops.** No pulsing latest-value dot, no animation that runs on its own. Only exception: the Loading skeleton's subtle pulse while data loads, which stops under reduced motion.
- **No scroll-triggered animation and no parallax.**
- **First load:** the Loading skeleton fades into the chart (~200 ms). Lines do not draw themselves.

### Reduced motion

- When the device asks for reduced motion (`prefers-reduced-motion: reduce`), nothing moves or scales: changes are instant or, at most, a short fade (≤150 ms). Keep TanStack Charts' `respectReducedMotion` at its default (`true`) and apply the same rule to the rest of the interface.
- Canvas charts (rule 9) do not animate: TanStack Charts' motion renderer is SVG only. They change instantly.

## Series: monochrome, one highlight

Charts are black, grey and silver, like the reference dashboard. Cyan appears once at most per chart, to put one value forward.

| Use | Token | Lines | Bars |
| --- | --- | --- | --- |
| United States | `--color-series-us` (black) | solid 2 px | black |
| France | `--color-series-fr` (grey) | solid 2 px | grey |
| European Union | `--color-series-eu` (silver) | **black, dashed 5/4, 1.5 px** (silver is too faint for a line) | silver |
| A few companies | first `black`, second `grey`, third `black` dashed 5/4 | as the Regions' lines | — |
| A total and its companies | total `black`, every company `grey` | total solid 2 px, companies solid 1.5 px | — |
| Two Indicators, one Region | headline `black`, second `grey` | solid 2 px each | black, silver |
| The value put forward | `--color-series-highlight` (tertiary) | 6 px dot with a 1.5 px black outline | the bar filled cyan |

- The highlight is always labelled in text next to it ("Peak · Apr 2020", "Max · 2024"): cyan alone is 1.5:1 on paper and cannot carry the meaning.
- Choose what to highlight by a stated rule: the maximum, the latest value, or the period of an open Unusual value. One per chart.
- Regions differ by lightness and dash, so they survive greyscale print and colour-blind viewing. Region tags (chips with a sample of their line, or a swatch above bars) double as the legend.
- Heatmaps and ranked fills use the five-step ramp `--color-heat-1` (chip) to `--color-heat-5` (dark-grey); outline the current cell 1.5 px `black`.

## Axes and grid

- Axis text `label-2`, `muted-foreground`, at full strength; years on x, index or % on y. The y-axis ticks are numbers only ("%" included); any other unit is written once, in words, at the top of the y-axis in `label-2`, `muted-foreground` ("thousand people"), so the axis stays labelled without crowding the plot (Owner, 2026-12-06). A chart rebased to 100 (Regions not on the same scale, with All regions; spec #71, stories 27 to 29) writes "Index, Jan 2017 = 100" there instead, with its first common date, and draws the index-100 line; the latest values in the Region tags stay real. The same applies when a Visitor picks Index 100 on the Measure switch (ADR 0008). A 12-month change chart writes "12-month change, %" or "12-month change, points" and draws a solid `hairline` zero line. Set the tick text size and opacity explicitly: TanStack Charts' default is 10–11 px at 76% opacity, too small and too pale (about 2.9:1).
- Gridlines: `hairline`, 1 px, dashed 3/4, horizontal only; baseline `hairline` solid; the index-100 line `grey`, dashed 3/3.
- Bars: 26 px wide in groups, 3 px top radius, 4 px between bars of a group.
- **Bars always start at zero.** A bar's length is its value, so cutting the axis exaggerates differences. Lines may start elsewhere to show movement, as long as the y-axis is labelled.
- **Words on the chart name what to notice, never what it means**: the highlighted value ("Peak · Apr 2020") and the Historical episodes, in `label-2`. Interpretation belongs in a Note.
- **Major Breaks** (a change of method in a Series; spec #71, stories 32 to 35): a 10 px tick rising from the time axis at the Break's date, in its Region's line style (US solid black, FR solid grey, EU black dashed 4/2, since the line's 5/4 dash leaves one dash on so short a tick). It fades with its line under Hover highlight. Pointing at it (computer) or tapping it (phone) opens a small pop-over: "Method change" in `label-1` 600, then "FR · Jan 2021" in `label-2` `muted-foreground`, then the one-line explanation. The heading says "Method change", never "Break", a word Visitors may not know. Minor Breaks never appear on charts, only in the Update log. Each tick is a button with a 40 px target, so it can be tapped and reached by keyboard; two close ticks share the room between them, so their targets never overlap.
- Latest point: a 4 px dot in the line's colour; its real value appears in the Region tag above the chart (ADR 0008), not on the chart.

## Insights dashboard layout

From top to bottom (ADR 0009, grill #60):

1. The "Insights" title.
2. The **Status grid** ("What's open now?"), all three Regions (see Status grid).
3. An **"Over time"** heading with the Region (US · FR · EU, United States by default, no All regions) and period (5Y · 10Y · 30Y · Max, 10Y by default) choices on its line, at the right (under it on a phone). The row stays pinned at the top of the screen while the charts scroll; both choices are kept in the page address.
4. Four sections, following an AI shock from early signs to late consequences. Each opens with a Section header (number, question, one-line summary). The summary says what the section checks and never changes; what is Open shows on the cards and in the Status grid.

Each card shows one chart for the chosen Region, with no Measure switch (see Watched relationship panel).

| Section | Question | Watched relationships | Cards |
| --- | --- | --- | --- |
| 01 · Is AI arriving? | Are firms investing in AI and using it, does it raise productivity, and does it pay for itself? | W8, W9 | 2 × 6 cols |
| 02 · Is AI replacing work? | Are jobs disappearing where AI hits first? | W2, W3, W4, W5 | 4 × 6 cols |
| 03 · Who gets the gains? | Do the gains go to workers or to capital? | W1 | 1 × 12 cols, panel |
| 04 · Are households and firms paying the price? | Is the damage spreading to spending, credit and failures? | W6, W7 | 2 × 6 cols |

Each section's cards sit on the light-grey page, 24 px apart. The FRED attribution closes the page, above the 128 px kept free for the floating dock.
