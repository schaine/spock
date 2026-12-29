// Divergences: W1, W3, W5, W8 and W9 (ticket #125, spec #115, ADR 0007).
// Tested as a whole: nightly runs fed with the Publishers' real saved
// answers, and what a Visitor reads.
import { assert, assertEquals } from "jsr:@std/assert@1.0.19";
import {
  AMECO_FULL_HISTORIES,
  EUROSTAT_FULL_HISTORIES,
  FRED_FULL_HISTORIES,
  night,
  resetCollectedData,
  runNightAt,
  SEC_FULL_HISTORIES,
  visitor,
} from "./harness.ts";

const EVERY_PUBLISHER = {
  fred: FRED_FULL_HISTORIES,
  eurostat: EUROSTAT_FULL_HISTORIES,
  ameco: AMECO_FULL_HISTORIES,
  sec: SEC_FULL_HISTORIES,
};

/** A Divergence's openings in one Region (or pair of Regions, or worldwide), as a Visitor reads them, oldest first. */
async function divergences(relationship: number, region: string | null, comparedRegion: string | null = null) {
  let query = visitor.from("openings")
    .select(
      "direction, basis, opened_period, found_on, found_on_first_run, label, ended_period, based_on, " +
        "usual_range_low, usual_range_high, sentence",
    )
    .eq("kind", "divergence").eq("watched_relationship_number", relationship);
  query = region === null ? query.is("region_code", null) : query.eq("region_code", region);
  query = comparedRegion === null
    ? query.is("compared_region_code", null)
    : query.eq("compared_region_code", comparedRegion);
  const { data, error } = await query.order("opened_period");
  if (error) throw error;
  // deno-lint-ignore no-explicit-any
  return data as any[];
}

/** Each Divergence's check status, as a Visitor reads it: "1 US", "8 US against FR", "9 worldwide". */
async function statuses(): Promise<Record<string, string>> {
  const { data, error } = await visitor.from("check_status")
    .select("watched_relationship_number, region_code, compared_region_code, status")
    .eq("kind", "divergence");
  if (error) throw error;
  return Object.fromEntries(data.map((s) => [
    `${s.watched_relationship_number} ${
      s.region_code === null
        ? "worldwide"
        : s.compared_region_code === null
        ? s.region_code
        : `${s.region_code} against ${s.compared_region_code}`
    }`,
    s.status,
  ]));
}

Deno.test("W1 compares productivity with real pay per hour, as a ratio of indexes: the United States in 2010", async () => {
  await resetCollectedData();
  await runNightAt(night("12-01"), {
    fred: { OPHNFB: FRED_FULL_HISTORIES.OPHNFB, COMPRNFB: FRED_FULL_HISTORIES.COMPRNFB },
  });

  const recovery = (await divergences(1, "US")).find((o) => o.opened_period === "2010-01-01");
  // Both indexes are 100 in 1947 Q1: by 2010 Q1, productivity had gained 52% more than real pay per hour.
  assertEquals(recovery, {
    direction: "up",
    basis: "usual_range",
    opened_period: "2010-01-01",
    found_on: "2026-12-01",
    found_on_first_run: true,
    label: "Found on 1 December 2026, from today's figures",
    ended_period: "2010-10-01",
    based_on: [
      {
        period: "2009-10-01",
        values: { "7": 93.644, "8": 96.171 },
        gap: 150.4424406947,
        gap_a_year_earlier: 140.750697779,
        change: 6.8857512386,
      },
      {
        period: "2010-01-01",
        values: { "7": 93.743, "8": 95.086 },
        gap: 152.31995959,
        gap_a_year_earlier: 145.28200115,
        change: 4.8443429911,
      },
    ],
    usual_range_low: -2.1530615022,
    usual_range_high: 3.3035021956,
    sentence: "Productivity against real pay per hour, United States: up 4.8% over the year to 2010 Q1, " +
      "for the second quarter in a row. A bigger rise than in 95% of the past since 1947. " +
      "The largest since 2009 Q4. Ended in 2010 Q4, after two releases back in its Usual range.",
  });
});

