# Saved Census Bureau answers

Files of the US Census Bureau's construction spending (Value of Construction Put in Place,
`www.census.gov/construction/c30/xlsx/<file>`), used by the tests in place of the live Publisher. They are Excel files
(.xlsx); the harness gives them by the file's name in the request (`privsatime.xlsx`).

- `privsatime_2026-12-01.xlsx`: private construction, seasonally adjusted annual rate, as the Census Bureau gave it on
  6 December 2026 (its release of 1 December 2026, with figures up to October 2026). Downloaded with `curl`, no key
  needed, and saved unchanged (about 200 KB, not trimmed: the tests then read the whole real file).

The files in `other/` are made from it, and from the same day's file of values not seasonally adjusted
(`privtime.xlsx`), by `make_variants.ts`: run `deno run --allow-read --allow-write make_variants.ts <path to
privtime.xlsx>` in this folder. The script edits the sheet's XML as text, so all it does not touch stays as the Census Bureau wrote it. Except the first,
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

Some tests also give answers that are not in this folder: a web page in place of the file, an error status, or the
Census Bureau out of reach. They stand for the Census Bureau going wrong, so there is no real answer to save.
