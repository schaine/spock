// Patterns: W2, W6 and W7, with Breadth (ticket #126, spec #115, ADR 0007).
// Tested as a whole: nightly runs fed with the Publishers' real saved
// answers, and what a Visitor reads.
import { assertEquals } from "jsr:@std/assert@1.0.19";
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

/** Anthropic has filed no machine-readable figure yet: the SEC's "not found", so its prospectus figures are used. */
const NOT_FILED_YET: SavedAnswer = { status: 404, body: "<Error><Code>NoSuchKey</Code></Error>" };

/** Every Publisher's full history, as each gave it. */
const EVERY_PUBLISHER = {
  fred: FRED_FULL_HISTORIES,
  eurostat: EUROSTAT_FULL_HISTORIES,
  ecb: ECB_FULL_HISTORIES,
  sec: {
    ...SEC_FULL_HISTORIES,
    "2130357.RevenueFromContractWithCustomerExcludingAssessedTax": NOT_FILED_YET,
    "2130357.OperatingIncomeLoss": NOT_FILED_YET,
  },
  census: {
    "privsatime.xlsx": "privsatime_2026-12-01.xlsx",
    "National.xlsx": "National_2026-12-06.xlsx",
    "AI Core Questions.xlsx": "ai_core_questions_2026-12-06.xlsx",
  },
  nyFed: { "frbny-sce-data.xlsx": "frbny-sce-data_2026-12-10.xlsx" },
};

/** A Pattern's openings in one Region, as a Visitor reads them, oldest first. */
async function patterns(relationship: number, region: string) {
  const { data, error } = await visitor.from("openings")
    .select("opened_period, found_on, found_on_first_run, label, ended_period, based_on, sentence")
    .eq("kind", "pattern").eq("watched_relationship_number", relationship).eq("region_code", region)
    .order("opened_period");
  if (error) throw error;
  // deno-lint-ignore no-explicit-any
  return data as any[];
}

Deno.test("W7 opens in the United States when 3 of its 5 Indicators point the worrying way, and ends below 3", async () => {
  await resetCollectedData();
  await runNightAt(night("12-10"), EVERY_PUBLISHER);

  // Household arrears up from April 2008 and lending standards tighter from 2008 Q3 make 2; financial stress, up
  // again from October 2008, makes 3. It ends in August 2009, when financial stress is back in its Usual range,
  // leaving business failures and arrears: lending standards were back from 2009 Q3.
  assertEquals(await patterns(7, "US"), [{
    opened_period: "2008-10-01",
    found_on: "2026-12-10",
    found_on_first_run: true,
    label: "Found on 10 December 2026, from today's figures",
    ended_period: "2009-08-01",
    based_on: [
      { indicator_number: 17, region_code: "US", direction: "up", opened_period: "2008-07-01" },
      { indicator_number: 18, region_code: "US", direction: "up", opened_period: "2008-10-01" },
      { indicator_number: 19, region_code: "US", direction: "up", opened_period: "2008-04-01" },
    ],
    sentence: "Credit, financial stress, failures, creations and arrears, United States: 3 of 5 Indicators " +
      "pointing the same way in October 2008. Pointing the same way: bank lending standards, tighter; " +
      "financial stress index, up; household loan arrears, up. Not pointing that way: business failures; " +
      "new business creations. Ended in August 2009, when fewer than 3 of its Indicators still pointed the same way.",
  }]);
});

/** The Breadth of a Pattern's opening, as a Visitor reads it, oldest first, then by the day found. */
async function breadths(relationship: number, region: string, openedPeriod: string) {
  const { data, error } = await visitor.from("openings")
    .select("breadths(period, pointing, out_of, found_on)")
    .eq("kind", "pattern").eq("watched_relationship_number", relationship).eq("region_code", region)
    .eq("opened_period", openedPeriod).single();
  if (error) throw error;
  return (data.breadths as { period: string; pointing: number; out_of: number; found_on: string }[]).sort((a, b) =>
    a.period.localeCompare(b.period) || a.found_on.localeCompare(b.found_on)
  );
}

