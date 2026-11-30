// Breaks (ticket #24): dates at which a Series changes method, so values
// before and after are not strictly comparable. Tested as a whole: nightly
// runs fed with saved Publisher answers, and what a Visitor reads.
import { assert, assertEquals } from "jsr:@std/assert@1.0.19";
import {
  ECB_FULL_HISTORIES,
  EUROSTAT_FULL_HISTORIES,
  FRED_FULL_HISTORIES,
  night,
  resetCollectedData,
  runNightAt,
  visitor,
} from "./harness.ts";

/** The id of the Eurostat Series with exactly these options, as a Visitor reads it. */
async function eurostatSeriesId(code: string, options: Record<string, string>): Promise<number> {
  const { data, error } = await visitor.from("series").select("id").eq("publisher_series_code", code)
    .eq("publisher_options", JSON.stringify(options)).single();
  if (error) throw error;
  return data.id as number;
}

const franceUnemploymentRate = () =>
  eurostatSeriesId("une_rt_m", { age: "TOTAL", geo: "FR", sex: "T", unit: "PC_ACT", s_adj: "SA" });

Deno.test("a Visitor reads each Break with its date, major or minor label and explanation, but cannot add one", async () => {
  const seriesId = await franceUnemploymentRate();

  const { data, error } = await visitor.from("breaks").select("period, importance, explanation")
    .eq("series_id", seriesId);
  if (error) throw error;
  assertEquals(data, [{
    period: "2003-01-01",
    importance: "major",
    explanation:
      "From this month, Eurostat's figures cover France with its overseas departments (Mayotte included since a change in October 2026); before, mainland France only",
  }]);

  const { error: writeError } = await visitor.from("breaks").insert({
    series_id: seriesId,
    period: "2020-01-01",
    importance: "minor",
    explanation: "Written by a Visitor",
  });
  assert(writeError, "a Visitor must not be able to add a Break");
});

/** The Update log's change-to-a-Series lines, as a Visitor reads them, oldest first. */
async function seriesChangeLines() {
  const { data, error } = await visitor.from("update_log").select("logged_at, series_id, sentence, details")
    .eq("kind", "series_change").order("id");
  if (error) throw error;
  return data;
}

Deno.test("the first night writes one change-to-a-Series line per Break, and later nights do not write it again", async () => {
  await resetCollectedData();
  const { count, error } = await visitor.from("breaks").select("*", { count: "exact", head: true });
  if (error) throw error;
  const seriesId = await franceUnemploymentRate();

  await runNightAt(night("11-29"), { fred: {} });
  await runNightAt(night("11-30"), { fred: {} });

  const lines = await seriesChangeLines();
  assertEquals(lines.length, count);
  const france = lines.filter((l) => l.series_id === seriesId);
  assertEquals(france.length, 1);
  assertEquals(new Date(france[0].logged_at).toISOString(), new Date(night("11-29")).toISOString());
  assertEquals(
    france[0].sentence,
    "Break in Unemployment rate, France, from January 2003: From this month, Eurostat's figures cover France with its overseas departments (Mayotte included since a change in October 2026); before, mainland France only",
  );
  const { data: franceBreak } = await visitor.from("breaks").select("id").eq("series_id", seriesId).single();
  assertEquals(france[0].details, { break_id: franceBreak!.id, period: "2003-01-01", importance: "major" });
});

Deno.test("every Break falls inside its Series' history, with values before and from it", async () => {
  await resetCollectedData();
  await runNightAt(night("11-29"), {
    fred: FRED_FULL_HISTORIES,
    eurostat: EUROSTAT_FULL_HISTORIES,
    ecb: ECB_FULL_HISTORIES,
  });

  const { data: breaks, error } = await visitor.from("breaks").select("series_id, period");
  if (error) throw error;
  // The known Breaks of the collected Series (ticket #24), all of them Eurostat's.
  assertEquals(breaks.length, 29);
  for (const { series_id, period } of breaks) {
    const before = await visitor.from("series_values").select("period", { count: "exact", head: true })
      .eq("series_id", series_id).lt("period", period);
    const atOrAfter = await visitor.from("series_values").select("period", { count: "exact", head: true })
      .eq("series_id", series_id).gte("period", period);
    assert(before.count! > 0 && atOrAfter.count! > 0, `Series ${series_id}: no values on both sides of ${period}`);
  }
});

Deno.test("a Break whose reason Eurostat does not give is minor, so no chart shows a tick it cannot explain", async () => {
  const { data, error } = await visitor.from("breaks").select("importance")
    .eq("explanation", "Eurostat marks a break in the series here; its notes do not say why");
  if (error) throw error;
  assertEquals(data.length, 12);
  assertEquals(data.filter((b) => b.importance === "major").length, 0);
});
