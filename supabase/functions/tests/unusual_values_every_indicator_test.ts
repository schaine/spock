// Unusual values for every monthly and quarterly Indicator (ticket #118, spec
// #115, ADR 0007); daily and yearly ones are in
// unusual_values_daily_and_yearly_test.ts. Tested as a whole: nightly runs fed with the Publishers'
// real saved answers, and what a Visitor reads.
import { assert, assertEquals } from "jsr:@std/assert@1.0.19";
import {
  ECB_FULL_HISTORIES,
  EUROSTAT_FULL_HISTORIES,
  FRED_FULL_HISTORIES,
  night,
  resetCollectedData,
  runNightAt,
  type SavedAnswer,
  SEC_FULL_HISTORIES,
  visitor,
} from "./harness.ts";

/** What the SEC answers for a figure a company has never filed in machine-readable form. */
const NOT_FILED_YET: SavedAnswer = { status: 404, body: "<Error><Code>NoSuchKey</Code></Error>" };

/**
 * The SEC's answers: every company's full history, and for Anthropic, which has filed no
 * machine-readable figure yet, the SEC's "not found", so its prospectus figures are used.
 */
const SEC_ANSWERS: Record<string, SavedAnswer> = {
  ...SEC_FULL_HISTORIES,
  "2130357.RevenueFromContractWithCustomerExcludingAssessedTax": NOT_FILED_YET,
  "2130357.OperatingIncomeLoss": NOT_FILED_YET,
};

/** Every Publisher's full history, as each gave it. */
const EVERY_PUBLISHER = {
  fred: FRED_FULL_HISTORIES,
  eurostat: EUROSTAT_FULL_HISTORIES,
  ecb: ECB_FULL_HISTORIES,
  sec: SEC_ANSWERS,
  census: { "privsatime.xlsx": "privsatime_2026-12-01.xlsx" },
  nyFed: { "frbny-sce-data.xlsx": "frbny-sce-data_2026-12-10.xlsx" },
};

/** The check status of each Indicator in each Region, as a Visitor reads it: "1 US", "20 worldwide". */
async function checkStatuses(): Promise<Record<string, string>> {
  const { data, error } = await visitor.from("check_status").select("indicator_number, region_code, status")
    .eq("kind", "unusual_value");
  if (error) throw error;
  return Object.fromEntries(
    data.map((s) => [`${s.indicator_number} ${s.region_code ?? "worldwide"}`, s.status]),
  );
}

Deno.test("every Indicator has a check status in each Region it covers", async () => {
  await resetCollectedData();
  await runNightAt(night("12-01"), EVERY_PUBLISHER);

  const statuses = await checkStatuses();
  // Daily and yearly Series too (#122): employment in AI-exposed occupations (5), labour share (9) and household
  // arrears (19) outside the US, income inequality (10), financial stress (18). Firms using AI (22) is judged by
  // the Owner's rule (#123), every two weeks in the US and yearly elsewhere.
  const byRegion = [...Array(19).keys()].map((i) => i + 1).concat([21, 22, 24])
    .flatMap((n) => ["US", "FR", "EU"].map((r) => `${n} ${r}`));
  assertEquals(
    Object.keys(statuses).sort(),
    [...byRegion, "23 US", "20 worldwide", "25 worldwide", "26 worldwide"].sort(),
  );
});

/** The Unusual values of one Indicator in one Region (null: worldwide), as a Visitor reads them, oldest first. */
async function unusualValues(indicator: number, region: string | null) {
  let query = visitor.from("openings")
    .select("direction, opened_period, ended_period, based_on, usual_range_low, usual_range_high, sentence")
    .eq("kind", "unusual_value").eq("indicator_number", indicator);
  query = region === null ? query.is("region_code", null) : query.eq("region_code", region);
  const { data, error } = await query.order("opened_period");
  if (error) throw error;
  // deno-lint-ignore no-explicit-any
  return data as any[];
}

Deno.test("a count's change over a year is in per cent: US employment in 2020", async () => {
  await resetCollectedData();
  await runNightAt(night("12-01"), { fred: { PAYEMS: FRED_FULL_HISTORIES.PAYEMS } });

  const covid = (await unusualValues(2, "US")).find((o) => o.opened_period === "2020-05-01");
  assertEquals(covid?.direction, "down");
  // April 2020: 130,426 against 150,591 thousand people, down 13.39%; May 2020: 133,040 against 150,618, down 11.67%.
  assertEquals(
    covid?.based_on.map((r: Record<string, number>) => [r.period, r.value, r.value_a_year_earlier]),
    [["2020-04-01", 130426, 150591], ["2020-05-01", 133040, 150618]],
  );
  assertEquals(covid?.based_on.map((r: Record<string, number>) => Math.round(r.change * 100) / 100), [-13.39, -11.67]);
  assert(
    covid?.sentence.startsWith(
      "Total employment, United States: down 11.7% over the year to May 2020, for the second month in a row. " +
        "A bigger fall than in 95% of the past since 1939. The largest since April 2020.",
    ),
    covid?.sentence,
  );
});

