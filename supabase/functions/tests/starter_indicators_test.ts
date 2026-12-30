// The 26 starter Indicators and every FRED Series (ticket #20), tested as a
// whole: what a Visitor reads, and a nightly run fed with saved FRED answers.
import { assert, assertEquals } from "jsr:@std/assert@1.0.19";
import {
  FRED_FULL_HISTORIES,
  night,
  resetCollectedData,
  runNightAt,
  type SavedAnswer,
  visitor,
  withoutUsCourtsAndBlsLines,
} from "./harness.ts";

async function listedSeries() {
  const { data, error } = await visitor
    .from("series")
    .select(
      "id, indicator_number, publisher_code, publisher_series_code, region_code, label, wave, status, computed_from",
    )
    // Series Spock no longer follows stay for the Update log only.
    .neq("status", "retired")
    .order("id");
  if (error) throw error;
  return data;
}

async function updateLog() {
  // Break lines have their own tests (breaks_test.ts).
  const { data, error } = await visitor.from("update_log").select("kind, sentence, series_id").is(
    "details->break_id",
    null,
  )
    .order("id");
  if (error) throw error;
  return await withoutUsCourtsAndBlsLines(data);
}

/** Every FRED Series of docs/research/starter-indicators.md, except STLFSI4 and UMCSENT. */
const FRED_CODES = [
  "UNRATE",
  "LNU04032237",
  "UNEMPLOY",
  "PAYEMS",
  "JTSJOL",
  "JTSJOR",
  "JTU5100JOR",
  "LNS14024887",
  "USINFO",
  "CES6054000001",
  "CES6054150001",
  "OPHNFB",
  "COMPRNFB",
  "PRS85006173",
  "GINIALLRH",
  "DSPIC96",
  "PCEC96",
  "PCECC96",
  "PSAVERT",
  "BABATOTALSAUS",
  "BABANAICS51SAUS",
  "DRTSCILM",
  "DRCCLACBS",
  "Y034RA3Q086SBEA",
  "B985RA3Q086SBEA",
  "RVAI",
];

Deno.test("a Visitor sees the 26 Indicators with their Core family and whether they lead or lag", async () => {
  const { data, error } = await visitor.from("indicators").select("number, name, core_family, timing").order("number");
  if (error) throw error;

  assertEquals(data.map((i) => i.number), Array.from({ length: 26 }, (_, k) => k + 1));
  const families = Object.groupBy(data, (i) => i.core_family);
  assertEquals(Object.fromEntries(Object.entries(families).map(([family, list]) => [family, list!.length])), {
    "Jobs and labour markets": 6,
    "Productivity, wages and income distribution": 4,
    "Household income and consumption": 4,
    "Financial conditions and business failures": 5,
    "AI investment and technological adoption": 7,
  });
  assertEquals(data[4], {
    number: 5,
    name: "Employment in AI-exposed occupations",
    core_family: "Jobs and labour markets",
    timing: "leading",
  });
  assertEquals(data[18].timing, "lagging", "Household loan arrears lag");
});

