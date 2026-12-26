# Spock

Spock is a macroeconomic intelligence platform that monitors key economic indicators across the US, France and the EU to identify early signs of AI-driven economic disruption, helping users anticipate risks and prepare for a new economic era.

Spock does not track how fast AI technology advances. It tracks the gap between AI progress and its economic consequences, especially for employment, income distribution and household demand.

## Language

### Geography

**Region**:
One of the economies Spock compares: the United States, France, or the European Union (all 27 member states).
_Avoid_: Country, zone, market

**European Union**:
The 27 member states taken together, not the euro area.
_Avoid_: Eurozone, euro area, Europe

### Indicators

**Indicator**:
One economic figure that Spock follows and compares across Regions, such as the unemployment rate. Each Indicator is made of one or more Series for each Region it covers.
_Avoid_: Metric, KPI, data point

**Series**:
One stream of dated values from one Publisher for one Region, such as FRED's `UNRATE`, the US Series of the unemployment rate.
_Avoid_: Feed, dataset, data point

**Publisher**:
The official body a Series comes from, such as FRED, Eurostat, the ECB or the SEC.
_Avoid_: Source, provider, agency

**Revision**:
A Publisher's correction of a value it published earlier. Spock shows the corrected value and records the change in the Update log.
_Avoid_: Correction, update, restatement

**Break**:
A date at which a Series changes method, so its values before and after are not strictly comparable, such as a survey question being reworded.
_Avoid_: Discontinuity, series change

**Update log**:
Spock's public, dated record of what happened to each Series: new values, Revisions, missed checks and changes to the Series itself, including Breaks. Kept forever.
_Avoid_: Changelog, activity feed, history

**Same scale**:
Regions whose values of one Indicator can be compared as they are: the same unit, and that unit a rate, a percentage, a survey balance or an index on a fixed range such as 0 to 100. Counts and money are never on the Same scale, since they grow with the size of the economy.
_Avoid_: Comparable units, same unit

**Rebased**:
Shown as an index equal to 100 on a date every Region shares, so Regions not on the Same scale are compared by how far each moved since that date.
_Avoid_: Normalised, indexed, base 100

**Measure**:
How a chart shows an Indicator's values: as they are (Level), as the change over the past 12 months, or Rebased (Index 100).
_Avoid_: View, mode, transformation

**Indicator family**:
A group of Indicators that answer the same question about the economy. Spock has five core families and two secondary families.
_Avoid_: Category, theme, pillar

**Core family**:
One of the five Indicator families Spock focuses on, in priority order: Jobs and labour markets; Productivity, wages and income distribution; Household income and consumption; Financial conditions and business failures; AI investment and technological adoption.

**Secondary family**:
An Indicator family used only as context, because it is noisy or lags behind: Markets and prices; Public finances.

**AI-exposed occupation**:
A type of job whose tasks AI can largely perform, such as administrative work, customer support, translation or software development.
_Avoid_: At-risk job, vulnerable job

**Leading indicator**:
An Indicator that moves before the economic consequences appear, such as AI investment.

**Lagging indicator**:
An Indicator that moves after the economic consequences have happened, such as welfare spending.

### History

**Historical episode**:
A named stretch of the past that Spock compares today against: the Internet wave (1995 to 2005, the main reference), the Global financial crisis (2008 to 2010) and the Covid shock (2020 to 2021).
_Avoid_: Period, era, precedent

### What Spock tells you

**Unusual value**:
A notice that one Indicator is moving unusually compared with its own history, or breaks a rule the Owner wrote for it. An Unusual value opens on a date and ends on a later one, and stays on record, dated, after it ends. Each carries a plain factual sentence, never an interpretation.
_Avoid_: Flag, outlier, anomaly, alert, alarm, warning

**Open**:
Said of an Unusual value, a Divergence or a Pattern between the date it opens and the date it ends.
_Avoid_: Active, live, ongoing, triggered

**Usual range**:
The values an Indicator took in 90% of its own history, leaving out its highest 5% and its lowest 5%. An Unusual value opens when the Indicator leaves its Usual range, in either direction.
_Avoid_: Normal range, band, threshold

**Divergence**:
Two Indicators that normally move together drifting apart, such as productivity rising while real wages stay flat.
_Avoid_: Gap, decoupling, mismatch

**Pattern**:
Several Indicators, possibly from different Indicator families or Regions, pointing the same way at the same time.
_Avoid_: Trend, cluster, signal, insight (that word belongs to the Insights dashboard)

**Breadth**:
How many of a Pattern's Indicators point the same way, out of those the Region has, such as 3 of 4. A Pattern's Breadth can rise or fall while it is open.
_Avoid_: Trust level, confidence, strength, score

**Watched relationship**:
A link between Indicators that Spock checks regularly for a Divergence or a Pattern, chosen in advance with the Owner, such as productivity against wages.
_Avoid_: Correlation, rule, hypothesis

**Note**:
The Owner's written explanation of an Unusual value, a Divergence or a Pattern: what is happening, why it matters and what it might signal. Notes are dated, kept forever, and private to the Owner.
_Avoid_: Insight (that word belongs to the Insights dashboard), analysis, commentary, interpretation, summary

### Using Spock

**Owner**:
The person who runs Spock and the only one with an account. The Owner writes Notes.

**Visitor**:
Anyone who views Spock's public pages, without an account.
_Avoid_: User, reader, subscriber, customer

**Dashboard**:
One of Spock's two screens for exploring Indicators and their connections over time and across Regions: the Insights dashboard and the Data dashboard.

**Insights dashboard**:
The main Dashboard: it shows the Watched relationships, arranged so that their Divergences and Patterns can be read together. Its on-screen label is "Insights".
_Avoid_: Insights (on its own), Signals dashboard, main page, overview

**Status grid**:
The grid at the top of the Insights dashboard that shows, for each Watched relationship and each Region, whether a Divergence or a Pattern is Open, and if not, why. Its on-screen title is "What's open now?".
_Avoid_: Overview, scoreboard, heatmap, summary

**Data dashboard**:
The secondary Dashboard: it shows the Indicators grouped by Core family, for exploring them one by one. Its on-screen label is "Data".
_Avoid_: Data (on its own), explorer, raw data

**Large view**:
The page that shows one card of a Dashboard on its own, larger and with its own address: an Indicator from the Data dashboard, or a Watched relationship from the Insights dashboard.
_Avoid_: Detail page, dedicated page, expanded card

**Sources page**:
Spock's public page that says, for each Indicator, where each Series comes from and how Spock computes or arranges it, together with the Publishers' required notices. Its on-screen label is "Sources".
_Avoid_: Methodology, about page, credits
