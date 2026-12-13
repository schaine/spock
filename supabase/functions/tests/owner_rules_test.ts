// Unusual values: the Owner's rules for firms using AI (22), revenue of AI
// model companies (25) and their profit margin (26) (ticket #123, spec #115,
// ADR 0007). Tested as a whole: nightly runs fed with the Publishers' real
// saved answers and Anthropic's prospectus figures already stored, and what
// a Visitor reads.
import { assert, assertEquals } from "jsr:@std/assert@1.0.19";
import {
  EUROSTAT_FULL_HISTORIES,
  night,
  resetCollectedData,
  runNightAt,
  type SavedAnswer,
  visitor,
} from "./harness.ts";

const ANTHROPIC_REVENUE = "2130357.RevenueFromContractWithCustomerExcludingAssessedTax";
const ANTHROPIC_OPERATING_INCOME = "2130357.OperatingIncomeLoss";

/** What the SEC answers today for a figure Anthropic has never filed in machine-readable form. */
const NOT_FILED_YET: SavedAnswer = { status: 404, body: "<Error><Code>NoSuchKey</Code></Error>" };
/** Before Anthropic's first report: only its prospectus figures, 2025 Q1 to 2026 Q3. */
const PROSPECTUS_ONLY = { [ANTHROPIC_REVENUE]: NOT_FILED_YET, [ANTHROPIC_OPERATING_INCOME]: NOT_FILED_YET };

/** The last day of the quarter starting on this day. */
const quarterEnd = (start: string) => {
  const end = new Date(`${start}T00:00:00Z`);
  end.setUTCMonth(end.getUTCMonth() + 3, 0);
  return end.toISOString().slice(0, 10);
};

/**
 * Anthropic's later reports to the SEC, each quarter alone, in million
 * dollars, in the shape of CoreWeave's saved answers. Written here: these
 * quarters have not happened yet, so there is no real answer to save.
 */
function laterReports(quarters: [start: string, revenue: number, operatingIncome: number][]) {
  const answer = (pick: (q: [string, number, number]) => number): SavedAnswer => ({
    body: JSON.stringify({
      cik: 2130357,
      units: {
        USD: quarters.map((q) => ({
          start: q[0],
          end: quarterEnd(q[0]),
          val: pick(q) * 1e6,
          accn: `0001628280-${q[0].slice(2, 4)}-0${q[0].slice(5, 7)}000`,
          fy: Number(q[0].slice(0, 4)),
          fp: `Q${Math.ceil(Number(q[0].slice(5, 7)) / 3)}`,
          form: "10-Q",
          filed: quarterEnd(q[0]),
        })),
      },
    }),
  });
  return { [ANTHROPIC_REVENUE]: answer((q) => q[1]), [ANTHROPIC_OPERATING_INCOME]: answer((q) => q[2]) };
}

/** The Unusual values of one Indicator in one Region (null: worldwide), as a Visitor reads them, oldest first. */
async function unusualValues(indicator: number, region: string | null) {
  let query = visitor.from("openings")
    .select("direction, basis, opened_period, ended_period, based_on, usual_range_low, usual_range_high, sentence")
    .eq("kind", "unusual_value").eq("indicator_number", indicator);
  query = region === null ? query.is("region_code", null) : query.eq("region_code", region);
  const { data, error } = await query.order("opened_period");
  if (error) throw error;
  // deno-lint-ignore no-explicit-any
  return data as any[];
}

/** The check status of one Indicator in one Region (null: worldwide), as a Visitor reads it. */
async function checkStatus(indicator: number, region: string | null) {
  let query = visitor.from("check_status").select("status").eq("kind", "unusual_value")
    .eq("indicator_number", indicator);
  query = region === null ? query.is("region_code", null) : query.eq("region_code", region);
  const { data, error } = await query.single();
  if (error) throw error;
  return data.status;
}

