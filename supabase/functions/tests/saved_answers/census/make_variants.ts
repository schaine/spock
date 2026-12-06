// Makes the derived Census Bureau answers in other/ from the two real files.
// Run from this folder:
//   deno run --allow-read --allow-write make_variants.ts <path to privtime.xlsx of the same day>
// See README.md for what each file stands for. Edits the sheet's XML as
// text, so everything the edit does not touch stays exactly as the Census
// Bureau wrote it.
import { unzip } from "../../../_shared/collectors/xlsx.ts";

const SHEET = "xl/worksheets/sheet1.xml";
const STRINGS = "xl/sharedStrings.xml";
const ROW = /<row r="(\d+)"[^>]*?(?:\/>|>[\s\S]*?<\/row>)/g;
const CELL = /<c r="([A-Z]+)(\d+)"[^>]*?(?:\/>|>[\s\S]*?<\/c>)/g;

type Edit = (xml: string) => string;
const unchanged: Edit = (xml) => xml;

/** Writes a copy of `source` at `target`, with the sheet's and the shared texts' XML edited. */
async function rewrite(source: string, target: string, sheet: Edit = unchanged, strings: Edit = unchanged) {
  const files = unzip(await Deno.readFile(source));
  const written: { name: string; data: Uint8Array<ArrayBuffer> }[] = [];
  for (const [name, read] of files) {
    let data = await read();
    const edit = name === SHEET ? sheet : name === STRINGS ? strings : null;
    if (edit) data = new TextEncoder().encode(edit(new TextDecoder().decode(data)));
    written.push({ name, data });
  }
  await Deno.writeFile(target, await zip(written));
}

/** Keeps rows 1 to `lastRow` and columns A to `lastColumn`: a smaller file with the same layout. */
const keepRows = (lastRow: number, lastColumn = "L"): Edit => (xml) =>
  xml.replace(ROW, (row, n) => Number(n) <= lastRow ? row : "")
    .replace(CELL, (cell, column) => column.length === 1 && column <= lastColumn ? cell : "");

/** Leaves out one row and moves the rows below it up, as if it had never been written. */
const withoutRow = (number: number): Edit => (xml) =>
  xml.replace(ROW, (row, n) => Number(n) === number ? "" : row)
    .replace(/<row r="(\d+)"/g, (tag, n) => Number(n) < number ? tag : `<row r="${Number(n) - 1}"`)
    .replace(/<c r="([A-Z]+)(\d+)"/g, (tag, column, n) => Number(n) < number ? tag : `<c r="${column}${Number(n) - 1}"`);

const then = (...edits: Edit[]): Edit => (xml) => edits.reduce((text, edit) => edit(text), xml);

// --- A zip archive, written as the zip format says (APPNOTE.TXT): each file
// compressed, then a table of contents.

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function crc32(data: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of data) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

async function deflate(data: Uint8Array<ArrayBuffer>): Promise<Uint8Array> {
  const stream = new Blob([data]).stream().pipeThrough(new CompressionStream("deflate-raw"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

async function zip(files: { name: string; data: Uint8Array<ArrayBuffer> }[]): Promise<Uint8Array> {
  const parts: Uint8Array[] = [];
  const contents: Uint8Array[] = [];
  let offset = 0;
  for (const { name, data } of files) {
    const nameBytes = new TextEncoder().encode(name);
    const compressed = await deflate(data);
    const crc = crc32(data);
    // Version 2.0, deflate, dated 1 January 1980 like the Census Bureau's own files.
    const fields = (header: DataView, at: number) => {
      header.setUint16(at, 20, true);
      header.setUint16(at + 4, 8, true);
      header.setUint16(at + 8, 0x21, true);
      header.setUint32(at + 10, crc, true);
      header.setUint32(at + 14, compressed.length, true);
      header.setUint32(at + 18, data.length, true);
      header.setUint16(at + 22, nameBytes.length, true);
    };
    const local = new Uint8Array(30 + nameBytes.length);
    const localView = new DataView(local.buffer);
    localView.setUint32(0, 0x04034b50, true);
    fields(localView, 4);
    local.set(nameBytes, 30);
    const entry = new Uint8Array(46 + nameBytes.length);
    const entryView = new DataView(entry.buffer);
    entryView.setUint32(0, 0x02014b50, true);
    entryView.setUint16(4, 20, true);
    fields(entryView, 6);
    entryView.setUint32(42, offset, true);
    entry.set(nameBytes, 46);
    parts.push(local, compressed);
    contents.push(entry);
    offset += local.length + compressed.length;
  }
  const size = contents.reduce((total, entry) => total + entry.length, 0);
  const end = new Uint8Array(22);
  const endView = new DataView(end.buffer);
  endView.setUint32(0, 0x06054b50, true);
  endView.setUint16(8, files.length, true);
  endView.setUint16(10, files.length, true);
  endView.setUint32(12, size, true);
  endView.setUint32(16, offset, true);
  const all = [...parts, ...contents, end];
  const archive = new Uint8Array(all.reduce((total, part) => total + part.length, 0));
  let at = 0;
  for (const part of all) {
    archive.set(part, at);
    at += part.length;
  }
  return archive;
}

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
// September 2026's data-centre figure replaced by "(S)", the Census Bureau's mark for a figure it withholds.
await rewrite(
  REAL,
  "other/privsatime_value_withheld.xlsx",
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
