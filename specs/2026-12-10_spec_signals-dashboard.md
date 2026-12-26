# Spec: the Signals dashboard

From the grill of issue #60, held on 2026-12-10 with the Owner. Decisions recorded in ADR 0009, `GLOSSARY.md` (Open, Status grid) and the design system (`design-system/README.md`, `data-visualisation.md`, components `StatusGrid`, `WatchedRelationshipPanel`, `FlagBanner`).

## Problem Statement

Spock's main promise is to arrange the figures so that early signs of AI-driven disruption can be read together (ADR 0004). Today the home page sends Visitors to the Data dashboard, which shows Indicators one by one. A Visitor cannot see, at a glance, whether any Watched relationship has an Open Divergence or Pattern, in which Region, or how the figures got there. The checks that find them (spec #115) write their findings to the database, but nothing shows them.

## Solution

The Signals dashboard becomes Spock's home page, labelled "Signals" in the navigation dock. From top to bottom:

1. The "Signals" title.
2. The **Status grid**, titled "What's open now?", with "Checked [date]" under it: the nine Watched relationships as rows, grouped under the four section titles, and the three Regions as columns. Each cell says whether a Divergence or a Pattern is Open and since when, and if not, why.
3. An **"Over time"** heading carrying the Region choice (US · FR · EU, United States by default) and the period choice (5Y · 10Y · 30Y · Max, 10Y by default). The row stays pinned at the top of the screen while the charts scroll, and both choices are kept in the page address.
4. **Four sections**, each opening with a Section header (number, question, fixed one-line summary): 01 Is AI arriving? (W8, W9) · 02 Is AI replacing work? (W2, W3, W4, W5) · 03 Who gets the gains? (W1, full width) · 04 Are households and firms paying the price? (W6, W7).

Each Watched relationship card shows its question, a "Linked to [X] Indicators" list leading to the Data dashboard, one status (a Detection banner, or a quiet line saying why there is none) and one chart for the chosen Region. Tapping a banner opens its factual sentence. The card's "i" panel lists the Past Divergences or Patterns of that Watched relationship.

## User Stories

### Arriving

1. As a Visitor, I want Spock's home page to be the Signals dashboard, so that I see the arranged view first.
2. As a Visitor, I want the navigation dock's "Signals" entry to bring me back to this page, so that I can return from the Data dashboard or the Sources page.
3. As a Visitor, I want the page to open on the United States and 10 years, so that I start from the most complete figures.
4. As a Visitor, I want the Status grid at the top of the page, so that I learn in a few seconds what is Open and where.

### The Status grid

1. As a Visitor, I want the grid titled "What's open now?", so that I know what it answers.
2. As a Visitor, I want "Checked [date]" under the title, giving the day the checks last ran, so that I know how fresh the statuses are.
3. As a Visitor, I want one row per Watched relationship, named by its question and grouped under its section's title in the page's order, so that the grid reads like the page below it.
4. As a Visitor, I want one column per Region (US · FR · EU), always all three, so that I compare Regions at a glance whatever Region the charts show.
5. As a Visitor, I want a cell with an Open Divergence to say "Divergence detected" and "since [month year]", so that I know what is Open and how long it has been.
6. As a Visitor, I want a cell with an Open Pattern to say "Pattern detected", "since [month year]" and its Breadth as a visual level, so that I see how many of its Indicators point the same way.
7. As a Visitor, I want each Open item marked with its kind's colour as well as its words, so that kinds stand apart without colour being the only clue.
8. As a Visitor, I want a cell with nothing Open to say "Nothing detected", so that I can tell a calm result from a missing check.
9. As a Visitor, I want a cell that cannot be checked to say "Too little history to check yet", "Not checked: missing data" or "Not checked yet", so that I never read a missing check as calm.
10. As a Visitor, I want an item to stay in the grid exactly as long as it is Open, and leave the day it ends, so that "now" means "Open today".
11. As a Visitor, I want W8's row to be one cell across the three columns, naming the pair of Regions with an Open Divergence ("US against FR"), so that a comparison between Regions is shown as one.
12. As a Visitor, I want W9's row to be one cell across the three columns, labelled "Worldwide", so that I understand its figures are not split by Region.
13. As a Visitor, I want to tap a cell to choose that Region for the charts and scroll to that Watched relationship's card, so that I go from the summary to the chart in one move.
14. As a Visitor on a phone, I want the three Region columns to stay, each cell showing its marker and a short word ("Divergence", "Pattern 3/4", "—", "n/a"), so that the grid fits a 375 px screen.
15. As a Visitor on a phone, I want to tap a cell to see its full words, so that the short words never hide anything.
16. As a Visitor, I want the grid to show no Unusual values, so that it stays about Watched relationships; Unusual values are on the Data dashboard.

