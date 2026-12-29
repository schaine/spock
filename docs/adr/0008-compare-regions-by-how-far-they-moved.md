# With All regions, the Data dashboard compares how far Regions moved, and never shows sizes that cannot be compared

The Data dashboard keeps its All regions choice, because comparing the United States, France and the European Union is what Spock is for. Its comparison is about direction and speed, not size. An Indicator whose Regions are not on the Same scale (amounts such as people, euros or dollars; different units; very different sizes, such as EU and French employment) is Rebased with All regions, and each card's Measure switch (Level · 12-month change · Index 100) does not offer Level then. An Indicator on the Same scale (rates, percentages, survey balances, indexes on a fixed range) opens on Level. Rebasing itself was already in spec #71; this record adds the switch, the rule that Level is withheld, and what the card header shows.

Approved by the Owner, `schaine`, on 2026-12-07, in a grill on whether All regions makes sense.

## Considered options

- **Remove All regions, one Region at a time.** Rejected: the Signals dashboard already shows one Region at a time, so the Data dashboard would lose the only place where Regions sit side by side.
- **Show All regions only where units match.** Rejected: too many cards would say "Choose a Region".
- **Three small charts, each with its own scale (small multiples).** Rejected: small charts, and three scales are easily misread as one.
- **Offer Level for every card, even across units.** Rejected: three lines in different units on one axis, labelled with one Region's unit, mislead.

## Consequences

- A same-scale rule decided from units must treat units written differently but meaning the same as one: the US Gini (0 to 1) is converted to 0 to 100, like Europe's, so income inequality shows real values.
- Job openings (an EU rate against US and French counts) and the labour share (an EU and French percentage of GDP against a US index) mix kinds. They are Rebased until matching Series are found.
- The big latest values above the chart go. Each Region tag carries its latest real figure and its period ("US 4.1% · Oct 2026"), so the real figure stays visible when the chart is Rebased. The change over a year leaves the card: the chart shows change.
- Pointing at a Rebased chart shows both the index and the real figure.
- The Measure choice belongs to one card, goes back to its default when the Region changes, and is not kept in the page address.

## Amended on 2026-12-14

The Owner chose design D for the Data dashboard's cards ("Tiles that toggle lines"), which changes one consequence above. With All regions, each card keeps a tile per Region above the chart, with its latest real figure in a large figure and its change over a year; pressing a tile hides or shows that Region's line. The rest of this record (Rebasing, the Measure switch, Level withheld across scales) stands. Approved by the Owner, `schaine`, on 2026-12-14.

## Amended on 2026-12-28

The consumer confidence card (Indicator 14) draws confidence only with All regions: France and the EU show their balances, below zero included, and the United States reads "No data", because its only Series (the chance people give to unemployment rising, a percentage) answers another question. That US figure stays with the United States alone, and in the Large view under "Unemployment expectations". Approved by the Owner, `schaine`, on 2026-12-28 (issue #132).

A survey balance is never Rebased, since it can be zero or negative. So the Large view's "Unemployment expectations", a US percentage next to French and EU balances, is the one chart that shows two units as they are; its axis names both. This exception is a consequence of the rule, not a separate decision of the Owner.

## Amended on 2026-12-29

Matching Series were found for job openings (Indicator 3), so the second consequence above no longer holds for them: every Region shows the vacancy rate, the share of all jobs, filled or not, that employers are trying to fill. The three Regions are on the Same scale and the card opens on Level. The counts stay in the United States and France for W5 only, which divides them by the number of unemployed people (ADR 0007), and are not on the Data dashboard. Regions do not count openings in quite the same way, so their moves compare better than their sizes: the Sources page says so. Approved by the Owner, `schaine`, on 2026-12-29 (issue #214, `docs/research/matching-series-for-region-comparisons.md`).

The labour share (Indicator 9) follows in the same issue: the Owner approved a yearly US share from the European Commission's AMECO database, on the scale France and the European Union already use. Until AMECO's service reopens on 4 January 2027 and that Series can be checked, the labour share stays Rebased.

Note of 2026-12-26: the "Signals dashboard" is now called the **Insights dashboard**, and an "Insight" is now called a **Note** (`GLOSSARY.md`, issue #191). This record keeps the words used at the time.
