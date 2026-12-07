// US Courts' bankruptcy statistics: table F-2, the bankruptcy cases filed in
// each quarter, one Excel file per quarter, with no key and no API.
// Page: https://www.uscourts.gov/data-news/reports/statistical-reports/bankruptcy-filings-statistics
// The files' names follow no single pattern, so the Series' options list
// each quarter's file; a quarter after the last listed is found on its own
// page, whose address follows from the day the quarter ends.
// The files are laid out for people, not machines, and their layout changed
// several times since 2001, so the reader finds the total row and the
// business and nonbusiness columns by their names (the total of all cases
// has stayed in column B) and checks what the file says it holds: a changed
// file is a missed check, never a guess.
// The 101 real files (3.7 MB) read in about 120 ms (measured on 2026-12-07).
import { type Collector, type Observation, PublisherError } from "./collector.ts";
import { isOldExcelFile, openOldWorkbook } from "./xls.ts";
import { NotAnExcelFile, openWorkbook, plain, type Rows } from "./xlsx.ts";

const SITE = "https://www.uscourts.gov/";
const FILES = "sites/default/files/";

/** How many files are downloaded at once: about ten seconds for the whole history, without crowding the site. */
const AT_ONCE = 6;

const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];

export const usCourtsCollector: Collector = {
  // US Courts publishes no limit for its files, which need no key.
  async collect(series, { fetch, now }) {
    const files = filesOf(series.publisherOptions);
    const quarters = Object.keys(files).sort();
    // The quarters after the last listed, up to the last that has ended: their files are found on their pages.
    for (let end = nextQuarterEnd(quarters.at(-1)!); end < now.toISOString().slice(0, 10); end = nextQuarterEnd(end)) {
      const found = await fileOnPage(fetch, end);
      // Not published yet; a later quarter cannot be either.
      if (!found) break;
      files[end] = found;
      quarters.push(end);
    }

    const observations: Observation[] = [];
    for (let i = 0; i < quarters.length; i += AT_ONCE) {
      const batch = quarters.slice(i, i + AT_ONCE);
      const read = await Promise.all(batch.map(async (end) => {
        const bytes = await download(fetch, files[end], `the file of the quarter to ${end}`);
        return { period: quarterStart(end), value: await businessFilings(bytes, end, files[end]) };
      }));
      observations.push(...read);
    }
    return observations;
  },
};

function filesOf(options: Record<string, unknown>): Record<string, string> {
  const { files } = options;
  const valid = typeof files === "object" && files !== null && Object.keys(files).length > 0 &&
    Object.entries(files).every(([end, path]) => isQuarterEnd(end) && typeof path === "string");
  if (!valid) throw new Error("The US Courts Series needs its files, by the day each quarter ends, in its options.");
  return { ...files as Record<string, string> };
}

const QUARTER_ENDS = ["03-31", "06-30", "09-30", "12-31"];
const isQuarterEnd = (day: string) => /^\d{4}-\d\d-\d\d$/.test(day) && QUARTER_ENDS.includes(day.slice(5));

function nextQuarterEnd(end: string): string {
  const index = QUARTER_ENDS.indexOf(end.slice(5));
  const year = Number(end.slice(0, 4)) + (index === 3 ? 1 : 0);
  return `${year}-${QUARTER_ENDS[(index + 1) % 4]}`;
}

/** The first day of the quarter ending on `end`, as `YYYY-MM-DD`. */
const quarterStart = (end: string) => `${end.slice(0, 4)}-${String(Number(end.slice(5, 7)) - 2).padStart(2, "0")}-01`;

/** US Courts' answer at `path`, or the `PublisherError` of US Courts out of reach. */
async function request(fetch: typeof globalThis.fetch, path: string, what: string): Promise<Response> {
  let response: Response;
  try {
    response = await fetch(SITE + path);
  } catch (error) {
    throw new PublisherError(
      { kind: "publisher_unreachable" },
      `US Courts could not be reached for ${what}: ${error instanceof Error ? error.message : error}`,
    );
  }
  return response;
}

async function download(fetch: typeof globalThis.fetch, file: string, what: string): Promise<Uint8Array<ArrayBuffer>> {
  const response = await request(fetch, FILES + file, what);
  if (!response.ok) {
    throw new PublisherError(
      { kind: "publisher_answered", status: response.status },
      `US Courts answered ${response.status} for ${what} (${file}): ${(await response.text()).slice(0, 300)}`,
    );
  }
  return new Uint8Array(await response.arrayBuffer());
}

/**
 * The file a quarter's page links to, under the files folder, or null while
 * the page does not exist yet. A page without exactly one Excel file is a
 * changed page.
 */
