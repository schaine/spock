// Unusual values, first Indicator: the US unemployment rate (ticket #117,
// spec #115, ADR 0007). Tested as a whole: nightly runs fed with FRED's real
// UNRATE history, and what a Visitor reads.
import { assert, assertEquals } from "jsr:@std/assert@1.0.19";
import { FRED_FULL_HISTORIES, night, resetCollectedData, runNightAt, visitor } from "./harness.ts";

const UNRATE_FULL = { fred: { UNRATE: FRED_FULL_HISTORIES.UNRATE } };

/** The Unusual values of the US unemployment rate, as a Visitor reads them, oldest first. */
async function usUnemploymentUnusualValues() {
  const { data, error } = await visitor.from("openings")
    .select(
      "direction, basis, opened_period, ended_period, found_on, found_on_first_run, label, based_on, " +
        "usual_range_low, usual_range_high, sentence",
    )
    .eq("kind", "unusual_value").eq("indicator_number", 1).eq("region_code", "US")
    .order("opened_period");
  if (error) throw error;
  // deno-lint-ignore no-explicit-any
  return data as any[];
}

async function usUnemploymentCheckStatus() {
  const { data, error } = await visitor.from("check_status").select("status")
    .eq("kind", "unusual_value").eq("indicator_number", 1).eq("region_code", "US");
  if (error) throw error;
  return data.map((s) => s.status);
}

Deno.test("a nightly run with the real history records the Unusual values of the 2008 crisis and of 2020, with their dates, values, Usual range and sentence", async () => {
  await resetCollectedData();
  await runNightAt(night("11-29"), UNRATE_FULL);

  const found = await usUnemploymentUnusualValues();
  const crisis = found.find((o) => o.opened_period === "2009-02-01");
  assertEquals(crisis, {
    direction: "up",
    basis: "usual_range",
    opened_period: "2009-02-01",
    ended_period: "2010-01-01",
    found_on: "2026-11-29",
    found_on_first_run: true,
    label: "Found on 29 November 2026, from today's figures",
    // January 2009: 7.8% against 5.0%; February 2009: 8.3% against 4.9%.
    based_on: [
      { period: "2009-01-01", value: 7.8, value_a_year_earlier: 5, change: 2.8 },
      { period: "2009-02-01", value: 8.3, value_a_year_earlier: 4.9, change: 3.4 },
    ],
    usual_range_low: -1.6,
    usual_range_high: 2.5,
    sentence: "Unemployment rate, United States: up 3.4 points over the year to February 2009, " +
      "for the second month in a row. A bigger rise than in 95% of the past since 1948. " +
      "The largest since June 1975. Ended in January 2010, after two releases back in its Usual range.",
  });

  const covid = found.find((o) => o.opened_period === "2020-05-01");
  assertEquals(covid?.direction, "up");
  assertEquals(covid?.ended_period, "2021-02-01");
  // April 2020: 14.8% against 3.7%; May 2020: 13.2% against 3.6%.
  assertEquals(covid?.based_on, [
    { period: "2020-04-01", value: 14.8, value_a_year_earlier: 3.7, change: 11.1 },
    { period: "2020-05-01", value: 13.2, value_a_year_earlier: 3.6, change: 9.6 },
  ]);
  assertEquals(
    covid?.sentence,
    "Unemployment rate, United States: up 9.6 points over the year to May 2020, for the second month in a row. " +
      "A bigger rise than in 95% of the past since 1948. The largest since April 2020. " +
      "Ended in February 2021, after two releases back in its Usual range.",
  );

  assertEquals(await usUnemploymentCheckStatus(), ["checked"]);
});

Deno.test("a single release outside the Usual range opens nothing", async () => {
  await resetCollectedData();
  await runNightAt(night("11-29"), UNRATE_FULL);

  // October 2014 fell 1.5 points over the year, below its Usual range; September
  // and November 2014 stayed inside it.
  const found = await usUnemploymentUnusualValues();
  assert(found.length > 0);
  assertEquals(
    found.filter((o) => o.opened_period >= "2014-01-01" && o.opened_period < "2016-01-01"),
    [],
  );
  assert(!found.some((o) => o.ended_period === null && o.opened_period < "2020-01-01"));
});

Deno.test("a sudden fall opens an Unusual value too", async () => {
  await resetCollectedData();
  await runNightAt(night("11-29"), UNRATE_FULL);

  const found = await usUnemploymentUnusualValues();
  const recovery = found.find((o) => o.opened_period === "2021-05-01");
  assertEquals(recovery?.direction, "down");
  assertEquals(recovery?.ended_period, "2022-09-01");
  assertEquals(
    recovery?.sentence,
    "Unemployment rate, United States: down 7.4 points over the year to May 2021, for the second month in a row. " +
      "A bigger fall than in 95% of the past since 1948. The largest since April 2021. " +
      "Ended in September 2022, after two releases back in its Usual range.",
  );
});

