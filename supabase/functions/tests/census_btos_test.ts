// Share of firms using AI (Indicator 22) for the United States, from the
// Census Bureau's Business Trends and Outlook Survey (ticket #29): the
// original question's archived file, then the current file of the reworded
// question, with a major Break on 17 November 2025. A change in a file's
// layout or question is a missed check, never guessed. Tested as a whole:
// what a Visitor or the Owner reads, and nightly runs fed with saved Census
// Bureau files.
import { assert, assertEquals } from "jsr:@std/assert@1.0.19";
import { owner, resetCollectedData, runNightAt, type SavedAnswer, visitor } from "./harness.ts";

const CURRENT = "National.xlsx";
const ORIGINAL = "AI Core Questions.xlsx";

/** Both files as the Census Bureau gave them on 6 December 2026: figures up to the cycle of 16 November 2026. */
const DECEMBER_FILES = { [ORIGINAL]: "ai_core_questions_2026-12-06.xlsx", [CURRENT]: "National_2026-12-06.xlsx" };

/** 23:30 in Paris (winter time) on the given day. */
const parisNight = (day: string) => `${day}T22:30:00Z`;

/** The AI-use Series, as a Visitor reads it. */
async function aiUseSeries() {
  const { data, error } = await visitor.from("series")
    .select("id, indicator_number, region_code, label, frequency, unit, decimals, seasonally_adjusted, status")
    .eq("publisher_code", "CENSUS").eq("publisher_series_code", "BTOS").single();
  if (error) throw error;
  return data;
}

/** The Series' stored periods and values, as a Visitor reads them. */
async function values() {
  const { id } = await aiUseSeries();
  const { data, error } = await visitor.from("series_values").select("period, value")
    .eq("series_id", id).order("period");
  if (error) throw error;
  return data.map((v) => [v.period, v.value]);
}

/** The Series' Update log sentences, Breaks included, as a Visitor reads them. */
async function sentences() {
  const { id } = await aiUseSeries();
  const { data, error } = await visitor.from("update_log").select("sentence").eq("series_id", id).order("id");
  if (error) throw error;
  return data.map((l) => l.sentence);
}

/** The Series' check, as the Owner sees it, and how many values are stored. */
async function check() {
  const { id } = await aiUseSeries();
  const { data, error } = await owner.from("series_checks")
    .select("failure_reason, last_error, consecutive_failed_nights").eq("series_id", id).single();
  if (error) throw error;
  return { ...data, values: (await values()).length };
}

const BREAK_SENTENCE = "Break in Share of firms using AI, United States, from 17 November 2025: " +
  'From this date, the survey asks whether a business used AI "in any of its business functions" instead of ' +
  '"in producing goods or services"; more businesses answer yes, so the Census Bureau started a new series';

/** A night where the Census Bureau gives these files; the one not named is the December file. */
const nightWith = async (answers: Record<string, SavedAnswer>, day = "2026-12-06") =>
  await runNightAt(parisNight(day), { fred: {}, census: { ...DECEMBER_FILES, ...answers } });

Deno.test("the first night loads the share of US firms using AI from September 2023, both questions in one Series", async () => {
  await resetCollectedData();

  await nightWith({});

  assertEquals(await sentences(), ["History loaded: 11 September 2023 to 16 November 2026", BREAK_SENTENCE]);
  const stored = await values();
  // 54 cycles of the original question (September 2023 to September 2025),
  // none during the autumn 2025 shutdown, then 27 of the reworded one.
  assertEquals(stored.length, 81);
  assertEquals(stored[0], ["2023-09-11", 3.7]);
  assertEquals(stored.slice(52, 55), [["2025-09-08", 9.9], ["2025-09-22", 10], ["2025-11-17", 17.3]]);
  assertEquals(stored.at(-1), ["2026-11-16", 24.6]);
});

Deno.test("the rewording of 17 November 2025 is a major Break a Visitor can see", async () => {
  const { id } = await aiUseSeries();

  const { data, error } = await visitor.from("breaks").select("period, importance").eq("series_id", id);
  if (error) throw error;

  assertEquals(data, [{ period: "2025-11-17", importance: "major" }]);
});

Deno.test("when the Census Bureau adds a cycle to the current file, it arrives as a new value", async () => {
  await resetCollectedData();
  await nightWith({ [CURRENT]: "other/National_without_2026-11-16.xlsx" }, "2026-12-02");
  assertEquals((await sentences())[0], "History loaded: 11 September 2023 to 2 November 2026");

  await nightWith({}, "2026-12-03");

  assertEquals(
    (await sentences()).at(-1),
    "New value from US Census Bureau: Share of firms using AI, United States, 16 November 2026: 24.6 percent of firms",
  );
  assertEquals((await values()).at(-1), ["2026-11-16", 24.6]);
});

Deno.test("US firms using AI is collected, every two weeks, not seasonally adjusted, in percent of firms with one decimal", async () => {
  const series = await aiUseSeries();
  assertEquals(
    [series.indicator_number, series.region_code, series.status, series.label, series.frequency, series.unit],
    [22, "US", "active", "Share of firms using AI, United States", "every_two_weeks", "percent of firms"],
  );
  assertEquals([series.decimals, series.seasonally_adjusted], [1, false]);
});

/** Files the collector does not recognise: a missed check, with what changed kept for the Owner, and nothing stored. */
async function assertRefused(answers: Record<string, SavedAnswer>, whatChanged: string) {
  await resetCollectedData();

  await nightWith(answers);

  const result = await check();
  assertEquals([result.failure_reason, result.consecutive_failed_nights, result.values], [
    "US Census Bureau's answer had an unexpected shape",
    1,
    0,
  ]);
  assert(result.last_error?.includes(whatChanged), `The Owner is not told what changed: ${result.last_error}`);
  assertEquals(await sentences(), [BREAK_SENTENCE]);
}

Deno.test("a reworded question is refused, never read as the same measure", async () => {
  await assertRefused({ [CURRENT]: "other/National_question_reworded.xlsx" }, "0 rows for the answer");
});

Deno.test("a text in place of a share is refused, never read as a number or left out", async () => {
  await assertRefused({ [CURRENT]: "other/National_text_for_a_share.xlsx" }, '"S" for cycle 202623');
});

Deno.test("a cycle with a figure in both files is refused, never one picked over the other", async () => {
  await assertRefused(
    { [ORIGINAL]: "other/ai_core_questions_cycle_in_both_files.xlsx" },
    "both give a figure for cycle 202524",
  );
});

Deno.test("the current file served in place of the archived one is refused", async () => {
  await assertRefused({ [ORIGINAL]: DECEMBER_FILES[CURRENT] }, 'no sheet named "National Estimates"');
});

Deno.test("the archived file missing at the Census Bureau is a failed check that says so", async () => {
  await resetCollectedData();

  await nightWith({ [ORIGINAL]: { status: 404, body: "<html>Not Found</html>" } });

  const result = await check();
  assertEquals([result.failure_reason, result.consecutive_failed_nights, result.values], [
    "US Census Bureau answered 404",
    1,
    0,
  ]);
});
