// Unusual values a Revision, or a change to the checks, no longer opens or now opens (ticket #120, spec #115,
// ADR 0007): nothing is ever deleted (ADR 0005). Tested as a whole: nightly runs fed with the Publishers' real
// answers (FRED's past answers from ALFRED), and what a Visitor reads.
import { assertEquals } from "jsr:@std/assert@1.0.19";
import { EUROSTAT_FULL_HISTORIES, night, owner, resetCollectedData, runNightAt, visitor } from "./harness.ts";

/** The Unusual values of one Indicator in one Region, as a Visitor reads them, oldest first. */
async function unusualValues(indicator: number, region: string) {
  const { data, error } = await visitor.from("openings")
    .select(
      "direction, opened_period, ended_period, found_on, found_on_first_run, label, based_on, sentence, " +
        "no_longer_met_on, no_longer_met_mark",
    )
    .eq("kind", "unusual_value").eq("indicator_number", indicator).eq("region_code", region)
    .order("opened_period");
  if (error) throw error;
  // deno-lint-ignore no-explicit-any
  return data as any[];
}

// FRED's real answers of 4 and 5 February 2010: the January 2010 release came with the yearly benchmark of
// payroll jobs, which lowered every month from April 2008 on.
const BEFORE_THE_BENCHMARK = { fred: { PAYEMS: "PAYEMS_vintage_2010-02-04.json" } };
const AFTER_THE_BENCHMARK = { fred: { PAYEMS: "PAYEMS_vintage_2010-02-05.json" } };

Deno.test("a Revision that removes the reason for a recorded Unusual value keeps it, with its values and sentence, and adds the dated mark", async () => {
  await resetCollectedData();
  await runNightAt("2010-02-04T22:30:00Z", BEFORE_THE_BENCHMARK);
  const before = (await unusualValues(2, "US")).find((o) => o.opened_period === "2009-02-01");
  assertEquals(before?.no_longer_met_on, null);
  assertEquals(before?.no_longer_met_mark, null);

  // After the benchmark, the fall opens a month earlier, in January 2009: February 2009 no longer opens one.
  await runNightAt("2010-02-05T22:30:00Z", AFTER_THE_BENCHMARK);

  const after = (await unusualValues(2, "US")).find((o) => o.opened_period === "2009-02-01");
  assertEquals(after, {
    ...before,
    no_longer_met_on: "2010-02-05",
    no_longer_met_mark: "No longer met after the Revision of 5 February 2010",
  });

  // A later night changes nothing: the mark keeps the date of the Revision.
  await runNightAt("2010-02-06T22:30:00Z", AFTER_THE_BENCHMARK);
  assertEquals((await unusualValues(2, "US")).find((o) => o.opened_period === "2009-02-01"), after);
});

Deno.test("a Revision that now opens an Unusual value for a past period records it, dated the night Spock found it", async () => {
  await resetCollectedData();
  await runNightAt("2010-02-04T22:30:00Z", BEFORE_THE_BENCHMARK);
  const before = await unusualValues(2, "US");
  assertEquals(before.filter((o) => o.opened_period === "2009-01-01"), []);

  await runNightAt("2010-02-05T22:30:00Z", AFTER_THE_BENCHMARK);

  const found = (await unusualValues(2, "US")).find((o) => o.opened_period === "2009-01-01");
  assertEquals(found, {
    direction: "down",
    opened_period: "2009-01-01",
    ended_period: null,
    found_on: "2010-02-05",
    found_on_first_run: false,
    label: null,
    // December 2008: 134,328 thousand jobs against 137,951; January 2009: 133,549 against 137,941.
    based_on: [
      { period: "2008-12-01", value: 134328, value_a_year_earlier: 137951, change: -2.6262948438 },
      { period: "2009-01-01", value: 133549, value_a_year_earlier: 137941, change: -3.1839699582 },
    ],
    // The sentence says which period it is about.
    sentence: "Total employment, United States: down 3.2% over the year to January 2009, " +
      "for the second month in a row. A bigger fall than in 95% of the past since 1939. The largest since August 1958.",
    no_longer_met_on: null,
    no_longer_met_mark: null,
  });
  // The rest are the same as before, none marked.
  assertEquals(
    (await unusualValues(2, "US")).filter((o) => o.opened_period !== "2009-01-01" && o.opened_period !== "2009-02-01"),
    before.filter((o) => o.opened_period !== "2009-02-01"),
  );
});

const youthFrance = "une_rt_m.age=Y_LT25.geo=FR.s_adj=SA.sex=T.unit=PC_ACT";

Deno.test("a change to the checks that removes the reason for a recorded Unusual value adds a mark that names no Revision", async () => {
  await resetCollectedData();
  const { data: series, error } = await visitor.from("series").select("id")
    .eq("publisher_code", "EUROSTAT").eq("indicator_number", 4).eq("region_code", "FR").single();
  if (error) throw error;
  // Eurostat's figures for youth unemployment in France cover the overseas departments from January 2003, a major
  // Break. Before ticket #119, a change over a year across it was judged: the first night stands for those checks.
  const setImportance = async (importance: "major" | "minor") => {
    const { error } = await owner.from("breaks").update({ importance })
      .eq("series_id", series.id).eq("period", "2003-01-01");
    if (error) throw error;
  };
  const eurostat = { [youthFrance]: EUROSTAT_FULL_HISTORIES[youthFrance] };
  await setImportance("minor");
  try {
    await runNightAt(night("12-13"), { fred: {}, eurostat });
  } finally {
    await setImportance("major");
  }
  const before = (await unusualValues(4, "FR")).filter((o) => o.opened_period.startsWith("2003-"));
  assertEquals(before.map((o) => o.opened_period), ["2003-05-01", "2003-11-01"]);

  // The next night judges by tonight's checks, with the same figures.
  await runNightAt(night("12-14"), { fred: {}, eurostat });

  const after = (await unusualValues(4, "FR")).filter((o) => o.opened_period.startsWith("2003-"));
  assertEquals(
    after,
    before.map((o) => ({
      ...o,
      no_longer_met_on: "2026-12-14",
      no_longer_met_mark: "No longer met after a change to the checks of 14 December 2026",
    })),
  );
});