### Over time: Region and period

1. As a Visitor, I want the Region and period choices on the line of the "Over time" heading, under the Status grid, so that they clearly change the charts and not the grid.
2. As a Visitor, I want to choose US, FR or EU for every chart on the page at once, so that all cards always show the same Region.
3. As a Visitor, I want no "All regions" choice on this page, so that each card stays readable; the grid already compares Regions.
4. As a Visitor, I want to choose 5Y, 10Y, 30Y or Max for every chart at once, so that I can look back to the Internet wave.
5. As a Visitor, I want the "Over time" row to stay at the top of the screen while I scroll the charts, so that I always know which Region and period I am reading.
6. As a Visitor, I want my Region and period kept in the page address, so that a link I share opens what I saw.
7. As a Visitor on a phone, I want the choices under the "Over time" heading, so that they fit.

### Sections

1. As a Visitor, I want the four sections in the order of an AI shock, from early signs to late consequences, so that the page tells the story in order.
2. As a Visitor, I want each section to open with its number, its question and a one-line summary of what it checks, so that I know what the cards below answer.
3. As a Visitor, I want the summaries to stay the same whatever is Open, so that live status lives only on the cards and in the grid.

### A Watched relationship card

1. As a Visitor, I want each card titled by its Watched relationship's question, so that I read a plain-language question, not a code.
2. As a Visitor, I want a "Linked to [X] Indicators" link with a caret under the question, so that I see how many Indicators the card compares.
3. As a Visitor, I want that link to open a list of the Indicators by name, each opening the Data dashboard on that Indicator's card with the same Region and period, so that I can explore any one of them.
4. As a Visitor, I want exactly one status on every card: a Detection banner, or "Nothing detected · checked [date]", "Too little history to check yet", "Not checked: missing data" or "Not checked yet", so that a card is never silent.
5. As a Visitor, I want a card to show only its own Divergence or Pattern, never the Unusual values of its Indicators, so that each card has one finding.
6. As a Visitor, I want one chart per card for the chosen Region, with no Measure switch, so that each Watched relationship is drawn the one way that shows its question.
7. As a Visitor, I want W8's chart to always compare the three Regions, so that its question ("where first?") can be read.
8. As a Visitor, I want W9's card to carry a "Worldwide" tag and the same chart whatever Region I choose, so that I am not misled into thinking it is per Region.
9. As a Visitor, I want a card for a Region with no data to keep its place and height and say "No data for FR", so that the page does not jump and the gap is labelled.
10. As a Visitor, I want W1's card to span the full width, so that the headline relationship stands out.
11. As a Visitor, I want the Historical episodes shaded on every chart that reaches back far enough, so that I can compare today with the past.
12. As a Visitor, I want each card to keep one height while loading, failed or loaded, and a failed card to offer "Reload data", so that the page stays steady.

### Banners and sentences