Deno.test("each change of a Pattern's Breadth while open is recorded with its date, for any Visitor to read", async () => {
  await resetCollectedData();
  await runNightAt(night("12-10"), EVERY_PUBLISHER);

  // W7 in the United States: 3 of 5 in October 2008; business failures join in 2009 Q1 (4 of 5); lending standards
  // leave in 2009 Q3 (3 of 5). The drop to 2 in August 2009 ends it and is not a Breadth.
  assertEquals(await breadths(7, "US", "2008-10-01"), [
    { period: "2008-10-01", pointing: 3, out_of: 5, found_on: "2026-12-10" },
    { period: "2009-01-01", pointing: 4, out_of: 5, found_on: "2026-12-10" },
    { period: "2009-07-01", pointing: 3, out_of: 5, found_on: "2026-12-10" },
  ]);

  // A second night records nothing twice.
  await runNightAt(night("12-11"), EVERY_PUBLISHER);
  assertEquals((await breadths(7, "US", "2008-10-01")).length, 3);

  // Visitors read, never write.
  const { error } = await visitor.from("breadths").insert({
    opening_id: 1,
    period: "2026-01-01",
    pointing: 5,
    out_of: 5,
    found_on: "2026-12-10",
  });
  assertEquals(error?.code, "42501");
});

/** FRED's saved full history of a Series up to a month, as FRED gave it then, but for the values given here. */
async function throughMonth(code: string, last: string, changed: Record<string, string> = {}): Promise<SavedAnswer> {
  const file = new URL(`./saved_answers/fred/${FRED_FULL_HISTORIES[code]}`, import.meta.url);
  const answer = JSON.parse(await Deno.readTextFile(file)) as { observations: { date: string; value: string }[] };
  const observations = answer.observations.filter((o) => o.date <= last)
    .map((o) => ({ ...o, value: changed[o.date] ?? o.value }));
  return { body: JSON.stringify({ ...answer, observations }) };
}

/** Real disposable income at less than two thirds of what it was: an unusual fall. */
const INCOME_FALLS = { "2020-05-01": "10000", "2020-06-01": "10000" };

/** W6 in the United States while Open in the summer of 2020: the saving rate up and consumption down since April. */
async function summerOf2020(income: Record<string, string> | "not published" = {}) {
  return {
    fred: {
      PSAVERT: await throughMonth("PSAVERT", "2020-06-01"),
      PCEC96: await throughMonth("PCEC96", "2020-06-01"),
      ...(income !== "not published" && { DSPIC96: await throughMonth("DSPIC96", "2020-06-01", income) }),
    },
  };
}

Deno.test("an Indicator that starts to be checked without pointing the same way raises an Open Pattern's Breadth out of", async () => {
  await resetCollectedData();
  await runNightAt("2020-08-01T21:30:00Z", await summerOf2020("not published"));
  const twoOfTwo = { period: "2020-04-01", pointing: 2, out_of: 2, found_on: "2020-08-01" };
  assertEquals(await breadths(6, "US", "2020-04-01"), [twoOfTwo]);

  await runNightAt("2020-08-02T21:30:00Z", await summerOf2020());
  const twoOfThree = { period: "2020-04-01", pointing: 2, out_of: 3, found_on: "2020-08-02" };
  assertEquals(await breadths(6, "US", "2020-04-01"), [twoOfTwo, twoOfThree]);

  // A quiet night adds nothing.
  await runNightAt("2020-08-03T21:30:00Z", await summerOf2020());
  assertEquals(await breadths(6, "US", "2020-04-01"), [twoOfTwo, twoOfThree]);
});

Deno.test("a Revision that cancels a change of an Open Pattern's Breadth is recorded, and the cancelled one is kept", async () => {
  await resetCollectedData();
  await runNightAt("2020-08-01T21:30:00Z", await summerOf2020(INCOME_FALLS));
  const before = [
    { period: "2020-04-01", pointing: 2, out_of: 3, found_on: "2020-08-01" },
    { period: "2020-06-01", pointing: 3, out_of: 3, found_on: "2020-08-01" },
  ];
  assertEquals(await breadths(6, "US", "2020-04-01"), before);

  await runNightAt("2020-08-02T21:30:00Z", await summerOf2020());
  const cancelled = { period: "2020-06-01", pointing: 2, out_of: 3, found_on: "2020-08-02" };
  assertEquals(await breadths(6, "US", "2020-04-01"), [...before, cancelled]);
});

Deno.test("two runs the same day keep one Breadth for a period, the later run's", async () => {
  await resetCollectedData();
  await runNightAt("2020-08-01T21:30:00Z", await summerOf2020());
  const before = await breadths(6, "US", "2020-04-01");
  await runNightAt("2020-08-02T21:30:00Z", {
    fred: { PSAVERT: { status: 503 }, PCEC96: { status: 503 }, DSPIC96: { status: 503 } },
  });
  assertEquals(await breadths(6, "US", "2020-04-01"), before);

  // The 05:30 retry after the failed night, then the night of the same day.
  await runNightAt("2020-08-03T03:30:00Z", await summerOf2020(INCOME_FALLS));
  const found = { period: "2020-06-01", out_of: 3, found_on: "2020-08-03" };
  assertEquals(await breadths(6, "US", "2020-04-01"), [...before, { ...found, pointing: 3 }]);
  await runNightAt("2020-08-03T21:30:00Z", await summerOf2020());
  assertEquals(await breadths(6, "US", "2020-04-01"), [...before, { ...found, pointing: 2 }]);
});

