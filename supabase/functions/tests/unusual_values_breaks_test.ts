// Unusual values across Breaks (ticket #119, spec #115, ADR 0007): a change over a year that spans a major
// Break is never judged; minor Breaks are ignored. Tested as a whole: nightly runs fed with the Publishers' real
// saved answers, and what a Visitor reads.
import { assert, assertEquals } from "jsr:@std/assert@1.0.19";
import {
  EUROSTAT_FULL_HISTORIES,
  FRED_FULL_HISTORIES,
  night,
  resetCollectedData,
  runNightAt,
  visitor,
} from "./harness.ts";

/** The Unusual values of one Indicator in one Region, as a Visitor reads them, oldest first. */
async function unusualValues(indicator: number, region: string) {
  const { data, error } = await visitor.from("openings")
    .select("direction, opened_period, ended_period, based_on")
    .eq("kind", "unusual_value").eq("indicator_number", indicator).eq("region_code", region)
    .order("opened_period");
  if (error) throw error;
  // deno-lint-ignore no-explicit-any
  return data as any[];
}

const youthFrance = "une_rt_m.age=Y_LT25.geo=FR.s_adj=SA.sex=T.unit=PC_ACT";

Deno.test("a change over a year across a major Break opens nothing: youth unemployment in France in 2003", async () => {
  await resetCollectedData();
  await runNightAt(night("12-01"), { fred: {}, eurostat: { [youthFrance]: EUROSTAT_FULL_HISTORIES[youthFrance] } });

  // Eurostat's figures cover the overseas departments from January 2003, a major Break: 16.6% in April 2002,
  // 20.1% in April 2003. Every change over the year to a month of 2003 spans it, so none is judged: neither the
  // rise to May 2003 nor the one to November 2003 opens an Unusual value.
  const openings = await unusualValues(4, "FR");
  const in2003 = (period: string) => period.startsWith("2003-");
  assertEquals(
    openings.filter((o) => in2003(o.opened_period) || o.based_on.some((r: { period: string }) => in2003(r.period))),
    [],
  );
  // The history goes on across the Break: the releases of 2004 and later are judged against it.
  assert(openings.some((o) => o.opened_period >= "2004-01-01"));
});

Deno.test("a minor Break changes nothing: the US saving rate in 1976", async () => {
  await resetCollectedData();
  await runNightAt(night("12-01"), { fred: { PSAVERT: FRED_FULL_HISTORIES.PSAVERT } });

  // BEA's revision of January 1976 is a minor Break. The fall to May 1976 spans it and still opens one:
  // April 1976, 11.7% against 14.2% a year earlier; May 1976, 12.3% against 17.3%.
  const opening = (await unusualValues(13, "US")).find((o) => o.opened_period === "1976-05-01");
  assertEquals(opening?.direction, "down");
  assertEquals(
    opening?.based_on.map((r: Record<string, number>) => [r.period, r.value, r.value_a_year_earlier]),
    [["1976-04-01", 11.7, 14.2], ["1976-05-01", 12.3, 17.3]],
  );
});