1. As a Visitor, I want an Open Divergence or Pattern shown as a banner saying only "Divergence detected" or "Pattern detected", above the chart, so that it takes little room.
2. As a Visitor, I want a Pattern's banner to show its Breadth as a visual level, so that I see "3 of 4" at a glance.
3. As a Visitor, I want each banner marked with its kind's colour and never red, orange or yellow, so that it informs without alarming.
4. As a Visitor, I want to tap a banner to open its factual sentence in a box on a computer and a sheet from the bottom on a phone, so that the card never changes height.
5. As a Visitor, I want the box to show the opening date, and where they apply "Found on [date], from today's figures" and "No longer met after the Revision of [date]", so that I know the finding's history.
6. As a Visitor, I want the chart to stay the same whether or not a banner shows, so that the banner never marks the chart.
7. As a Visitor using a keyboard, I want to open and close the sentence with the keyboard, so that I am not left out.

### The Past

1. As a Visitor, I want a card's "i" panel to list each ended Divergence or Pattern of that Watched relationship in the chosen Region, with its opening and end dates and its sentence, so that the record stays public after the banner goes.
2. As a Visitor, I want an ended one's sentence to end with "Ended in [period], after two releases back in its Usual range.", so that I know why it ended.

### The Owner

1. As the Owner, I want to propose and approve the three kind colours in the pull request that builds the banner, so that the palette changes only with my approval.
2. As the Owner, I want the screen to show only Spock's real figures and findings, so that the public page is never made up.

## Implementation Decisions

- **Home page.** The address `/` shows the Signals dashboard instead of redirecting to the Data dashboard. The navigation dock's "Signals" entry points to it.
- **Reads, never writes.** The page reads only what a Visitor can read: the stored values (as the Data dashboard does) and the checks' tables from spec #115: openings (kind, subject, Region or Region pair, opening period, date found, first-run flag, end period, "no longer met" date, sentence), Breadth history and check status. A subject and Region with no check status row shows "Not checked yet", so the page can ship before every check of #115 is built.
- **"Checked [date]"** is the date of the checks' last run. If #115's tables don't record that date, the ticket that builds the Status grid adds it to the checks' record, readable by Visitors.
- **Watched relationships as reference data.** The page takes its nine Watched relationships, their questions, Indicators, kind and section from the reference data #115 puts in a migration, not from a second list in the web app. The section questions and fixed summaries are written once, in the web app, with the section order.
- **Draft fixed summaries**, for the Owner to approve in the pull request:
  - 01 · "Two checks: AI adoption and investment against productivity, across Regions; AI spending against the revenue of AI model companies."
  - 02 · "Four checks: AI investment against jobs in AI-exposed occupations; the tech industry's output against its hiring; young people against everyone; job openings against unemployment."
  - 03 · "One check: productivity against real pay per hour, with the labour share and inequality alongside."
  - 04 · "Two checks: households' fears, saving, spending and income; credit, financial stress, failures, creations and arrears."