Deno.test("every FRED, Eurostat, ECB, SEC and AMECO Series, the Census Bureau's construction file and AI-use survey, US Courts' bankruptcy files, BLS's AI-exposed occupations and the New York Fed's unemployment expectations are collected; every other Series reads coming soon, with its wave", async () => {
  const series = await listedSeries();

  const fred = series.filter((s) => s.publisher_code === "FRED");
  assertEquals(fred.map((s) => s.publisher_series_code).sort(), [...FRED_CODES].sort());
  assert(fred.every((s) => s.status === "active" && s.wave === 1 && s.region_code === "US"));
  const others = series.filter((s) => s.publisher_code !== "FRED");
  // Eurostat's and the ECB's are tested in eurostat_test.ts and ecb_test.ts,
  // real pay per hour (computed by Spock from Eurostat) in real_pay_per_hour_test.ts,
  // hyperscaler capital spending (SEC) in hyperscaler_capital_spending_test.ts,
  // AI model companies (SEC) in ai_model_companies_test.ts, labour share (AMECO) in ameco_test.ts,
  // data-centre construction (the Census Bureau's file privsatime.xlsx) in census_test.ts,
  // firms using AI (the Census Bureau's survey, BTOS) in census_btos_test.ts,
  // business bankruptcies (US Courts' table F-2) in us_courts_test.ts,
  // employment in AI-exposed occupations (BLS's OEWS survey) in bls_test.ts,
  // US unemployment expectations (the New York Fed's survey) in ny_fed_test.ts.
  const collected = (s: { publisher_code: string; publisher_series_code: string }) =>
    ["EUROSTAT", "ECB", "SEC", "AMECO", "US_COURTS", "BLS", "NY_FED"].includes(s.publisher_code) ||
    ["privsatime.xlsx", "BTOS"].includes(s.publisher_series_code);
  assert(
    others.every((s) => (s.status === "active") === collected(s)),
    "Only FRED, Eurostat, the ECB, the SEC, AMECO, the Census Bureau's construction file and AI-use survey, US Courts, BLS and the New York Fed are collected so far",
  );

  // Waves (spec #15, stories 43 and 44): easiest Publishers first.
  const wavesOf = (
    publisher: string,
  ) => [...new Set(others.filter((s) => s.publisher_code === publisher).map((s) => s.wave))];
  assertEquals(
    ["EUROSTAT", "ECB", "SEC", "AMECO", "CENSUS", "US_COURTS", "BLS", "NY_FED"].map((p) => [p, wavesOf(p)]),
    [["EUROSTAT", [1]], ["ECB", [1]], ["SEC", [2]], ["AMECO", [2]], ["CENSUS", [3]], ["US_COURTS", [3]], ["BLS", [3]], [
      "NY_FED",
      [3],
    ]],
  );

  // Every Indicator has at least one Series; France and the EU come from Eurostat by default.
  const { data: indicators } = await visitor.from("series").select("indicator_number");
  assertEquals(new Set(indicators!.map((s) => s.indicator_number)).size, 26);
});

Deno.test("STLFSI4 and UMCSENT are not listed", async () => {
  const codes = (await listedSeries()).map((s) => s.publisher_series_code);

  assert(!codes.includes("STLFSI4"), "Financial stress comes from the ECB in all three Regions (decision 21)");
  assert(!codes.includes("UMCSENT"), "The University of Michigan index is replaced (decision 22)");
});

Deno.test("Series computed by Spock list their inputs, and Series of companies are not tied to a Region", async () => {
  const series = await listedSeries();

  const computed = series.filter((s) => s.computed_from !== null).map((s) => s.label);
  assertEquals(computed, [
    "Real compensation per hour (computed by Spock), France",
    "Real compensation per hour (computed by Spock), European Union",
    "Hyperscaler capital spending (all seven companies, computed by Spock)",
    "Profitability of AI model companies (Anthropic, computed by Spock)",
    "Profitability of AI model companies (CoreWeave, computed by Spock)",
  ]);
  const total = series.find((s) =>
    s.label === "Hyperscaler capital spending (all seven companies, computed by Spock)"
  )!;
  assertEquals(total.computed_from.length, 7);
  assertEquals(
    series.filter((s) => s.region_code === null).map((s) => s.label),
    [
      "Hyperscaler capital spending (Microsoft)",
      "Hyperscaler capital spending (Alphabet)",
      "Hyperscaler capital spending (Amazon)",
      "Hyperscaler capital spending (Meta)",
      "Hyperscaler capital spending (Oracle)",
      "Hyperscaler capital spending (CoreWeave)",
      "Hyperscaler capital spending (Nvidia)",
      "Hyperscaler capital spending (all seven companies, computed by Spock)",
      "Revenue of AI model companies (Anthropic)",
      "Revenue of AI model companies (CoreWeave)",
      "Profitability of AI model companies (Anthropic, computed by Spock)",
      "Profitability of AI model companies (CoreWeave, computed by Spock)",
    ],
  );
});

