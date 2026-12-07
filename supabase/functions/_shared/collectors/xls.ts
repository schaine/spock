// Reads the cells of an Excel file in the format Excel used until 2007
// (.xls), for Publishers whose older files are only in it (US Courts, before
// late 2016). Such a file is a "compound file", a small file system of its
// own, holding a "Workbook" stream of records: the list of sheets, the texts
// kept once in a shared list, then each sheet's cells. Formats: [MS-CFB]
// (compound file) and [MS-XLS] (the records, sections 2.4 and 2.5), both at
// https://learn.microsoft.com/en-us/openspecs/office_file_formats/.
// Only Excel 97 to 2003 files ("BIFF8") are read: older ones are refused.
// Written here rather than taken from a library, like `xlsx.ts`: only cell
// texts and numbers are needed.
import { type Cell, NotAnExcelFile, type Rows, type Workbook } from "./xlsx.ts";

const COMPOUND_FILE = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1];

/** True if the bytes are a compound file, as an .xls file is (an .xlsx file is a zip archive). */
export const isOldExcelFile = (bytes: Uint8Array) => COMPOUND_FILE.every((byte, i) => bytes[i] === byte);

/** Opens an .xls file. Throws `NotAnExcelFile` if it is not one Excel 97 to 2003 can write. */
export function openOldWorkbook(bytes: Uint8Array): Workbook {
  const workbook = damagedAsNotExcel(() => readWorkbook(bytes));
  return {
    sheetNames: workbook.sheetNames,
    sheet: (name) => workbook.sheet(name),
  };
}

/** Runs `read`; a record shorter than its type says (read past its end) is a damaged file, not an unexpected error. */
function damagedAsNotExcel<T>(read: () => T): T {
  try {
    return read();
  } catch (error) {
    if (error instanceof RangeError) throw new NotAnExcelFile("a record is shorter than its type says");
    throw error;
  }
}

function readWorkbook(bytes: Uint8Array): Workbook {
  const stream = workbookStream(bytes);
  const records = [...recordsOf(stream)];
  const bof = records[0];
  if (bof?.type !== BOF || bof.data.length < 4 || view(bof.data).getUint16(0, true) !== BIFF8) {
    throw new NotAnExcelFile("it was written by a version of Excel older than Excel 97");
  }

  const sheets: { name: string; offset: number }[] = [];
  let shared: string[] = [];
  for (let i = 0; i < records.length && records[i].type !== EOF; i++) {
    const { type, data } = records[i];
    if (type === BOUNDSHEET) {
      // Only worksheets (type 0) hold cells; charts and macro sheets are left out.
      if (data[5] === 0) sheets.push({ offset: view(data).getUint32(0, true), name: shortString(data, 6) });
    } else if (type === SST) {
      shared = sharedStrings(records, i);
    }
  }

  return {
    sheetNames: sheets.map((s) => s.name),
    sheet(name) {
      const found = sheets.find((s) => s.name === name);
      if (!found) return Promise.reject(new NotAnExcelFile(`it has no sheet named "${name}"`));
      const start = records.findIndex((r) => r.at === found.offset);
      if (start < 0 || records[start].type !== BOF) {
        return Promise.reject(new NotAnExcelFile(`its sheet "${name}" cannot be found`));
      }
      return Promise.resolve(damagedAsNotExcel(() => cells(records, start, shared)));
    },
  };
}

// The record types read (MS-XLS 2.3).
const BOF = 0x0809;
const EOF = 0x000a;
const BOUNDSHEET = 0x0085;
const SST = 0x00fc;
const CONTINUE = 0x003c;
const LABELSST = 0x00fd;
const LABEL = 0x0204;
const NUMBER = 0x0203;
const RK = 0x027e;
const MULRK = 0x00bd;
const FORMULA = 0x0006;
const STRING = 0x0207;
const SHRFMLA = 0x04bc;
const ARRAY = 0x0221;
const TABLE = 0x0236;
const BIFF8 = 0x0600;

interface BiffRecord {
  type: number;
  data: Uint8Array;
  /** Where the record starts in the stream: the list of sheets points to each sheet's first record by it. */
  at: number;
}

const view = (bytes: Uint8Array) => new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

