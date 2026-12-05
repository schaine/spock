# Saved SEC answers

Answers of the SEC's EDGAR API for one figure of one company over time
(`data.sec.gov/api/xbrl/companyconcept/CIK<10-digit CIK>/us-gaap/<tag>.json`), used by the tests in place of the live
Publisher.

- `<CIK>.<tag>.json`, one per hyperscaler (7), such as `789019.PaymentsToAcquirePropertyPlantAndEquipment.json`: every
  figure the company filed under its tag, as the SEC gave it on 1 December 2026. They are `SEC_FULL_HISTORIES` in
  `harness.ts`, which finds each one by that name. The tests also give CoreWeave's "before its latest filing"
  (`{ withoutLatest: "..." }` in `harness.ts`): the same answer without the figures of its latest filing, its report
  for 2026 Q3 filed on 12 November 2026. About 130 KB in all.

- `1769628.RevenueFromContractWithCustomerExcludingAssessedTax.json` and `1769628.OperatingIncomeLoss.json`:
  CoreWeave's revenue and operating income (Indicators 25 and 26), as the SEC gave them on 5 December 2026, made the
  same way. Picked up by `SEC_FULL_HISTORIES` too. About 8 KB.

Anthropic has filed no machine-readable figures yet: on 5 December 2026 the SEC answered 404 ("NoSuchKey") for both
its tags, which the tests give as `NOT_FILED_YET` in `ai_model_companies_test.ts`. Its first report does not exist
yet either, so the test writes that answer itself (`FIRST_REPORT`), in the shape of CoreWeave's.

How they were made, on 2026-12-01: downloaded with `curl` from the API, which needs no key, and saved unchanged. They
are not trimmed, so that the tests load each company's full history. The request declared a User-Agent naming the
program but no contact email: the Owner's email must never be written in this repository (decision 3 of
`docs/research/starter-indicators.md`).

What they hold, and what the collector must handle:

- Each filing repeats earlier periods, sometimes with a revised figure (Meta's 2021 Q1: 4,272 million dollars filed
  in 2021, 4,303 in 2022) or rounded differently (CoreWeave's 2025 figures, to the thousand in 2025 and to the million
  in 2026). The latest filed counts.
- Some companies file the quarter alone (Microsoft, Amazon, Oracle's first quarter), others only the year so far
  (Meta, Alphabet, CoreWeave, Nvidia), so their quarters are worked out by subtraction.
- Amazon also files the twelve months to each quarter's end, which is neither a quarter nor a year so far.
- Nvidia filed nothing under its tag for some quarters of 2020 to 2022: those quarters stay empty.

An SEC Series a test does not name gets an answer written by `harness.ts`: no figures, so that it stays quiet and the
test only sees the Series it is about. The SEC's refusal (403) given by some tests stands for the SEC going wrong, so
there is no real answer to save.
