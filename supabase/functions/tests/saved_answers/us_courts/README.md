# Saved US Courts answers

Files and pages of US Courts' table F-2 (business and nonbusiness bankruptcy cases filed in each quarter), used by
`us_courts_test.ts` in place of the live Publisher. The harness gives them by their path at `www.uscourts.gov`.

- `files/`: every quarter's Excel file the Series' options list, from the quarter to 31 March 2001 to the quarter to
  30 September 2026, as US Courts gave them on 7 December 2026, saved unchanged under their path below
  `www.uscourts.gov/sites/default/files/` (101 files, about 3.7 MB, not trimmed: each holds one quarter, so the tests
  read every real file once). Each was found on its quarter's page
  (`www.uscourts.gov/data-news/data-tables/<year>/<month>/<day>/bankruptcy-filings/f-2-three-months`) and downloaded
  with `curl`, no key needed. Up to June 2016 they are in the old Excel format (.xls), then in the current one
  (.xlsx). Unless a test says otherwise, the harness gives these files for every night, so the Series loads its real
  history in every test; tests about other Series leave its Update log lines out (`withoutUsCourtsAndBlsLines`).
- `pages/f-2-three-months_2026-09-30.html` and `pages/f-2-three-months_2004-12-31.html`: the real pages of the
  quarters to 30 September 2026 (a PDF document and an Excel file) and to 31 December 2004 (a PDF document only),
  downloaded the same day and trimmed to their title and their download links (about 225 KB of menus and footer
  removed).

The files in `other/` are made from them by `make_variants.ts` (run `deno run --allow-read --allow-write
make_variants.ts` in this folder), which edits the Excel files' XML as text with `../census/write_xlsx.ts`, so all
it does not touch stays as US Courts wrote it:

- `other/bf_f2.3_1231.2026.xlsx` and `other/f-2-three-months_2026-12-31.html`: the September 2026 file and page with
  the quarter's end moved to 31 December 2026, standing for US Courts' release of that quarter, which is not out
  yet. Its figures are September's.
- `other/bf_f2.3_0930.2026_nonbusiness_renamed.xlsx`: the September 2026 file with its "Nonbusiness" column renamed
  "Consumer".

## Answers not saved

Some tests also give answers that are not in this folder: an error status, or a page for a quarter that does not
exist yet (US Courts answers 404). They stand for US Courts going wrong, or not having published yet, so there is no
real answer to save.
