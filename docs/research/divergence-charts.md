# How to draw a Divergence: brainstorm for issue #156

The brainstorm asked by issue #156, following "Choosing a chart form" in
`design-system/data-visualisation.md`. It covers the five Divergence cards of
the Signals dashboard: W1, W3, W4, W5 and W9 (W8 is #158). Every screenshot
draws Spock's real figures, read on 2026-12-12, with the design system's
colours; they are a throwaway prototype, not the finished chart.

**Status:** approved by the Owner on 2026-12-12: form A for the five cards,
W5 included. The form is now the "Divergence chart" of
`design-system/data-visualisation.md`.

## 1. The message

The one question every Divergence card answers: **"Have these two figures
drifted apart, and since when?"** In the FT Visual Vocabulary's words, a
**Deviation**. The card's own question names the pair ("Are workers getting
their share of AI's gains?": productivity against real pay per hour).

## 2. The data's shape

Two Indicators, one Region at a time (ADR 0009), over time. W9 is worldwide.

| Card | Headline Indicator | Second Indicator | Units | Frequencies | History (US) |
| --- | --- | --- | --- | --- | --- |
| W1 | Productivity | Real pay per hour | US: two indexes; FR, EU: an index and euros per hour | quarterly, both | 1947 |
| W3 | Output of the information industry | Its employment | money and people | quarterly and monthly (US); quarterly (FR, EU) | 2005 |
| W4 | Youth unemployment | Unemployment rate | %, both | monthly, both | 1948 |
| W5 | Job openings | Unemployed people | US, FR: two counts of people; EU: two rates (vacancy rate, unemployment rate) | US monthly; FR, EU quarterly and monthly | 2000 |
| W9 | Hyperscaler spending | Revenue of AI model companies | million dollars, both, but 10 to 100 times apart | quarterly, both | 2024 and 2025 |

What the check judges (ADR 0007) is the gap between the two: a ratio for W1,
W3 and W9, points for W4, openings per unemployed person for W5.

## 3. The candidates

| | Form | Source |
| --- | --- | --- |
| A | **Two lines, the gap shaded.** Rebased to 100 at the start of the period when the units differ; as they are when they share one. | Grill #60; FT "surplus/deficit filled line" |
| B | **One line for the gap itself**, filled to its reference (100, zero, or one opening per unemployed person). | Grill #60; FT Deviation |
| C | **12-month changes of both, overlaid.** | `data-visualisation.md` rule 3 |
| D | **Connected scatter** (W5's Beveridge curve). | `data-visualisation.md`, table |
| E | Diverging bars of the gap. | FT Deviation |

## 4. Spock's filters

- **Monochrome, one highlight:** A, B and C pass (black and grey lines, the
  `gap-wash` fill). D passes. E passes only with a bar per month: 120 bars in
  10 years, too dense.
- **Readable at 375 px:** A and B pass (screenshot `A-phone.png`). D fails: a
  path that loops on itself has no room on a phone, and its dates must be
  written on the points. E fails.
- **No dual axes:** all pass. A puts both Indicators on one scale by Rebasing.
- **Historical episodes shaded:** A, B and C pass. D cannot: it has no time
  axis. E passes.

## 5. What the screenshots show

- `A-desktop.png` (A, United States, 10Y): W1 shows at once that productivity
  and real pay moved together until 2022 and apart since. W4's two rates need
  no Rebasing. W3 shows output doubling while jobs stay flat. W9's revenue
  grows much faster than spending, but on 7 quarters only.
- `B-desktop.png` (B): one line is clearer still on a phone, but the Visitor no
  longer sees **which** figure moved: is productivity rising, or pay falling?
  The card's question depends on that. W5 is the exception: "job openings per
  unemployed person" (1.1 today) is a figure people know, and its two lines in
  A cross back and forth, so the shading between them is hard to read.
- `CD-desktop.png` (C and D): C draws two noisy lines that keep crossing; the
  drift that builds over years (W1 since 2022) disappears. D is unreadable
  over 10 years and fails the phone.
- `A-30y.png` (A over 30Y, US and France): the episodes and the start-of-period
  Rebasing work over a long period; in France, real pay ran ahead of
  productivity, which A shows plainly.

## 6. Recommendation

**A, two lines with the gap shaded**, for W1, W3, W4, W5 and W9:

- Headline Indicator black 2 px, second Indicator grey 2 px, the area between
  them `gap-wash`, end dots, end labels on a computer.
- **Rebased to 100 at the first date both share in the period** when the units
  differ (W1, W3, W9; W5 in the EU is two rates and stays as it is). The y-axis
  says "Index, Q1 2017 = 100" and draws the index-100 line, as on the Data
  dashboard. When both share a unit (W4; W5 in the US and France, two counts
  of people), they are shown as they are.
- **Indicators of different frequencies** (W3 in the US, W5 in France and the
  EU) are drawn at the slower one, the faster averaged over each period, as
  the check compares them (ADR 0007). Both lines then share dates, so the gap
  can be filled.
- **On a phone**, end labels give way to two tags above the chart, as the
  Region tags do: a sample of each line, its name, and its latest real value
  (or, when Rebased, its change since the start).
- Historical episodes shaded; no Measure switch; the chart is the same whether
  or not a banner shows.
- **W9** is worldwide: the same chart for every Region, with a "Worldwide"
  tag. Revenue of AI model companies is the total of the companies Spock
  follows (Anthropic, CoreWeave), drawn only for quarters where every one of
  them has published (from Q1 2025), so the line never jumps when a company
  starts reporting.

**Dropped:** C, because 12-month changes hide a drift that builds over years;
D, because it fails the phone and has no time axis for the episodes; E,
because it is too dense for monthly figures. B is kept as the option for W5
only (see the question to the Owner).
