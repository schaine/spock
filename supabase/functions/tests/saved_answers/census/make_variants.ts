// Makes the derived Census Bureau answers in other/ from the two real files.
// Run from this folder:
//   deno run --allow-read --allow-write make_variants.ts <path to privtime.xlsx of the same day>
// See README.md for what each file stands for.
import { CELL, type Edit, rewrite as rewriteFiles, ROW, then } from "./write_xlsx.ts";

const SHEET = "xl/worksheets/sheet1.xml";
const STRINGS = "xl/sharedStrings.xml";

const unchanged: Edit = (xml) => xml;

/** Writes a copy of `source` at `target`, with the sheet's and the shared texts' XML edited. */
const rewrite = (source: string, target: string, sheet: Edit = unchanged, strings: Edit = unchanged) =>
  rewriteFiles(source, target, { [SHEET]: sheet, [STRINGS]: strings });

/** Keeps rows 1 to `lastRow` and columns A to `lastColumn`: a smaller file with the same layout. */
const keepRows = (lastRow: number, lastColumn = "L"): Edit => (xml) =>
  xml.replace(ROW, (row, n) => Number(n) <= lastRow ? row : "")
    .replace(CELL, (cell, column) => column.length === 1 && column <= lastColumn ? cell : "");

/** Leaves out one row and moves the rows below it up, as if it had never been written. */
const withoutRow = (number: number): Edit => (xml) =>
  xml.replace(ROW, (row, n) => Number(n) === number ? "" : row)
    .replace(/<row r="(\d+)"/g, (tag, n) => Number(n) < number ? tag : `<row r="${Number(n) - 1}"`)
    .replace(/<c r="([A-Z]+)(\d+)"/g, (tag, column, n) => Number(n) < number ? tag : `<c r="${column}${Number(n) - 1}"`);

// --- The files.

const REAL = "privsatime_2026-12-01.xlsx";
const privtime = Deno.args[0];
if (!privtime) throw new Error("Give the path of the same day's privtime.xlsx.");

// The file as the Census Bureau gave it before October 2026's figures (row 5).
await rewrite(REAL, "other/privsatime_without_october_2026.xlsx", withoutRow(5));
// The title and column names only, no month: the answer for a test about another Series.
await rewrite(REAL, "other/privsatime_no_months.xlsx", keepRows(4));
// The same day's file of values not seasonally adjusted, under the expected name.
await rewrite(privtime, "other/privtime_2026-12-01.xlsx", keepRows(10));
// "Data center" renamed "Data centers".
await rewrite(
  REAL,
  "other/privsatime_column_renamed.xlsx",
  keepRows(10),
  (s) => s.replace("<t>Data center</t>", "<t>Data centers</t>"),
);
// October 2026 written "October 2026p" instead of "Oct-26p" (its "p", for preliminary, is a superscript run).
await rewrite(
  REAL,
  "other/privsatime_month_written_differently.xlsx",
  keepRows(10),
  (s) => s.replace("<t>Oct-26</t></r>", "<t>October 2026</t></r>"),
);
// September 2026's data-centre figure replaced by the text "(S)".
await rewrite(
  REAL,
  "other/privsatime_text_for_a_figure.xlsx",
  then(
    keepRows(10),
    (x) => x.replace(/<c r="J6" s="4"><v>\d+<\/v><\/c>/, '<c r="J6" s="4" t="inlineStr"><is><t>(S)</t></is></c>'),
  ),
);
// August 2026's row (7) emptied, as if a blank row cut the months in two.
await rewrite(
  REAL,
  "other/privsatime_blank_row_among_months.xlsx",
  then(keepRows(10), (x) => x.replace(ROW, (row, n) => n === "7" ? "" : row)),
);
// September 2026's data-centre cell (J6) left empty, between October's and August's figures.
await rewrite(
  REAL,
  "other/privsatime_figure_missing.xlsx",
  then(keepRows(10), (x) => x.replace(/<c r="J6" s="4"><v>\d+<\/v><\/c>/, "")),
);