Deno.test('the AI margin opens on crossing zero, with "rule set by the Owner", from the prospectus figures', async () => {
  await resetCollectedData();
  await runNightAt(night("12-01"), { fred: {}, sec: PROSPECTUS_ONLY });

  // 2026 Q1: −1,667 ÷ 4,731 = −35.24%; 2026 Q2, a profit: 974 ÷ 11,555 = 8.43%. In 2026 Q3 it crosses back
  // (−3.34%): the rule is met again, so it stays open.
  assertEquals(await unusualValues(26, null), [{
    direction: "up",
    basis: "owner_rule",
    opened_period: "2026-04-01",
    ended_period: null,
    based_on: [{ period: "2026-01-01", value: -35.24 }, { period: "2026-04-01", value: 8.43 }],
    usual_range_low: null,
    usual_range_high: null,
    sentence: "Profitability of AI model companies (Anthropic, computed by Spock), worldwide: 8.43% in 2026 Q2, " +
      "after -35.24% in 2026 Q1. Crossed zero: rule set by the Owner.",
  }]);
  // Anthropic's revenue grew every quarter: nothing opens, though it is checked.
  assertEquals(await unusualValues(25, null), []);
  assertEquals(await checkStatus(25, null), "checked");
  assertEquals(await checkStatus(26, null), "checked");
});

Deno.test("revenue lower than the quarter before opens, and each rule ends once no longer met for two releases in a row", async () => {
  await resetCollectedData();
  // 2026 Q4: revenue falls to 15,000 from 16,956, at a −2% margin; 2027 Q1 and Q2: revenue grows again, the
  // margin stays below zero in 2027 Q1 (−1%), then crosses zero in 2027 Q2 (2%).
  const reports = laterReports([
    ["2026-10-01", 15000, -300],
    ["2027-01-01", 18000, -180],
    ["2027-04-01", 20000, 400],
  ]);
  await runNightAt("2027-11-20T22:30:00Z", { fred: {}, sec: reports });

  const [fall] = await unusualValues(25, null);
  assertEquals(fall, {
    direction: "down",
    basis: "owner_rule",
    opened_period: "2026-10-01",
    ended_period: "2027-04-01",
    based_on: [{ period: "2026-07-01", value: 16956 }, { period: "2026-10-01", value: 15000 }],
    usual_range_low: null,
    usual_range_high: null,
    sentence: "Revenue of AI model companies (Anthropic), worldwide: 15000 million dollars in 2026 Q4, " +
      "down from 16956 million dollars in 2026 Q3. Lower than the quarter before: rule set by the Owner. " +
      "Ended in 2027 Q2, after two releases in a row that no longer meet the rule set by the Owner.",
  });

  // The margin crossed back below zero in 2026 Q3, so the rule was last met then: 2026 Q4 and 2027 Q1 stay
  // below zero, and it ends in 2027 Q1; crossing again in 2027 Q2 opens a new one.
  const margin = await unusualValues(26, null);
  assertEquals(
    margin.map((o) => [o.direction, o.opened_period, o.ended_period]),
    [["up", "2026-04-01", "2027-01-01"], ["up", "2027-04-01", null]],
  );
  assert(
    margin[0].sentence.endsWith(
      "Crossed zero: rule set by the Owner. Ended in 2027 Q1, after two releases in a row that no longer meet the " +
        "rule set by the Owner.",
    ),
    margin[0].sentence,
  );
});

