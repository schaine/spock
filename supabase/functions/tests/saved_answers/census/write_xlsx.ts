// Writes edited copies of Publishers' Excel files, for the scripts that make
// the test files (make_variants.ts, make_btos_variants.ts, and the New York
// Fed's ../ny_fed/make_variants.ts). Edits a sheet's XML as text, so
// everything the edit does not touch stays exactly as the Publisher wrote it.
import { unzip } from "../../../_shared/collectors/xlsx.ts";

export const ROW = /<row r="(\d+)"[^>]*?(?:\/>|>[\s\S]*?<\/row>)/g;
export const CELL = /<c r="([A-Z]+)(\d+)"[^>]*?(?:\/>|>[\s\S]*?<\/c>)/g;

export type Edit = (xml: string) => string;

export const then = (...edits: Edit[]): Edit => (xml) => edits.reduce((text, edit) => edit(text), xml);

/** Writes a copy of `source` at `target`, with the XML of the files named in `edits` edited. */
export async function rewrite(source: string, target: string, edits: Record<string, Edit> = {}) {
  const files = unzip(await Deno.readFile(source));
  const written: { name: string; data: Uint8Array<ArrayBuffer> }[] = [];
  for (const [name, read] of files) {
    let data = await read();
    const edit = edits[name];
    if (edit) data = new TextEncoder().encode(edit(new TextDecoder().decode(data)));
    written.push({ name, data });
  }
  await Deno.writeFile(target, await zip(written));
}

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

export async function zip(files: { name: string; data: Uint8Array<ArrayBuffer> }[]): Promise<Uint8Array> {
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

