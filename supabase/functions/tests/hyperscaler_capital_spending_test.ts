// Hyperscaler capital spending (Indicator 20, ticket #25): purchases of
// property and equipment of seven companies, from their filings to the SEC,
// and their total, computed by Spock. Tested as a whole: nightly runs fed
// with saved SEC answers, and what a Visitor or the Owner reads.
import { assert, assertEquals } from "jsr:@std/assert@1.0.19";
import { night, owner, resetCollectedData, runNightAt, SEC_FULL_HISTORIES, visitor } from "./harness.ts";

/** Each hyperscaler's Series, by company name, as a Visitor reads it. */
async function companySeries(): Promise<Record<string, { id: number; label: string; region_code: string | null }>> {
  const { data, error } = await visitor.from("series").select("id, name, label, region_code, status")
    .eq("indicator_number", 20).is("computed_from", null).order("id");
  if (error) throw error;
  return Object.fromEntries(data.map((s) => [s.name, s]));
}

async function totalSeries(): Promise<{ id: number; label: string; status: string }> {
  const { data, error } = await visitor.from("series").select("id, label, status")
    .eq("indicator_number", 20).not("computed_from", "is", null).single();
  if (error) throw error;
  return data;
}

/** A Series' stored values, by period. */
async function valuesOf(seriesId: number): Promise<Record<string, number>> {
  const { data, error } = await visitor.from("series_values").select("period, value").eq("series_id", seriesId)
    .order("period");
  if (error) throw error;
  return Object.fromEntries(data.map((v) => [v.period, Number(v.value)]));
}

/** A Series' Update log sentences, oldest first. */
async function sentencesOf(seriesId: number): Promise<string[]> {
  const { data, error } = await visitor.from("update_log").select("sentence").eq("series_id", seriesId).order("id");
  if (error) throw error;
  return data.map((l) => l.sentence);
}

/** Each company's values in million dollars, by company name. */
async function companyValues(): Promise<Record<string, Record<string, number>>> {
  const companies = await companySeries();
  return Object.fromEntries(
    await Promise.all(Object.entries(companies).map(async ([name, s]) => [name, await valuesOf(s.id)])),
  );
}

Deno.test("the first run loads the seven hyperscalers' quarters, each counted in the calendar quarter in which it ends", async () => {
  await resetCollectedData();

  await runNightAt(night("12-01"), { fred: {}, sec: SEC_FULL_HISTORIES });

  const values = await companyValues();
  assertEquals(Object.keys(values), ["Microsoft", "Alphabet", "Amazon", "Meta", "Oracle", "CoreWeave", "Nvidia"]);
  // Figures from the companies' filings, in million dollars, as filed for
  // the quarter alone. Microsoft's quarter of July to September 2026 is its
  // fiscal 2027 Q1; Amazon also files the twelve months to each quarter's
  // end, which is not a quarter.
  assertEquals(values.Microsoft["2026-07-01"], 39367);
  assertEquals(values.Microsoft["2026-01-01"], 30876);
  assertEquals(values.Amazon["2026-07-01"], 77259);
  // Oracle's quarter of June to August 2026 ends in calendar Q3.
  assertEquals(values.Oracle["2026-07-01"], 28499);
  // Nvidia's year ended on 25 January 2026: that quarter counts in 2026 Q1.
  // Its quarter ending 26 April 2026, filed alone, counts in Q2.
  assertEquals(values.Nvidia["2026-04-01"], 1757);
});

