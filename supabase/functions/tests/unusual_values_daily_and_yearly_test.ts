// Unusual values for daily, weekly and yearly Series (ticket #122, spec #115,
// ADR 0007). Tested as a whole: nightly runs fed with the Publishers' real
// saved answers, and what a Visitor reads. No weekly Series is collected yet;
// it would be averaged by month like a daily one.
import { assert, assertEquals } from "jsr:@std/assert@1.0.19";
import {
  AMECO_FULL_HISTORIES,
  ECB_FULL_HISTORIES,
  EUROSTAT_FULL_HISTORIES,
  night,
  resetCollectedData,
  runNightAt,
  visitor,
} from "./harness.ts";

/** The Unusual values of one Indicator in one Region, as a Visitor reads them, oldest first. */
async function unusualValues(indicator: number, region: string) {
  const { data, error } = await visitor.from("openings")
    .select("direction, opened_period, ended_period, based_on, usual_range_low, usual_range_high, sentence")
    .eq("kind", "unusual_value").eq("indicator_number", indicator).eq("region_code", region)
    .order("opened_period");
  if (error) throw error;
  // deno-lint-ignore no-explicit-any
  return data as any[];
}

/** The check status of one Indicator in one Region, as a Visitor reads it. */
async function checkStatus(indicator: number, region: string) {
  const { data, error } = await visitor.from("check_status").select("status").eq("kind", "unusual_value")
    .eq("indicator_number", indicator).eq("region_code", region).single();
  if (error) throw error;
  return data.status;
}

Deno.test("a daily Series opens at most once a month, on its monthly average: US financial stress in October 2008", async () => {
  await resetCollectedData();
  await runNightAt(night("12-01"), { fred: {}, ecb: ECB_FULL_HISTORIES });

  // September 2008: the average of its 22 days, 0.4282; October 2008, of its 23 days, 0.8285: both above every
  // monthly average but the top 5% since January 1980 (up to 0.4180, then 0.4200).
  const lehman = (await unusualValues(18, "US")).find((o) => o.opened_period === "2008-10-01");
  assertEquals(lehman, {
    direction: "up",
    opened_period: "2008-10-01",
    ended_period: "2009-08-01",
    based_on: [{ period: "2008-09-01", value: 0.4282105232 }, { period: "2008-10-01", value: 0.828478239 }],
    usual_range_low: 0.0061731684,
    usual_range_high: 0.4199967949,
    sentence: "Financial stress index, United States: 0.8285 index (0 to 1) in October 2008, for the second month " +
      "in a row. Higher than in 95% of the past since 1980. The highest since 1980. " +
      "Ended in August 2009, after two releases back in its Usual range.",
  });

  // In every Region, each one opens and ends on a month, judged on two months in a row.
  for (const region of ["US", "FR", "EU"]) {
    const openings = await unusualValues(18, region);
    assert(openings.length > 0, `no Unusual value of financial stress in ${region}`);
    for (const o of openings) {
      const periods = [o.opened_period, o.ended_period, ...o.based_on.map((r: { period: string }) => r.period)];
      assert(periods.every((p) => p === null || p.endsWith("-01")), JSON.stringify(o));
      assertEquals(o.based_on.length, 2);
    }
    assertEquals(await checkStatus(18, region), "checked");
  }
});

Deno.test('a yearly Series opens and ends on a single release, with "Based on a single yearly figure": labour share in France in 2009', async () => {
  await resetCollectedData();
  await runNightAt(night("12-01"), { fred: {}, ameco: AMECO_FULL_HISTORIES });

  // 2009: 65.55213% against 63.52305% in 2008, up 2.03 points, above every change but the top 5% since 1961 (up to
  // 0.99 points). 2010 is back inside, which ends it.
  const crisis = (await unusualValues(9, "FR")).find((o) => o.opened_period === "2009-01-01");
  assertEquals(crisis, {
    direction: "up",
    opened_period: "2009-01-01",
    ended_period: "2010-01-01",
    based_on: [{ period: "2009-01-01", value: 65.55213, value_a_year_earlier: 63.52305, change: 2.02908 }],
    usual_range_low: -1.28321,
    usual_range_high: 0.99099,
    sentence: "Labour share of income, France: up 2.0 points over the year to 2009. A bigger rise than in 95% of the " +
      "past since 1960. The largest since 1975. Based on a single yearly figure. " +
      "Ended in 2010, after a release back in its Usual range.",
  });
  assertEquals(await checkStatus(9, "FR"), "checked");
  assertEquals(await checkStatus(9, "EU"), "checked");
});

Deno.test("a yearly Series with fewer than 20 values shows too little history", async () => {
  await resetCollectedData();
  const frenchIctProfessionals = "lfsa_egai2d.age=Y15-74.geo=FR.isco08=OC25.sex=T.unit=THS_PER";
  const euArrears = "ilc_mdes08.geo=EU27_2020.hhcomp=TOTAL.rskpovth=TOTAL.unit=PC";
  const frenchArrears = "ilc_mdes08.geo=FR.hhcomp=TOTAL.rskpovth=TOTAL.unit=PC";
  await runNightAt(night("12-01"), {
    fred: {},
    eurostat: Object.fromEntries(
      [frenchIctProfessionals, euArrears, frenchArrears].map((k) => [k, EUROSTAT_FULL_HISTORIES[k]]),
    ),
  });

  // French ICT professionals: 15 years, 2011 to 2025; EU household arrears: 16 years, 2010 to 2025. Both
  // have more than 5 years, but fewer than 20 past values.
  assertEquals(await checkStatus(5, "FR"), "too_little_history");
  assertEquals(await unusualValues(5, "FR"), []);
  assertEquals(await checkStatus(19, "EU"), "too_little_history");
  assertEquals(await unusualValues(19, "EU"), []);
  // French household arrears: 22 years, 2004 to 2025, so 21 changes over a year; but the one to 2022 spans a
  // major Break (#119), is never judged and does not count, so 2025 has only 19 before it.
  assertEquals(await checkStatus(19, "FR"), "too_little_history");
  assertEquals(await unusualValues(19, "FR"), []);
});
