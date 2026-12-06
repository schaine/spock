// Data-centre construction spending (Indicator 23) for the United States,
// from the "Data center" column of the Census Bureau's construction spending
// file (ticket #28). A change in the file's layout is a missed check, never
// guessed. Tested as a whole: what a Visitor or the Owner reads, and nightly
// runs fed with saved Census Bureau files.
import { assert, assertEquals } from "jsr:@std/assert@1.0.19";
import { owner, resetCollectedData, runNightAt, type SavedAnswer, visitor } from "./harness.ts";

const FILE = "privsatime.xlsx";

/** The Census Bureau's file of 1 December 2026, with figures up to October 2026. */
const DECEMBER_FILE = { [FILE]: "privsatime_2026-12-01.xlsx" };

/** 23:30 in Paris (winter time) on the given day. */
const parisNight = (day: string) => `${day}T22:30:00Z`;

/** The data-centre Series, as a Visitor reads it. */
async function dataCentreSeries() {
  const { data, error } = await visitor.from("series")
    .select("id, indicator_number, region_code, label, unit, decimals, seasonally_adjusted, status")
    .eq("publisher_code", "CENSUS").eq("publisher_series_code", FILE).single();
  if (error) throw error;
  return data;
}

/** The Series' stored months and values, as a Visitor reads them. */
async function values() {
  const { id } = await dataCentreSeries();
  const { data, error } = await visitor.from("series_values").select("period, value")
    .eq("series_id", id).order("period");
  if (error) throw error;
  return data.map((v) => [v.period, v.value]);
}

/** The Series' Update log sentences, as a Visitor reads them. */
async function sentences() {
  const { id } = await dataCentreSeries();
  const { data, error } = await visitor.from("update_log").select("sentence")
    .eq("series_id", id).is("details->break_id", null).order("id");
  if (error) throw error;
  return data.map((l) => l.sentence);
}

/** The Series' check, as the Owner sees it, and how many values are stored. */
async function check() {
  const { id } = await dataCentreSeries();
  const { data, error } = await owner.from("series_checks")
    .select("failure_reason, last_error, consecutive_failed_nights").eq("series_id", id).single();
  if (error) throw error;
  return { ...data, values: (await values()).length };
}

/** A night where the Census Bureau gives this answer for the file. */
const nightWith = async (answer: SavedAnswer, day = "2026-12-06") =>
  await runNightAt(parisNight(day), { fred: {}, census: { [FILE]: answer } });

Deno.test("the first night loads US data-centre construction from January 2014, the first month the file gives it", async () => {
  await resetCollectedData();

  await runNightAt(parisNight("2026-12-06"), { fred: {}, census: DECEMBER_FILE });

  assertEquals(await sentences(), ["History loaded: January 2014 to October 2026"]);
  const stored = await values();
  // January 2014 to October 2026: 12 years and 10 months.
  assertEquals(stored.length, 154);
  assertEquals(stored[0], ["2014-01-01", 1637]);
  assertEquals(stored.slice(-3), [["2026-08-01", 89744], ["2026-09-01", 97392], ["2026-10-01", 105186]]);
});

Deno.test("when the Census Bureau adds a month to the file, it arrives as a new value", async () => {
  await resetCollectedData();
  await nightWith("other/privsatime_without_october_2026.xlsx", "2026-11-30");
  assertEquals(await sentences(), ["History loaded: January 2014 to September 2026"]);

  await nightWith(DECEMBER_FILE[FILE], "2026-12-01");

  assertEquals(await sentences(), [
    "History loaded: January 2014 to September 2026",
    "New value from US Census Bureau: Data-centre construction spending, United States, October 2026: " +
    "105186 million dollars, annual rate",
  ]);
  assertEquals((await values()).at(-1), ["2026-10-01", 105186]);
});

Deno.test("US data-centre construction is collected, monthly, seasonally adjusted, in million dollars at an annual rate", async () => {
  const series = await dataCentreSeries();
  assertEquals(
    [series.indicator_number, series.region_code, series.status, series.label, series.unit, series.decimals],
    [23, "US", "active", "Data-centre construction spending, United States", "million dollars, annual rate", 0],
  );
  assertEquals(series.seasonally_adjusted, true);
});

/** A file the collector does not recognise: a missed check, with what changed kept for the Owner, and nothing stored. */
async function assertRefused(answer: SavedAnswer, whatChanged: string) {
  await resetCollectedData();

  await nightWith(answer);

  const result = await check();
  assertEquals([result.failure_reason, result.consecutive_failed_nights, result.values], [
    "US Census Bureau's answer had an unexpected shape",
    1,
    0,
  ]);
  assert(result.last_error?.includes(whatChanged), `The Owner is not told what changed: ${result.last_error}`);
  assertEquals(await sentences(), []);
}

Deno.test("a file whose title no longer says seasonally adjusted is refused, never read as if it were", async () => {
  // The Census Bureau's real file of values not seasonally adjusted, under the expected name.
  await assertRefused("other/privtime_2026-12-01.xlsx", "Not Seasonally Adjusted");
});

Deno.test("a file without a column named Data center is refused, never read from another column", async () => {
  await assertRefused("other/privsatime_column_renamed.xlsx", 'columns named "Data center"');
});

Deno.test("a file whose months are written differently is refused, never guessed", async () => {
  await assertRefused("other/privsatime_month_written_differently.xlsx", "October 2026p");
});

Deno.test("a figure that is not a number, such as one the Census Bureau withholds, is refused, never filled in", async () => {
  await assertRefused("other/privsatime_value_withheld.xlsx", "(S)");
});

Deno.test("a web page in place of the Excel file is refused", async () => {
  await assertRefused({ body: "<!DOCTYPE html><html><head><title>Page Not Found</title></head></html>" }, "zip");
});

Deno.test("a Census Bureau error is a failed check that says so", async () => {
  await resetCollectedData();

  await nightWith({ status: 404, body: "<html>Not Found</html>" });

  const result = await check();
  assertEquals([result.failure_reason, result.consecutive_failed_nights], ["US Census Bureau answered 404", 1]);
});

Deno.test("the Census Bureau out of reach is a failed check that says so", async () => {
  await resetCollectedData();

  await nightWith("unreachable");

  const result = await check();
  assertEquals([result.failure_reason, result.consecutive_failed_nights], ["US Census Bureau could not be reached", 1]);
});

Deno.test("a blank row among the months is refused, never read as the end of the history", async () => {
  await assertRefused("other/privsatime_blank_row_among_months.xlsx", "Jul-26");
});

Deno.test("a month without a figure between months with one is refused, never left as a silent gap", async () => {
  await assertRefused("other/privsatime_figure_missing.xlsx", "Sep-26r");
});
