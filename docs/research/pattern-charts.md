# How to draw a Pattern: brainstorm for issue #157

The brainstorm asked by issue #157, following "Choosing a chart form" in
`design-system/data-visualisation.md`. It covers the three Pattern cards of
the Signals dashboard: W2, W6 and W7. Every screenshot draws Spock's real
figures, read on 2026-12-15, with the design system's colours. They are a
throwaway prototype, not the finished chart.

**Status:** the current form is the third one, approved by the Owner on
2026-12-25: bars on the card, and a black-or-grey grid under them on the Large
view (section 9). It replaces the count line over strips of 2026-12-19
(section 8), which had replaced the heatmap of 2026-12-15 (sections 1 to 7).
The rules are in "Pattern chart", `design-system/data-visualisation.md`.

The mock-up's card titles were placeholders; the cards keep their own
questions from the Watched relationships.

## 1. The message

The one question every Pattern card answers: **"Are several of these
Indicators pointing the worrying way at the same time, and since when?"** In
the FT Visual Vocabulary's words, a **Change over time** of many Indicators at
a glance. The design system's table calls this shape a "Correlation"; what
the Visitor needs is simpler: which rows are worrying at once.

## 2. The data's shape

Four to six Indicators, one Region at a time (ADR 0009), over time. Their
units have nothing in common (a share of banks tightening, a stress index from
0 to 1, counts of bankruptcies, real income), and three are judged on their
level while the others are judged on their change over a year (ADR 0007).

| Card | Indicators (worrying way) | Frequencies | Notes |
| --- | --- | --- | --- |
| W2 | AI-exposed occupations (down, required); hyperscaler spending, IT investment, firms using AI, data-centre building, AI model revenue (up) | yearly, quarterly, monthly, fortnightly | Hyperscaler spending and AI model revenue are worldwide. FR and EU have no data-centre building and read "Not checked: missing data"; most W2 rows have too little history (less than 5 years) |
| W6 | Unemployment fears (up), saving rate (up), real consumption (down), disposable income (down) | US monthly; FR, EU monthly and quarterly | Fears are judged on their level |
| W7 | Lending standards (tighter), financial stress (up), business failures (up), new businesses (down), household arrears (up) | quarterly, monthly, daily (stress), yearly (FR and EU arrears) | Standards and stress are judged on their level |

What the check counts (ADR 0007) is whether each Indicator has an open
Unusual value in its worrying way: whether its figure sits outside its Usual
range, on the worrying side, for two releases in a row.

## 3. The candidates

| | Form | Source |
| --- | --- | --- |
| A | **Heatmap**: one row per Indicator, each cell darker the further the figure sits on the worrying side of its own history, darkest outside its Usual range | Grill #60; FT "heatmap"; `data-visualisation.md` table |
| B | **Small multiples**: one small line per Indicator, as the check judges it (its level or its change over a year), over its Usual range shaded | Grill #60; FT Change over time |
| C | **Overlaid 12-month changes** of every Indicator on one axis | Grill #60; `data-visualisation.md` rule 3 |
| D | **Breadth over time**: one stepped line, how many Indicators point the worrying way each month, with the number needed | New |
| E | Each Indicator's rank in its own history (0 to 100) as overlaid lines | New |

## 4. Spock's filters

- **Monochrome, one highlight:** A uses the `heat-1…5` ramp, already in the
  design system for heatmaps. B and D are black lines. C and E need 4 to 6
  lines on one chart, more than black, grey and the EU's dashed line can tell
  apart.
- **Readable at 375 px:** A passes: each row's name moves above its strip
  (`A-phone.png`). B passes but is about twice as tall, and its labels are cut
  off. C and E fail: 4 to 6 crossing lines.
- **No dual axes:** all pass, but C does so only by putting a level (fears,
  around 40%) next to changes (around 0) on one scale, which squashes the
  changes. B gives each small chart its own scale, as small multiples do.
- **Historical episodes shaded:** all pass. In A the band shows between the
  rows and is named above them.
- **Unusual values, Divergences and Patterns are a banner, never a mark
  (rule 4):** A and B draw the figures and where they sit in their history,
  not the Pattern. They look the same whether a Pattern is open or not. D
  fails this rule: its line is the Pattern's own count, so it draws the
  Pattern on the chart.

## 5. What the screenshots show

