// Makes the trimmed and derived New York Fed files from the real chart data
// file of the Survey of Consumer Expectations. Run from this folder:
//   deno run --allow-read --allow-write make_variants.ts <path to frbny-sce-data.xlsx>
// See README.md for what each file stands for.
import { CELL, type Edit, rewrite, ROW } from "../census/write_xlsx.ts";

/** The sheet "Unemployment Expectations", the 23rd of the workbook's 43. */
const UNEMPLOYMENT = "xl/worksheets/sheet23.xml";

/** Kept as the New York Fed wrote them: Disclaimer, License, Notes, and the Series' sheet. */
const KEPT = new Set([1, 2, 3, 23]);

/** Empties a sheet, keeping it in the workbook. */
const emptied: Edit = (xml) => xml.replace(/<sheetData>[\s\S]*<\/sheetData>/, "<sheetData />");

/** Empties every sheet the Series does not read (1.2 MB of other measures and breakdowns by age, income...). */
const otherSheetsEmptied = Object.fromEntries(
  Array.from({ length: 43 }, (_, i) => i + 1).filter((n) => !KEPT.has(n))
    .map((n) => [`xl/worksheets/sheet${n}.xml`, emptied]),
);

/** Replaces a text that must be there, so a file that changed cannot quietly give an unchanged copy. */
const replacing = (text: string | RegExp, by: string): Edit => (xml) => {
  const edited = xml.replace(text, by);
  if (edited === xml) throw new Error(`${text} is not in the sheet`);
  return edited;
};

/** Leaves out rows, as if the months they hold had never been written. */
const withoutRows = (leftOut: (row: number) => boolean): Edit => (xml) =>
  xml.replace(ROW, (row, n) => leftOut(Number(n)) ? "" : row);

/** Edits one cell. */
const cell = (reference: string, edit: (cell: string) => string): Edit => (xml) => {
  let found = false;
  const edited = xml.replace(CELL, (c, column, row) => {
    if (`${column}${row}` !== reference) return c;
    found = true;
    const changed = edit(c);
    if (changed === c) throw new Error(`${reference} is not as expected: ${c}`);
    return changed;
  });
  if (!found) throw new Error(`${reference} is not in the sheet`);
  return edited;
};

const source = Deno.args[0];
if (!source) throw new Error("Give the path of the New York Fed's frbny-sce-data.xlsx.");
const SAVED = "frbny-sce-data_2026-12-10.xlsx";

await rewrite(source, SAVED, otherSheetsEmptied);

// Rows 5 to 166 hold June 2013 to November 2026, one month a row. Each file
// names the parts it edits: the Series' sheet, or the workbook's shared texts.
const variants: Record<string, Record<string, Edit>> = {
  // The file before the release of November 2026's survey.
  "other/frbny-sce-data_without_november_2026.xlsx": { [UNEMPLOYMENT]: withoutRows((n) => n === 166) },
  // The credit line, the title and the column name, no month: the answer for a test about another Series.
  "other/frbny-sce-data_no_months.xlsx": { [UNEMPLOYMENT]: withoutRows((n) => n >= 5) },
  // The column renamed as another figure would be: the median, not the mean. Its
  // name is a shared text, kept once for the whole workbook.
  "other/frbny-sce-data_column_renamed.xlsx": {
    "xl/sharedStrings.xml": replacing(
      ">Mean probability that the U.S. unemployment rate will be higher one year from now<",
      ">Median probability that the U.S. unemployment rate will be higher one year from now<",
    ),
  },
  // October 2026's value written as a text.
  "other/frbny-sce-data_text_for_a_value.xlsx": {
    [UNEMPLOYMENT]: cell("B165", (c) => c.replace(/^<c r="B165"([^>]*)><v>[^<]*<\/v><\/c>$/, '<c r="B165"$1 t="inlineStr"><is><t>n/a</t></is></c>')),
  },
  // May 2026's row left out, so the months jump from April to June.
  "other/frbny-sce-data_month_missing.xlsx": { [UNEMPLOYMENT]: withoutRows((n) => n === 160) },
  // May 2026's value left out, its month kept.
  "other/frbny-sce-data_value_missing.xlsx": { [UNEMPLOYMENT]: cell("B160", (c) => c.replace(/<v>[^<]*<\/v>/, "")) },
};

for (const [file, edits] of Object.entries(variants)) {
  await rewrite(SAVED, file, { ...otherSheetsEmptied, ...edits });
}
