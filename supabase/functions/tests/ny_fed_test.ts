// US unemployment expectations (Indicator 14) from the New York Fed's Survey
// of Consumer Expectations (ticket #31): the mean probability that US
// unemployment will be higher one year from now, from the survey's chart
// data file. A change in the file's layout is a missed check, never guessed.
// Tested as a whole: what a Visitor or the Owner reads, and nightly runs fed
// with saved New York Fed files.
import { assert, assertEquals } from "jsr:@std/assert@1.0.19";
import { owner, resetCollectedData, runNightAt, type SavedAnswer, visitor } from "./harness.ts";

const FILE = "frbny-sce-data.xlsx";

/** The New York Fed's file as it gave it on 10 December 2026, with months up to November 2026. */
const DECEMBER_FILE = "frbny-sce-data_2026-12-10.xlsx";

/** 23:30 in Paris (winter time) on the given day. */
const parisNight = (day: string) => `${day}T22:30:00Z`;

/** The unemployment-expectations Series, as a Visitor reads it. */
async function expectationsSeries() {
  const { data, error } = await visitor.from("series")
    .select("id, indicator_number, region_code, label, frequency, unit, decimals, seasonally_adjusted, status")
    .eq("publisher_code", "NY_FED").eq("publisher_series_code", "SCE").single();
  if (error) throw error;
  return data;
}

/** The Series' stored months and values, as a Visitor reads them. */
async function values() {
  const { id } = await expectationsSeries();
  const { data, error } = await visitor.from("series_values").select("period, value")
    .eq("series_id", id).order("period");
  if (error) throw error;
  return data.map((v) => [v.period, v.value]);
}

/** The Series' Update log sentences, as a Visitor reads them. */
async function sentences() {
  const { id } = await expectationsSeries();
  const { data, error } = await visitor.from("update_log").select("sentence").eq("series_id", id).order("id");
  if (error) throw error;
  return data.map((l) => l.sentence);
}

/** The Series' check, as the Owner sees it, and how many values are stored. */
async function check() {
  const { id } = await expectationsSeries();
  const { data, error } = await owner.from("series_checks")
    .select("failure_reason, last_error, consecutive_failed_nights").eq("series_id", id).single();
  if (error) throw error;
  return { ...data, values: (await values()).length };
}

/** A night where the New York Fed gives this answer for its file. */
const nightWith = async (answer: SavedAnswer, day = "2026-12-10") =>
  await runNightAt(parisNight(day), { fred: {}, nyFed: { [FILE]: answer } });

Deno.test("the first night loads US unemployment expectations from June 2013, the survey's first month", async () => {
  await resetCollectedData();

  await nightWith(DECEMBER_FILE);

  assertEquals(await sentences(), ["History loaded: June 2013 to November 2026"]);
  const stored = await values();
  // June 2013 to November 2026: 13 years and 6 months, none missing.
  assertEquals(stored.length, 162);
  assertEquals(stored[0], ["2013-06-01", 35.72343063354492]);
  assertEquals(stored.slice(-2), [["2026-10-01", 45.31493759155273], ["2026-11-01", 41.8430290222168]]);
});

Deno.test("when the New York Fed publishes a month's survey, it arrives as a new value", async () => {
  await resetCollectedData();
  await nightWith("other/frbny-sce-data_without_november_2026.xlsx", "2026-12-07");
  assertEquals(await sentences(), ["History loaded: June 2013 to October 2026"]);

  await nightWith(DECEMBER_FILE, "2026-12-08");

  assertEquals(await sentences(), [
    "History loaded: June 2013 to October 2026",
    "New value from New York Fed: Consumer confidence and unemployment fears (unemployment expectations), " +
    "United States, November 2026: 41.8%",
  ]);
  assertEquals((await values()).at(-1), ["2026-11-01", 41.8430290222168]);
});

Deno.test("US unemployment expectations are collected, monthly, not seasonally adjusted, in percent with one decimal", async () => {
  const series = await expectationsSeries();
  assertEquals(
    [series.indicator_number, series.region_code, series.status, series.label, series.frequency, series.unit],
    [
      14,
      "US",
      "active",
      "Consumer confidence and unemployment fears (unemployment expectations), United States",
      "monthly",
      "percent",
    ],
  );
  assertEquals([series.decimals, series.seasonally_adjusted], [1, false]);
});

/** A file the collector does not recognise: a missed check, with what changed kept for the Owner, and nothing stored. */
async function assertRefused(answer: SavedAnswer, whatChanged: string) {
  await resetCollectedData();

  await nightWith(answer);

  const result = await check();
  assertEquals([result.failure_reason, result.consecutive_failed_nights, result.values], [
    "New York Fed's answer had an unexpected shape",
    1,
    0,
  ]);
  assert(result.last_error?.includes(whatChanged), `The Owner is not told what changed: ${result.last_error}`);
  assertEquals(await sentences(), []);
}

Deno.test("a file whose column is named differently is refused, never read as the same figure", async () => {
  await assertRefused("other/frbny-sce-data_column_renamed.xlsx", '"Median probability');
});

Deno.test("a text in place of a value is refused, never read as a number or left out", async () => {
  await assertRefused("other/frbny-sce-data_text_for_a_value.xlsx", '"n/a" for October 2026');
});

Deno.test("a month missing between two months is refused, never left as a silent gap", async () => {
  await assertRefused("other/frbny-sce-data_month_missing.xlsx", "where May 2026 was expected");
});

Deno.test("a month without a value is refused, never left as a silent gap", async () => {
  await assertRefused("other/frbny-sce-data_value_missing.xlsx", "no value for May 2026");
});

Deno.test("a web page in place of the Excel file is refused", async () => {
  await assertRefused({ body: "<!DOCTYPE html><html><head><title>Page Not Found</title></head></html>" }, "zip");
});

Deno.test("a New York Fed error is a failed check that says so", async () => {
  await resetCollectedData();

  await nightWith({ status: 404, body: "<html>Not Found</html>" });

  const result = await check();
  assertEquals([result.failure_reason, result.consecutive_failed_nights], ["New York Fed answered 404", 1]);
});

Deno.test("the New York Fed out of reach is a failed check that says so", async () => {
  await resetCollectedData();

  await nightWith("unreachable");

  const result = await check();
  assertEquals([result.failure_reason, result.consecutive_failed_nights], ["New York Fed could not be reached", 1]);
});
