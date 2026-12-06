# Saved Census Bureau answers

Files of the US Census Bureau's construction spending (Value of Construction Put in Place,
`www.census.gov/construction/c30/xlsx/<file>`), used by the tests in place of the live Publisher. They are Excel files
(.xlsx); the harness gives them by the file's name in the request (`privsatime.xlsx`).

- `privsatime_2026-12-01.xlsx`: private construction, seasonally adjusted annual rate, as the Census Bureau gave it on
  6 December 2026 (its release of 1 December 2026, with figures up to October 2026). Downloaded with `curl`, no key
  needed, and saved unchanged (about 200 KB, not trimmed: the tests then read the whole real file).

The files in `other/` are made from it, and from the same day's file of values not seasonally adjusted
(`privtime.xlsx`), by `make_variants.ts`: run `deno run --allow-read --allow-write make_variants.ts <path to
privtime.xlsx>` in this folder. The script (with `write_xlsx.ts`, shared with `make_btos_variants.ts`) edits the sheet's XML as text, so all it does not touch stays as the Census Bureau wrote it. Except the first,
they keep only rows 1 to 10 and columns A to L (the title, the unit, the column names and six months, up to "Data
center" and two columns after it), which is enough for what they stand for:

- `other/privsatime_without_october_2026.xlsx`: the real file with October 2026's row left out, standing for the
  Census Bureau's file before that month's release. The Census Bureau keeps no earlier releases of the file online, and
  the web archive could not be reached from the cloud session, so the real earlier file could not be saved.
- `other/privsatime_no_months.xlsx`: the title, the unit and the column names, no month. The harness gives it for a
  test about another Series, so the data-centre Series stays quiet.
- `other/privtime_2026-12-01.xlsx`: the Census Bureau's real file of values **not** seasonally adjusted. Same layout,
  another title: it stands for the Census Bureau changing what the file holds.
- `other/privsatime_column_renamed.xlsx`: "Data center" renamed "Data centers".
- `other/privsatime_month_written_differently.xlsx`: October 2026 written "October 2026p" instead of "Oct-26p".
- `other/privsatime_text_for_a_figure.xlsx`: September 2026's data-centre figure replaced by the text "(S)". No
  construction spending file of 6 December 2026 holds a text in place of a figure; this stands for one that would.
- `other/privsatime_blank_row_among_months.xlsx`: August 2026's row emptied, so a blank row cuts the months in two.
- `other/privsatime_figure_missing.xlsx`: September 2026's data-centre cell left empty, between two months with a
  figure.

## Business Trends and Outlook Survey (BTOS)

Files of the Census Bureau's survey of businesses (`www.census.gov/hfp/btos/downloads/<file>`), for the share of US
firms using AI (`census_btos_test.ts`). The harness gives them by the file's name in the request (`National.xlsx`,
`AI Core Questions.xlsx`).

- `National_2026-12-06.xlsx`: the current national file (`National.xlsx`), as the Census Bureau gave it on 6 December
  2026 (its release of 3 December 2026, with cycles up to the one starting on 16 November 2026). Downloaded with
  `curl`, no key needed, and saved unchanged (about 100 KB).
- `ai_core_questions_2026-12-06.xlsx`: the archived file of the original AI question (`AI Core Questions.xlsx`),
  downloaded the same day, trimmed by `make_btos_variants.ts`: its State, Sector, Subsector, Employment size and MSA
  sheets are emptied (13 MB of sheets the Series does not read); the "National Estimates" sheet is as the Census
  Bureau wrote it.

The files in `other/` whose names start with `National_` or `ai_core_questions_` are made from them by
`make_btos_variants.ts`: run `deno run --allow-read --allow-write make_btos_variants.ts <path to "AI Core
Questions.xlsx">` in this folder. Except the first, they keep only the column names and the rows of the AI-use
question, and empty the other sheets:

- `other/National_without_2026-11-16.xlsx`: the real current file with the cycle of 16 November 2026 (column E) left
  out, standing for the file before the release of 3 December 2026. The Census Bureau keeps no earlier releases online.
- `other/National_no_cycles.xlsx` and `other/ai_core_questions_no_cycles.xlsx`: the question and its answers, no
  cycle. The harness gives them for tests about other Series, so the AI-use Series stays quiet.
- `other/National_question_reworded.xlsx`: the question written "Artificial Intelligence (AI)" instead of "Super
  Intelligence or SI (formerly referred to as Artificial Intelligence or AI)", as it read before the Census Bureau's
  renaming.
- `other/National_text_for_a_share.xlsx`: the share of the cycle of 2 November 2026 replaced by "S", the Census
  Bureau's mark of a suppressed figure (it appears in the State sheets, not the national one).
- `other/ai_core_questions_cycle_in_both_files.xlsx`: the original question's last cycle (202520) renamed 202524, the
  current file's first, so both files give a figure for the same cycle.

## Answers not saved

Some tests also give answers that are not in this folder: a web page in place of the file, an error status, or the
Census Bureau out of reach. They stand for the Census Bureau going wrong, so there is no real answer to save.