Deno.test("with the minimum history reached, the 95% rule replaces the Owner's rule", async () => {
  await resetCollectedData();
  // Anthropic's revenue grows 5% a quarter from 2026 Q4, except in 2030 Q1, when it falls 1%. From 2031 Q1 it has
  // 5 years of history and 20 changes over a year before it, and it halves: lower than the quarter before, and
  // 2031 Q1 and Q2 fall far more over a year than in 95% of the past.
  const quarters: [string, number, number][] = [];
  let revenue = 16956;
  for (let year = 2026; year <= 2031; year++) {
    for (const month of ["01", "04", "07", "10"]) {
      const start = `${year}-${month}-01`;
      if (start < "2026-10-01" || start > "2031-04-01") continue;
      const growth = { "2030-01-01": 0.99, "2031-01-01": 0.5, "2031-04-01": 0.98 }[start] ?? 1.05;
      revenue *= growth;
      quarters.push([start, Math.round(revenue), 100]);
    }
  }
  await runNightAt("2031-11-20T22:30:00Z", { fred: {}, sec: laterReports(quarters) });

  const openings = await unusualValues(25, null);
  // 2030 Q1, short of the minimum history: the Owner's rule opens it; it ends in 2030 Q3, after two quarters of
  // growth. From 2031 Q1 the 95% rule judges instead: the fall in 2031 Q1 opens nothing by the Owner's rule, and the
  // 95% rule opens one in 2031 Q2, its second release in a row outside the Usual range.
  assertEquals(
    openings.map((o) => [o.basis, o.direction, o.opened_period, o.ended_period]),
    [["owner_rule", "down", "2030-01-01", "2030-07-01"], ["usual_range", "down", "2031-04-01", null]],
  );
  assert(openings[1].usual_range_low !== null);
  assert(!openings[1].sentence.includes("rule set by the Owner"), openings[1].sentence);
  assert(openings[1].sentence.includes("A bigger fall than in 95% of the past since 2025."), openings[1].sentence);
  assertEquals(await checkStatus(25, null), "checked");
});

Deno.test("firms using AI open on a move of more than 5 points over a year, each Region on its own yearly figures", async () => {
  await resetCollectedData();
  const aiUse = Object.fromEntries(
    Object.entries(EUROSTAT_FULL_HISTORIES).filter(([answer]) => answer.startsWith("isoc_eb_ai.")),
  );
  await runNightAt(night("12-01"), { fred: {}, eurostat: aiUse });

  // EU: 8.06% in 2023, 13.48% in 2024, up 5.42 points; up again in 2025 (19.95%), so it stays open.
  assertEquals(await unusualValues(22, "EU"), [{
    direction: "up",
    basis: "owner_rule",
    opened_period: "2024-01-01",
    ended_period: null,
    based_on: [{ period: "2024-01-01", value: 13.48, value_a_year_earlier: 8.06, change: 5.42 }],
    usual_range_low: null,
    usual_range_high: null,
    sentence: "Share of firms using AI, European Union: up 5.42 points over the year to 2024. " +
      "A move of more than 5 points over a year, either way: rule set by the Owner. Based on a single yearly figure.",
  }]);
  // France: up 4.03 points in 2024 (5.88% to 9.91%), not enough; up 8.25 points in 2025 (18.16%). 2021 has no
  // year after it: Eurostat gives no 2022.
  assertEquals(
    (await unusualValues(22, "FR")).map((o) => [o.direction, o.opened_period, o.based_on[0].change]),
    [["up", "2025-01-01", 8.25]],
  );
  assertEquals(await checkStatus(22, "FR"), "checked");
});

Deno.test("US firms using AI: the reworded question never opens one, a real move over a year does", async () => {
  await resetCollectedData();
  await runNightAt(night("12-10"), {
    fred: {},
    census: {
      "National.xlsx": "National_2026-12-06.xlsx",
      "AI Core Questions.xlsx": "ai_core_questions_2026-12-06.xlsx",
    },
  });

  // The Census Bureau reworded its question from 17 November 2025, a major Break: 10.0% before, 17.3% after. No
  // change over a year across it is judged. November 2026 (24.8%, the cycles of 2 and 16 November averaged) is up
  // 7.5 points on November 2025, both asked the new way.
  const openings = await unusualValues(22, "US");
  assertEquals(
    openings.map((o) => [o.direction, o.opened_period, o.based_on]),
    [["up", "2026-11-01", [{ period: "2026-11-01", value: 24.8, value_a_year_earlier: 17.3, change: 7.5 }]]],
  );
  assertEquals(
    openings[0].sentence,
    "Share of firms using AI, United States: up 7.5 points over the year to November 2026. " +
      "A move of more than 5 points over a year, either way: rule set by the Owner.",
  );
});
