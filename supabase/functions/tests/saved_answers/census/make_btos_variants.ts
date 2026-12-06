// Makes the trimmed and derived Business Trends and Outlook Survey (BTOS)
// files from the two real ones. Run from this folder:
//   deno run --allow-read --allow-write make_btos_variants.ts <path to "AI Core Questions.xlsx" of the same day>
// See README.md for what each file stands for.
import { CELL, type Edit, rewrite, ROW, then } from "./write_xlsx.ts";

/** The sheet of answers, first in both files: "Response Estimates" and "National Estimates". */
const ANSWERS = "xl/worksheets/sheet1.xml";

/** Keeps the column names (row 1) and the rows of question 7, AI use: a smaller file with the same layout. */
const onlyAiUse: Edit = (xml) =>
  xml.replace(ROW, (row, n) => n === "1" || /^<row r="\d+"[^>]*><c r="A\d+"[^>]*><v>7<\/v>/.test(row) ? row : "");

/** Leaves out every cell of one column, as if the cycle it holds had never been written. */
const withoutColumn = (letter: string): Edit => (xml) =>
  xml.replace(CELL, (cell, column) => column === letter ? "" : cell);

/** Keeps columns A to D (the question and its answers), and no cycle. */
const noCycles: Edit = (xml) => xml.replace(CELL, (cell, column) => column.length === 1 && column <= "D" ? cell : "");

/** Replaces a text that must be there, so a file that changed cannot quietly give an unchanged copy. */
const replacing = (text: string | RegExp, by: string): Edit => (xml) => {
  const edited = xml.replace(text, by);
  if (edited === xml) throw new Error(`${text} is not in the sheet`);
  return edited;
};

/** Empties a sheet, keeping it in the workbook. */
const emptied: Edit = (xml) => xml.replace(/<sheetData>[\s\S]*<\/sheetData>/, "<sheetData />");

/** Empties the current file's sheets other than the answers (2 to 6), for the small files. */
const otherSheetsEmptied = Object.fromEntries([2, 3, 4, 5, 6].map((n) => [`xl/worksheets/sheet${n}.xml`, emptied]));

/** Empties the archived file's sheets other than the answers (2 to 16), for the small files. */
const originalOtherSheetsEmptied = Object.fromEntries(
  Array.from({ length: 15 }, (_, i) => [`xl/worksheets/sheet${i + 2}.xml`, emptied]),
);

const NATIONAL = "National_2026-12-06.xlsx";
const ORIGINAL = "ai_core_questions_2026-12-06.xlsx";
const original = Deno.args[0];
if (!original) throw new Error('Give the path of the same day\'s "AI Core Questions.xlsx".');

// The archived file of the original question, trimmed: the State, Sector,
// Subsector, Employment size and MSA sheets (3 to 14) emptied, 13 MB of
// sheets the Series does not read.
await rewrite(
  original,
  ORIGINAL,
  Object.fromEntries(Array.from({ length: 12 }, (_, i) => [`xl/worksheets/sheet${i + 3}.xml`, emptied])),
);

// The current file as the Census Bureau gave it before its release of
// 3 December 2026: the cycle of 16 November 2026 (202624, column E) left out.
await rewrite(NATIONAL, "other/National_without_2026-11-16.xlsx", { [ANSWERS]: withoutColumn("E") });
// The question and its answers, no cycle: the answers for a test about another Series.
await rewrite(NATIONAL, "other/National_no_cycles.xlsx", { ...otherSheetsEmptied, [ANSWERS]: then(onlyAiUse, noCycles) });
await rewrite(ORIGINAL, "other/ai_core_questions_no_cycles.xlsx", { ...originalOtherSheetsEmptied, [ANSWERS]: then(onlyAiUse, noCycles) });
// The question written as it was before the Census Bureau called AI "Super Intelligence".
await rewrite(NATIONAL, "other/National_question_reworded.xlsx", { ...otherSheetsEmptied,
  [ANSWERS]: then(
    onlyAiUse,
    replacing(/Super Intelligence or SI \(formerly referred to as Artificial Intelligence or AI\)/g, "Artificial Intelligence (AI)"),
  ),
});
// The share for the cycle of 2 November 2026 (202623, F16) replaced by "S", the mark of a suppressed figure.
await rewrite(NATIONAL, "other/National_text_for_a_share.xlsx", { ...otherSheetsEmptied,
  [ANSWERS]: then(onlyAiUse, replacing(/(<c r="F16"[^>]*><is><t>)[^<]*</, "$1S<")),
});
// The original question's last cycle (202520, column E) named 202524, the current file's first.
await rewrite(ORIGINAL, "other/ai_core_questions_cycle_in_both_files.xlsx", { ...originalOtherSheetsEmptied,
  [ANSWERS]: then(onlyAiUse, replacing(/(<c r="E1"[^>]*><is><t>)202520</, "$1202524<")),
});