Deno.test("a quarter filed only within the year so far is worked out by subtraction", async () => {
  await resetCollectedData();

  await runNightAt(night("12-01"), { fred: {}, sec: SEC_FULL_HISTORIES });

  const values = await companyValues();
  // Meta files nine months to September 2026 (83,055) and six months to June
  // (49,113), not the quarter alone: 83,055 − 49,113.
  assertEquals(values.Meta["2026-07-01"], 33942);
  // Alphabet: 131,953 − 80,598. CoreWeave: 23,558 − 14,117.
  assertEquals(values.Alphabet["2026-07-01"], 51355);
  assertEquals(values.CoreWeave["2026-07-01"], 9441);
  // Nvidia's quarter to 26 July 2026: 4,434 (six months) − 1,757 (three months).
  assertEquals(values.Nvidia["2026-07-01"], 2677);
  // A fourth quarter is the year minus nine months. Nvidia's year to 25 January
  // 2026: 6,042 − 4,758. Oracle's year to 31 May 2026: 55,663 − 39,170.
  assertEquals(values.Nvidia["2026-01-01"], 1284);
  assertEquals(values.Oracle["2026-04-01"], 16493);
  // Nvidia never filed the nine months to October 2022 alone and the six
  // months before under this tag: those quarters are left empty, not guessed.
  assertEquals(values.Nvidia["2022-04-01"], undefined);
  assertEquals(values.Nvidia["2022-07-01"], undefined);
});

Deno.test("a company's revised figure replaces the one it first filed", async () => {
  await resetCollectedData();

  await runNightAt(night("12-01"), { fred: {}, sec: SEC_FULL_HISTORIES });

  // Meta filed 4,272 for 2021 Q1 in April 2021, then 4,303 a year later.
  assertEquals((await companyValues()).Meta["2021-01-01"], 4303);
});

Deno.test("each company's history loads as one line, labelled with its name and not tied to a Region", async () => {
  await resetCollectedData();

  await runNightAt(night("12-01"), { fred: {}, sec: SEC_FULL_HISTORIES });

  const companies = await companySeries();
  assert(Object.values(companies).every((s) => s.region_code === null));
  const lines = Object.fromEntries(
    await Promise.all(Object.values(companies).map(async (s) => [s.label, await sentencesOf(s.id)])),
  );
  // First and last quarters each company filed under its tag.
  assertEquals(lines, {
    "Hyperscaler capital spending (Microsoft)": ["History loaded: 2008 Q3 to 2026 Q3"],
    "Hyperscaler capital spending (Alphabet)": ["History loaded: 2014 Q4 to 2026 Q3"],
    "Hyperscaler capital spending (Amazon)": ["History loaded: 2017 Q3 to 2026 Q3"],
    "Hyperscaler capital spending (Meta)": ["History loaded: 2011 Q3 to 2026 Q3"],
    "Hyperscaler capital spending (Oracle)": ["History loaded: 2010 Q3 to 2026 Q3"],
    "Hyperscaler capital spending (CoreWeave)": ["History loaded: 2024 Q1 to 2026 Q3"],
    "Hyperscaler capital spending (Nvidia)": ["History loaded: 2020 Q2 to 2026 Q3"],
  });
});

/** The quarters' reporting status and total, as a Visitor reads them, by period. */
async function hyperscalerQuarters(): Promise<Record<string, { status: string; total: number | null }>> {
  const { data, error } = await visitor.from("hyperscaler_quarters").select("period, status, total").order("period");
  if (error) throw error;
  return Object.fromEntries(
    data.map((q) => [q.period, { status: q.status, total: q.total === null ? null : Number(q.total) }]),
  );
}

const COREWEAVE = "1769628.PaymentsToAcquirePropertyPlantAndEquipment";

Deno.test("with all seven reported, a quarter has its total, computed by Spock", async () => {
  await resetCollectedData();

  await runNightAt(night("12-01"), { fred: {}, sec: SEC_FULL_HISTORIES });

  const total = await totalSeries();
  assertEquals(total.label, "Hyperscaler capital spending (all seven companies, computed by Spock)");
  assertEquals(total.status, "active");
  // 2026 Q3: Microsoft 39,367 + Alphabet 51,355 + Amazon 77,259 + Meta 33,942
  // + Oracle 28,499 + CoreWeave 9,441 + Nvidia 2,677.
  assertEquals((await valuesOf(total.id))["2026-07-01"], 242540);
  assertEquals((await hyperscalerQuarters())["2026-07-01"], { status: "7 of 7 reported", total: 242540 });
  // CoreWeave's first filed quarter is the total's first.
  assertEquals(await sentencesOf(total.id), ["History loaded: 2024 Q1 to 2026 Q3"]);
});

