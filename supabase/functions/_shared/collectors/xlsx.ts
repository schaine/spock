// Reads the cells of an Excel file (.xlsx), for Publishers that give their
// figures only as one (the Census Bureau). An .xlsx file is a zip archive of
// XML files: the workbook lists the sheets, each sheet holds its cells, and
// most texts are kept once in a shared list. Formats:
// https://pkware.cachefly.net/webdocs/casestudies/APPNOTE.TXT (zip) and
// ECMA-376 Part 1, §18.2 and §18.3 (workbook and sheet XML).
// Written here rather than taken from a library: only cell texts and numbers
// are needed, and the platform's own `DecompressionStream` unzips.

/** One cell: a number, or a text. Empty cells are left out. */
export type Cell = number | string;

/** A sheet's rows, by row number (1 for the first), each mapping a column letter ("A") to its cell. */
export type Rows = Map<number, Map<string, Cell>>;

/** A cell as one line of text, as a person reads it: line breaks and repeated spaces are spacing. */
export const plain = (cell: Cell | undefined) => String(cell ?? "").replace(/\s+/g, " ").trim();

/** Why the file could not be read. */
export class NotAnExcelFile extends Error {}

/** The rows of the workbook's only sheet. Throws `NotAnExcelFile` if it is not one, or holds several sheets. */
export async function readOnlySheet(bytes: Uint8Array<ArrayBuffer>): Promise<Rows> {
  const workbook = await openWorkbook(bytes);
  if (workbook.sheetNames.length !== 1) {
    throw new NotAnExcelFile(`it holds ${workbook.sheetNames.length} sheets, not one`);
  }
  return await workbook.sheet(workbook.sheetNames[0]);
}

/** A workbook whose sheets are read by name, each only when asked for. */
export interface Workbook {
  /** The sheets' names, in the workbook's order. */
  sheetNames: string[];
  /** The rows of the sheet of this name. Throws `NotAnExcelFile` if there is none. */
  sheet(name: string): Promise<Rows>;
}

/** Opens an Excel file. Throws `NotAnExcelFile` if it is not one. */
export async function openWorkbook(bytes: Uint8Array<ArrayBuffer>): Promise<Workbook> {
  const files = unzip(bytes);
  const read = async (name: string) => {
    const entry = files.get(name);
    if (!entry) throw new NotAnExcelFile(`it has no ${name}`);
    return new TextDecoder().decode(await entry());
  };

  const workbook = await read("xl/workbook.xml");
  const sheets = [...workbook.matchAll(/<sheet\b[^>]*>/g)].map((m) => ({
    name: unescape(attribute(m[0], "name") ?? ""),
    id: attribute(m[0], "r:id"),
  }));
  const links = [...(await read("xl/_rels/workbook.xml.rels")).matchAll(/<Relationship\b[^>]*>/g)].map((m) => m[0]);
  let shared: string[] | undefined;

  return {
    sheetNames: sheets.map((s) => s.name),
    async sheet(name) {
      const found = sheets.find((s) => s.name === name);
      if (!found) throw new NotAnExcelFile(`it has no sheet named "${name}"`);
      const link = links.find((tag) => attribute(tag, "Id") === found.id);
      const target = link && attribute(link, "Target");
      if (!target) throw new NotAnExcelFile(`its sheet "${name}" cannot be found`);
      const sheetPath = target.startsWith("/") ? target.slice(1) : `xl/${target}`;
      shared ??= files.has("xl/sharedStrings.xml") ? sharedStrings(await read("xl/sharedStrings.xml")) : [];
      return cells(await read(sheetPath), shared);
    },
  };
}

function attribute(tag: string, name: string): string | undefined {
  return tag.match(new RegExp(`\\b${name}="([^"]*)"`))?.[1];
}

/** The texts a sheet refers to by position. A text in several styled parts ("Oct-26" and a superscript "p") is joined. */
function sharedStrings(xml: string): string[] {
  return [...xml.matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => textOf(m[1]));
}

/** The text of every `<t>` inside, joined, without the XML escapes. */
function textOf(xml: string): string {
  return [...xml.matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>|<t\b[^>]*\/>/g)].map((m) => unescape(m[1] ?? "")).join("");
}