- `A-US.png`, `A-FR.png`, `A-EU.png` (A, 10Y, every card in every Region):
  the rows that are worrying at once stand out as a dark column. In France and
  the EU, the Covid shock shows saving up and consumption down together (W6).
  Since 2022, failures dominate W7 in the EU. W2 is mostly hatched: its AI
  Indicators are too young to judge.
- `A-30y.png` (A over 30Y): the Global financial crisis is a dark column
  across W7 in the United States, the one time that Pattern opened (October
  2008 to August 2009). The Internet wave, the crisis and Covid are shaded
  and named.
- `A-phone.png`: A on a 375 px phone, the names above the strips. B next to
  it: twice the height, labels cut off.
- `B-US.png` (B, United States, 10Y): honest and precise, but the Covid
  spikes flatten every other year, the Visitor has to compare five different
  scales, and "worrying" is up for some rows and down for others.
- `CD-US.png`: C is unreadable (a level and three changes on one axis). D is
  clear, but it shows only the count, not which Indicators, it is flat at 0
  most of the time, and it draws the Pattern itself (rule 4).

## 6. Recommendation

**A, a heatmap**, for W2, W6 and W7:

- One row per Indicator, in the order of its Pattern, with W2's required
  Indicator (AI-exposed occupations) first. Each row is named with its
  worrying way ("Saving rate · up", "Lending standards · tighter"). A
  worldwide row says "worldwide".
- **Each cell is one release**, shaded with the `heat-1…5` ramp by where its
  figure sits in the Indicator's own history up to that date, looked at from
  the worrying side: `heat-1` on the usual side, then the worrying half, the
  worrying quarter, the worrying 10%, and `heat-5` outside the Usual range in
  the worrying way. The figure is the one the check judges: the level for
  fears, lending standards and financial stress, otherwise the change over a
  year (ADR 0007). Each date is judged only against the dates before it, as
  the check does.
- **Different frequencies:** each row keeps its own frequency, so a yearly
  cell spans the whole year, a quarterly cell three months. Daily and
  fortnightly Series are averaged by month, as the check does. Nothing is
  averaged to the slowest row: that would turn W7 in France and the EU into
  one cell a year.
- **Too little history** (under 5 years, or fewer than 20 past values): hatched,
  with "Too little history to judge" in the legend. **Missing data** is left
  empty. A row the Region lacks says "No data for FR".
- A legend under the chart: the five steps from "Usual side" to "Outside its
  Usual range, the worrying way", and the hatching.
- Historical episodes shaded behind the rows and named above them. No Measure
  switch. The chart is the same whether or not a banner shows (rule 4).
- The tooltip (pointer, tap or keyboard) lists each row on that date with its
  real figure ("Saving rate +2.1 points over a year · Oct 2026").
- On a phone, each row's name sits above its strip.

**Dropped:** C and E, because 4 to 6 crossing lines cannot be told apart in
black, grey and silver, nor on a phone. D, because it draws the Pattern's own
count on the chart (rule 4) and hides which Indicators moved. **B** is the
fair alternative: it shows the real figures rather than shades, but it is
twice as tall, its five scales are hard to compare, and the worrying way
flips from row to row.

## 7. Questions for the Owner

1. Approve the heatmap (A) for W2, W6 and W7?
2. Each row at its own frequency (recommended), rather than every row at the
   slowest one?
3. Five shades, which show the build-up before an Indicator leaves its Usual
   range (recommended), or two (inside or outside the Usual range in the
   worrying way), which are calmer and match exactly what the check counts?

## 8. Second round: the heatmap, once built

The Owner's two remarks on 2026-12-19, on the heatmap as built:

1. Five greys are past the limit of the design system's monochrome colours:
   the middle shades are hard to tell apart, and the lightest is close to the
   card.
2. The heatmap does not help find a Pattern. To see "several at once", a
   Visitor has to scan a column and count dark cells across up to six rows.
   Monthly rows read as barcodes. Rows of different frequencies do not line
   up. Nothing counts for the Visitor.

Both remarks hold. Two forms were then mocked up from the same real figures,
side by side:

- **1, count line + strips.** On top, how many Indicators point the worrying
  way, month by month, against the count the Pattern needs. Under it, one
  strip per Indicator with two states: an Unusual value open the worrying way
  (one colour), or not. "Pointing the worrying way" is exactly the rule the
  checks use to open a Pattern (ADR 0007), so the count crosses the line when
  the Pattern opened: W7 United States from October 2008 to mid-2009; W6 in
  every Region around Covid, as recorded in the database.
