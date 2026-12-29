# Matching Series for comparing Regions: job openings and labour share

Research note for issue #135, written on 2026-12-29. Two Indicators mix kinds
of figure across Regions, so with All regions they are only shown Rebased
(ADR 0008): job openings (Indicator 3) and the labour share of income
(Indicator 9). Can official Series put the three Regions on the Same scale?

## In short

**Yes, for both, with free Series that Spock's existing collectors can
already read.** Nothing here is built: the last section proposes a ticket.

1. **Job openings: use the vacancy rate everywhere** (unfilled jobs as a
   percentage of all jobs, filled or not). US: `JTSJOR` on FRED. France and
   the EU: `JVR` in Eurostat's `jvs_q_r21`, seasonally adjusted. The two
   Publishers use the same formula. Latest: **US 4.6%** (October 2026),
   **France 2.4%**, **EU 1.9%** (third quarter of 2026). No history or
   freshness is lost. The present counts must stay, hidden, for W5.
2. **Labour share: use AMECO's adjusted wage share (`ALCD2`) for the US too.**
   It is the Series France and the EU already use: one Publisher, one method,
   one unit. Figures for 2025: **US 58.0%, France 67.2%, EU 62.8%** of GDP at
   factor cost. **What is lost:** the US figure becomes yearly instead of
   quarterly, and starts in 1960 instead of 1947. The quarterly US index can
   stay as a second choice in the Large view.

**What to be careful with.** Lines on the Same scale invite the reading "the
US is higher than France". That is only partly safe:

- *Job openings:* moves are comparable, sizes only roughly. The US rate was
  above both others in all 61 quarters that can be compared, but the US
  counts an opening differently and includes government jobs that France
  leaves out.