/** The compound file's "Workbook" stream (MS-CFB 2.2 to 2.6). */
function workbookStream(bytes: Uint8Array): Uint8Array {
  if (bytes.length < 512 || !isOldExcelFile(bytes)) throw new NotAnExcelFile("it is not an Excel 97 to 2003 file");
  const header = view(bytes);
  const sectorSize = 2 ** header.getUint16(0x1e, true);
  if (sectorSize !== 512 && sectorSize !== 4096) throw new NotAnExcelFile("its sectors have an unknown size");
  const miniStreamCutoff = header.getUint32(0x38, true);
  // Some writers cut the last sector short: a read past the end gives what there is.
  const sector = (n: number) => bytes.subarray(sectorSize * (n + 1), sectorSize * (n + 2));
  const at = (data: Uint8Array, i: number) => view(data).getUint32(i * 4, true);

  // The sectors of the allocation table: 109 listed in the header, the rest in a chain of further lists.
  const tableSectors: number[] = [];
  for (let i = 0; i < 109; i++) tableSectors.push(header.getUint32(0x4c + i * 4, true));
  for (let next = header.getUint32(0x44, true), hops = 0; next < 0xfffffffa; hops++) {
    if (hops > bytes.length / sectorSize) throw new NotAnExcelFile("its allocation table loops");
    const list = sector(next);
    for (let i = 0; i < sectorSize / 4 - 1; i++) tableSectors.push(at(list, i));
    next = at(list, sectorSize / 4 - 1);
  }
  const table: number[] = [];
  for (const n of tableSectors.filter((n) => n < 0xfffffffa)) {
    const s = sector(n);
    for (let i = 0; i < s.length / 4; i++) table.push(at(s, i));
  }

  const chain = (first: number) => {
    const parts: Uint8Array[] = [];
    for (let n = first; n < 0xfffffffa; n = table[n]) {
      if (n >= table.length || parts.length > table.length) throw new NotAnExcelFile("its allocation table is damaged");
      parts.push(sector(n));
    }
    const joined = new Uint8Array(parts.reduce((sum, p) => sum + p.length, 0));
    let offset = 0;
    for (const p of parts) {
      joined.set(p, offset);
      offset += p.length;
    }
    return joined;
  };

  const directory = chain(header.getUint32(0x30, true));
  for (let entry = 0; entry + 128 <= directory.length; entry += 128) {
    const d = view(directory.subarray(entry, entry + 128));
    const nameLength = d.getUint16(0x40, true);
    if (nameLength < 2 || nameLength > 64) continue;
    const name = new TextDecoder("utf-16le").decode(directory.subarray(entry, entry + nameLength - 2));
    if (name !== "Workbook" || d.getUint8(0x42) !== 2) continue;
    const size = d.getUint32(0x78, true);
    // A workbook stream is far larger than the cutoff for small streams, which are kept elsewhere.
    if (size < miniStreamCutoff) throw new NotAnExcelFile("its workbook is too small to hold a sheet");
    const stream = chain(d.getUint32(0x74, true));
    if (stream.length < size) throw new NotAnExcelFile("its workbook is cut short");
    return stream.subarray(0, size);
  }
  throw new NotAnExcelFile("it holds no workbook of Excel 97 or later");
}

function* recordsOf(stream: Uint8Array): Generator<BiffRecord> {
  const v = view(stream);
  for (let at = 0; at + 4 <= stream.length;) {
    const type = v.getUint16(at, true);
    const length = v.getUint16(at + 2, true);
    if (at + 4 + length > stream.length) throw new NotAnExcelFile("its last record is cut short");
    yield { type, data: stream.subarray(at + 4, at + 4 + length), at };
    at += 4 + length;
  }
}

/** Characters stored one byte each (the first 256 of Unicode) or two (UTF-16). */
function characters(data: Uint8Array, at: number, count: number, wide: boolean): string {
  if (wide) return new TextDecoder("utf-16le").decode(data.subarray(at, at + count * 2));
  let text = "";
  for (let i = 0; i < count; i++) text += String.fromCharCode(data[at + i]);
  return text;
}

/** A sheet's name: a count of characters on one byte, a flag, then the characters (MS-XLS 2.5.240). */
function shortString(data: Uint8Array, at: number): string {
  return characters(data, at + 2, data[at], (data[at + 1] & 1) === 1);
}

/** A cell's text: a count on two bytes, a flag, then the characters (MS-XLS 2.5.294). */
function unicodeString(data: Uint8Array, at: number): string {
  return characters(data, at + 3, view(data).getUint16(at, true), (data[at + 2] & 1) === 1);
}

/**
 * The shared texts (MS-XLS 2.4.265). The list runs on into the CONTINUE
 * records after it; a text cut there goes on after a new flag byte that says
 * whether its remaining characters take one byte or two.
 */
