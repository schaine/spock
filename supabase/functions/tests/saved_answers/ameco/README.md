# Saved AMECO answers

Answers of the Statistics API of AMECO's Redisstat platform
(`webgate.ec.europa.eu/ecfin/redisstat/api/dissemination/statistics/1.0/data/<dataset>`, JSON-stat 2.0), used by the
tests in place of the live Publisher. Redisstat is the European Commission's copy of Eurostat's platform, so the
answers have Eurostat's shape, except that the time dimension is called `TIME_PERIOD`.

- `<dataset>.<option>=<value>...json`, one per AMECO Series collected (2), options in alphabetical order (the variable,
  `ALCD2`, is the option `item`), named as the Eurostat answers: the adjusted wage share of France (`FRA`) and the
  European Union (`EU27`), as AMECO gave it on 6 December 2026, for exactly the request the collector sends. They are
  `AMECO_FULL_HISTORIES` in `harness.ts`. They run to 2028: 2026 to 2028 are the Commission's forecasts, which the
  collector leaves out.
- `other/two_items_france.json`: AMECO's answer for France without the option `item`, so it holds two Series (`ALCD0`
  and `ALCD2`).
- `other/temporary_shutdown.html`: the page the Commission sent every AMECO request on to while the service was closed
  from 23 December 2026 to 4 January 2027 (`https://ec.europa.eu/temporaryshutdown/`), downloaded with `curl` on
  2026-12-27 and saved unchanged.

How the others were made, on 2026-12-06: downloaded with `curl` from the API, which needs no key, and saved unchanged. They
are small (about 6 KB each), so they are not trimmed.

An AMECO Series a test does not name gets an answer written by `harness.ts`: the one Series asked for, with no values,
so that it stays quiet.

Some tests also give AMECO answers that are not in this folder: an error status with the explanation AMECO sends along
(copied from a real one, for a dimension the dataset does not have), or AMECO out of reach. They stand for AMECO going
wrong, so there is no real answer to save. Others give the saved answers with another `updated` date (January or May
2027), or without it, to stand for AMECO's later updates, which do not exist yet.
