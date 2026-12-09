// Employment in AI-exposed occupations (Indicator 5) for the United States:
// four occupations from BLS's yearly OEWS survey (ticket #32). BLS's data
// service gives only its latest year, so the past years come from BLS's
// yearly files, read once (issue #139). Tested as a whole: what a Visitor or
// the Owner reads, and nightly runs fed with saved BLS answers (see
// `saved_answers/bls/README.md`).
import { assert, assertEquals } from "jsr:@std/assert@1.0.19";
import { BLS_REFUSED, owner, resetCollectedData, runNightAt, visitor } from "./harness.ts";

const OFFICE = "OEUN000000000000043000001";
const SOFTWARE = "OEUN000000000000015125201";

/** 23:30 in Paris (winter time) on the given day. */
const parisNight = (day: string) => `${day}T22:30:00Z`;

/** The four Series, by the occupation code in their options, as a Visitor reads them. */
async function occupationSeries() {
  const { data, error } = await visitor.from("series")
    .select("id, label, status, unit, decimals, publisher_options")
    .eq("publisher_code", "BLS").order("id");
  if (error) throw error;
  return Object.fromEntries(data.map((s) => [s.publisher_options.soc as string, s]));
}

/** A Series' stored values, as a Visitor reads them. */
async function values(soc: string) {
  const { id } = (await occupationSeries())[soc];
  const { data, error } = await visitor.from("values_shown").select("period, value")
    .eq("series_id", id).order("period");
  if (error) throw error;
  return data.map((v) => [v.period, Number(v.value)]);
}

/** A Series' Update log sentences, as a Visitor reads them. */
async function sentences(soc: string) {
  const { id } = (await occupationSeries())[soc];
  const { data, error } = await visitor.from("update_log").select("sentence").eq("series_id", id).order("id");
  if (error) throw error;
  return data.map((l) => l.sentence);
}

Deno.test("the first night loads each occupation's yearly employment from 1999, with its Breaks", async () => {
  await resetCollectedData();

  await runNightAt(parisNight("2026-12-09"), { fred: {} });

  const series = await occupationSeries();
  assertEquals(Object.values(series).map((s) => [s.status, s.unit, s.decimals]), [
    ["active", "people", 0],
    ["active", "people", 0],
    ["active", "people", 0],
    ["active", "people", 0],
  ]);
  // For the Sources page: where the past years come from.
  const { data: source, error } = await visitor.from("series").select("documents!past_years_from(label, link)")
    .eq("id", series["43-0000"].id).single();
  if (error) throw error;
  assertEquals(source.documents as unknown, {
    label: "from BLS's yearly files",
    link: "https://www.bls.gov/oes/tables.htm",
  });

  const office = await values("43-0000");
  assertEquals(office.length, 27);
  assertEquals(office[0], ["1999-01-01", 22562480]);
  assertEquals(office.at(-1), ["2025-01-01", 17753430]);
  assertEquals((await values("43-4051")).at(-1), ["2025-01-01", 2595750]);
  assertEquals((await values("27-3091"))[0], ["1999-01-01", 13640]);
  // Software developers before 2010: BLS's two "computer software engineers"
  // occupations, 287,600 (applications) and 209,030 (systems software).
  const software = await values("15-1252");
  assertEquals(software[0], ["1999-01-01", 496630]);
  assertEquals(software.find(([period]) => period === "2019-01-01"), ["2019-01-01", 1406870]);
  assertEquals(software.at(-1), ["2025-01-01", 1687890]);

  assertEquals(await sentences("43-0000"), [
    "History loaded: 1999 to 2025",
    "Break in Employment in AI-exposed occupations (office and administrative support), United States, from 2010: " +
    "BLS began moving to its 2010 list of occupations; its figures for 2010 and 2011 mix survey answers given under the old and new lists",
    "Break in Employment in AI-exposed occupations (office and administrative support), United States, from 2012: " +
    "BLS's first figures based only on its 2010 list of occupations",
    "Break in Employment in AI-exposed occupations (office and administrative support), United States, from 2019: " +
    "BLS began moving to its 2018 list of occupations; its figures for 2019 and 2020 mix survey answers given under the old and new lists",
    "Break in Employment in AI-exposed occupations (office and administrative support), United States, from 2021: " +
    "BLS's first figures based only on its 2018 list of occupations, and made with a new estimation method",
  ]);
  assertEquals((await sentences("15-1252")).slice(1).map((s) => s.split(": ").slice(1).join(": ")), [
    'BLS began moving to its 2010 list of occupations, in which its two kinds of "computer software engineers" ' +
    "became two kinds of software developers; its figures for 2010 and 2011 mix survey answers given under the old and new lists",
    "BLS's first figures based only on its 2010 list of occupations",
    "BLS began moving to its 2018 list of occupations; in 2019 and 2020 software developers are counted together " +
    "with software testers",
    "BLS's first figures based only on its 2018 list of occupations, and made with a new estimation method; " +
    "software testers are no longer counted with software developers",
  ]);

  // Labelled by the step at each Break against the Series' usual move from
  // one year to the next (ADR 0006): major from twice the usual move.
  assertEquals(await breaks(), {
    "43-0000": [["2010-01-01", "major"], ["2012-01-01", "minor"], ["2019-01-01", "major"], ["2021-01-01", "minor"]],
    "43-4051": [["2010-01-01", "minor"], ["2012-01-01", "minor"], ["2019-01-01", "minor"], ["2021-01-01", "minor"]],
    "27-3091": [["2010-01-01", "major"], ["2012-01-01", "minor"], ["2019-01-01", "minor"], ["2021-01-01", "major"]],
    "15-1252": [["2010-01-01", "minor"], ["2012-01-01", "minor"], ["2019-01-01", "minor"], ["2021-01-01", "major"]],
  });
});

