# Data visualisation

Fixed by the product decisions in `schaine/spock` (ADR 0004, starter-indicators decision 11). Build with TanStack React Charts; read colours from the CSS tokens, never hard-code them.

## Rules

1. **Time series by default.** Every Indicator is a line over time. Bars and other forms come later.
2. **Historical episodes are always shaded** when the series reaches back far enough: Internet wave 1995–2005, Global financial crisis 2008–2010, Covid shock 2020–2021. Fill `--color-episode` (chip grey at 55%), no border, drawn under the lines and gridlines, labelled at the top in `label-2`, `muted-foreground`.
3. **Watched relationship charts overlay two or more Indicators** on one time axis, normalised to a common start (index = 100) or shown as 12-month growth rates. The area between the two headline lines of a Divergence may be filled with `--color-gap-wash` (a light cyan tint).
4. **Flags are a banner above the chart**, never a mark on it. The chart does not change when a Flag fires.
5. **Missing or limited data is labelled** in a Data-coverage notice under the chart.
6. **Label lines directly at their end** in `label-1`, in the line's colour (EU in black), wherever space allows; the Region chips above the chart are the legend.
7. **Charts stay readable on a 375 px phone screen.** Fewer ticks as the chart narrows (about one x-axis label per 60 px), years shortened ("’08") before labels collide, and end-of-line labels dropped for the Region chips when they no longer fit. Check every chart at 375 px wide.
8. **Motion only when something changes.** Animate when the data changes (a new Region, period or Indicator) or in answer to the user (hover, focus), never on first load. Keep it short: 80–150 ms for hover and focus, 200–400 ms for a data change. When the device asks for reduced motion, charts change instantly.
9. **SVG by default, Canvas for dense charts.** Draw marks in SVG. Switch a chart's marks to TanStack Charts' Canvas renderer only when it draws thousands of marks (for example a dense heatmap); axes, labels and tooltips stay in SVG or HTML on top.

## Choosing a chart form

Lines over time and grouped bars are the two forms in use (see Chart card). Use this routine before proposing any other form. It follows the decision tree of *From Data to Viz* (data-to-viz.com, Yan Holtz and Conor Healy), filtered through Spock's rules.

1. **Start from the message.** Write the one question the chart answers, in plain words ("Are young people hit first?"). The form serves that question, not the other way round.
2. **Name the data's shape.** How many Indicators (one, two, more)? How many Regions? Over time, or at one date?
3. **Find the branch** in the table below and take its candidate forms.
4. **Filter the candidates** through the rules on this page: monochrome with one highlight, readable at 375 px, Regions never stacked.
5. **Recommend one form**, with the one or two forms you dropped and why. A form not yet in this design system is a product decision: propose it to the Owner before building it, and add it here once approved.

| Data shape | Candidates | Spock's choice |
| --- | --- | --- |
| One Indicator, one to three Regions, over time | Line, area, heatmap | **Line** (rule 1) |
| Two or more Indicators, one Region, over time (a Watched relationship) | Overlaid lines, connected scatter | **Overlaid lines** (rule 3). Connected scatter is the candidate for a pair whose path tells the story, such as W5's job openings against unemployment (the Beveridge curve). |
| One Indicator, three Regions, compared year by year | Grouped bars, lollipop | **Grouped bars** (Chart card) |
| One Indicator, three Regions, two dates ("2019 against now") | Slope chart, grouped bars | Grouped bars until a slope chart is approved |
| Latest values ranked across Regions | Bars, lollipop | Bars, when ranking is added |
| Many Indicators or Regions across time, at a glance | Heatmap, small multiples | Heatmap with the `--color-heat-1…5` ramp, or small multiples (the same small chart repeated, one per Region) |
| Parts that add up to a whole (for example, employment split by industry) | Stacked bars, stacked area | Stacked bars, only for true shares |

**Don't use:**

- **Stacked area or stream graphs for Regions.** Regions do not add up to a total, and France is inside the European Union, so stacking counts France twice.
- **Maps.** Three Regions are too few to be worth a map.
- **Pie, doughnut, treemap, word cloud, spider, chord, network or Sankey diagrams.** Few Indicators have their shape, and none stays readable on a 375 px screen.
- **The poster's colour coding.** *From Data to Viz* colours its charts by purpose (distribution, ranking, evolution and so on). Spock's charts stay black, grey and silver.

## Series: monochrome, one highlight

Charts are black, grey and silver, like the reference dashboard. Cyan appears once at most per chart, to put one value forward.

| Use | Token | Lines | Bars |
| --- | --- | --- | --- |
| United States | `--color-series-us` (black) | solid 2 px | black |
| France | `--color-series-fr` (grey) | solid 2 px | grey |
| European Union | `--color-series-eu` (silver) | **black, dashed 5/4, 1.5 px** (silver is too faint for a line) | silver |
| Two Indicators, one Region | headline `black`, second `grey` | solid 2 px each | black, silver |
| The value put forward | `--color-series-highlight` (tertiary) | 6 px dot with a 1.5 px black outline | the bar filled cyan |

- The highlight is always labelled in text next to it ("Peak · Apr 2020", "Max · 2024"): cyan alone is 1.5:1 on paper and cannot carry the meaning.
- Choose what to highlight by a stated rule: the maximum, the latest value, or the Flagged period. One per chart.
- Regions differ by lightness and dash, so they survive greyscale print and colour-blind viewing. Region tags (chips with a series swatch) double as the legend.
- Heatmaps and ranked fills use the five-step ramp `--color-heat-1` (chip) to `--color-heat-5` (dark-grey); outline the current cell 1.5 px `black`.

## Axes and grid

- Axis text `label-2`, `muted-foreground`; years on x, index or % on y.
- Gridlines: `hairline`, 1 px, dashed 3/4, horizontal only; baseline `hairline` solid; the index-100 line `grey`, dashed 3/3.
- Bars: 26 px wide in groups, 3 px top radius, 4 px between bars of a group.
- Latest point: a 4 px dot in the line's colour; its value appears as `metric-1` in the card header, not on the chart.

## Signals dashboard layout

Four sections, following an AI shock from early signs to late consequences. Each opens with a Section header (number, question, one-line summary).

| Section | Question | Watched relationships | Cards |
| --- | --- | --- | --- |
| 01 · Is AI arriving? | Are firms investing in AI and using it, does it raise productivity, and does it pay for itself? | W8, W9 | 2 × 6 cols |
| 02 · Is AI replacing work? | Are jobs disappearing where AI hits first? | W2, W3, W4, W5 | 4 × 6 cols |
| 03 · Who gets the gains? | Do the gains go to workers or to capital? | W1 | 1 × 12 cols, panel |
| 04 · Are households and firms paying the price? | Is the damage spreading to spending, credit and failures? | W6, W7 | 2 × 6 cols |

Each section's cards sit on the light-grey page, 24 px apart. The FRED attribution closes the page, above the 128 px kept free for the floating dock.
