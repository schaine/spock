# Saved ECB answers

Answers of the ECB's data API (`data-api.ecb.europa.eu/service/data/<dataset>/<key>`, CSV), used by the tests in
place of the live Publisher.

- `<dataset>.<key>.csv`, one per ECB Series collected (5), such as `CISS.D.US.Z0Z.4F.EC.SS_CIN.IDX.csv`: the Series'
  full history as the ECB gave it on 30 November 2026, for exactly the request the collector sends
  (`format=csvdata&detail=dataonly`). They are `ECB_FULL_HISTORIES` in `harness.ts`, which finds each one by that
  name. The tests also give them "before the latest release" (`{ withoutLatest: "..." }` in `harness.ts`, or
  `withoutLast` in `ecb_test.ts` for two days): the same answer without its last periods. About 3.1 MB in all, almost
  all of it the three daily financial stress Series (12,000 days each).

How they were made, on 2026-11-30: downloaded with `curl` from the API, which needs no key, and saved unchanged. They
are not trimmed, so that the tests load each Series' full history. France's financial stress index lists the days
from 2 January 1980 to 1 February 1985 with no value; its first value is 4 February 1985.

The ECB sends every value at a computer's full precision (`0.010021279089799977`). The decimals of each Series in
`supabase/migrations/20261130120000_ecb_series.sql` come from the ECB's own `DECIMALS` note, read the same day without
`detail=dataonly`.

- `2026-12-10/`, one per financial stress Series: its days from 2 November 2026 to 8 December 2026 as the ECB gave
  them on 10 December 2026 (`format=csvdata&detail=dataonly&startPeriod=2026-11-02`), downloaded with `curl` and saved
  unchanged. The ECB gave those days again and corrected some of them: 18 for the United States, 6 for France and 18
  for the member states using the euro, of which 3 and 13 change only decimals past the index's 4. `ecb_test.ts`
  (`tenDecember`) gives them after the 30 November answer's days before 2 November, to stand for the ECB's answer of
  10 December. The ECB also changed older days by then; trimming to November leaves those out, so the tests see only the
  days it gives again with each release.

An ECB Series a test does not name gets an answer written by `harness.ts`: the column names only, no values, so that
it stays quiet and the test only sees the Series it is about.

Some tests also give ECB answers that are not in this folder: an error status with the explanation the ECB sends along
(copied, shortened, from a real one for an unknown key), the ECB out of reach, or France's answer given for the United
States, to stand for an answer holding another Series. They stand for the ECB going wrong, so there is no real answer
to save.
