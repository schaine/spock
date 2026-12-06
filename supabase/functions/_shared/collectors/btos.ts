// The US Census Bureau's Business Trends and Outlook Survey (BTOS), which
// asks businesses every two weeks, downloaded as Excel files, with no key.
// Page: https://www.census.gov/hfp/btos/data_downloads
// Each file holds a sheet of answers: one row per question and answer, one
// column per survey cycle, the share of businesses as a text such as "24.6%".
// A Series can join several files: when the Census Bureau rewords a question,
// it starts a new file and keeps the old answers in an archived one.
// The files are laid out for people, not machines, so the reader checks the
// layout it was written for and refuses any other: a changed file is a missed
// check, never a guess.
// Both real files (about 1.1 MB and 100 KB) read in about 50 ms: only the
// sheet of answers is unzipped (measured on 2026-12-06).
import { type Observation, PublisherError } from "./collector.ts";
import { NotAnExcelFile, openWorkbook, plain, type Rows } from "./xlsx.ts";

export const BTOS_FILES_URL = "https://www.census.gov/hfp/btos/downloads/";

/** One file of a BTOS Series, as its options name it. */
interface BtosFile {
  /** The file's name, such as "National.xlsx". */
  file: string;
  /** The sheet of answers, such as "Response Estimates". */
  sheet: string;
  /** The question, word for word: a reworded question is another measure. */
  question: string;
}

/** What the Series' options say: the answer counted, and the files holding it, oldest first. */
export interface BtosLayout {
  answer: string;
  files: BtosFile[];
}

export function btosLayoutOf(options: Record<string, unknown>): BtosLayout {
  const { answer, files } = options;
  const isFile = (f: unknown): f is BtosFile =>
    typeof f === "object" && f !== null &&
    ["file", "sheet", "question"].every((key) => typeof (f as Record<string, unknown>)[key] === "string");
  if (typeof answer !== "string" || !Array.isArray(files) || files.length === 0 || !files.every(isFile)) {
    throw new Error("The BTOS Series needs an answer and its files (file, sheet, question) in its options.");
  }
  return { answer, files };
}

/**
 * The Series' values from every file, oldest first. `download` gives a
 * file's bytes, or throws the `PublisherError` of a Census Bureau that
 * cannot be read.
 */
export async function readBtos(
  { answer, files }: BtosLayout,
  download: (file: string) => Promise<Uint8Array<ArrayBuffer>>,
): Promise<Observation[]> {
  // Which file gave each cycle, so two files giving the same one are caught.
  const fileOfCycle = new Map<string, string>();
  const observations: Observation[] = [];
  for (const layout of files) {
    const bytes = await download(layout.file);
    let shares: Map<string, number> | string;
    try {
      shares = readAnswer(await (await openWorkbook(bytes)).sheet(layout.sheet), layout, answer);
    } catch (error) {
      if (!(error instanceof NotAnExcelFile)) throw error;
      shares = `is not the expected Excel file: ${error.message}`;
    }
    if (typeof shares === "string") {
      throw new PublisherError({ kind: "unexpected_answer" }, `The Census Bureau's ${layout.file} ${shares}.`);
    }
    for (const [cycle, value] of shares) {
      const other = fileOfCycle.get(cycle);
      if (other) {
        // Each file measures it differently: neither figure can be chosen.
        throw new PublisherError(
          { kind: "unexpected_answer" },
          `The Census Bureau's ${other} and ${layout.file} both give a figure for cycle ${cycle}.`,
        );
      }
      fileOfCycle.set(cycle, layout.file);
      observations.push({ period: collectionStart(cycle), value });
    }
  }
  return observations.sort((a, b) => a.period.localeCompare(b.period));
}

/**
 * The share of businesses giving the answer, by cycle, or why the sheet
 * cannot be read. The sheet's first row names its columns: "Question",
 * "Answer", then one cycle each, such as "202624".
 */
function readAnswer(rows: Rows, { sheet, question }: BtosFile, answer: string): Map<string, number> | string {
  const header = rows.get(1);
  if (!header) return `has nothing in its first row of "${sheet}"`;
  const columnOf = (name: string) => [...header].filter(([, cell]) => plain(cell) === name).map(([letter]) => letter);
  const [questions, answers] = [columnOf("Question"), columnOf("Answer")];
  if (questions.length !== 1 || answers.length !== 1) {
    return `has no column named "Question" and one named "Answer" in "${sheet}"`;
  }
  const cycles = [...header].filter(([, cell]) => /^\d{6}$/.test(plain(cell)));
  for (const [, cell] of cycles) {
    if (!isCycle(plain(cell))) return `has "${plain(cell)}" in "${sheet}", not a survey cycle such as "202624"`;
  }

  const matching = [...rows].filter(([, row]) =>
    plain(row.get(questions[0])) === plain(question) && plain(row.get(answers[0])) === answer
  );
  if (matching.length !== 1) {
    return `has ${matching.length} rows for the answer "${answer}" to the question "${
      plain(question)
    }" in "${sheet}", not one`;
  }
  const [, row] = matching[0];

  const values = new Map<string, number>();
  for (const [letter, name] of cycles) {
    const cell = row.get(letter);
    // "." marks a cycle when the question was not asked, or the survey did not run.
    if (cell === undefined || cell === ".") continue;
    const share = typeof cell === "string" ? cell.match(/^(\d{1,3}(?:\.\d+)?)%$/) : null;
    if (!share) return `has "${cell}" for cycle ${plain(name)} in "${sheet}", not a share such as "24.6%"`;
    values.set(plain(name), Number(share[1]));
  }
  return values;
}

/**
 * A cycle code: the year, then the fortnight of the year (01 to 26). The
 * files' Data Dictionary says a year of 53 ISO weeks makes fortnight 26
 * 21 days long, so there is never a 27th.
 */
function isCycle(code: string): boolean {
  const fortnight = Number(code.slice(4));
  return fortnight >= 1 && fortnight <= 26;
}

/**
 * The first day of the cycle's collection, as `YYYY-MM-DD`. The files'
 * Data Dictionary defines a cycle as the ISO week year of that day and the
 * fortnight of the year, so it is the Monday of the fortnight's first ISO
 * week: cycle 202524 starts on 17 November 2025.
 */
function collectionStart(cycle: string): string {
  const year = Number(cycle.slice(0, 4));
  const week = Number(cycle.slice(4)) * 2 - 1;
  // 4 January is always in ISO week 1; that week starts on the Monday before or on it.
  const january4 = Date.UTC(year, 0, 4);
  const weekOneMonday = january4 - ((new Date(january4).getUTCDay() + 6) % 7) * 86_400_000;
  return new Date(weekOneMonday + (week - 1) * 7 * 86_400_000).toISOString().slice(0, 10);
}
