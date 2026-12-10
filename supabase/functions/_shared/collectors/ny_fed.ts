// The New York Fed's Survey of Consumer Expectations (SCE), from the
// survey's chart data file, downloaded as an Excel file with no key.
// Page: https://www.newyorkfed.org/microeconomics/sce (Downloads, Chart Data).
// The file holds one sheet per measure, laid out for people: a source line,
// a title, the measure's name over its column, then one row per month,
// oldest first, each month written as a number such as 201306. The collector
// checks the layout it was written for and refuses any other: a changed file
// is a missed check, never a guess.
// The New York Fed's terms allow reuse with its attribution and disclaimer
// (read at the source on 2026-12-10; docs/research/starter-indicators.md,
// Indicator 14).
// The real file (1.3 MB, 43 sheets) reads in about 60 ms: only the Series'
// sheet and the shared texts are unzipped (measured on 2026-12-10).
import { type Collector, type Observation, PublisherError } from "./collector.ts";
import { NotAnExcelFile, openWorkbook, plain, type Rows } from "./xlsx.ts";

const FILES_URL = "https://www.newyorkfed.org/medialibrary/interactives/sce/sce/downloads/data/";

/** What the Series' options say the file must hold. */
interface FileLayout {
  /** The file's name, such as "frbny-sce-data.xlsx". */
  file: string;
  /** The measure's sheet, such as "Unemployment Expectations". */
  sheet: string;
  /** The measure's name over its column, word for word: a renamed measure is another one. */
  measure: string;
}

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

export const nyFedCollector: Collector = {
  // The New York Fed publishes no limit for its files, which need no key.
  async collect(series, { fetch }) {
    const layout = layoutOf(series.publisherOptions);
    const bytes = await download(fetch, layout.file);

    let observations: Observation[] | string;
    try {
      observations = readMeasure(await (await openWorkbook(bytes)).sheet(layout.sheet), layout);
    } catch (error) {
      if (!(error instanceof NotAnExcelFile)) throw error;
      observations = `is not the expected Excel file: ${error.message}`;
    }
    if (typeof observations === "string") {
      throw new PublisherError({ kind: "unexpected_answer" }, `The New York Fed's ${layout.file} ${observations}.`);
    }
    return observations;
  },
};

/** The file's bytes, or the `PublisherError` of a New York Fed that cannot be read. */
async function download(fetch: typeof globalThis.fetch, file: string) {
  let response: Response;
  try {
    response = await fetch(FILES_URL + encodeURIComponent(file));
  } catch (error) {
    throw new PublisherError(
      { kind: "publisher_unreachable" },
      `The New York Fed could not be reached for ${file}: ${error instanceof Error ? error.message : error}`,
    );
  }
  if (!response.ok) {
    throw new PublisherError(
      { kind: "publisher_answered", status: response.status },
      `The New York Fed answered ${response.status} for ${file}: ${(await response.text()).slice(0, 300)}`,
    );
  }
  return new Uint8Array(await response.arrayBuffer());
}

function layoutOf(options: Record<string, unknown>): FileLayout {
  const { file, sheet, measure } = options;
  if (typeof file !== "string" || typeof sheet !== "string" || typeof measure !== "string") {
    throw new Error("The New York Fed Series needs a file, a sheet and a measure in its options.");
  }
  return { file, sheet, measure };
}

/**
 * The measure's values, oldest first, or why the sheet cannot be read. The
 * measure's name is the first text in column B; every row below it is a
 * month, each the one after the row above. A sheet with the name and no
 * month gives no values.
 */
function readMeasure(rows: Rows, { sheet, measure }: FileLayout): Observation[] | string {
  const numbers = [...rows.keys()].sort((a, b) => a - b);
  const headerRow = numbers.find((n) => typeof rows.get(n)!.get("B") === "string");
  if (headerRow === undefined) return `has no measure's name in column B of "${sheet}"`;
  const found = plain(rows.get(headerRow)!.get("B"));
  if (found !== plain(measure)) return `names its measure "${found}" in "${sheet}", not "${plain(measure)}"`;

  const observations: Observation[] = [];
  let expected: { year: number; month: number } | null = null;
  for (const n of numbers.filter((row) => row > headerRow)) {
    const row = rows.get(n)!;
    const label = row.get("A");
    const month = typeof label === "number" ? monthOf(label) : null;
    if (!month) return `has "${plain(label)}" in row ${n} of "${sheet}", not a month such as 201306`;
    if (expected && (month.year !== expected.year || month.month !== expected.month)) {
      return `has ${nameOf(month)} in row ${n} of "${sheet}" where ${nameOf(expected)} was expected`;
    }
    const value = row.get("B");
    if (value === undefined) return `has no value for ${nameOf(month)} in "${sheet}"`;
    if (typeof value === "string") return `has "${plain(value)}" for ${nameOf(month)} in "${sheet}", not a number`;
    observations.push({ period: `${month.year}-${String(month.month).padStart(2, "0")}-01`, value });
    expected = month.month === 12 ? { year: month.year + 1, month: 1 } : { year: month.year, month: month.month + 1 };
  }
  return observations;
}

/** The month a number such as 201306 names, or null. */
function monthOf(label: number) {
  if (!Number.isInteger(label) || label < 190001 || label > 299912) return null;
  const month = label % 100;
  return month >= 1 && month <= 12 ? { year: Math.floor(label / 100), month } : null;
}

const nameOf = ({ year, month }: { year: number; month: number }) => `${MONTHS[month - 1]} ${year}`;
