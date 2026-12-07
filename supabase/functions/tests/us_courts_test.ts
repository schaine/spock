// Business failures (Indicator 15) for the United States: the business
// bankruptcy filings of each quarter, from US Courts' table F-2, one file
// per quarter (ticket #30). A missing or changed file is a missed check,
// never guessed. Tested as a whole: what a Visitor or the Owner reads, and
// nightly runs fed with saved US Courts files (see
// `saved_answers/us_courts/README.md`).
import { assert, assertEquals } from "jsr:@std/assert@1.0.19";
import { owner, resetCollectedData, runNightAt, type SavedAnswer, visitor } from "./harness.ts";

/** The path of a quarter's file at US Courts, as the Series' options name it. */
const file = (path: string) => `sites/default/files/${path}`;
const SEPTEMBER_2026 = file("document/bf_f2.3_0930.2026.xlsx");
const JUNE_2026 = file("document/bf_f2.3_0630.2026.xlsx");
const MARCH_2001 = file("statistics_import_dir/0301_f23.xls");

/** The page of the three months to 31 December 2026, where US Courts links that quarter's files. */
const DECEMBER_2026_PAGE = "data-news/data-tables/2026/12/31/bankruptcy-filings/f-2-three-months";
const DECEMBER_2026 = file("document/bf_f2.3_1231.2026.xlsx");

/** 23:30 in Paris (winter time) on the given day. */
const parisNight = (day: string) => `${day}T22:30:00Z`;

/** The US business bankruptcy Series, as a Visitor reads it. */
async function bankruptcySeries() {
  const { data, error } = await visitor.from("series")
    .select("id, indicator_number, region_code, label, frequency, unit, decimals, seasonally_adjusted, status")
    .eq("publisher_code", "US_COURTS").eq("publisher_series_code", "F-2").single();
  if (error) throw error;
  return data;
}

/** The Series' stored periods and values, as a Visitor reads them. */
async function values() {
  const { id } = await bankruptcySeries();
  const { data, error } = await visitor.from("series_values").select("period, value")
    .eq("series_id", id).order("period");
  if (error) throw error;
  return data.map((v) => [v.period, v.value]);
}

/** The Series' Update log sentences, as a Visitor reads them. */
async function sentences() {
  const { id } = await bankruptcySeries();
  const { data, error } = await visitor.from("update_log").select("sentence").eq("series_id", id).order("id");
  if (error) throw error;
  return data.map((l) => l.sentence);
}

/** The Series' check, as the Owner sees it, and how many values are stored. */
async function check() {
  const { id } = await bankruptcySeries();
  const { data, error } = await owner.from("series_checks")
    .select("failure_reason, last_error, consecutive_failed_nights").eq("series_id", id).single();
  if (error) throw error;
  return { ...data, values: (await values()).length };
}

const BREAK_SENTENCE = "Break in Business failures, United States, from 2006 Q1: " +
  "The bankruptcy law of 2005 (BAPCPA), in force from 17 October 2005, changed who may file and how; " +
  "businesses rushed to file before it, then filings fell to a much lower level";

const nightWith = async (usCourts: Record<string, SavedAnswer>, day = "2026-12-07") =>
  await runNightAt(parisNight(day), { fred: {}, usCourts });

Deno.test("the first night loads US business bankruptcy filings of every quarter from 2001", async () => {
  await resetCollectedData();

  await nightWith({});

  assertEquals(await sentences(), ["History loaded: 2001 Q1 to 2026 Q3", BREAK_SENTENCE]);
  const stored = await values();
  // 103 quarters from 2001 Q1 to 2026 Q3, less the two US Courts gives only as
  // a PDF document (2004 Q4 and 2005 Q1): left out, never guessed.
  assertEquals(stored.length, 101);
  assertEquals(stored[0], ["2001-01-01", 10005]);
  assertEquals(stored.slice(14, 16), [["2004-07-01", 7574], ["2005-04-01", 8736]]);
  // A file whose columns are shifted one place to the right: read by the column names.
  assertEquals(stored.find(([period]) => period === "2013-10-01"), ["2013-10-01", 7556]);
  assertEquals(stored.at(-1), ["2026-07-01", 6697]);
});

