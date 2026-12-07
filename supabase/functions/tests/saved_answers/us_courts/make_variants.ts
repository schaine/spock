// Makes the derived US Courts answers in other/ from the real files and
// pages. Run from this folder:
//   deno run --allow-read --allow-write make_variants.ts
// See README.md for what each file stands for.
import { rewrite } from "../census/write_xlsx.ts";

const STRINGS = "xl/sharedStrings.xml";
const SEPTEMBER_2026 = "files/document/bf_f2.3_0930.2026.xlsx";

// The quarter to 31 December 2026, as US Courts would publish it: September's
// file and page with the quarter's end, in the title and the file's name, moved to December.
await rewrite(SEPTEMBER_2026, "other/bf_f2.3_1231.2026.xlsx", {
  [STRINGS]: (xml) => xml.replaceAll("September 30, 2026", "December 31, 2026"),
});
const page = await Deno.readTextFile("pages/f-2-three-months_2026-09-30.html");
await Deno.writeTextFile(
  "other/f-2-three-months_2026-12-31.html",
  page.replaceAll("September 30, 2026", "December 31, 2026").replaceAll("0930.2026", "1231.2026"),
);

// "Nonbusiness" renamed "Consumer": the file no longer says which column holds the other cases.
await rewrite(SEPTEMBER_2026, "other/bf_f2.3_0930.2026_nonbusiness_renamed.xlsx", {
  [STRINGS]: (xml) => xml.replace("<t>Nonbusiness</t>", "<t>Consumer</t>"),
});