function sharedStrings(records: BiffRecord[], index: number): string[] {
  const parts = [records[index].data];
  for (let i = index + 1; records[i]?.type === CONTINUE; i++) parts.push(records[i].data);
  let part = 0;
  let at = 8;
  const count = view(parts[0]).getUint32(4, true);
  const ensure = () => {
    if (at >= parts[part].length) {
      part++;
      at = 0;
      if (part >= parts.length) throw new NotAnExcelFile("its shared texts are cut short");
    }
  };
  const read = (bytes: number) => {
    let value = 0;
    for (let i = 0; i < bytes; i++) {
      ensure();
      value += parts[part][at++] * 256 ** i;
    }
    return value;
  };
  const skip = (bytes: number) => {
    for (let left = bytes; left > 0;) {
      ensure();
      const step = Math.min(left, parts[part].length - at);
      at += step;
      left -= step;
    }
  };

  const texts: string[] = [];
  for (let n = 0; n < count; n++) {
    let left = read(2);
    const flags = read(1);
    let wide = (flags & 0x01) === 1;
    const runs = flags & 0x08 ? read(2) : 0;
    const extra = flags & 0x04 ? read(4) : 0;
    let text = "";
    while (left > 0) {
      if (at >= parts[part].length) {
        ensure();
        wide = (parts[part][at++] & 1) === 1;
      }
      const fit = Math.min(left, Math.floor((parts[part].length - at) / (wide ? 2 : 1)));
      // A two-byte character split across two records: the file is damaged.
      if (fit === 0) throw new NotAnExcelFile("a shared text is cut in the middle of a character");
      text += characters(parts[part], at, fit, wide);
      at += fit * (wide ? 2 : 1);
      left -= fit;
    }
    // Formatting runs and phonetic details follow the characters: not needed.
    skip(runs * 4 + extra);
    texts.push(text);
  }
  return texts;
}

/** A number stored on four bytes (MS-XLS 2.5.217): a whole number, or the top of a double, perhaps divided by 100. */
function rkNumber(rk: number): number {
  let value: number;
  if (rk & 0x02) {
    value = rk >> 2;
  } else {
    const bytes = new DataView(new ArrayBuffer(8));
    bytes.setUint32(4, rk & 0xfffffffc, true);
    value = bytes.getFloat64(0, true);
  }
  return rk & 0x01 ? value / 100 : value;
}

const columnLetter = (column: number): string =>
  (column >= 26 ? columnLetter(Math.floor(column / 26) - 1) : "") + String.fromCharCode(65 + (column % 26));

/** The cells of the sheet whose first record is `start`, as `xlsx.ts` gives them. */
function cells(records: BiffRecord[], start: number, shared: string[]): Rows {
  const rows: Rows = new Map();
  const put = (row: number, column: number, cell: Cell) => {
    if (cell === "") return;
    if (!rows.has(row + 1)) rows.set(row + 1, new Map());
    rows.get(row + 1)!.set(columnLetter(column), cell);
  };
  for (let i = start + 1; i < records.length && records[i].type !== EOF; i++) {
    const { type, data } = records[i];
    if (data.length < 6) continue;
    const v = view(data);
    const row = v.getUint16(0, true);
    const column = v.getUint16(2, true);
    if (type === LABELSST) {
      const text = shared[v.getUint32(6, true)];
      if (text === undefined) throw new NotAnExcelFile(`a cell of row ${row + 1} has no text`);
      put(row, column, text);
    } else if (type === LABEL) {
      put(row, column, unicodeString(data, 6));
    } else if (type === NUMBER) {
      put(row, column, v.getFloat64(6, true));
    } else if (type === RK) {
      put(row, column, rkNumber(v.getUint32(6, true)));
    } else if (type === MULRK) {
      for (let at = 4, c = column; at + 6 <= data.length - 2; at += 6, c++) {
        put(row, c, rkNumber(v.getUint32(at + 2, true)));
      }
    } else if (type === FORMULA) {
      // The formula's last result: a number, or a mark that it is text (in the STRING record after it) or else.
      if (v.getUint16(12, true) !== 0xffff) {
        put(row, column, v.getFloat64(6, true));
      } else if (data[6] === 0) {
        // The text comes in the STRING record after it, past any record of a formula shared by several cells.
        let next = i + 1;
        while ([SHRFMLA, ARRAY, TABLE].includes(records[next]?.type)) next++;
        if (records[next]?.type !== STRING) throw new NotAnExcelFile(`a formula of row ${row + 1} has no text result`);
        put(row, column, unicodeString(records[next].data, 0));
      } else if (data[6] !== 3) {
        // A true/false result or an error: kept as a text, so whoever reads it sees it is not a number.
        put(row, column, `${data[6] === 1 ? "b" : "e"}:${data[8]}`);
      }
    }
  }
  return rows;
}
