// Divergences, first one: W4 "Are young people hit first?" (ticket #124,
// spec #115, ADR 0007). Tested as a whole: nightly runs fed with the
// Publishers' real saved answers, and what a Visitor reads.
import { assert, assertEquals } from "jsr:@std/assert@1.0.19";
import {
  EUROSTAT_FULL_HISTORIES,
  FRED_FULL_HISTORIES,
  night,
  resetCollectedData,
  runNightAt,
  visitor,
} from "./harness.ts";

const youthFrance = "une_rt_m.age=Y_LT25.geo=FR.s_adj=SA.sex=T.unit=PC_ACT";
const totalFrance = "une_rt_m.age=TOTAL.geo=FR.s_adj=SA.sex=T.unit=PC_ACT";

/** W4's Divergences in one Region, as a Visitor reads them, oldest first. */
async function w4Divergences(region: string) {
  const { data, error } = await visitor.from("openings")
    .select(
      "direction, basis, opened_period, found_on, found_on_first_run, label, ended_period, based_on, " +
        "usual_range_low, usual_range_high, sentence",
    )
    .eq("kind", "divergence").eq("watched_relationship_number", 4).eq("region_code", region)
    .order("opened_period");
  if (error) throw error;
  // deno-lint-ignore no-explicit-any
  return data as any[];
}

/** W4's check status in each Region, as a Visitor reads it. */
async function w4Statuses(): Promise<Record<string, string>> {
  const { data, error } = await visitor.from("check_status").select("region_code, status")
    .eq("kind", "divergence").eq("watched_relationship_number", 4);
  if (error) throw error;
  return Object.fromEntries(data.map((s) => [s.region_code, s.status]));
}

const US_UNEMPLOYMENT = {
  fred: { UNRATE: FRED_FULL_HISTORIES.UNRATE, LNS14024887: FRED_FULL_HISTORIES.LNS14024887 },
};

Deno.test("the gap between youth and overall unemployment opens a Divergence: the United States in 2020", async () => {
  await resetCollectedData();
  await runNightAt(night("12-01"), US_UNEMPLOYMENT);

  const covid = (await w4Divergences("US")).find((o) => o.opened_period === "2020-05-01");
  // April 2020: 27.5% against 14.8%, a gap of 12.7 points, 4.6 a year earlier: up 8.1 points.
  // May 2020: 25.1% against 13.2%, a gap of 11.9 points, 4.9 a year earlier: up 7.0 points.
  // Both above the Usual range of the gap's change over a year since 1949: -1.3 to 1.6 points.
  assertEquals(covid, {
    direction: "up",
    basis: "usual_range",
    opened_period: "2020-05-01",
    found_on: "2026-12-01",
    found_on_first_run: true,
    label: "Found on 1 December 2026, from today's figures",
    ended_period: "2020-09-01",
    based_on: [
      { period: "2020-04-01", values: { "4": 27.5, "1": 14.8 }, gap: 12.7, gap_a_year_earlier: 4.6, change: 8.1 },
      { period: "2020-05-01", values: { "4": 25.1, "1": 13.2 }, gap: 11.9, gap_a_year_earlier: 4.9, change: 7 },
    ],
    usual_range_low: -1.3,
    usual_range_high: 1.6,
    sentence: "Youth unemployment rate minus unemployment rate, United States: up 7.0 points " +
      "over the year to May 2020, for the second month in a row. " +
      "A bigger rise than in 95% of the past since 1948. The largest since April 2020. " +
      "Ended in September 2020, after two releases back in its Usual range.",
  });
  // Every Divergence the gap opened since 1948, in either direction.
  assertEquals(
    (await w4Divergences("US")).map((o) => [o.opened_period, o.direction, o.ended_period]),
    [
      ["1954-02-01", "up", "1954-07-01"],
      ["2009-11-01", "up", "2010-03-01"],
      ["2014-01-01", "down", "2014-03-01"],
      ["2014-05-01", "down", "2014-10-01"],
      ["2020-05-01", "up", "2020-09-01"],
      ["2021-05-01", "down", "2021-11-01"],
    ],
  );
});

Deno.test("a second night records no Divergence twice", async () => {
  await resetCollectedData();
  await runNightAt(night("12-01"), US_UNEMPLOYMENT);
  await runNightAt(night("12-02"), US_UNEMPLOYMENT);

  const divergences = await w4Divergences("US");
  assertEquals(divergences.length, 6);
  assert(divergences.every((o) => o.found_on === "2026-12-01" && o.found_on_first_run));
});

Deno.test("W4's check status reads checked, too little history or missing data in each Region", async () => {
  await resetCollectedData();
  // The US youth rate cut after June 1952: 4 years and a half of history. No EU values.
  await runNightAt(night("12-01"), {
    fred: { UNRATE: FRED_FULL_HISTORIES.UNRATE, LNS14024887: "LNS14024887_through_1952-06.json" },
    eurostat: {
      [youthFrance]: EUROSTAT_FULL_HISTORIES[youthFrance],
      [totalFrance]: EUROSTAT_FULL_HISTORIES[totalFrance],
    },
  });

  assertEquals(await w4Statuses(), { US: "too_little_history", FR: "checked", EU: "missing_data" });
  assertEquals(await w4Divergences("US"), []);
  assertEquals(await w4Divergences("EU"), []);
});

Deno.test("a change over a year that spans a major Break is never judged: France in 2003", async () => {
  await resetCollectedData();
  await runNightAt(night("12-01"), {
    fred: {},
    eurostat: {
      [youthFrance]: EUROSTAT_FULL_HISTORIES[youthFrance],
      [totalFrance]: EUROSTAT_FULL_HISTORIES[totalFrance],
    },
  });

  // Both rates have a major Break in January 2003, when Eurostat's figures start to cover the overseas
  // departments. The gap's step across it would open a Divergence in March 2003; no change over a year
  // to a month of 2003 is judged, nor counted in the history of later ones.
  assertEquals(
    (await w4Divergences("FR")).filter((o) => o.opened_period >= "2000-01-01" && o.opened_period < "2009-01-01")
      .map((o) => o.opened_period),
    ["2000-01-01", "2006-04-01", "2007-08-01"],
  );
});

Deno.test("Visitors cannot write a Divergence", async () => {
  await resetCollectedData();
  await runNightAt(night("12-01"), US_UNEMPLOYMENT);

  await visitor.from("openings").update({ sentence: "changed" }).eq("kind", "divergence");
  await visitor.from("openings").delete().eq("kind", "divergence");
  const divergences = await w4Divergences("US");
  assertEquals(divergences.length, 6);
  assert(divergences.every((o) => o.sentence !== "changed"));
});