Deno.test("W1 names labour share and inequality only while they have an open Unusual value: France", async () => {
  await resetCollectedData();
  await runNightAt(night("12-01"), EVERY_PUBLISHER);

  const france = await divergences(1, "FR");
  // France's labour share had an Unusual value open, up, when the 2009 Divergence opened; none was open in 2002.
  assertEquals(
    france.find((o) => o.opened_period === "2009-01-01").sentence,
    "Productivity against real pay per hour, France: down 5.4% over the year to 2009 Q1, " +
      "for the second quarter in a row. A bigger fall than in 95% of the past since 1980. " +
      "The largest since 1980. Unusual value open at the same time: labour share of income, up. " +
      "Ended in 2010 Q2, after two releases back in its Usual range.",
  );
  assert(!france.find((o) => o.opened_period === "2002-01-01").sentence.includes("Unusual value"));

  // Without AMECO's labour share, the same Divergence opens, naming nothing: it never rests on labour share.
  await resetCollectedData();
  await runNightAt(night("12-01"), { ...EVERY_PUBLISHER, ameco: {} });
  const withoutLabourShare = (await divergences(1, "FR")).find((o) => o.opened_period === "2009-01-01");
  assertEquals(
    withoutLabourShare.sentence,
    "Productivity against real pay per hour, France: down 5.4% over the year to 2009 Q1, " +
      "for the second quarter in a row. A bigger fall than in 95% of the past since 1980. " +
      "The largest since 1980. Ended in 2010 Q2, after two releases back in its Usual range.",
  );
});

Deno.test("a monthly Indicator paired with a quarterly one is compared quarterly: W3 in the United States", async () => {
  await resetCollectedData();
  await runNightAt(night("12-01"), { fred: { RVAI: FRED_FULL_HISTORIES.RVAI, USINFO: FRED_FULL_HISTORIES.USINFO } });

  const opened = (await divergences(3, "US")).find((o) => o.opened_period === "2023-10-01");
  // Output each quarter, against the jobs of its three months averaged: 3,001, 2,981 and 2,975 thousand
  // in July, August and September 2023 make 2,985.7 thousand for 2023 Q3. The gap is the output per job,
  // in chained 2017 dollars at an annual rate.
  assertEquals(opened.based_on, [
    {
      period: "2023-07-01",
      values: { "24": 1682.3, "6": 2985.6666666667 },
      gap: 563458.7473484363,
      gap_a_year_earlier: 489155.7182855965,
      change: 15.1900563124,
    },
    {
      period: "2023-10-01",
      values: { "24": 1716.1, "6": 2958.6666666667 },
      gap: 580024.7859396059,
      gap_a_year_earlier: 497754.378424847,
      change: 16.5283141808,
    },
  ]);
  assertEquals(
    opened.sentence,
    "Output of the information industry against its employment, United States: up 16.5% over the year to " +
      "2023 Q4, for the second quarter in a row. A bigger rise than in 95% of the past since 2005. " +
      "The largest since 2005. Ended in 2024 Q2, after two releases back in its Usual range.",
  );
  // Every opening is dated by a quarter.
  assert((await divergences(3, "US")).every((o) => ["01", "04", "07", "10"].includes(o.opened_period.slice(5, 7))));
});

Deno.test("W5 compares job openings with unemployment: per unemployed person in the US, as rates in the EU", async () => {
  await resetCollectedData();
  await runNightAt(night("12-01"), EVERY_PUBLISHER);

  // April 2020: 4,606 thousand job openings for 23,084 thousand unemployed people, 0.20 each.
  const covid = (await divergences(5, "US")).find((o) => o.opened_period === "2020-05-01");
  assertEquals(covid.based_on, [
    {
      period: "2020-04-01",
      values: { "3": 4606, "1": 23084 },
      gap: 0.1995321435,
      gap_a_year_earlier: 1.219929542,
      change: -83.6439616691,
    },
    {
      period: "2020-05-01",
      values: { "3": 5612, "1": 20929 },
      gap: 0.2681446796,
      gap_a_year_earlier: 1.2268128162,
      change: -78.142983505,
    },
  ]);
  assertEquals(
    covid.sentence,
    "Job openings against unemployment, United States: down 78.1% over the year to May 2020, " +
      "for the second month in a row. A bigger fall than in 95% of the past since 2000. " +
      "The largest since April 2020. Ended in October 2020, after two releases back in its Usual range.",
  );

  // The EU's quarterly rate of job openings against its monthly unemployment rate, averaged over each quarter:
  // 6.8%, 7.0% and 7.4% make 7.07% for 2020 Q2.
  const eu = await divergences(5, "EU");
  assertEquals(eu.map((o) => [o.opened_period, o.direction, o.ended_period]), [
    ["2017-07-01", "up", "2018-04-01"],
    ["2020-07-01", "down", "2021-01-01"],
    ["2021-10-01", "up", "2022-07-01"],
  ]);
  assertEquals(eu[1].based_on[0], {
    period: "2020-04-01",
    values: { "3": 1.7, "1": 7.0666666667 },
    gap: 0.2405660377,
    gap_a_year_earlier: 0.3382352941,
    change: -28.8761279806,
  });
});

