// Real compensation per hour for France and the European Union (Indicator 8,
// ticket #23), which Spock computes from Eurostat's figures: compensation of
// employees ÷ hours worked ÷ price of household consumption (current prices
// ÷ chain-linked volumes). Tested as a whole: nightly runs fed with saved
// Eurostat answers, and what a Visitor reads.
import { assert, assertEquals } from "jsr:@std/assert@1.0.19";
import { EUROSTAT_FULL_HISTORIES, night, owner, resetCollectedData, runNightAt, visitor } from "./harness.ts";

const FRANCE_COMPENSATION = "namq_10_a10.geo=FR.na_item=D1.nace_r2=TOTAL.s_adj=SA.unit=CP_MEUR";
const FRANCE_HOURS = "namq_10_a10_e.geo=FR.na_item=EMP_DC.nace_r2=TOTAL.s_adj=SCA.unit=THS_HW";

/** France's hours worked as Eurostat gave them, with one quarter's figure revised. */
async function franceHoursRevised(quarter: string, thousandHours: number): Promise<string> {
  const answer = JSON.parse(
    await Deno.readTextFile(new URL(`./saved_answers/eurostat/${FRANCE_HOURS}.json`, import.meta.url)),
  );
  answer.value[answer.dimension.time.category.index[quarter]] = thousandHours;
  return JSON.stringify(answer);
}

/** The real pay per hour Series of a Region, as a Visitor reads it. */
async function realPayPerHour(region: "FR" | "EU") {
  const { data, error } = await visitor
    .from("series")
    .select("id, label, unit, status, computed_from")
    .eq("indicator_number", 8)
    .eq("region_code", region)
    .single();
  if (error) throw error;
  return data;
}

/** A Series' stored values, by period. */
async function valuesOf(seriesId: number): Promise<Record<string, number>> {
  const { data, error } = await visitor.from("series_values").select("period, value").eq("series_id", seriesId)
    .order("period");
  if (error) throw error;
  return Object.fromEntries(data.map((v) => [v.period, Number(v.value)]));
}

/** A Series' Update log sentences, oldest first. */
async function sentencesOf(seriesId: number): Promise<string[]> {
  const { data, error } = await visitor.from("update_log").select("sentence").eq("series_id", seriesId).order("id");
  if (error) throw error;
  return data.map((l) => l.sentence);
}

Deno.test("the first run computes real pay per hour for France and the EU, as a hand calculation from Eurostat's figures gives", async () => {
  await resetCollectedData();

  await runNightAt(night("11-29"), { fred: {}, eurostat: EUROSTAT_FULL_HISTORIES });

  const france = await realPayPerHour("FR");
  const europeanUnion = await realPayPerHour("EU");
  // From the saved answers, France, 2026 Q2: compensation 390160.1 million
  // euros ÷ 11504000 thousand hours ÷ (household consumption 394995.9 million
  // euros at current prices ÷ 330234.7 at 2020 prices) = 28.3546 euros an
  // hour at 2020 prices. 1980 Q1: 65916.1 ÷ 10094700 ÷ (62693.5 ÷ 153534.9).
  const franceValues = await valuesOf(france.id);
  assertEquals(franceValues["2026-04-01"], 28.35);
  assertEquals(franceValues["1980-01-01"], 15.99);
  // Consumption prices reach 2026 Q3, but compensation and hours stop at
  // 2026 Q2: a quarter without all four figures has no value.
  assertEquals(franceValues["2026-07-01"], undefined);
  assertEquals(Object.keys(franceValues).length, 186);
  // European Union, 2026 Q2: 2339000.6 ÷ 89003624 ÷ (2521993.7 ÷ 1989647.5).
  // 1995 Q1: 754438.5 ÷ 76829589 ÷ (842948.4 ÷ 1256171.1).
  const europeanUnionValues = await valuesOf(europeanUnion.id);
  assertEquals(europeanUnionValues["2026-04-01"], 20.73);
  assertEquals(europeanUnionValues["1995-01-01"], 14.63);

  assertEquals(await sentencesOf(france.id), ["History loaded: 1980 Q1 to 2026 Q2"]);
  assertEquals(await sentencesOf(europeanUnion.id), ["History loaded: 1995 Q1 to 2026 Q2"]);
});

