# How Unusual values, Divergences and Patterns open and end

Spock judges each Indicator against its own history. An Unusual value opens when an Indicator leaves its Usual range (its top or bottom 5%) for two releases in a row. For most Indicators, what is judged is the **change over the past year**, not the level. Only four "temperature readings" are judged on their level: unemployment fears (14), bank lending standards (17), the financial stress index (18) and the profit margin of AI model companies (26). A Divergence judges how fast the gap between two Indicators changed over a year. A Pattern opens when enough of its Indicators have an open Unusual value in the worrying direction at the same time, and records its Breadth. We chose change over a year because a level judged against its own history stays "unusual" for years when it drifts steadily: US productivity has outpaced pay almost every decade, which would have made W1 one Divergence that never ends.

This ADR completes decision 9 of `docs/research/starter-indicators.md` ("wider than in 95% of its own history, for two releases in a row").

Approved by the Owner, `schaine`, on 2026-12-06, during the grill of issue #13.

## The rules

### Unusual value (one Indicator)

- Opens when the Indicator is outside its Usual range, in either direction, for two releases in a row. It ends after two releases in a row back inside. It stays on record, with both dates.
- Daily and weekly Series are first averaged by month. Yearly Series need one release, not two, and the sentence says "Based on a single yearly figure."
- "Its own history" means every value before the date judged, Historical episodes included. A change over a year that spans a **major** Break is never judged, nor counted in the history: it does not count towards the 20 past values below (Owner, 2026-12-13, ticket #119). Minor Breaks are ignored.
- At least 5 years **and** 20 past values are needed. Below that, the Indicator shows "Too little history to check yet".
- Until then, three young Indicators follow rules set by the Owner, and their sentence says "rule set by the Owner":
  - 22 Firms using AI: the share rises or falls by more than 5 points over a year;
  - 25 Revenue of AI model companies: revenue lower than the quarter before;
  - 26 Profitability of AI model companies: the margin crosses zero, either way.
  Each ends when its rule is no longer met for two releases in a row. Once the Indicator has the minimum history, the usual rule replaces the Owner's rule.
- An Indicator collected at two frequencies (12, 15, 16, 21; decision 21) is judged on the faster Series only. Industry breakdowns are not judged: totals only.

### Divergence (two Indicators)

- Opens when the change over a year of the gap is outside its Usual range, in either direction, for two releases in a row; ends like an Unusual value.
- Indicators of different frequencies are compared at the slower one; the faster one is averaged over each period.
- The gap, per Watched relationship:
  - W1: productivity (7) against real pay per hour (8), as a ratio of indexes. Labour share (9) and inequality (10) are named in the sentence when they have an open Unusual value; they do not open the Divergence.
  - W3: output of the information industry (24) against its employment (6), as a ratio. Its share of total employment (6 against 2) is shown, not judged.
  - W4: youth unemployment minus the overall rate, in points.
  - W5: job openings per unemployed person; for the EU total, the vacancy rate against the unemployment rate.
  - W8: productivity (7) of one Region against another, for each pair of Regions. Firms using AI (22) and IT investment (21) are named when they have an open Unusual value.
  - W9: revenue of AI model companies (25) against hyperscaler spending (20). The margin (26) is named when it has an open Unusual value.

### Pattern (several Indicators)

- An Indicator points the worrying way when it has an open Unusual value in the direction below.
  - W2: employment in AI-exposed occupations (5) down, **and** at least 2 of these up: hyperscaler spending (20), IT investment (21), firms using AI (22), data-centre construction (23), revenue of AI model companies (25).
  - W6: at least 2 of 4: unemployment fears (14) up, saving rate (13) up, real consumption (12) down, real disposable income (11) down.
  - W7: at least 3 of 5: lending standards (17) tighter, financial stress (18) up, business failures (15) up, new business creations (16) down, household arrears (19) up.
- A Pattern opens and ends like an Unusual value. Its Breadth (such as 3 of 4) is recorded, dated, each time it changes while open.
- Worldwide Series (20, 25, 26) count for all three Regions, and the sentence says "worldwide". The counts stay the same; an Indicator a Region lacks, or that has too little history, counts as missing. A Region that can never reach the count shows "Not checked: missing data".

### Revisions and the past

- Nothing is ever deleted (ADR 0005). One that a later Revision would no longer open gets a dated mark: "No longer met after the Revision of [date]". A Revision that now meets a rule for a past date opens one, dated the day Spock found it.
- One that a change to Spock's own checks (a rule, or a Break of its Series) would no longer open gets "No longer met after a change to the checks of [date]", dated the night the new checks first ran; it names no Revision, since there was none (Owner, 2026-12-13, ticket #120). Either mark keeps its row, values and sentence, and it is no longer open.
- The first run covers the whole history, each date judged only against the values before it. Those found then are public and labelled "Found on [date], from today's figures".

### What Visitors and the Owner see

- Every one has a fixed factual sentence (ADR 0001), such as: "Unemployment rate, United States: up 1.6 points over the year to March 2027, for the second month in a row. A bigger rise than in 95% of the past since 1948. The largest since April 2020." Level-based ones say "Higher than in 95% of the past since…"; Patterns list the Indicators pointing the same way and those not; an ended one adds "Ended in [period], after two releases back in its Usual range."
- On a card, the banner shows only "Unusual value detected", "Divergence detected" or "Pattern detected", in a colour per kind and without arrows, with a Pattern's Breadth as a visual level. The full sentence opens on demand. Colours and layout are left to the Signals dashboard grill (#60).
- The Owner gets a GitHub issue for each opening (none for those found on the first run) and a weekly summary issue of what opened and ended, sent every week, even when nothing did, so the Owner can see the checks run.

## Considered options

- **Judge every Indicator on its level.** Rejected: drifting Indicators would stay "unusual" for years.
- **No minimum history, with a label.** Rejected: a young, fast-growing figure breaks its own short record almost every quarter.
- **Named strength levels or a score for Patterns** ("weak", "strong", 0 to 100). Rejected: they are judgements, not facts (ADR 0001). Breadth states the count.
- **Notify the Owner only through Claude Desktop.** Kept as a complement, not as the only way.

## Consequences

- W9 cannot open a Divergence until revenue of AI model companies (25) has 5 years of history, about 2028; until then the Owner's rules on 25 and 26 cover it.
- The "Flag" of earlier documents is now called "Unusual value" (`GLOSSARY.md`).
- The Owner-set thresholds of "later option C" (decision 9) now exist for three Indicators; for the others they remain a later option.

## Amended on 2026-12-25

The rules for opening and ending do not change. What Visitors see does, on the Signals dashboard (grill of issue #182):

- **No banner for a Divergence or a Pattern.** Its status, opening date and full sentence sit behind the card's "i", and on its Large view directly under the title. The Status grid stays the place that says what is Open, and the only one that shows a Pattern's Breadth as a visual level. The banner of an Unusual value, on the Data dashboard, stays.
- **"The worrying way" is no longer shown to Visitors.** They read "an unusual rise" or "an unusual fall", or "unusually high" and "unusually tight" for an Indicator judged on its level. "Worrying" is a judgement (ADR 0001), it does not say what is worrying, and it is wrong for W2, where more AI investment is not worrying in itself. In this record, "the worrying direction" still names the direction a Pattern watches.

Accepted trade-off: with no banner, an Open Divergence is not visible on its card until the "i" is opened. The Owner preferred calm cards.

Approved by the Owner, `schaine`, on 2026-12-25.

Note of 2026-12-26: the "Signals dashboard" is now called the **Insights dashboard**, and an "Insight" is now called a **Note** (`GLOSSARY.md`, issue #191). This record keeps the words used at the time.

## Amended on 2026-12-27

With All regions chosen, the banner of an Unusual value names the Regions that have one open, such as "Unusual value detected · US, FR, EU", and opens one sentence per Region, each with its own dates. With one Region chosen, it is for that Region only. Decided by the Owner, `schaine`, on 2026-12-27 (issue #199).
