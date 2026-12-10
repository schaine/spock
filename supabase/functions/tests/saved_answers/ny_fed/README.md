# Saved New York Fed answers

The chart data file of the New York Fed's Survey of Consumer Expectations
(`www.newyorkfed.org/medialibrary/interactives/sce/sce/downloads/data/frbny-sce-data.xlsx`),
used by `ny_fed_test.ts` in place of the live Publisher. It is an Excel file
(.xlsx); the harness gives it by the file's name in the request
(`frbny-sce-data.xlsx`).

- `frbny-sce-data_2026-12-10.xlsx`: the file as the New York Fed gave it on
  10 December 2026, with months up to November 2026. Downloaded with `curl`,
  no key needed, and trimmed by `make_variants.ts`: its 39 sheets of other
  measures and of breakdowns by age, income and education are emptied (1.2 MB
  the Series does not read). The sheets "Disclaimer", "License", "Notes" and
  "Unemployment Expectations" are as the New York Fed wrote them.

The files in `other/` are made from it by `make_variants.ts`: run
`deno run --allow-read --allow-write make_variants.ts <path to frbny-sce-data.xlsx>`
in this folder. The script (with `../census/write_xlsx.ts`) edits the sheet's
XML as text, so all it does not touch stays as the New York Fed wrote it.

- `other/frbny-sce-data_without_november_2026.xlsx`: November 2026's row left
  out, standing for the file before that month's release. The New York Fed
  keeps no earlier version of the file online.
- `other/frbny-sce-data_no_months.xlsx`: the source line, the title and the
  measure's name, no month. The harness gives it for tests about other
  Series, so this Series stays quiet.
- `other/frbny-sce-data_measure_renamed.xlsx`: the measure named "Median
  probability..." instead of "Mean probability...", standing for the New York
  Fed giving another measure in the sheet.
- `other/frbny-sce-data_text_for_a_value.xlsx`: October 2026's value replaced
  by the text "n/a". No file of 10 December 2026 holds a text in place of a
  value; this stands for one that would.
- `other/frbny-sce-data_month_missing.xlsx`: May 2026's row left out, so the
  months jump from April to June 2026.
- `other/frbny-sce-data_value_missing.xlsx`: May 2026's value left out, its
  month kept.

## Answers not saved

Some tests also give answers that are not in this folder: a web page in place
of the file, an error status, or the New York Fed out of reach. They stand for
the New York Fed going wrong, so there is no real answer to save.