async function fileOnPage(fetch: typeof globalThis.fetch, end: string): Promise<string | null> {
  const path = `data-news/data-tables/${end.replaceAll("-", "/")}/bankruptcy-filings/f-2-three-months`;
  const what = `the page of the quarter to ${end}`;
  const response = await request(fetch, path, what);
  if (response.status === 404) {
    await response.body?.cancel();
    return null;
  }
  if (!response.ok) {
    throw new PublisherError(
      { kind: "publisher_answered", status: response.status },
      `US Courts answered ${response.status} for ${what}: ${(await response.text()).slice(0, 300)}`,
    );
  }
  const page = await response.text();
  const links = new Set(
    [...page.matchAll(/href="(?:https:\/\/www\.uscourts\.gov)?\/sites\/default\/files\/([^"?#]+\.xlsx?)"/g)]
      .map((m) => decodeURIComponent(m[1])),
  );
  if (links.size !== 1) {
    throw new PublisherError(
      { kind: "unexpected_answer" },
      `US Courts' ${what} links to ${links.size} Excel files, not one.`,
    );
  }
  return [...links][0];
}

/** The quarter's business filings, read from its file, or the `PublisherError` of a file that is not as expected. */
async function businessFilings(bytes: Uint8Array<ArrayBuffer>, end: string, file: string): Promise<number> {
  let result: number | string;
  try {
    const workbook = isOldExcelFile(bytes) ? openOldWorkbook(bytes) : await openWorkbook(bytes);
    // The first sheet holds business and nonbusiness cases; a second one, since 2018, other chapters.
    result = readBusinessFilings(await workbook.sheet(workbook.sheetNames[0]), end);
  } catch (error) {
    if (!(error instanceof NotAnExcelFile)) throw error;
    result = `is not the expected Excel file: ${error.message}`;
  }
  if (typeof result === "string") {
    throw new PublisherError(
      { kind: "unexpected_answer" },
      `US Courts' file of the quarter to ${end} (${file}) ${result}.`,
    );
  }
  return result;
}

/** Upper case letters only, so "NON- BUSINESS" and "Nonbusiness" read the same. */
const letters = (text: string) => text.toUpperCase().replace(/[^A-Z]/g, "");

/**
 * The national total of business filings, or why the sheet cannot be read.
 * Above the total row: the title, which says which three months it covers,
 * and the column names. Column A names the districts, column B the total of
 * all cases; business and nonbusiness cases each have a column named so.
 */
function readBusinessFilings(rows: Rows, end: string): number | string {
  const totals = [...rows].filter(([, row]) => letters(plain(row.get("A"))) === "TOTAL");
  if (totals.length !== 1) return `has ${totals.length} rows named "Total", not one`;
  const [totalRow, total] = totals[0];
  const above = [...rows].filter(([n]) => n < totalRow).map(([, row]) => row);

  const title = above.flatMap((row) => [...row.values()].map(plain)).join(" ").toUpperCase();
  const covered = title.match(/(?:THREE|3)[- ]MONTH PERIOD END(?:ED|ING) ([A-Z]{3})[A-Z]*\.? (\d{1,2}), (\d{4})/);
  if (!covered) return "does not say which three months it covers";
  const month = MONTHS.indexOf(covered[1]) + 1;
  const day = `${covered[3]}-${String(month).padStart(2, "0")}-${covered[2].padStart(2, "0")}`;
  if (day !== end) return `says it covers the three months to ${covered[1]} ${covered[2]}, ${covered[3]}`;

  // Each column's name, from all the rows above the total; column A holds the title.
  const names = new Map<string, string>();
  for (const row of above) {
    for (const [letter, cell] of row) {
      if (letter !== "A") names.set(letter, (names.get(letter) ?? "") + letters(plain(cell)));
    }
  }
  const named = (test: (name: string) => boolean) => [...names].filter(([, name]) => test(name)).map(([l]) => l);
  const business = named((name) => name.replace(/NONBUSINESS/g, "").includes("BUSINESS"));
  const nonbusiness = named((name) => name.includes("NONBUSINESS"));
  if (business.length !== 1 || nonbusiness.length !== 1) {
    return `has ${business.length} columns of business cases and ${nonbusiness.length} of nonbusiness cases, not one each`;
  }

  const [all, ofBusinesses, ofOthers] = ["B", business[0], nonbusiness[0]].map((letter) => total.get(letter));
  for (const figure of [all, ofBusinesses, ofOthers]) {
    if (typeof figure !== "number" || !Number.isInteger(figure) || figure < 0) {
      return `has "${figure ?? ""}" in its total row, not a number of cases`;
    }
  }
  if ((ofBusinesses as number) + (ofOthers as number) !== all) {
    return `has ${ofBusinesses} business and ${ofOthers} nonbusiness cases, which do not add up to its total of ${all}`;
  }
  return ofBusinesses as number;
}
