# The Signals dashboard draws one Region at a time; all three Regions meet only in the Status grid

The Signals dashboard's charts show one Region at a time, chosen once for the whole page, United States by default. They offer no All regions and no Measure switch. All three Regions appear side by side only in the Status grid at the top of the page ("What's open now?"), which shows, for each Watched relationship and Region, whether a Divergence or a Pattern is Open, and if not, why. We chose this because each Region is checked on its own: with All regions, a Divergence card would carry six lines (two Indicators times three Regions), a Pattern 15 to 18 rows, and a card up to three banners at once. The Status grid answers "where is something open?" across Regions in a few seconds, and the charts below answer "how did we get here?" for one Region.

Approved by the Owner, `schaine`, on 2026-12-10, during the grill of the Signals dashboard (issue #60).

## Considered options

- **All regions on the charts, as on the Data dashboard (ADR 0008).** Rejected: too many lines and banners on one card.
- **A Region switch on each card** (the earlier Watched relationship panel design). Rejected: a Visitor could read the United States on one card and France on the next without noticing, which breaks reading the Watched relationships together (ADR 0004).
- **Two separate views or pages, "Now" and "Over time".** Rejected: the second view would hide the first. One page holds both: the Status grid on top, the charts below.

## Consequences

- W8 is the exception: it compares the three Regions by design, so its chart always shows all three, and its Status grid row is one cell across the three columns, naming the pair of Regions with an Open Divergence. W9 uses only worldwide figures: its row is one cell labelled "Worldwide", and its chart is the same whatever the Region.
- The Region and period choices sit under an "Over time" heading at the start of the charts, not at the top of the page, so they do not seem to filter the Status grid. They stay pinned at the top of the screen while the charts scroll and are kept in the page address.
- Each card is one chart. The panel's "Show supporting Indicators" fold is dropped; a single "Linked to [X] Indicators" link opens a list that leads to each Indicator's card on the Data dashboard, with the same Region and period.
- The Signals dashboard shows only Divergences and Patterns. Unusual values show on their Indicator's card on the Data dashboard.

## Amended on 2026-12-25

The Owner found the Pattern cards too full to read (issue #182). One Region at a time, and the Status grid as the only place where Regions meet, both stand. What changes:

- **Every Watched relationship card gets a Large view**, its own page opened by an Expand button, as on the Data dashboard. The card keeps its question, the "Linked to [X] Indicators" link, the "i" and one chart; the chips and the status move behind the "i".
- **A Pattern's card shows only how many of its Indicators count, as bars.** Which Indicators they are moves to the Large view, in a grid under the same bars. This does not bring back the "Now" and "Over time" split rejected above: both stay on the dashboard, and only the detail behind a chart moves.
- **The Region and period can be changed on a Large view**, for that page only. The dashboard still has one choice for all its cards.
- **The words "unusual rise" and "unusual fall" are allowed on the Signals dashboard**, since they say what a Pattern counts. Unusual values themselves, with their banner and sentence, still show only on the Data dashboard.

Approved by the Owner, `schaine`, on 2026-12-25.

Note of 2026-12-26: the "Signals dashboard" is now called the **Insights dashboard**, and an "Insight" is now called a **Note** (`GLOSSARY.md`, issue #191). This record keeps the words used at the time.