Deno.test("6 of 7 hyperscalers reported: no total for the quarter, and it reads 6 of 7 reported until the last one files", async () => {
  await resetCollectedData();
  // CoreWeave has not filed its report for 2026 Q3 yet.
  await runNightAt(night("11-11"), {
    fred: {},
    sec: { ...SEC_FULL_HISTORIES, [COREWEAVE]: { withoutLatest: `${COREWEAVE}.json` } },
  });

  const total = await totalSeries();
  assertEquals((await valuesOf(total.id))["2026-07-01"], undefined);
  assertEquals((await hyperscalerQuarters())["2026-07-01"], { status: "6 of 7 reported", total: null });
  // Each company's figure is there as soon as it reports.
  assertEquals((await companyValues()).Microsoft["2026-07-01"], 39367);
  assertEquals(await sentencesOf(total.id), ["History loaded: 2024 Q1 to 2026 Q2"]);

  // CoreWeave files on 12 November.
  await runNightAt(night("11-12"), { fred: {}, sec: SEC_FULL_HISTORIES });

  assertEquals((await hyperscalerQuarters())["2026-07-01"], { status: "7 of 7 reported", total: 242540 });
  assert(
    (await sentencesOf(total.id)).includes(
      "New value from SEC: Hyperscaler capital spending (all seven companies, computed by Spock), 2026 Q3: 242540 million dollars",
    ),
  );
});

Deno.test("every request to the SEC declares the contact email from Supabase's private settings", async () => {
  await resetCollectedData();

  const { requests } = await runNightAt(night("12-01"), { fred: {}, sec: SEC_FULL_HISTORIES });

  const sec = requests.filter((r) => r.url.hostname === "data.sec.gov");
  const capitalSpending = sec.filter((r) => r.url.pathname.includes("/us-gaap/PaymentsToAcquire"));
  // Seven companies, then the same seven again as the total's inputs.
  assertEquals(capitalSpending.length, 14);
  assert(sec.every((r) => r.headers.get("user-agent") === "Spock owner.contact@example.org"));
});

Deno.test("without the contact email setting, nothing is sent to the SEC and the Owner is told which setting is missing", async () => {
  await resetCollectedData();

  const { requests } = await runNightAt(night("12-01"), { fred: {}, sec: SEC_FULL_HISTORIES }, {
    withoutSecContact: true,
  });

  assertEquals(requests.filter((r) => r.url.hostname === "data.sec.gov"), []);
  const microsoft = (await companySeries()).Microsoft;
  const { data: check, error } = await owner.from("series_checks")
    .select("failure_reason, last_error").eq("series_id", microsoft.id).single();
  if (error) throw error;
  assertEquals(check, {
    failure_reason: "unexpected error",
    last_error: "The SEC_CONTACT_EMAIL setting is missing in Supabase.",
  });
});

Deno.test("when the SEC refuses a request, the Owner's error names the company's CIK but never the contact email", async () => {
  await resetCollectedData();

  await runNightAt(night("12-01"), {
    fred: {},
    sec: { ...SEC_FULL_HISTORIES, [COREWEAVE]: { status: 403, body: "Undeclared Automated Tool" } },
  });

  const coreweave = (await companySeries()).CoreWeave;
  const { data: check, error } = await owner.from("series_checks")
    .select("failure_reason, last_error").eq("series_id", coreweave.id).single();
  if (error) throw error;
  assertEquals(check.failure_reason, "SEC answered 403");
  assert(check.last_error.includes("CIK 1769628"), check.last_error);
  assert(!check.last_error.includes("example.org"), check.last_error);
  // Without CoreWeave, no quarter has a total.
  assertEquals(await valuesOf((await totalSeries()).id), {});
});

Deno.test("the SEC never gets more than 10 requests in a second", async () => {
  await resetCollectedData();

  const { requests } = await runNightAt(night("12-01"), { fred: {}, sec: SEC_FULL_HISTORIES });

  const times = requests.filter((r) => r.url.hostname === "data.sec.gov").map((r) => r.at);
  const gaps = times.slice(1).map((t, k) => t - times[k]);
  assert(gaps.every((gap) => gap >= 100), `Requests closer than a tenth of a second: ${gaps}`);
});