Deno.test("the 2005 bankruptcy law is a major Break a Visitor can see", async () => {
  const { id } = await bankruptcySeries();

  const { data, error } = await visitor.from("breaks").select("period, importance").eq("series_id", id);
  if (error) throw error;

  assertEquals(data, [{ period: "2006-01-01", importance: "major" }]);
});

Deno.test("US business bankruptcies are collected, every quarter, not seasonally adjusted, in whole filings", async () => {
  const series = await bankruptcySeries();
  assertEquals(
    [series.indicator_number, series.region_code, series.status, series.label, series.frequency, series.unit],
    [15, "US", "active", "Business failures, United States", "quarterly", "business bankruptcy filings"],
  );
  assertEquals([series.decimals, series.seasonally_adjusted], [0, false]);
});

Deno.test("a quarter after the listed files is found on its page once US Courts publishes it", async () => {
  await resetCollectedData();
  // In January 2027, the page of the quarter to 31 December 2026 does not exist yet.
  const { requests } = await nightWith({}, "2027-01-20");
  assertEquals(await sentences(), ["History loaded: 2001 Q1 to 2026 Q3", BREAK_SENTENCE]);
  assert(requests.some((r) => r.url.pathname === `/${DECEMBER_2026_PAGE}`), "The quarter's page is not looked for");

  await nightWith({
    [DECEMBER_2026_PAGE]: "other/f-2-three-months_2026-12-31.html",
    [DECEMBER_2026]: "other/bf_f2.3_1231.2026.xlsx",
  }, "2027-02-10");

  assertEquals(
    (await sentences()).at(-1),
    "New value from US Courts: Business failures, United States, 2026 Q4: 6697 business bankruptcy filings",
  );
  assertEquals((await values()).at(-1), ["2026-10-01", 6697]);
});

/** Answers the collection does not recognise: a missed check, with what changed kept for the Owner, and nothing stored. */
async function assertRefused(usCourts: Record<string, SavedAnswer>, whatChanged: string, day?: string) {
  await resetCollectedData();

  await nightWith(usCourts, day);

  const result = await check();
  assertEquals([result.failure_reason, result.consecutive_failed_nights, result.values], [
    "US Courts's answer had an unexpected shape",
    1,
    0,
  ]);
  assert(result.last_error?.includes(whatChanged), `The Owner is not told what changed: ${result.last_error}`);
  // The Break is written once the Series is checked, whatever the check's result.
  assertEquals(await sentences(), [BREAK_SENTENCE]);
}

Deno.test("a file of another quarter in place of the listed one is refused, never stored as the listed quarter", async () => {
  await assertRefused({ [SEPTEMBER_2026]: `files/${JUNE_2026.slice("sites/default/files/".length)}` }, "JUN 30, 2026");
});

Deno.test("a file whose columns no longer say which cases are nonbusiness is refused", async () => {
  await assertRefused(
    { [SEPTEMBER_2026]: "other/bf_f2.3_0930.2026_nonbusiness_renamed.xlsx" },
    "0 of nonbusiness cases",
  );
});

Deno.test("a web page in place of an old file is refused", async () => {
  await assertRefused({ [MARCH_2001]: "pages/f-2-three-months_2026-09-30.html" }, "not the expected Excel file");
});

Deno.test("a quarter's page without an Excel file is refused, never skipped", async () => {
  // A page as US Courts gives the quarter to 31 December 2004: a PDF document only.
  await assertRefused(
    { [DECEMBER_2026_PAGE]: "pages/f-2-three-months_2004-12-31.html" },
    "links to 0 Excel files",
    "2027-02-10",
  );
});

Deno.test("a listed file missing at US Courts is a failed check that says so", async () => {
  await resetCollectedData();

  await nightWith({ [MARCH_2001]: { status: 404, body: "<html>Page Not Found</html>" } });

  const result = await check();
  assertEquals([result.failure_reason, result.consecutive_failed_nights, result.values], [
    "US Courts answered 404",
    1,
    0,
  ]);
  assert(result.last_error?.includes("0301_f23.xls"), `The Owner is not told which file: ${result.last_error}`);
});
