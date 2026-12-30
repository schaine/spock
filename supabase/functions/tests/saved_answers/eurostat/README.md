# Saved Eurostat answers

Answers of Eurostat's dissemination API (`ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/<dataset>`,
JSON-stat 2.0), used by the tests in place of the live Publisher.

- `<dataset>.<option>=<value>...json`, one per Eurostat Series collected (73), options in alphabetical order, such as
  `une_rt_m.age=TOTAL.geo=FR.s_adj=SA.sex=T.unit=PC_ACT.json`: the Series' full history as Eurostat gave it on 29
  November 2026, for exactly the request the collector sends (`format=JSON`, `lang=EN` and the Series' options). They
  are `EUROSTAT_FULL_HISTORIES` in `harness.ts`, which finds each one by that name. The tests also give them "before
  the latest release" (`{ withoutLatest: "..." }` in `harness.ts`): the same answer without its latest period. About
  870 KB in all.
- The six other `namq_10_a10`, `namq_10_a10_e` and `namq_10_gdp` answers (`D1`, `THS_HW`, `CP_MEUR`) are the inputs of
  real pay per hour, which Spock computes (with household consumption at 2020 prices, already saved above for its own
  Series). They are in `EUROSTAT_FULL_HISTORIES` too, under the same naming. Downloaded the same way, unchanged, on
  2026-11-30.
- The five `jvs_q_r21` rates added by issue #214 (`JVR`: all industries adjusted, `B-T` and `SA`, for France and the
  EU, and France's three industries) were downloaded the same way, unchanged, on 2026-12-29. The other `jvs_q_r21`
  answers are older, so France's count is Eurostat's first estimate of 2026 Q3 (449,213, since revised to 442,225).
- `other/une_rt_m_geo_unknown.json`: Eurostat's answer for France's unemployment rate with the region code `FX`,
  which Eurostat does not know. Eurostat answers "200 OK" with no Series at all.
- `other/une_rt_m_two_regions.json`: Eurostat's answer for France's unemployment rate with two regions, `FR` and
  `EU27_2020`, so it holds two Series.

How they were made, on 2026-11-29: downloaded with `curl` from the API, which needs no key, and saved unchanged. They
are not trimmed, so that the tests load each Series' full history, and each holds one Series only, so they are small
already. Eurostat writes every value of a Series with the same number of decimals; the Series' decimals in
`supabase/migrations/20261129220000_eurostat_series.sql` were read in these files.

A Eurostat Series a test does not name gets an answer written by `harness.ts`: the one Series asked for, with no values,
so that it stays quiet and the test only sees the Series it is about.

Some tests also give Eurostat answers that are not in this folder: an error status with the explanation Eurostat sends
along (copied from a real one, `INVALID_QUERY_DIMENSION`), or Eurostat out of reach. They stand for Eurostat going
wrong, so there is no real answer to save.