function unescape(text: string): string {
  return text
    // Excel writes characters XML cannot hold, such as a carriage return, as `_x000D_`.
    .replace(/_x([0-9A-Fa-f]{4})_/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/&(#x[0-9A-Fa-f]+|#\d+|lt|gt|amp|quot|apos);/g, (_, code: string) => {
      if (code.startsWith("#x")) return String.fromCodePoint(parseInt(code.slice(2), 16));
      if (code.startsWith("#")) return String.fromCodePoint(Number(code.slice(1)));
      return ({ lt: "<", gt: ">", amp: "&", quot: '"', apos: "'" } as Record<string, string>)[code];
    });
}

function cells(xml: string, shared: string[]): Rows {
  const rows: Rows = new Map();
  for (const m of xml.matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
    const [, attributes, inner = ""] = m;
    const reference = attribute(attributes, "r")?.match(/^([A-Z]+)(\d+)$/);
    if (!reference) throw new NotAnExcelFile("a cell has no position");
    const type = attribute(attributes, "t") ?? "n";
    const raw = inner.match(/<v>([\s\S]*?)<\/v>/)?.[1];
    let cell: Cell | undefined;
    if (type === "s") {
      cell = raw === undefined ? undefined : shared[Number(raw)];
      if (raw !== undefined && cell === undefined) throw new NotAnExcelFile(`cell ${reference[0]} has no text`);
    } else if (type === "inlineStr") {
      cell = textOf(inner);
    } else if (type === "str") {
      cell = raw === undefined ? undefined : unescape(raw);
    } else if (type === "n") {
      cell = raw === undefined ? undefined : Number(raw);
    } else {
      // A true/false cell or an error ("#N/A"): kept as written, so whoever reads it sees it is not a number.
      cell = raw === undefined ? undefined : `${type}:${unescape(raw)}`;
    }
    if (cell === undefined || cell === "") continue;
    const row = Number(reference[2]);
    if (!rows.has(row)) rows.set(row, new Map());
    rows.get(row)!.set(reference[1], cell);
  }
  return rows;
}

/** The zip archive's files, by name, each unzipped only when asked for. */
export function unzip(bytes: Uint8Array<ArrayBuffer>): Map<string, () => Promise<Uint8Array<ArrayBuffer>>> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  // The archive ends with its table of contents' position, after a comment of up to 65,535 bytes.
  let end = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 22 - 65_535); i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      end = i;
      break;
    }
  }
  if (end < 0) throw new NotAnExcelFile("it is not a zip archive");
  const count = view.getUint16(end + 10, true);
  let at = view.getUint32(end + 16, true);
  const decoder = new TextDecoder();
  const entries = new Map<string, () => Promise<Uint8Array<ArrayBuffer>>>();
  for (let i = 0; i < count; i++) {
    if (at + 46 > bytes.length || view.getUint32(at, true) !== 0x02014b50) {
      throw new NotAnExcelFile("its table of contents is damaged");
    }
    const method = view.getUint16(at + 10, true);
    const size = view.getUint32(at + 20, true);
    const nameLength = view.getUint16(at + 28, true);
    const extraLength = view.getUint16(at + 30, true);
    const commentLength = view.getUint16(at + 32, true);
    const local = view.getUint32(at + 42, true);
    const name = decoder.decode(bytes.subarray(at + 46, at + 46 + nameLength));
    at += 46 + nameLength + extraLength + commentLength;
    entries.set(name, async () => {
      if (local + 30 > bytes.length || view.getUint32(local, true) !== 0x04034b50) {
        throw new NotAnExcelFile(`${name} is damaged`);
      }
      const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
      const data = bytes.subarray(start, start + size);
      if (method === 0) return data.slice();
      if (method !== 8) throw new NotAnExcelFile(`${name} is compressed in an unknown way (${method})`);
      try {
        const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
        return new Uint8Array(await new Response(stream).arrayBuffer());
      } catch {
        throw new NotAnExcelFile(`${name} cannot be unzipped`);
      }
    });
  }
  return entries;
}
