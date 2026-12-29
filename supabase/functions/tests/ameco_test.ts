// Labour share of income (Indicator 9) for France and the European Union,
// from the European Commission's AMECO database (ticket #27). AMECO's latest
// years are the Commission's forecasts: Spock keeps only years that were over
// at AMECO's last update (decision 20). Tested as a whole: what a Visitor reads, and
// nightly runs fed with saved AMECO answers.
import { assert, assertEquals } from "jsr:@std/assert@1.0.19";
import { AMECO_FULL_HISTORIES, owner, resetCollectedData, runNightAt, visitor } from "./harness.ts";

const FRANCE = "AMECO_CHAPTER07-06.agg_method=0.freq=A.item=ALCD2.ref_area=FRA.reference=0.transformation=1.unit=0";

/** The AMECO Series, France first, as a Visitor reads them. */
async function amecoSeries() {
  const { data, error } = await visitor.from("series")
    .select("id, indicator_number, region_code, label, unit, decimals, status")
    .eq("publisher_code", "AMECO").order("region_code", { ascending: false });
  if (error) throw error;
  return data;
}

/** A Series' stored years and values, as a Visitor reads them. */
async function valuesOf(seriesId: number) {
  const { data, error } = await visitor.from("series_values").select("period, value")
    .eq("series_id", seriesId).order("period");
  if (error) throw error;
  return data.map((v) => [v.period.slice(0, 4), v.value]);
}

/** Each AMECO Series' Update log sentences, France first. */
async function sentences() {
  const lines = [];
  for (const series of await amecoSeries()) {
    const { data, error } = await visitor.from("update_log").select("sentence")
      .eq("series_id", series.id).is("details->break_id", null).order("id");
    if (error) throw error;
    lines.push(data.map((l) => l.sentence));
  }
  return lines;
}

/** 23:30 in Paris (winter time) on the given day. */
const parisNight = (day: string) => `${day}T22:30:00Z`;

Deno.test("the first night loads France's and the EU's labour share up to last year, never the Commission's forecasts", async () => {
  await resetCollectedData();

  await runNightAt(parisNight("2026-12-06"), { fred: {}, ameco: AMECO_FULL_HISTORIES });

  // AMECO's answer of 2026-12-06 runs to 2028; 2026 to 2028 are forecasts.
  assertEquals(await sentences(), [
    ["History loaded: 1960 to 2025"],
    ["History loaded: 1995 to 2025"],
  ]);
  const [france, eu] = await amecoSeries();
  const franceValues = await valuesOf(france.id);
  assertEquals(franceValues.length, 66);
  assertEquals(franceValues.slice(-2), [["2024", 66.65256], ["2025", 67.17467]]);
  const euValues = await valuesOf(eu.id);
  assertEquals(euValues.length, 31);
  assertEquals([euValues[0], euValues.at(-1)], [["1995", 64.54906], ["2025", 62.81894]]);
});

/** Tonight's Update log sentences of the AMECO Series, as a Visitor reads them. */
async function sentencesAfter(id: number) {
  const ids = (await amecoSeries()).map((s) => s.id);
  const { data, error } = await visitor.from("update_log").select("sentence").gt("id", id)
    .overlaps("series_ids", ids).order("id");
  if (error) throw error;
  return data.map((l) => l.sentence);
}

async function lastLineId(): Promise<number> {
  const { data } = await visitor.from("update_log").select("id").order("id", { ascending: false }).limit(1);
  return data?.[0]?.id ?? 0;
}

/** AMECO's saved answers (updated on 24 November 2026), given as if it had last updated them on another date. */
async function answersUpdatedOn(updated: string) {
  const answers: Record<string, { body: string }> = {};
  for (const [name, file] of Object.entries(AMECO_FULL_HISTORIES)) {
    const saved = await Deno.readTextFile(new URL(`./saved_answers/ameco/${file}`, import.meta.url));
    answers[name] = { body: JSON.stringify({ ...JSON.parse(saved), updated }) };
  }
  return answers;
}

Deno.test("AMECO's autumn forecast for a year stays out once that year is over", async () => {
  await resetCollectedData();
  await runNightAt(parisNight("2026-12-06"), { fred: {}, ameco: AMECO_FULL_HISTORIES });
  const before = await lastLineId();

  // 2026 is over, but AMECO's answer still dates from November 2026.
  await runNightAt(parisNight("2027-01-05"), { fred: {}, ameco: AMECO_FULL_HISTORIES });
  assertEquals(await sentencesAfter(before), []);

  // The same figures put back online in January are still November's forecasts.
  await runNightAt(parisNight("2027-01-06"), { fred: {}, ameco: await answersUpdatedOn("2027-01-04T09:00:00+0100") });
  assertEquals(await sentencesAfter(before), []);
  const [france] = await amecoSeries();
  assertEquals((await valuesOf(france.id)).at(-1), ["2025", 67.17467]);
});

