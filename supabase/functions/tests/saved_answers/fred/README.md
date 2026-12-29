# Saved FRED answers

Answers of FRED's `fred/series/observations` API (JSON), used by the tests in place of the live Publisher.

- `UNRATE_through_2026-10.json`: `UNRATE` up to October 2026.
- `UNRATE_through_2026-09.json`: the same answer without its last month, as FRED answered before the October 2026
  release.
- `UNRATE_through_2020-04.json` and `UNRATE_through_2020-12.json`: `UNRATE_through_2026-10.json` cut after April
  2020 and after December 2020, to stand for nights before the May 2020 and January 2021 releases (the values are
  today's, not those FRED gave then).
- `UNRATE_vintage_2020-01-09_from_2018-05.json` and `UNRATE_vintage_2020-01-10_from_2018-05.json`: `UNRATE` as FRED
  gave it on 9 and 10 January 2020, both trimmed to start in May 2018. The second adds December 2019 and revises one
  month left in the trimmed window: July 2018, from 3.9 to 3.8.
- `UNRATE_vintage_2026-01-08.json` and `UNRATE_vintage_2026-01-09.json`: `UNRATE` as FRED gave it on 8 and 9 January
  2026, in full. The second adds December 2025 and revises eight past months (FRED's yearly re-estimate).
- `UNRATE_vintage_2016-01-07_from_2014-09.json` and `UNRATE_vintage_2016-01-08_from_2014-09.json`: `UNRATE` as FRED
  gave it on 7 and 8 January 2016, both trimmed to start in September 2014. The second adds December 2015 (5.0) and
  revises one month left in the trimmed window: September 2014, from 5.9 to 6.0. Both are round numbers, which FRED
  writes with one decimal.
- `UNRATE_vintage_2024-01-04_from_2020-01.json` and `UNRATE_vintage_2024-01-05_from_2020-01.json`: `UNRATE` as FRED
  gave it on 4 and 5 January 2024, both trimmed to start in January 2020. The second adds December 2023 and revises 13
  months left in the trimmed window (FRED's yearly re-estimate): April 2020 by 0.2 point (14.7 to 14.9), the others by
  0.1.
- `PAYEMS_vintage_2010-02-04.json` and `PAYEMS_vintage_2010-02-05.json`: `PAYEMS` as FRED gave it on 4 and 5
  February 2010, in full. The second adds January 2010 and BLS's yearly benchmark, which lowered every month from April
  2008 on (December 2008 from 135,074 to 134,328 thousand jobs): the fall of 2009 now opens an Unusual value in January
  2009, no longer in February 2009.
- `LNS14024887_through_1952-06.json`: `LNS14024887_2026-11-29.json` cut after June 1952, to stand for a youth
  unemployment rate with under 5 years of history.
- `<code>_2026-11-29.json`, one per FRED Series other than `UNRATE` (`PAYEMS_2026-11-29.json`...): the Series' full
  history as FRED gave it on 29 November 2026. With `UNRATE_through_2026-10.json`, they are `FRED_FULL_HISTORIES` in
  `harness.ts`. The tests also give them "before the latest release" (`{ withoutLatest: "..." }` in `harness.ts`):
  the same answer without its last period.
- `UNRATE_through_2026-10_august_withdrawn.json` and `UNRATE_through_2026-10_july_august_withdrawn.json`:
  `UNRATE_through_2026-10.json` with August 2026 (and July 2026) written `.`, FRED's mark for "no value", to stand for
  a Publisher that stops giving a value it published earlier.

How the `UNRATE_through_` answers were made, on 2026-11-23: the values are FRED's real `UNRATE` values, downloaded from
FRED's public file (`fred.stlouisfed.org/graph/fredgraph.csv?id=UNRATE`), and written in the answer shape documented on
FRED's [series/observations page](https://fred.stlouisfed.org/docs/api/fred/series_observations.html). The API itself
needs the key, which lives only in Supabase. October 2025 has no value (FRED writes `.`): the US government shutdown
stopped that survey.

How the `_2026-11-29` answers were made, on 2026-11-29: the same way, from FRED's public file of each code
(`fred.stlouisfed.org/graph/fredgraph.csv?id=PAYEMS`), with `realtime_start` and `realtime_end` set to that day and an
empty cell written `.`. They are not trimmed, so that the tests load each Series' full history: about 1.2 MB in all.
`JTSJOR` and `JTU5100JOR` (issue #214) were made on 2026-12-29 from ALFRED, FRED's archive, as FRED gave them on 29
November 2026 (`alfred.stlouisfed.org/graph/alfredgraph.csv?id=JTSJOR&vintage_date=2026-11-29`).

How the `UNRATE_vintage_` answers were made, on 2026-11-28 (and the `PAYEMS_vintage_` ones, the same way, on
2026-12-13): the values are FRED's own past answers, downloaded from
ALFRED, FRED's archive of what it published on each day
(`alfred.stlouisfed.org/graph/alfredgraph.csv?id=UNRATE&vintage_date=2026-01-09`), and written in the same answer
shape, with `realtime_start` and `realtime_end` set to that day. An empty ALFRED cell is written `.`, as the API does.

The two `_withdrawn` answers are edited, not downloaded: in ALFRED's versions of `UNRATE` of mid-month 2005 to 2026, FRED never
stopped giving a value it had published, so there is no real answer to save. They are the only saved answers that are
not real.

A FRED Series a test does not name gets an answer with no values (`{"observations":[]}`), so that it stays quiet
and the test only sees the Series it is about.

Some tests also give FRED answers that are not in this folder: an error status, FRED out of reach, or a body written
in the test (`{ body: "..." }` in `harness.ts`) for an answer that is not FRED's usual shape, such as an HTML error
page. They stand for FRED going wrong, so there is no real answer to save.
