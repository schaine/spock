// The US Census Bureau's files, downloaded as Excel files, with no key:
// - construction spending (Value of Construction Put in Place), read here.
//   Page: https://www.census.gov/construction/c30/c30index.html
// - the Business Trends and Outlook Survey, read in `btos.ts`, for the
//   Series whose code is "BTOS".
// The files are laid out for people, not machines, so the collector checks
// the layout it was written for and refuses any other: a changed file is a
// missed check, never a guess.
// The real construction file (about 200 KB, a 1 MB sheet once unzipped)
// reads in about 30 ms, well within the Edge Function's CPU limit (measured
// on 2026-12-06).
import { BTOS_FILES_URL, btosLayoutOf, readBtos } from "./btos.ts";
import { type Collector, type Observation, PublisherError } from "./collector.ts";
import { type Cell, NotAnExcelFile, readOnlySheet, type Rows } from "./xlsx.ts";

const FILES_URL = "https://www.census.gov/construction/c30/xlsx/";

/** What the Series' options say the file must hold. */
interface FileLayout {
  /** The file's first line, word for word: it says what the figures measure (seasonally adjusted, annual rate). */
  title: string;
  /** Words the lines above the column names must hold: the unit, "Millions of dollars". */
  unit: string;
  /** The name of the Series' column, such as "Data center". */
  column: string;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export const censusCollector: Collector = {
  // The Census Bureau publishes no limit for its files, which need no key.
  async collect(series, { fetch }) {
    if (series.publisherSeriesCode === "BTOS") {
      return await readBtos(
        btosLayoutOf(series.publisherOptions),
        (file) => download(fetch, BTOS_FILES_URL, file),
      );
    }

    const file = series.publisherSeriesCode;
    const layout = layoutOf(series.publisherOptions, file);
    const bytes = await download(fetch, FILES_URL, file);

    let observations: Observation[] | string;
    try {
      observations = readColumn(await readOnlySheet(bytes), layout);
    } catch (error) {
      if (!(error instanceof NotAnExcelFile)) throw error;
      observations = `is not the expected Excel file: ${error.message}`;
    }
    if (typeof observations === "string") {
      throw new PublisherError({ kind: "unexpected_answer" }, `The Census Bureau's ${file} ${observations}.`);
    }
    return observations;
  },
};

/** The file's bytes, or the `PublisherError` of a Census Bureau that cannot be read. */
async function download(fetch: typeof globalThis.fetch, folder: string, file: string) {
  const url = folder + encodeURIComponent(file);
  let response: Response;
  try {
    response = await fetch(url);
  } catch (error) {
    throw new PublisherError(
      { kind: "publisher_unreachable" },
      `The Census Bureau could not be reached for ${file}: ${error instanceof Error ? error.message : error}`,
    );
  }
  if (!response.ok) {
    throw new PublisherError(
      { kind: "publisher_answered", status: response.status },
      `The Census Bureau answered ${response.status} for ${file}: ${(await response.text()).slice(0, 300)}`,
    );
  }
  return new Uint8Array(await response.arrayBuffer());
}

function layoutOf(options: Record<string, unknown>, file: string): FileLayout {
  const { title, unit, column } = options;
  if (typeof title !== "string" || typeof unit !== "string" || typeof column !== "string") {
    throw new Error(`The Census Series ${file} needs a title, a unit and a column in its options.`);
  }
  return { title, unit, column };
}

/** One line of text, as a person reads it: footnote marks and line breaks are spacing. */
const plain = (cell: Cell | undefined) => String(cell ?? "").replace(/\s+/g, " ").trim();

/**
 * The column's values, oldest first, or why the file cannot be read. The
 * sheet holds the title, the unit, a row of column names starting with
 * "Date", then one row per month, newest first, then notes after an empty
 * row.
 */
function readColumn(rows: Rows, { title, unit, column }: FileLayout): Observation[] | string {
  const found = plain(rows.get(1)?.get("A"));
  if (found !== title) return `has the title "${found}", not "${title}"`;

  const numbers = [...rows.keys()].sort((a, b) => a - b);
  const headerRow = numbers.find((n) => plain(rows.get(n)!.get("A")) === "Date");
  if (headerRow === undefined) return `has no row of column names starting with "Date"`;
  const above = numbers.filter((n) => n < headerRow).map((n) => [...rows.get(n)!.values()].map(plain).join(" "));
  if (!above.some((line) => line.toLowerCase().includes(unit.toLowerCase()))) {
    return `does not say its figures are in "${unit}" above its column names`;
  }
  const columns = [...rows.get(headerRow)!].filter(([, name]) => plain(name) === column).map(([letter]) => letter);
  if (columns.length !== 1) return `has ${columns.length} columns named "${column}", not one`;
  const letter = columns[0];

  const observations: Observation[] = [];
  let expected: { year: number; month: number } | null = null;
  // The first month without a figure, once figures have started: the column
  // must then stay empty down to its oldest month (January 2014 for data centres).
  let emptySince: string | null = null;
  let n = headerRow + 1;
  for (; rows.has(n); n++) {
    const label = plain(rows.get(n)!.get("A"));
    const month = monthOf(label, expected);
    if (!month) {
      return expected
        ? `has "${label}" in row ${n} where ${MONTHS[expected.month - 1]} ${expected.year} was expected`
        : `has "${label}" in row ${n}, not a month such as "Oct-26p"`;
    }
    const cell = rows.get(n)!.get(letter);
    if (typeof cell === "string") return `has "${cell}" for ${label} in the column "${column}", not a number`;
    if (cell === undefined) {
      if (observations.length > 0) emptySince ??= label;
    } else if (emptySince) {
      return `has no figure for ${emptySince} in the column "${column}", yet one for ${label} further down`;
    } else {
      observations.push({ period: `${month.year}-${String(month.month).padStart(2, "0")}-01`, value: cell });
    }
    expected = month.month === 1 ? { year: month.year - 1, month: 12 } : { year: month.year, month: month.month - 1 };
  }
  // The months end at an empty row; notes follow. A month further down means
  // an empty row cut the months in two.
  const later = numbers.find((row) => row > n && /^[A-Z][a-z]{2}-\d{2}/.test(plain(rows.get(row)!.get("A"))));
  if (later !== undefined) {
    return `has an empty row ${n} before "${plain(rows.get(later)!.get("A"))}" in row ${later}`;
  }
  return observations.reverse();
}

/**
 * The month a label such as "Oct-26p" names ("p" preliminary, "r" revised).
 * The file gives two-digit years and goes back one month a row, so each
 * month must be the one before the row above: that gives the century, and a
 * missing or repeated month is caught. The first is taken in this century.
 */
function monthOf(label: string, expected: { year: number; month: number } | null) {
  const match = label.match(/^([A-Z][a-z]{2})-(\d{2})[pr]?$/);
  const month = match ? MONTHS.indexOf(match[1]) + 1 : 0;
  if (!match || month === 0) return null;
  const twoDigits = Number(match[2]);
  if (!expected) return { year: 2000 + twoDigits, month };
  if (month !== expected.month || twoDigits !== expected.year % 100) return null;
  return expected;
}