Deno.test("a year's labour share arrives with AMECO's spring update of the next year, as a new value", async () => {
  await resetCollectedData();
  await runNightAt(parisNight("2026-12-06"), { fred: {}, ameco: AMECO_FULL_HISTORIES });
  const before = await lastLineId();

  // 23:30 in Paris, in summer time.
  await runNightAt("2027-05-20T21:30:00Z", { fred: {}, ameco: await answersUpdatedOn("2027-05-19T11:00:00+0200") });

  // 2027 and 2028 stay out.
  assertEquals(await sentencesAfter(before), [
    "New value from European Commission (AMECO): Labour share of income, France, 2026: 67.45606 percent of GDP at factor cost",
    "New value from European Commission (AMECO): Labour share of income, European Union, 2026: 62.7795 percent of GDP at factor cost",
  ]);
  const [france] = await amecoSeries();
  assertEquals((await valuesOf(france.id)).at(-1), ["2026", 67.45606]);
});

Deno.test("an AMECO answer that does not say when it was updated is refused, since its forecasts cannot be told apart", async () => {
  await resetCollectedData();
  const undated = JSON.parse(
    await Deno.readTextFile(new URL(`./saved_answers/ameco/${AMECO_FULL_HISTORIES[FRANCE]}`, import.meta.url)),
  );
  delete undated.updated;

  await runNightAt(parisNight("2026-12-06"), { fred: {}, ameco: { [FRANCE]: { body: JSON.stringify(undated) } } });

  const check = await franceCheck();
  assertEquals([check.failure_reason, check.values], [
    "European Commission (AMECO)'s answer had an unexpected shape",
    0,
  ]);
  assert(check.last_error?.includes("updated"), `The Owner is not told why: ${check.last_error}`);
});

Deno.test("France's and the EU's labour share are collected, yearly, in percent of GDP at factor cost", async () => {
  assertEquals(
    (await amecoSeries()).map((s) => [s.indicator_number, s.region_code, s.status, s.label, s.unit, s.decimals]),
    [
      [9, "FR", "active", "Labour share of income, France", "percent of GDP at factor cost", 1],
      [9, "EU", "active", "Labour share of income, European Union", "percent of GDP at factor cost", 1],
    ],
  );
});

/** France's check and stored values, as the Owner sees them. */
async function franceCheck() {
  const [france] = await amecoSeries();
  const { data, error } = await owner.from("series_checks")
    .select("failure_reason, last_error, consecutive_failed_nights").eq("series_id", france.id).single();
  if (error) throw error;
  return { ...data, values: (await valuesOf(france.id)).length };
}

Deno.test("an AMECO error is a failed check, with AMECO's own explanation kept for the Owner", async () => {
  await resetCollectedData();

  // AMECO's real answer for a dimension its dataset does not have (asked with `geo`).
  const invalid = '{ "error": [{"status": 400,"id": 150,"label": "INVALID_QUERY_DIMENSION: Query is invalid as per ' +
    'its structure\'s definition. Dimension \\"GEO\\" is not defined"}]}';
  await runNightAt(parisNight("2026-12-06"), { fred: {}, ameco: { [FRANCE]: { status: 400, body: invalid } } });

  const check = await franceCheck();
  assertEquals([check.failure_reason, check.consecutive_failed_nights, check.values], [
    "European Commission (AMECO) answered 400",
    1,
    0,
  ]);
  assert(check.last_error?.includes("INVALID_QUERY_DIMENSION"), `Not kept for the Owner: ${check.last_error}`);
});

Deno.test("AMECO out of reach is a failed check that says so", async () => {
  await resetCollectedData();

  await runNightAt(parisNight("2026-12-06"), { fred: {}, ameco: { [FRANCE]: "unreachable" } });

  const check = await franceCheck();
  assertEquals([check.failure_reason, check.consecutive_failed_nights], [
    "European Commission (AMECO) could not be reached",
    1,
  ]);
});

Deno.test("AMECO closed by the Commission for maintenance is a failed check that says so", async () => {
  await resetCollectedData();
  const closed = await Deno.readTextFile(
    new URL("./saved_answers/ameco/other/temporary_shutdown.html", import.meta.url),
  );

  await runNightAt(parisNight("2026-12-24"), {
    fred: {},
    ameco: { [FRANCE]: { body: closed, redirectedTo: "https://ec.europa.eu/temporaryshutdown/" } },
  });

  const check = await franceCheck();
  assertEquals([check.failure_reason, check.consecutive_failed_nights, check.values], [
    "European Commission (AMECO) is temporarily closed",
    1,
    0,
  ]);
});

Deno.test("an AMECO answer holding two variables is refused, and the Owner is told which option", async () => {
  await resetCollectedData();
  const twoItems = await Deno.readTextFile(
    new URL("./saved_answers/ameco/other/two_items_france.json", import.meta.url),
  );

  await runNightAt(parisNight("2026-12-06"), { fred: {}, ameco: { [FRANCE]: { body: twoItems } } });

  const check = await franceCheck();
  assertEquals([check.failure_reason, check.values], [
    "European Commission (AMECO)'s answer had an unexpected shape",
    0,
  ]);
  assert(check.last_error?.includes("2 ITEM"), `The Owner is not told which option: ${check.last_error}`);
});