- *Labour share:* the US fall is solid. The **ranking** is not: it depends on
  how the income of the self-employed is estimated (see
  [below](#how-far-can-the-levels-be-compared)).

One **existing problem** turned up: from January, Spock would store AMECO's
*forecast* for the year just ended as if it were a real figure
([details](#an-existing-problem-amecos-forecast-for-the-year-just-ended)).

## How this note was checked

Marks as in `starter-indicators.md`: **[V]** verified at the Publisher on
2026-12-29; **[S]** seen only through a web-search result describing the
Publisher's page; **[U]** unverified. Unmarked figures in the comparison
tables were computed for this note from the [V] data. Values come from the
Eurostat API, FRED's public data files and AMECO's download file (release of
November 2026).

**Seasonally adjusted** means corrected for regular calendar effects. Eurostat
writes `SA` (adjusted), `SCA` (also corrected for working days) and `NSA` (not
adjusted). A **point** is the gap between two percentages: from 2% to 3% is
one point.

## Job openings (Indicator 3)

### Candidates: job openings

All are free. Updates arrive monthly for the US, quarterly for Eurostat.

| Region | Publisher and code | Unit, frequency | Seasonal adjustment | First to latest | Verdict |
| --- | --- | --- | --- | --- | --- |
| US | BLS via FRED, [`JTSJOR`](https://fred.stlouisfed.org/series/JTSJOR) [V] | Rate in %, monthly | Yes | Dec 2000 to Oct 2026 (4.6) | **Use** |
| US | [`JTUJOR`](https://fred.stlouisfed.org/series/JTUJOR) [V] | Same | No | Dec 2000 to Oct 2026 (4.9) | Only if the others stay unadjusted |
| US, today | [`JTSJOL`](https://fred.stlouisfed.org/series/JTSJOL) [V] | Thousands, monthly | Yes | Dec 2000 to Oct 2026 (7,739) | Keep for W5 only |
| France | Eurostat `jvs_q_r21`, `JVR`, `B-T`, `TOTAL`, `SA` [V] | Rate in %, quarterly | Yes | Q2 2011 to Q3 2026 (2.4) | **Use** |
| France | Same, `NSA` [V] | Same | No | Q2 2011 to Q3 2026 (2.2) | Zigzags between seasons |
| France | Same, `GE10` (10 employees or more) [V] | Same | Both exist | Q2 2003 to Q3 2026 (1.8 adjusted) | Longer, but leaves out small firms and jumps in 2010 |
| France, today | Same, `JOBVAC`, `NSA` [V] | Number of vacancies | No | Q2 2011 to Q3 2026 (442,225) | Keep for W5 only |
| EU | Eurostat `jvs_q_r21`, `JVR`, `B-T`, `TOTAL`, `SA` [V] | Rate in %, quarterly | Yes | Q1 2010 to Q3 2026 (1.9) | **Use** |
| EU, today | Same, `NSA` [V] | Same | No | Q1 2010 to Q3 2026 (1.9) | Replace by `SA` |
| EU | A **number** of vacancies | None published [V] | | | Does not exist |

- **There is truly no EU count.** Asked for everything on the EU total, the
  API returns only the rate and its quarterly change, for the EU and for the
  euro area alike [V]. Eurostat says why: France, Italy and Denmark deliver
  incomplete figures, "therefore EU aggregates are only available for the job
  vacancy rates" [V] ([Eurostat metadata](https://ec.europa.eu/eurostat/cache/metadata/en/jvs_esms.htm), section 12).
  Spock cannot add up the member states either: Italy gives no count [V]. And
  a count would not help, since counts are never on the Same scale.
- **Older datasets add no usable history.** `jvs_q_nace2` (closed, ends in
  2025), `jvs_q_nace1` (ends in 2009), the yearly `jvs_a_nace1`, `jvs_a_nace2`,
  `jvs_a_rate_r2` and the current yearly `jvs_a_r21` were all queried [V]. For
  France they hold only firms with 10 or more employees before 2011; for the
  EU nothing before 2010.
- **France before 2011.** The `GE10` rate jumps from 0.4% to 0.7% in the
  fourth quarter of 2010, when the survey question was reworded [V]
  ([French quality report](https://ec.europa.eu/eurostat/cache/metadata/en/jvs_esqrs_fr.htm)).
  It cannot be joined to the all-firms rate (1.8% against 2.4% today).

**Updates.** FRED carried October's US figure on 1 December [V]. Eurostat
publishes a first estimate about 50 days after the quarter and the final one
about 78 days after; for the EU rate, the two have not differed by more than 0.1 point [V].
Seasonally adjusted figures are recalculated each quarter, so the Update log
will show more small Revisions than today.

**Reuse.** FRED labels `JTSJOR` "Public Domain: Citation Requested" [V].
Eurostat allows commercial and non-commercial reuse with the source named [V]
([copyright notice](https://ec.europa.eu/eurostat/help/copyright-notice)).
FRED's own [terms](https://fred.stlouisfed.org/legal/) apply as for the
Series Spock already uses.

### Do the definitions match?

| | United States (JOLTS survey) | France (Eurostat, from the Acemo surveys) | EU (Eurostat) |
| --- | --- | --- | --- |
| Formula | Openings ÷ (employment + openings) [V, by recalculation] | Vacancies ÷ (occupied posts + vacancies) [V] | Same as France [V] |
| What counts | A position that exists, with active recruiting, that can start **within 30 days** [V] | A paid post, new or free or about to be, with active steps to fill it from outside; the French survey asks about recruiting now or within three months [V] | Same definition, **no time limit** on the start [V] |
| When | Last working day of the month [V] | Last day of the quarter, though the report also says the whole quarter [V] | A set day or a three-month average, depending on the member state [V] |
| Industries | All except farming, government included [S] | All except farming; **public administration left out**, only the competitive part of education and health [V] | All except farming, minus the gaps of France, Italy and Denmark [V] |
| Firm sizes | All [S] | 1 employee or more; firms under 10 are surveyed yearly and estimated for each quarter [V] | 1 employee or more [V] |

Sources: [FRED's notes on `JTSJOL`](https://fred.stlouisfed.org/series/JTSJOL),
[Eurostat metadata](https://ec.europa.eu/eurostat/cache/metadata/en/jvs_esms.htm),
[French quality report](https://ec.europa.eu/eurostat/cache/metadata/en/jvs_esqrs_fr.htm);
[S] from [BLS's JOLTS release](https://www.bls.gov/news.release/jolts.htm).

**The formula check:** `JTSJOL` ÷ (`JTSJOL` + `PAYEMS`, US jobs) gives back
the published US rate in all 311 months, to within rounding. For October
2026: 7,739 ÷ (7,739 + 159,215) = 4.64%, published as 4.6%.

Eurostat itself says French, Italian and Danish figures are "not strictly
comparable", and flags every French value "definition differs" [V].

### Side by side: job openings

| | US | France | EU |
| --- | --- | --- | --- |
| Shown today | 7,739 thousand (Oct 2026) | 442,225 (Q3 2026) | 1.9% (Q3 2026) |
| **Proposed** | **4.6%** (Oct 2026) | **2.4%** (Q3 2026) | **1.9%** (Q3 2026) |
| Same quarter, Q3 2026 | 4.4% | 2.4% | 1.9% |
| Q2 2011 | 2.5% | 1.1% | 1.4% |
| Peak | 7.2% (Q1 2022) | 3.4% (Q3 2022) | 3.1% (Q2 2022) |

*US quarters are the average of three months.*

- **Similar enough for direction.** Over the 61 shared quarters, the US rate
  moves closely with France's (correlation 0.90, where 1 means in step) and
  the EU's (0.92).
- **Not for exact sizes.** The US rate is about twice the others. This data
  cannot say how much is a real difference and how much is definition.
- **Today's Rebased view mixes two things.** Since Q2 2011 it shows the US at
  223 and France at 230, against 136 for the EU. Counts also grow with the
  workforce, the EU rate does not. As rates, the US is at 178.
- **Seasons matter for France.** Unadjusted, it went from 2.5% to 2.2% between
  Q2 and Q3 2026; adjusted, it stayed at 2.4%. The US figure is adjusted, so
  France's and the EU's should be too.
- **A rate has one decimal**, so its line moves in small steps.

France's survey also corrected its method in the fourth quarter of 2015: its
report describes a "level shift" in the number of vacancies, while Eurostat
says the rate was "broadly unchanged" [V]. The build should decide whether
this is a Break.

## Labour share of income (Indicator 9)

### Candidates: labour share

| Region | Publisher and code | Unit, frequency | First to latest | Verdict |
| --- | --- | --- | --- | --- |
| US | European Commission, AMECO `ALCD2` (`USA.1.0.0.0.ALCD2`) [V] | % of GDP at factor cost, yearly | 1960 to 2025 (57.96); forecasts to 2028 | **Use** |
| France, today | AMECO `ALCD2` [V] | Same | 1960 to 2025 (67.17) | **Keep** |
| EU, today | AMECO `ALCD2`, `EU27` [V] | Same | 1995 to 2025 (62.82) | **Keep** |
| All three | AMECO `ALCD0` [V] | % of GDP at **market prices**, yearly | Same starts; 2025: US 54.0, France 58.0, EU 55.7 | Second best: Europe's higher sales taxes pull its share down |
| US, today | BLS via FRED, [`PRS85006173`](https://fred.stlouisfed.org/series/PRS85006173) [V] | Index (2017 = 100), quarterly, adjusted | Q1 1947 to Q3 2026 (93.3) | Not on the Same scale; keep for the Large view |
| US | BLS, the same share **as a percentage** | % of nonfarm business output, quarterly | Q1 1947 to Q3 2026 (52.7) [S] | No code found that Spock can collect [U]; another base than GDP |
| US | BLS via FRED, [`MPU4910141`](https://fred.stlouisfed.org/series/MPU4910141) [V] | Share of **costs** (0.581), private business only, yearly | 1987 to 2025 | Answers another question |
| US | BEA via FRED, [`A4002E1A156NBEA`](https://fred.stlouisfed.org/series/A4002E1A156NBEA) [V] | Employees' pay, % of gross domestic income, yearly | 1929 to 2025 (50.9) | Leaves out the self-employed |
| US | BEA via FRED, [`W270RE1A156NBEA`](https://fred.stlouisfed.org/series/W270RE1A156NBEA) [V] | **Wages only**, % of gross domestic income, yearly | 1948 to 2025 (42.0) | Also leaves out employer contributions |
| US | BEA via FRED, [`GDICOMP`](https://fred.stlouisfed.org/series/GDICOMP) ÷ [`GDP`](https://fred.stlouisfed.org/series/GDP) [V], computed by Spock | Employees' pay, % of GDP, quarterly, adjusted | Q1 1947 to Q3 2026 (49.8) | Runner-up, US part |
| France | Eurostat `namq_10_gdp`, `D1`, `PC_GDP`, `SA` [V] | Employees' pay, % of GDP, quarterly | Q1 1980 to Q3 2026 (51.1) | Runner-up, French part |
| EU | Same, `EU27_2020`, `SCA` [V] | Same | Q1 1995 to Q3 2026 (47.6) | Runner-up, EU part |
| France, EU | Eurostat `nama_10_gdp`, `D1`, `PC_GDP` [V] | Same, yearly | France 1975, EU 1995, to 2025 (51.4 and 47.8) | No gain over the quarterly version |

**Terms.** *GDP at factor cost* is GDP without taxes on products and
production, and with subsidies added: what is left to share between workers
and owners. *Gross domestic income* is GDP measured from the income side.
*National income* was not pursued: it is a third base, which neither AMECO nor
Eurostat's ready-made shares use.

**Updates.** AMECO is updated twice a year, with the Commission's spring and
autumn forecasts, and not in between [V]
([AMECO page](https://economy-finance.ec.europa.eu/economic-research-and-databases/economic-databases/ameco-database_en)).
Past years can be revised at each update. The existing AMECO collector reads
one Region per Series, so the US needs only a new Series with another
`ref_area` code.

**Reuse.** AMECO is "made available free of charge" [V] (same page). The
Commission's general legal notice, on `commission.europa.eu`, was blocked, so
the exact reuse terms are [U], as they already are for France and the EU. One
thing to know: Eurostat's notice excludes data **for the US** on its own site
from *commercial* reuse [V]. Whether that extends to AMECO is not stated. It
would matter only if Spock became a paid product.

### What the adjusted wage share does

Employees receive wages, but the self-employed receive one income for both
their work and their capital. AMECO assumes that each self-employed person
earns the average pay of an employee. Its label reads: "Compensation per
employee as percentage of GDP at factor cost per person employed" [V].

Recalculated from AMECO's own columns for 2025 (pay per employee ÷ GDP at
factor cost per person in work), this gives 57.96 for the US and 67.17 for
France: the published values exactly, so **the same formula is used for both**.
For the EU it gives 62.75 against 62.82 published; how AMECO combines the
member states was not found. AMECO's US pay and GDP for 2025 equal BEA's
($15,719 billion and $30,861 billion) [V].

### Side by side: labour share

| | US | France | EU |
| --- | --- | --- | --- |
| Shown today | 93.3 (Q3 2026, 2017 = 100) | 67.2% (2025) | 62.8% (2025) |
| **Proposed, 2025** | **58.0%** | **67.2%** | **62.8%** |
| 2019 | 60.5% | 67.0% | 63.1% |
| 2000 | 65.6% | 64.6% | 63.8% |
| 1995 | 64.0% | 66.1% | 64.5% |
| 1960 | 68.3% | 72.3% | No data |

**Does AMECO's US figure tell the same story as BLS's?** Yes, over any long
stretch. BLS's index fell 4.0% from 2019 to 2025, AMECO's share 4.3%; from
2000 to 2025, 14.0% and 11.7%. Year by year they sometimes disagree: in 6 of
the last 30 years one rose while the other fell (2020 and 2024 among them).

### How far can the levels be compared?

| 2025 | US | France | EU |
| --- | --- | --- | --- |
| Adjusted for the self-employed (`ALCD2`) | 58.0% | 67.2% | 62.8% |
| Employees' pay only, % of GDP at factor cost | 54.7% | 59.5% | 53.8% |
| Employees' pay only, % of GDP | 50.9% | 51.4% | 47.8% |
| Self-employed, share of people in work | 5.7% | 11.4% | 14.2% |

- **The gap between Regions depends on the method.** Adjusted, the EU is 5
  points *above* the US. Without the adjustment, it is slightly *below*.
  France stays first in all three rows.
- **The direction since 2019 does not.** The US falls by 2.3 to 2.6 points in
  all three rows; France and the EU move by less than 1 point.

So Level with All regions is fair to show, with a short line on the Sources
page saying that the self-employed are counted as earning an average
employee's pay.

### The trade-off, and the runner-up

With AMECO, the latest US figure is the year 2025, when BLS already gives the
third quarter of 2026. The loss is small for Spock:

- W1's headline is US productivity against real pay per hour, both quarterly.
  The labour share moves roughly as real pay divided by productivity
  (`starter-indicators.md`, Indicator 9), so W1 already carries that signal.
- France and the EU are yearly anyway, so All regions gains nothing from a
  quarterly US line.

**The runner-up** is quarterly for all three Regions: employees' pay as a
percentage of GDP (US 49.8%, France 51.1%, EU 47.6% in Q3 2026). It is three
quarters fresher. It is not the first choice because it ignores the
self-employed, and that bends the trend: they went from 19% to 14% of the EU's
people in work between 1995 and 2025, which raises the employees' share
without anyone being better paid. It would also need a US figure computed by
Spock, and cut France's history from 1960 to 1980. It is the one to take if
the Owner prefers freshness.

### An existing problem: AMECO's forecast for the year just ended

Spock keeps AMECO's years before the current one, to leave out forecasts
(decision 20). But AMECO is not updated between November and spring. On 1
January 2027, "years before the current one" will include 2026, and the
figure on offer dates from **November 2026**, before the year was over: a
forecast. The file shows it: US employment grows by exactly 0.2% in 2026,
2027 and 2028 [V].

Unless this changes, Spock will store 2026 (France 67.5%, EU 62.8%) as a
real figure, and may judge it for Unusual values. The US would be affected
too once its AMECO Series is added (56.9%). The Commission's
service is closed from 23 December to 4 January [V], so this would happen in
the first collection after it reopens. A likely fix: keep only years before
the year of AMECO's **last update** (the answer carries that date, today
2026-11-24) instead of the year of today's date. **It concerns France and the
EU already, so it should not wait for the rest.**

## What it means for the code

Read, not changed.

### For job openings

- **The counts must stay**, for W5 only. W5 divides job openings by the number
  of unemployed people (ADR 0007), which needs `JTSJOL` for the US and
  `JOBVAC` for France. `for_watched_relationships_only` exists for this and
  keeps a Series off the Data dashboard. The EU's W5 already uses rates.
- W5's chart finds the US and French counts because they have *no name*
  (`web/src/lib/divergence-figures.ts`). If the rates take that place, the
  counts need a name and the chart must look for it. The stored link used to
  detect a Divergence is by Series, so it does not move.
- The EU's Series are named "vacancy rate" and `breakdowns.ts` has a special
  case for them. With rates everywhere, all three can be unnamed.
- **Industry detail must change too**, or the Large view would mix rates and
  counts. All exist as rates [V]: US information `JTU5100JOR` (3.0% in October
  2026); France and the EU, `JVR` for industries `J`, `K` and `N_O`. For the
  EU these exist only unadjusted, so keep all industry rates unadjusted.
- The unit `percent` already reads "% of jobs" on tiles and passes the Same
  scale test (`measures.ts`), so Level appears without further work.

### For the labour share

- One new Series for the US, read by the AMECO collector, with the same unit
  as the others: "percent of GDP at factor cost".
- `PRS85006173` would then be a named group in the Large view. Do not name it
  "quarterly": `breakdowns.ts` strips that word and would treat it as the main
  Series, and prefer it.

### For both

- Unusual values are judged on one Series per Indicator and Region. It should
  be the one the card shows. Past Unusual values of the US and France for job
  openings, and of the US for the labour share, may then get the mark "No
  longer met after a change to the checks", and new ones may be found. A rate
  is judged on its change in points, a count in per cent. Moving the EU rate
  to `SA` changes its values by 0.1 point at most, and may also touch W5.

## What could not be verified

| What | Page | What it would settle |
| --- | --- | --- |
| BLS's own code `JTS000000000000000JOR` | `api.bls.gov`: the daily allowance shared by this network was used up | Only the name; the FRED code works |
| JOLTS industries and firm sizes, and BLS's written formula | `www.bls.gov` refuses automated reads | Marked [S]; the formula was confirmed by calculation |
| Whether BLS's quarterly percentage has a collectable code | `www.bls.gov` and `download.bls.gov` | Another US option, still not a share of GDP |
| AMECO's explanatory texts and metadata PDF (US sources, how the EU total is made) | `economy-finance.ec.europa.eu` answered "too many requests" each time | The 0.07-point gap for the EU |
| AMECO's US Series **through the API** Spock uses | `webgate.ec.europa.eu`, closed until 4 January | The `ref_area` code, very likely `USA`; the figures here come from the official file |
| AMECO's reuse terms | `commission.europa.eu/legal-notice_en` (blocked) | See Reuse above |
| DARES's and INSEE's own pages; the OECD's labour share | Blocked | Not needed: Eurostat's report covers the French survey. The OECD would be a cross-check on levels |

## Proposed follow-up ticket (not created, awaiting the Owner's approval)

**Title:** Compare job openings and the labour share on the Same scale

### What to build

1. Job openings (3): show `JTSJOR` (US) and Eurostat's `JVR`, all firm sizes,
   seasonally adjusted (France, EU). Show the industry groups as rates. Keep
   `JTSJOL` and France's `JOBVAC` for W5 only.
2. Labour share (9): collect AMECO `ALCD2` for the US and show it. Keep
   `PRS85006173` as a choice in the Large view for the US.
3. Judge Unusual values on the Series now shown.
4. Sources page: say that Regions count openings differently, that France
   leaves out public administration, and how the self-employed are counted.
5. AMECO: never store a year whose figure was published before that year was
   over. **This can be a separate, earlier ticket.**

### Done when

- [ ] With All regions, both cards open on Level, with one unit for the three
      Regions; Index 100 and 12-month change are still offered.
- [ ] The latest figures match the Publishers', checked against this note.
- [ ] W5's chart and its past Divergences still use the counts in the US and
      France, and no count appears on the Data dashboard.
- [ ] The industry groups of job openings are rates in every Region.
- [ ] The AMECO code for the US was checked on the API, once it has reopened.
- [ ] France's change of method in the fourth quarter of 2015 is recorded as a
      Break, or the reason not to is written down.
- [ ] No AMECO forecast is stored as a figure, and a test proves it.
- [ ] ADR 0008 and `starter-indicators.md` (Indicators 3 and 9, decision 20)
      are updated.

**ADR 0008 changes.** Its second consequence says these two Indicators "are
Rebased until matching Series are found". They are found, so it needs a dated
amendment: both are on the Same scale and open on Level.

**For the Owner to decide:** accept a yearly US labour share (recommended), or
take the runner-up, quarterly in all three Regions but without the
self-employed.

## Sources

All read on 2026-12-29, unless marked [S].

- Eurostat API, one address per query:
  `https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/<dataset>?format=JSON&lang=EN&<options>`,
  for example [France's vacancy rate](https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/jvs_q_r21?format=JSON&lang=EN&geo=FR&nace_r2_1=B-T&sizeclas=TOTAL&s_adj=SA&indic_em=JVR),
  [everything on the EU total](https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/jvs_q_r21?format=JSON&lang=EN&geo=EU27_2020&nace_r2_1=B-T),
  [employees' pay as % of GDP](https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/namq_10_gdp?format=JSON&lang=EN&geo=FR&geo=EU27_2020&na_item=D1&unit=PC_GDP)
- Eurostat, [catalogue of datasets](https://ec.europa.eu/eurostat/api/dissemination/catalogue/toc/txt?lang=en),
  [job vacancy metadata](https://ec.europa.eu/eurostat/cache/metadata/en/jvs_esms.htm),
  [French quality report](https://ec.europa.eu/eurostat/cache/metadata/en/jvs_esqrs_fr.htm),
  [copyright notice](https://ec.europa.eu/eurostat/help/copyright-notice)
- European Commission, [AMECO database page](https://economy-finance.ec.europa.eu/economic-research-and-databases/economic-databases/ameco-database_en),
  [API page](https://economy-finance.ec.europa.eu/economic-research-and-databases/economic-databases/ameco-database/bulk-downloads-and-api-access_en),
  [complete data file](https://ec.europa.eu/economy_finance/db_indicators/ameco/documents/ameco0.zip) (`AMECO7.TXT` for `ALCD2`),
  [closure notice](https://ec.europa.eu/temporaryshutdown)
- FRED, series pages `https://fred.stlouisfed.org/series/<code>` and data files
  `https://fred.stlouisfed.org/graph/fredgraph.csv?id=<code>`;
  [terms](https://fred.stlouisfed.org/legal/)
- BEA, [definition of compensation of employees](https://www.bea.gov/help/glossary/compensation-employees)
  (wages, plus employer contributions)
- BLS [S]: [JOLTS release](https://www.bls.gov/news.release/jolts.htm),
  [JOLTS calculation](https://www.bls.gov/opub/hom/jlt/calculation.htm),
  [Productivity and Costs, third quarter of 2026, revised](https://www.bls.gov/news.release/pdf/prod2.pdf)
