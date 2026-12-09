# Saved BLS answers

Answers of BLS's data service (Public Data API, version 2) for the four OEWS Series of employment in AI-exposed
occupations, used by `bls_test.ts` and `breaks_test.ts` in place of the live Publisher. The harness gives them by
BLS's Series id, the one the collector asks for.

- `OEUN000000000000043000001_2026-12-09.json` (office and administrative support),
  `OEUN000000000000043405101_2026-12-09.json` (customer service representatives),
  `OEUN000000000000027309101_2026-12-09.json` (interpreters and translators) and
  `OEUN000000000000015125201_2026-12-09.json` (software developers): BLS's answers of 9 December 2026, unchanged,
  not trimmed (each is one value). They were asked for at
  `https://api.bls.gov/publicAPI/v2/timeseries/data/<Series id>` without a key: the first with `curl` from a cloud
  session, the other three through a web fetch once that session's keyless daily allowance was used up. Each gives
  May 2025 only and says BLS has no data for 2023 or 2024: the service keeps only the survey's latest year. The
  collector asks with the documented request that carries the key (a POST with the years 2024 to 2026); BLS answers
  it in the same shape.
- `refused_2026-12-09.json`: BLS's real answer the same day when the keyless daily allowance was used up, unchanged.

BLS always has a latest year, so unless a test says otherwise the harness gives these four answers every night,
and tests about other Series leave their Update log lines out (`withoutUsCourtsAndBlsLines`). A request without the
right key gets the refusal above.

Answers written in `bls_test.ts`, not saved: the answers of later years (May 2026 and May 2027, not published yet)
and an answer with no figure, both made from the saved answers with only the figures changed.

The years before May 2025 are not BLS answers: they come from BLS's yearly files, in
`supabase/functions/_shared/collectors/bls_oews_history.ts`.