Deno.test("a Visitor reads real pay per hour as computed by Spock, with the four Eurostat figures it comes from", async () => {
  const france = await realPayPerHour("FR");
  const europeanUnion = await realPayPerHour("EU");

  assertEquals(
    [france.label, france.unit, france.status],
    ["Real compensation per hour (computed by Spock), France", "euros per hour at 2020 prices", "active"],
  );
  assertEquals(europeanUnion.label, "Real compensation per hour (computed by Spock), European Union");
  assertEquals(france.computed_from, [
    {
      role: "compensation",
      publisher: "EUROSTAT",
      code: "namq_10_a10",
      options: { geo: "FR", unit: "CP_MEUR", s_adj: "SA", na_item: "D1", nace_r2: "TOTAL" },
    },
    {
      role: "hours",
      publisher: "EUROSTAT",
      code: "namq_10_a10_e",
      options: { geo: "FR", unit: "THS_HW", s_adj: "SCA", na_item: "EMP_DC", nace_r2: "TOTAL" },
    },
    {
      role: "consumption_at_current_prices",
      publisher: "EUROSTAT",
      code: "namq_10_gdp",
      options: { geo: "FR", unit: "CP_MEUR", s_adj: "SCA", na_item: "P31_S14" },
    },
    {
      role: "consumption_at_2020_prices",
      publisher: "EUROSTAT",
      code: "namq_10_gdp",
      options: { geo: "FR", unit: "CLV20_MEUR", s_adj: "SCA", na_item: "P31_S14" },
    },
  ]);
  // The European Union is the 27 member states, and its compensation is
  // seasonally and calendar adjusted, like its other inputs.
  assertEquals(
    europeanUnion.computed_from.map((i: { options: Record<string, string> }) => [i.options.geo, i.options.s_adj]),
    [["EU27_2020", "SCA"], ["EU27_2020", "SCA"], ["EU27_2020", "SCA"], ["EU27_2020", "SCA"]],
  );
});

Deno.test("a new quarter of an input gives real pay per hour a new value, logged like any Series'", async () => {
  await resetCollectedData();
  await runNightAt(night("11-28"), {
    fred: {},
    eurostat: { ...EUROSTAT_FULL_HISTORIES, [FRANCE_COMPENSATION]: { withoutLatest: `${FRANCE_COMPENSATION}.json` } },
  });
  const france = await realPayPerHour("FR");
  assertEquals(await sentencesOf(france.id), ["History loaded: 1980 Q1 to 2026 Q1"]);

  // Eurostat releases France's compensation for 2026 Q2.
  await runNightAt(night("11-29"), { fred: {}, eurostat: EUROSTAT_FULL_HISTORIES });

  assertEquals(await sentencesOf(france.id), [
    "History loaded: 1980 Q1 to 2026 Q1",
    "New value from Eurostat: Real compensation per hour (computed by Spock), France, 2026 Q2: 28.35 euros per hour at 2020 prices",
  ]);
});

Deno.test("a revised input recalculates real pay per hour, and the Update log shows the old and the new value", async () => {
  await resetCollectedData();
  await runNightAt(night("11-28"), { fred: {}, eurostat: EUROSTAT_FULL_HISTORIES });

  // Eurostat revises France's hours worked in 2026 Q1 from 11516700 to
  // 11600000 thousand hours: 388394.7 ÷ 11600000 ÷ (390372.6 ÷ 329588.8) = 28.2689.
  await runNightAt(night("11-29"), {
    fred: {},
    eurostat: { ...EUROSTAT_FULL_HISTORIES, [FRANCE_HOURS]: { body: await franceHoursRevised("2026-Q1", 11600000) } },
  });

  const france = await realPayPerHour("FR");
  assertEquals((await valuesOf(france.id))["2026-01-01"], 28.27);
  assertEquals((await sentencesOf(france.id)).slice(1), [
    "Revision from Eurostat: Real compensation per hour (computed by Spock), France, 2026 Q1: 28.47 euros per hour at 2020 prices → 28.27 euros per hour at 2020 prices",
  ]);
});

Deno.test("when Eurostat cannot give one input, real pay per hour is not computed from the others, and the check fails", async () => {
  await resetCollectedData();

  await runNightAt(night("11-29"), {
    fred: {},
    eurostat: { ...EUROSTAT_FULL_HISTORIES, [FRANCE_HOURS]: { status: 503 } },
  });

  const france = await realPayPerHour("FR");
  assertEquals(await valuesOf(france.id), {});
  const { data: check, error } = await owner.from("series_checks")
    .select("failure_reason, last_error, consecutive_failed_nights").eq("series_id", france.id).single();
  if (error) throw error;
  assertEquals([check.failure_reason, check.consecutive_failed_nights], ["Eurostat answered 503", 1]);
  assert(check.last_error.includes("namq_10_a10_e"), `The Owner is not told which input: ${check.last_error}`);
  // The European Union's inputs were all given.
  assertEquals((await valuesOf((await realPayPerHour("EU")).id))["2026-04-01"], 20.73);
});