- **Region and period choices.** The same Segmented controls as the Data dashboard, with "All regions" left out. They're kept in the page address as on the Data dashboard, with defaults (US, 10Y) left out of it. The row they sit in stays pinned at the top while the charts scroll.
- **Status grid** follows `design-system/components/StatusGrid/README.md`. A cell tap sets the Region in the address and scrolls to the card.
- **Watched relationship card** follows `design-system/components/WatchedRelationshipPanel/README.md`: no Region switch, no Measure switch, no supporting-Indicators fold, one status slot, a "Linked to [X] Indicators" `DropdownMenu`, and an "i" panel ending with the Past list.
- **Links to the Data dashboard.** Each Indicator card on the Data dashboard becomes addressable (its tab plus a fragment naming the Indicator), so a link opens the right tab, scrolled to that card, with the Region and period carried over. On the Data dashboard, the Signals dashboard's US, FR or EU maps to the same Region choice.
- **Detection banner** follows `design-system/components/FlagBanner/README.md`. The sentence box reuses the "i" panel's pattern (`Popover` on a computer, `Sheet` on a phone).
- **Kind colours.** Three new tokens, one per kind (Unusual value, Divergence, Pattern), added to `tokens.json` and `code/app.css` together, by the ticket that builds the banner. They must be calm, of the same lightness, not red, orange or yellow, and used only as markers on banners and in the Status grid. The Owner approves them in that pull request. The banner's preview in the design system is redone in the same ticket.
- **Charts.** How a Divergence and a Pattern are drawn is **not decided**. Each ticket that draws them starts with a brainstorm following "Choosing a chart form" in `design-system/data-visualisation.md` (message, data shape, candidates, Spock's filters, one recommendation with the forms dropped and why). Its result goes to the Owner before any drawing, and an approved new form is added to the design system. The grill's starting candidates:
  - Divergence: two lines with the gap shaded (Rebased to 100 at the start of the period when units differ, as they are when they share a unit), or one line for the gap itself.
  - Pattern: a heatmap (one row per Indicator, darker the further it sits on the worrying side of its Usual range), small multiples, or overlaid 12-month changes.
- **Order of work**, as tickets (sub-issues of #149): #150 Data dashboard link to one card → #151 the page, sections and "Over time" choices; then #152 Status grid and card statuses (also waits for #117) → #153 Detection banner and kind colours, #154 Past list → #155 Breadth (also waits for #126); #156 Divergence charts and #157 Pattern charts, brainstorm first; #158 W8 and W9 (after #152 and #156). Until the chart tickets, cards show their status and links with the chart area marked "Chart coming soon". Status tickets show real findings once #115's checks run, and "Not checked yet" before.

## Testing Decisions

- **One seam, the one the Owner approved in spec #71 and again for this spec:** Spock in a real browser (Playwright), on a computer and on a phone, reading the test database, and checking only what a Visitor sees. Elements are found by role and visible text, never by CSS class.
- **Known findings in the test database.** The test database setup adds rows to the checks' tables: an Open Divergence, an Open Pattern with its Breadth, an ended one, one found on the first run, one "no longer met after a Revision", and check status rows for "too little history" and "missing data". No row for one subject, to show "Not checked yet".
- **What the tests check:** the page opens on US and 10Y; the address keeps the choices; the grid's cells and their words; W8's and W9's wide cells; a cell tap changes the Region and reaches the card; every card has exactly one status; the banner opens its sentence and dates; the Past list; the "Linked to [X] Indicators" list opens the right Data dashboard card with the same Region and period; "No data for FR"; the phone's short words.
- **Not tested here:** when a Divergence or Pattern opens or ends. That is the checks' behaviour, tested through spec #115's nightly-run seam.
- **Prior art:** `web/tests/region-and-period.spec.ts`, `web/tests/i-panel.spec.ts`, `web/tests/navigation.spec.ts`, and the test database setup in `web/tests/test-database.ts`.

## Out of Scope

- Insights, including an Owner-only view of them on the cards (issue #146).
- Pinning a Divergence, a Pattern or an Unusual value (issue #145).
- Links to the Update log, which waits for its own grill (#59); the sentence box gets a link to it then.
- Unusual values on the Signals dashboard.
- "All regions" on the charts, a Measure switch, and per-card Region switches (ADR 0009).
- "New" marks, a "recently ended" list, or any time window on the Status grid.
- How the checks open and end findings (spec #115, ADR 0007).
- A dark theme.

## Further Notes

- The grill dropped Claude Design for this screen: it is coded directly from the design system, which this grill updated.
- The earlier panel design's per-card Region switch and supporting-Indicators fold are dropped (ADR 0009). Its preview HTML is out of date until ticket (2) or (3) redoes it.
- An item's end follows ADR 0007: two releases in a row back inside its Usual range for a Divergence; for a Pattern, two releases in a row below its count. Breadth can change while it stays Open.

Note of 2026-12-26: the "Signals dashboard" is now called the **Insights dashboard**, and an "Insight" is now called a **Note** (`GLOSSARY.md`, issue #191). This spec keeps the words used at the time.