/** Each Series' Breaks, as a Visitor reads them: period and label. */
async function breaks() {
  const series = await occupationSeries();
  const result: Record<string, string[][]> = {};
  for (const [soc, { id }] of Object.entries(series)) {
    const { data, error } = await visitor.from("breaks").select("period, importance").eq("series_id", id)
      .order("period");
    if (error) throw error;
    result[soc] = data.map((b) => [b.period, b.importance]);
  }
  return result;
}

/**
 * BLS's answer once a later May is out: the same answer as on 9 December
 * 2026, with only that later year. Written in the test: BLS has not
 * published May 2026 yet.
 */
async function laterYear(seriesId: string, year: number, value: number): Promise<{ body: string }> {
  const saved = JSON.parse(
    await Deno.readTextFile(new URL(`./saved_answers/bls/${seriesId}_2026-12-09.json`, import.meta.url)),
  );
  saved.Results.series[0].data = [{ ...saved.Results.series[0].data[0], year: String(year), value: String(value) }];
  return { body: JSON.stringify(saved) };
}

Deno.test("a new May from BLS is a new value, and last year's, which BLS no longer gives, is kept quietly", async () => {
  await resetCollectedData();
  await runNightAt(parisNight("2026-12-09"), { fred: {} });

  // BLS's service gives May 2026 only, then a year later May 2027 only.
  await runNightAt(parisNight("2027-12-08"), {
    fred: {},
    bls: { [OFFICE]: await laterYear(OFFICE, 2026, 17500000) },
  });
  await runNightAt(parisNight("2028-12-06"), {
    fred: {},
    bls: { [OFFICE]: await laterYear(OFFICE, 2027, 17300000) },
  });

  const series = "Employment in AI-exposed occupations (office and administrative support), United States";
  assertEquals((await sentences("43-0000")).slice(5), [
    `New value from BLS: ${series}, 2026: 17500000 people`,
    `New value from BLS: ${series}, 2027: 17300000 people`,
  ]);
  const office = await values("43-0000");
  assertEquals(office.length, 29);
  assertEquals(office.slice(-3), [["2025-01-01", 17753430], ["2026-01-01", 17500000], ["2027-01-01", 17300000]]);
});

Deno.test("BLS giving no value for an occupation is a missed check, and the values stay", async () => {
  await resetCollectedData();
  await runNightAt(parisNight("2026-12-09"), { fred: {} });

  // BLS's answer with no figure, as for a Series it no longer has.
  const saved = JSON.parse(
    await Deno.readTextFile(new URL(`./saved_answers/bls/${OFFICE}_2026-12-09.json`, import.meta.url)),
  );
  saved.Results.series[0].data = [];
  await runNightAt(parisNight("2026-12-10"), { fred: {}, bls: { [OFFICE]: { body: JSON.stringify(saved) } } });

  const office = await check("43-0000");
  assertEquals(office.failure_reason, "BLS's answer had an unexpected shape");
  assertEquals(office.last_error, `BLS gave no yearly value for ${OFFICE} from 2024 to 2026.`);
  assertEquals(office.values, 27);
  assertEquals((await sentences("43-0000")).length, 5);
});

/** A Series' check, as the Owner sees it, and how many values it shows. */
async function check(soc: string) {
  const { id } = (await occupationSeries())[soc];
  const { data, error } = await owner.from("series_checks")
    .select("failure_reason, last_error, consecutive_failed_nights").eq("series_id", id).single();
  if (error) throw error;
  return { ...data, values: (await values(soc)).length };
}

Deno.test("BLS refusing the request is a missed check that says why, and the values stay", async () => {
  await resetCollectedData();
  await runNightAt(parisNight("2026-12-09"), { fred: {} });

  // BLS's own answer once its daily limit is reached.
  await runNightAt(parisNight("2026-12-10"), { fred: {}, bls: { [OFFICE]: BLS_REFUSED } });

  const office = await check("43-0000");
  assertEquals(office.failure_reason, "BLS's answer had an unexpected shape");
  assertEquals(office.consecutive_failed_nights, 1);
  assert(office.last_error.includes("daily threshold"), office.last_error);
  assertEquals(office.values, 27);
  // The other occupations are checked as usual.
  assertEquals((await check("43-4051")).consecutive_failed_nights, 0);
});

Deno.test("BLS answering with an error status is a missed check", async () => {
  await resetCollectedData();

  await runNightAt(parisNight("2026-12-09"), { fred: {}, bls: { [SOFTWARE]: { status: 503 } } });

  const software = await check("15-1252");
  assertEquals(software.failure_reason, "BLS answered 503");
  // The past years are never shown without BLS's latest year.
  assertEquals(software.values, 0);
  assertEquals((await check("43-0000")).values, 27);
});

Deno.test("without the BLS key in Supabase, BLS is not asked and the check says the setting is missing", async () => {
  await resetCollectedData();

  const { requests } = await runNightAt(parisNight("2026-12-09"), { fred: {} }, {
    withoutBlsKey: true,
  });

  assertEquals(requests.filter((r) => r.url.hostname === "api.bls.gov").length, 0);
  const office = await check("43-0000");
  assertEquals(office.last_error, "The BLS_API_KEY setting is missing in Supabase.");
  assertEquals(office.failure_reason, "unexpected error");
});