- **2, simplified heatmap.** Three greys: usual, the worrying 10% of its
  history, outside its Usual range. Clearer, but it still leaves the counting
  to the reader.

![Side by side, 30 years](pattern-charts/R2-30y.png)
![Side by side, United States, 10 years](pattern-charts/R2-US.png)
![Side by side, phone](pattern-charts/R2-phone.png)

**Decision (Owner, 2026-12-19): the count line with strips.** It changes two
design-system rules, recorded in `design-system/data-visualisation.md`:

- the Pattern chart fills with the darker cyan (`tertiary-ink`, through the
  `series-worrying` token) more than once, since bright cyan is too faint for
  a thin strip;
- rule 4 allows it to count its Indicators and mark when each pointed the
  worrying way, since that count is the question its card asks. It still
  never marks the Pattern itself.

Once built, one more constraint showed: the Signals dashboard never names
Unusual values (ADR 0009). The chart counts the same thing, but says it in
the Pattern's own words: "Pointing the worrying way", not "Unusual value
open". The mock-ups above still carry the old legend.

As built, with real figures:

![W7, United States, 30 years](pattern-charts/built2-desktop-us-w7-30y.png)
![W6, EU, 30 years](pattern-charts/built2-desktop-eu-w6-30y.png)
![W2, United States, 10 years](pattern-charts/built2-desktop-us-w2.png)
![W6, France, 30 years, phone](pattern-charts/built2-phone-fr-w6-30y.png)

## 9. Third round: bars and a grid (grill of issue #182)

The Owner's remark on the count line with strips, once built: the card shows
too much and is hard to read. The Owner's ideas: bars or lollipops instead of
the line, grey below the number needed and black from it, only that chart on
the card, and the Indicators on a page of their own, as a grid.

Mocked up from real figures read on 2026-12-25. The mock-ups use stand-in
fonts and leave out the link, the "i" and the Expand button.

- **Bars, not lollipops:** over 10 years there are 120 months in about 590 px
  (about 300 on a phone), so lollipop heads would overlap.
- **Columns that follow the period:** a month for 5Y, a quarter for 10Y, a
  year for 30Y and Max. One bar per month would be about 2.5 px wide on a
  phone over 10 years, and under 1 px over 30.
- **Many cards have no black bar:** W2 has not reached its number in any
  Region in 30 years, nor W7 in the United States in the last 10.

![The simplified card](pattern-charts/R3-card.png)

Two grids were compared:

- **A, black or grey** (chosen): the black cells of a column explain the bar
  above it. It drops how many months each lasted, which the tooltip gives.
- **B, numbered and shaded:** each cell gives the number of months. Its many
  zeros bring the clutter back, and on a phone its numbers run together.

![The two grids](pattern-charts/R3-grids.png)
![The two grids on a phone](pattern-charts/R3-phone.png)

Over 10Y and 30Y, for the three Patterns and three Regions, only one column has
more black cells than its bar is high: W6, United States, 2009, when two
Indicators took turns within the year.

**Wording.** "The worrying way" was replaced by "an unusual rise or fall"
(ADR 0007, amended). "Fits the Pattern" was dropped because a Visitor must
first learn what a Pattern is, and "warning sign" because it is a judgement.

The bars as built (#185), with real figures of 2026-12-25. The strips under them
on the Large view stayed until the grid replaced them (#186):

![W6 on the Large view, United States, 10 years, with a bar's tooltip](pattern-charts/bars-large-w6.png)
![W6 card, France, 10 years, phone, with a bar's tooltip](pattern-charts/bars-phone-fr-w6.png)
![W7 on the Large view, United States, 30 years, phone](pattern-charts/bars-phone-large-w7-30y.png)

The grid as built (#186), with real figures of 2026-12-25. Hatching is darker than
in the mock-ups, and the rows sit on the card's colour, so that an empty place
inside a Historical episode does not pass for a grey cell:

![W6 on the Large view, United States, 10 years, with a cell's tooltip](pattern-charts/grid-large-w6.png)
![W7 on the Large view, United States, 30 years](pattern-charts/grid-large-w7-30y.png)
![W6 on the Large view, United States, 10 years, phone](pattern-charts/grid-phone-w6.png)