Deno.test("the first run's Unusual values are labelled as found from today's figures, and later nights record nothing twice", async () => {
  await resetCollectedData();
  // The first night FRED's figures stop at April 2020: one release outside, nothing open yet for 2020.
  await runNightAt(night("11-29"), { fred: { UNRATE: "UNRATE_through_2020-04.json" } });
  const firstNight = await usUnemploymentUnusualValues();
  assert(firstNight.length > 0);
  assert(firstNight.every((o) => o.found_on_first_run && o.found_on === "2026-11-29"));
  assert(firstNight.every((o) => o.label === "Found on 29 November 2026, from today's figures"));
  assert(!firstNight.some((o) => o.opened_period >= "2020-01-01"));

  // The next night brings the rest of the history; the night after changes nothing.
  await runNightAt(night("11-30"), UNRATE_FULL);
  await runNightAt(night("12-01"), UNRATE_FULL);

  const later = await usUnemploymentUnusualValues();
  assertEquals(later.slice(0, firstNight.length), firstNight);
  assertEquals(
    later.slice(firstNight.length).map((o) => [o.opened_period, o.found_on, o.found_on_first_run, o.label]),
    [
      ["2020-05-01", "2026-11-30", false, null],
      ["2021-05-01", "2026-11-30", false, null],
    ],
  );
});

Deno.test("an Unusual value open one night gets its end on the night that shows two releases back inside", async () => {
  await resetCollectedData();
  // FRED's figures stop at December 2020 the first night: the 2020 Unusual value is still open.
  await runNightAt(night("11-29"), { fred: { UNRATE: "UNRATE_through_2020-12.json" } });
  const open = (await usUnemploymentUnusualValues()).find((o) => o.opened_period === "2020-05-01");
  assertEquals(open?.ended_period, null);
  assertEquals(
    open?.sentence,
    "Unemployment rate, United States: up 9.6 points over the year to May 2020, for the second month in a row. " +
      "A bigger rise than in 95% of the past since 1948. The largest since April 2020.",
  );

  await runNightAt(night("11-30"), UNRATE_FULL);

  const ended = (await usUnemploymentUnusualValues()).filter((o) => o.opened_period === "2020-05-01");
  assertEquals(ended.length, 1);
  assertEquals(ended[0].ended_period, "2021-02-01");
  assertEquals(
    ended[0].sentence,
    open!.sentence + " Ended in February 2021, after two releases back in its Usual range.",
  );
  assertEquals(ended[0].label, "Found on 29 November 2026, from today's figures");
});

Deno.test("with under 5 years of history, nothing opens and the check status says too little history", async () => {
  await resetCollectedData();
  // FRED's UNRATE of 9 January 2020, from May 2018: 20 months.
  await runNightAt(night("11-29"), { fred: { UNRATE: "UNRATE_vintage_2020-01-09_from_2018-05.json" } });

  assertEquals(await usUnemploymentUnusualValues(), []);
  assertEquals(await usUnemploymentCheckStatus(), ["too_little_history"]);
});

Deno.test("with no values at all, the check status says missing data", async () => {
  await resetCollectedData();
  await runNightAt(night("11-29"), { fred: {} });

  assertEquals(await usUnemploymentUnusualValues(), []);
  assertEquals(await usUnemploymentCheckStatus(), ["missing_data"]);
});

Deno.test("a Visitor reads Unusual values and check status but cannot write them", async () => {
  await resetCollectedData();
  await runNightAt(night("11-29"), UNRATE_FULL);
  const before = await usUnemploymentUnusualValues();
  assert(before.length > 0);

  const { error: insertError } = await visitor.from("openings").insert({
    kind: "unusual_value",
    indicator_number: 1,
    region_code: "US",
    direction: "up",
    basis: "usual_range",
    opened_period: "2026-10-01",
    found_on: "2026-11-29",
    found_on_first_run: false,
    based_on: [],
    sentence: "Written by a Visitor",
  });
  assert(insertError, "a Visitor must not be able to add an Unusual value");
  await visitor.from("openings").update({ sentence: "Changed by a Visitor" }).eq("indicator_number", 1);
  await visitor.from("openings").delete().eq("indicator_number", 1);
  assertEquals(await usUnemploymentUnusualValues(), before);

  const { error: statusError } = await visitor.from("check_status").insert({
    kind: "unusual_value",
    indicator_number: 4,
    region_code: "US",
    status: "checked",
    checked_at: new Date().toISOString(),
  });
  assert(statusError, "a Visitor must not be able to write a check status");
  await visitor.from("check_status").update({ status: "missing_data" }).eq("indicator_number", 1);
  assertEquals(await usUnemploymentCheckStatus(), ["checked"]);
});