/** Each Series' Update log sentences, by its FRED code. */
async function sentencesByCode() {
  const codes = new Map((await listedSeries()).map((s) => [s.id, s.publisher_series_code]));
  const lines: Record<string, string[]> = {};
  for (const line of await updateLog()) (lines[codes.get(line.series_id)!] ??= []).push(line.sentence);
  return lines;
}

Deno.test("the first run loads every FRED Series' full history and writes one History loaded line for each", async () => {
  await resetCollectedData();

  await runNightAt(night("11-29"), { fred: FRED_FULL_HISTORIES });

  // First and last periods of FRED's own files, downloaded on 2026-11-29.
  assertEquals(await sentencesByCode(), {
    UNRATE: ["History loaded: January 1948 to October 2026"],
    LNU04032237: ["History loaded: January 2000 to October 2026"],
    UNEMPLOY: ["History loaded: January 1948 to October 2026"],
    PAYEMS: ["History loaded: January 1939 to October 2026"],
    JTSJOL: ["History loaded: December 2000 to September 2026"],
    JTSJOR: ["History loaded: December 2000 to September 2026"],
    JTU5100JOR: ["History loaded: December 2000 to September 2026"],
    LNS14024887: ["History loaded: January 1948 to October 2026"],
    USINFO: ["History loaded: January 1939 to October 2026"],
    CES6054000001: ["History loaded: January 1990 to October 2026"],
    CES6054150001: ["History loaded: January 1990 to October 2026"],
    OPHNFB: ["History loaded: 1947 Q1 to 2026 Q3"],
    COMPRNFB: ["History loaded: 1947 Q1 to 2026 Q3"],
    PRS85006173: ["History loaded: 1947 Q1 to 2026 Q3"],
    GINIALLRH: ["History loaded: 1967 to 2025"],
    DSPIC96: ["History loaded: January 1959 to October 2026"],
    PCEC96: ["History loaded: January 2007 to October 2026"],
    PCECC96: ["History loaded: 1947 Q1 to 2026 Q3"],
    PSAVERT: ["History loaded: January 1959 to October 2026"],
    BABATOTALSAUS: ["History loaded: July 2004 to October 2026"],
    BABANAICS51SAUS: ["History loaded: July 2004 to October 2026"],
    DRTSCILM: ["History loaded: 1990 Q2 to 2026 Q4"],
    DRCCLACBS: ["History loaded: 1991 Q1 to 2026 Q2"],
    Y034RA3Q086SBEA: ["History loaded: 1947 Q1 to 2026 Q3"],
    B985RA3Q086SBEA: ["History loaded: 1959 Q1 to 2026 Q3"],
    RVAI: ["History loaded: 2005 Q1 to 2026 Q2"],
  });
  // PAYEMS: 1,054 months from January 1939 to October 2026, none missing.
  const { data: payems } = await visitor.from("series").select("id").eq("publisher_series_code", "PAYEMS").single();
  const { count } = await visitor.from("series_values").select("*", { count: "exact", head: true })
    .eq("series_id", payems!.id);
  assertEquals(count, 1054);
});