Deno.test("W6 opens on 2 of its 4 Indicators, each period written as its slowest Unusual value gives it: France", async () => {
  await resetCollectedData();
  await runNightAt(night("12-10"), EVERY_PUBLISHER);

  // Real consumption, quarterly, down from 2008 Q4, and unemployment fears, monthly, up from December 2008. The
  // saving rate joins in 2009 Q3; consumption and fears are both back in their Usual range in 2009 Q4, which
  // holds October 2009, when fears ended.
  const france = (await patterns(6, "FR")).find((o) => o.opened_period === "2008-12-01");
  assertEquals(
    france.sentence,
    "Households' fears, saving, spending and income, France: 2 of 4 Indicators pointing the same way in " +
      "December 2008. Pointing the same way: consumer confidence and unemployment fears, up; real household " +
      "consumption, down. Not pointing that way: household saving rate; real household disposable income. " +
      "Ended in 2009 Q4, when fewer than 2 of its Indicators still pointed the same way.",
  );
  assertEquals(await breadths(6, "FR", "2008-12-01"), [
    { period: "2008-12-01", pointing: 2, out_of: 4, found_on: "2026-12-10" },
    { period: "2009-07-01", pointing: 3, out_of: 4, found_on: "2026-12-10" },
  ]);

  // In the United States in 2020: fears, saving and consumption from April, fears back in June, consumption in
  // September.
  const us2020 = (await patterns(6, "US")).find((o) => o.opened_period === "2020-04-01");
  assertEquals(us2020.ended_period, "2020-09-01");
  assertEquals(await breadths(6, "US", "2020-04-01"), [
    { period: "2020-04-01", pointing: 3, out_of: 4, found_on: "2026-12-10" },
    { period: "2020-06-01", pointing: 2, out_of: 4, found_on: "2026-12-10" },
  ]);
});

Deno.test("W2 never opens without employment in AI-exposed occupations down", async () => {
  await resetCollectedData();
  await runNightAt(night("12-10"), EVERY_PUBLISHER);

  // Since November 2026, firms using AI and data-centre construction are both up in the United States: 2 of the
  // 5 AI Indicators. But software developers' jobs were last unusual going up (2022), never down: no Pattern.
  const { data, error } = await visitor.from("openings").select("indicator_number, direction, opened_period")
    .eq("kind", "unusual_value").eq("region_code", "US").in("indicator_number", [22, 23]).is("ended_period", null);
  if (error) throw error;
  assertEquals(
    data.map((o) => [o.indicator_number, o.direction, o.opened_period]).sort(),
    [[22, "up", "2026-11-01"], [23, "up", "2026-10-01"]],
  );
  assertEquals(await patterns(2, "US"), []);
  assertEquals((await statuses())["2 US"], "checked");
});

/** Each Pattern's check status, as a Visitor reads it: "7 FR". */
async function statuses(): Promise<Record<string, string>> {
  const { data, error } = await visitor.from("check_status")
    .select("watched_relationship_number, region_code, status").eq("kind", "pattern");
  if (error) throw error;
  return Object.fromEntries(data.map((s) => [`${s.watched_relationship_number} ${s.region_code}`, s.status]));
}

Deno.test("a Region that can never reach a Pattern's count reads missing data", async () => {
  await resetCollectedData();
  await runNightAt(night("12-10"), EVERY_PUBLISHER);

  // France and the EU have too little history yet for ICT professionals, W2's required Indicator.
  // Household arrears have too little history there too, but W7 can still reach 3 of its 4 others.
  assertEquals(await statuses(), {
    "2 US": "checked",
    "2 FR": "missing_data",
    "2 EU": "missing_data",
    "6 US": "checked",
    "6 FR": "checked",
    "6 EU": "checked",
    "7 US": "checked",
    "7 FR": "checked",
    "7 EU": "checked",
  });

  // Without the European Publishers, France and the EU have at most financial stress (FRED does not give it
  // there) and no W6 or W7 to check.
  await resetCollectedData();
  await runNightAt(night("12-10"), { fred: FRED_FULL_HISTORIES });
  const fredOnly = await statuses();
  assertEquals([fredOnly["6 FR"], fredOnly["6 EU"], fredOnly["7 FR"], fredOnly["7 EU"]], [
    "missing_data",
    "missing_data",
    "missing_data",
    "missing_data",
  ]);
  assertEquals(await patterns(7, "FR"), []);
});