Deno.test("W8 compares the productivity of each pair of Regions, naming IT investment when it is unusual", async () => {
  await resetCollectedData();
  await runNightAt(night("12-01"), EVERY_PUBLISHER);

  const usAgainstEu = (await divergences(8, "US", "EU")).find((o) => o.opened_period === "2009-04-01");
  assertEquals(usAgainstEu.based_on[1], {
    period: "2009-04-01",
    values: { "US": 90.943, "EU": 86.912 },
    gap: 119.5865525375,
    gap_a_year_earlier: 113.7183695425,
    change: 5.1602771114,
  });
  assertEquals(
    usAgainstEu.sentence,
    "Productivity, United States against European Union: up 5.2% over the year to 2009 Q2, " +
      "for the second quarter in a row. A bigger rise than in 95% of the past since 1995. " +
      "The largest since 2009 Q1. Unusual values open at the same time: " +
      "business investment in IT equipment and software, European Union, down; " +
      "business investment in IT equipment and software, United States, down. " +
      "Ended in 2010 Q1, after two releases back in its Usual range.",
  );
  assertEquals(
    (await divergences(8, "US", "FR")).map((o) => [o.opened_period, o.direction, o.ended_period]),
    [
      ["1992-10-01", "up", "1993-04-01"],
      ["1999-04-01", "up", "1999-10-01"],
      ["2003-07-01", "up", "2004-04-01"],
      ["2009-04-01", "up", "2010-04-01"],
      ["2020-01-01", "up", "2021-01-01"],
    ],
  );
  assertEquals((await divergences(8, "FR", "EU")).length, 4);

  // A second night records nothing twice.
  await runNightAt(night("12-02"), EVERY_PUBLISHER);
  assertEquals((await divergences(8, "FR", "EU")).length, 4);
  assert((await divergences(8, "US", "EU")).every((o) => o.found_on === "2026-12-01" && o.found_on_first_run));
});

Deno.test("each Divergence has a check status in each Region, pair of Regions, or worldwide for W9", async () => {
  await resetCollectedData();
  await runNightAt(night("12-01"), EVERY_PUBLISHER);

  // Revenue of AI model companies, added up on the quarters both companies report, starts with Anthropic's
  // in 2025: W9 has too little history to check yet.
  assertEquals(await statuses(), {
    "1 US": "checked",
    "1 FR": "checked",
    "1 EU": "checked",
    "3 US": "checked",
    "3 FR": "checked",
    "3 EU": "checked",
    "4 US": "checked",
    "4 FR": "checked",
    "4 EU": "checked",
    "5 US": "checked",
    "5 FR": "checked",
    "5 EU": "checked",
    "8 US against FR": "checked",
    "8 US against EU": "checked",
    "8 FR against EU": "checked",
    "9 worldwide": "too_little_history",
  });
  assertEquals(await divergences(9, null), []);

  // With US figures only, France and the European Union have missing data, and so does every pair of Regions.
  await resetCollectedData();
  await runNightAt(night("12-01"), { fred: FRED_FULL_HISTORIES });
  const usOnly = await statuses();
  for (const relationship of [1, 3, 5]) {
    assertEquals([usOnly[`${relationship} US`], usOnly[`${relationship} FR`], usOnly[`${relationship} EU`]], [
      "checked",
      "missing_data",
      "missing_data",
    ]);
  }
  assertEquals(
    [usOnly["8 US against FR"], usOnly["8 US against EU"], usOnly["8 FR against EU"], usOnly["9 worldwide"]],
    ["missing_data", "missing_data", "missing_data", "missing_data"],
  );
});