Deno.test("the next night, each FRED Series' new value is stored with a line that names it, its period and unit", async () => {
  await resetCollectedData();
  const beforeLatestRelease: Record<string, SavedAnswer> = Object.fromEntries(
    Object.entries(FRED_FULL_HISTORIES).map(([code, file]) => [code, { withoutLatest: file }]),
  );
  await runNightAt(night("11-28"), { fred: beforeLatestRelease });

  await runNightAt(night("11-29"), { fred: FRED_FULL_HISTORIES });

  const newValues = Object.fromEntries(
    Object.entries(await sentencesByCode()).map(([code, lines]) => [code, lines.slice(1)]),
  );
  // Latest values of FRED's own files, written with FRED's usual decimals.
  const line = (text: string) => [`New value from FRED: ${text}`];
  assertEquals(newValues, {
    UNRATE: line("Unemployment rate, United States, October 2026: 4.1%"),
    LNU04032237: line("Unemployment rate (information industry), United States, October 2026: 6.4%"),
    UNEMPLOY: line(
      "Unemployment rate (number of unemployed people), United States, October 2026: 7068 thousand people",
    ),
    PAYEMS: line("Total employment, United States, October 2026: 159293 thousand people"),
    JTSJOL: line("Job openings (number of job openings), United States, September 2026: 7523 thousand job openings"),
    JTSJOR: line("Job openings, United States, September 2026: 4.5%"),
    JTU5100JOR: line("Job openings (information), United States, September 2026: 4.3%"),
    LNS14024887: line("Youth unemployment rate, United States, October 2026: 9.3%"),
    USINFO: line(
      "Employment in the information and professional-services industries (information), United States, " +
        "October 2026: 2734 thousand people",
    ),
    CES6054000001: line(
      "Employment in the information and professional-services industries (professional, scientific and " +
        "technical services), United States, October 2026: 10881.3 thousand people",
    ),
    CES6054150001: line(
      "Employment in the information and professional-services industries (computer systems design), " +
        "United States, October 2026: 2354.1 thousand people",
    ),
    OPHNFB: line("Labour productivity per hour, United States, 2026 Q3: 121.922 index (2017 = 100)"),
    COMPRNFB: line("Real compensation per hour, United States, 2026 Q3: 110.827 index (2017 = 100)"),
    PRS85006173: line("Labour share of income, United States, 2026 Q3: 93.729 index (2017 = 100)"),
    GINIALLRH: line("Income inequality, United States, 2025: 49.0 Gini coefficient (0 to 100)"),
    DSPIC96: line(
      "Real household disposable income, United States, October 2026: 18460.3 billion chained 2017 dollars, " +
        "annual rate",
    ),
    PCEC96: line(
      "Real household consumption (monthly), United States, October 2026: 17003.0 billion chained 2017 dollars, " +
        "annual rate",
    ),
    PCECC96: line(
      "Real household consumption (quarterly), United States, 2026 Q3: 16960.654 billion chained 2017 dollars, " +
        "annual rate",
    ),
    PSAVERT: line("Household saving rate, United States, October 2026: 4.1%"),
    BABATOTALSAUS: line("New business creations, United States, October 2026: 501609 business applications"),
    BABANAICS51SAUS: line(
      "New business creations (information), United States, October 2026: 15374 business applications",
    ),
    DRTSCILM: line("Bank lending standards, United States, 2026 Q4: 1.7%"),
    DRCCLACBS: line("Household loan arrears, United States, 2026 Q2: 2.85%"),
    Y034RA3Q086SBEA: line(
      "Business investment in IT equipment and software (information processing equipment), United States, " +
        "2026 Q3: 223.220 index (2017 = 100)",
    ),
    B985RA3Q086SBEA: line(
      "Business investment in IT equipment and software (software), United States, 2026 Q3: " +
        "264.531 index (2017 = 100)",
    ),
    RVAI: line(
      "Output of the information and communication industry, United States, 2026 Q2: 2089.8 billion chained " +
        "2017 dollars, annual rate",
    ),
  });
});

Deno.test("FRED never gets more than 120 requests in a minute: a run spaces them at least half a second apart", async () => {
  await resetCollectedData();

  const { requests: all } = await runNightAt(night("11-29"), { fred: FRED_FULL_HISTORIES });

  const requests = all.filter((r) => r.url.hostname === "api.stlouisfed.org");
  assertEquals(requests.length, FRED_CODES.length);
  const gaps = requests.slice(1).map((r, k) => r.at - requests[k].at);
  assert(gaps.every((gap) => gap >= 500), `Requests closer than half a second: ${gaps}`);
});