Deno.test("a rate's change over a year is in points and a count's in per cent, in every Region", async () => {
  await resetCollectedData();
  await runNightAt(night("12-01"), EVERY_PUBLISHER);

  // Youth unemployment and job openings are rates; total employment is a count.
  for (const region of ["US", "FR", "EU"]) {
    const youth = await unusualValues(4, region);
    assert(youth.length > 0, `no Unusual value of youth unemployment in ${region}`);
    assert(youth.every((o) => / (up|down) [\d.]+ points over the year to /.test(o.sentence)), region);
  }
  for (const region of ["US", "FR", "EU"]) {
    for (const [indicator, unit] of [[3, " points"], [2, "%"]] as const) {
      const found = await unusualValues(indicator, region);
      assert(found.length > 0, `no Unusual value of Indicator ${indicator} in ${region}`);
      assert(
        found.every((o) => o.sentence.match(/ (?:up|down) [\d.]+(%| points) over the year to /)?.[1] === unit),
        `${indicator} ${region}`,
      );
    }
  }
});

Deno.test("a level-based Indicator opens on its level, with the level sentence: US bank lending standards in 2008", async () => {
  await resetCollectedData();
  await runNightAt(night("12-01"), { fred: { DRTSCILM: FRED_FULL_HISTORIES.DRTSCILM } });

  const crisis = (await unusualValues(17, "US")).find((o) => o.opened_period === "2008-07-01");
  // 2008 Q2: 55.4%, 2008 Q3: 57.7%, both above every value but the top 5% since 1990 Q2 (up to 54.2%).
  assertEquals(crisis, {
    direction: "up",
    opened_period: "2008-07-01",
    ended_period: "2009-07-01",
    based_on: [{ period: "2008-04-01", value: 55.4 }, { period: "2008-07-01", value: 57.7 }],
    usual_range_low: -22.8,
    usual_range_high: 54.2,
    sentence: "Bank lending standards, United States: 57.7% in 2008 Q3, for the second quarter in a row. " +
      "Higher than in 95% of the past since 1990. The highest since 2001 Q1. " +
      "Ended in 2009 Q3, after two releases back in its Usual range.",
  });
});

Deno.test("the slower Series of an Indicator collected twice, and industry breakdowns, open nothing", async () => {
  await resetCollectedData();
  // Only the slower or the industry Series have values: US consumption each quarter, French business
  // failures each quarter, US job openings and new businesses in the information industry, and the number of US
  // job openings, which only W5 uses.
  const quarterlyFailuresFrance = "sts_rb_q.geo=FR.indic_bt=BKRT.nace_r2=B-S_X_O_S94.s_adj=SCA.unit=I21";
  const informationFailuresFrance = "sts_rb_m.geo=FR.indic_bt=BKRT.nace_r2=J.s_adj=SCA.unit=I21";
  await runNightAt(night("12-01"), {
    fred: {
      PCECC96: FRED_FULL_HISTORIES.PCECC96,
      JTSJOL: FRED_FULL_HISTORIES.JTSJOL,
      JTU5100JOR: FRED_FULL_HISTORIES.JTU5100JOR,
      BABANAICS51SAUS: FRED_FULL_HISTORIES.BABANAICS51SAUS,
    },
    eurostat: {
      [quarterlyFailuresFrance]: EUROSTAT_FULL_HISTORIES[quarterlyFailuresFrance],
      [informationFailuresFrance]: EUROSTAT_FULL_HISTORIES[informationFailuresFrance],
    },
  });

  const statuses = await checkStatuses();
  for (const [indicator, region] of [[12, "US"], [3, "US"], [16, "US"], [15, "FR"]] as const) {
    assertEquals(await unusualValues(indicator, region), [], `${indicator} ${region}`);
    assertEquals(statuses[`${indicator} ${region}`], "missing_data", `${indicator} ${region}`);
  }
});

Deno.test("a worldwide Series is judged once for all three Regions, and too young for the 95% rule yet", async () => {
  await resetCollectedData();
  await runNightAt(night("12-01"), { fred: {}, sec: SEC_ANSWERS });

  // The hyperscalers' total starts with CoreWeave's figures at the end of 2023, and Anthropic's prospectus
  // figures in 2025: under 5 years. Anthropic's revenue (25) and margin (26) are checked by the Owner's rules
  // instead (owner_rules_test.ts).
  const { data, error } = await visitor.from("check_status").select("indicator_number, region_code, status")
    .eq("kind", "unusual_value").in("indicator_number", [20, 25, 26]).order("indicator_number");
  if (error) throw error;
  assertEquals(data, [
    { indicator_number: 20, region_code: null, status: "too_little_history" },
    { indicator_number: 25, region_code: null, status: "checked" },
    { indicator_number: 26, region_code: null, status: "checked" },
  ]);
  assertEquals(await unusualValues(20, null), []);
  const { data: young, error: youngError } = await visitor.from("openings").select("basis")
    .eq("kind", "unusual_value").in("indicator_number", [25, 26]);
  if (youngError) throw youngError;
  assert(young.every((o) => o.basis === "owner_rule"));
});

Deno.test("with both US consumption Series, only the monthly one is judged", async () => {
  await resetCollectedData();
  await runNightAt(night("12-01"), {
    fred: { PCEC96: FRED_FULL_HISTORIES.PCEC96, PCECC96: FRED_FULL_HISTORIES.PCECC96 },
  });

  const openings = await unusualValues(12, "US");
  assert(openings.length > 0);
  // The quarterly Series goes back to 1947; the monthly one starts in 2007, so nothing opens before 2012.
  assert(openings.every((o) => o.opened_period >= "2012-01-01"), openings[0]?.opened_period);
  assert(
    openings.every((o) => o.sentence.includes("(monthly)") && o.sentence.includes("for the second month in a row")),
  );
});
