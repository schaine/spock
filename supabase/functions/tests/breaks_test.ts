// Breaks (tickets #24, #65, #67 and #69): dates at which a Series changes method, so values
// before and after are not strictly comparable. Tested as a whole: nightly
// runs fed with saved Publisher answers, and what a Visitor reads.
import { assert, assertEquals } from "jsr:@std/assert@1.0.19";
import {
  BLS_LATEST_YEAR,
  ECB_FULL_HISTORIES,
  EUROSTAT_FULL_HISTORIES,
  FRED_FULL_HISTORIES,
  night,
  resetCollectedData,
  runNightAt,
  unrateSeriesId,
  visitor,
} from "./harness.ts";

/** The id of the Eurostat Series with exactly these options, as a Visitor reads it. */
async function eurostatSeriesId(code: string, options: Record<string, string>): Promise<number> {
  const { data, error } = await visitor.from("series").select("id").eq("publisher_series_code", code)
    .eq("publisher_options", JSON.stringify(options)).single();
  if (error) throw error;
  return data.id as number;
}

const franceUnemploymentRate = () =>
  eurostatSeriesId("une_rt_m", { age: "TOTAL", geo: "FR", sex: "T", unit: "PC_ACT", s_adj: "SA" });

Deno.test("a Visitor reads each Break with its date, major or minor label and explanation, but cannot add one", async () => {
  const seriesId = await franceUnemploymentRate();

  const { data, error } = await visitor.from("breaks").select("period, importance, explanation")
    .eq("series_id", seriesId);
  if (error) throw error;
  assertEquals(data, [{
    period: "2003-01-01",
    importance: "major",
    explanation:
      "From this month, Eurostat's figures cover France with its overseas departments (Mayotte included since a change in October 2026); before, mainland France only",
  }]);

  const { error: writeError } = await visitor.from("breaks").insert({
    series_id: seriesId,
    period: "2020-01-01",
    importance: "minor",
    explanation: "Written by a Visitor",
  });
  assert(writeError, "a Visitor must not be able to add a Break");
});

/** The Update log's change-to-a-Series lines, as a Visitor reads them, oldest first. */
async function seriesChangeLines() {
  const { data, error } = await visitor.from("update_log").select("logged_at, series_id, sentence, details")
    .eq("kind", "series_change").order("id");
  if (error) throw error;
  return data;
}

Deno.test("the first night writes one change-to-a-Series line per Break, and later nights do not write it again", async () => {
  await resetCollectedData();
  const { count, error } = await visitor.from("breaks").select("*", { count: "exact", head: true });
  if (error) throw error;
  const seriesId = await franceUnemploymentRate();

  await runNightAt(night("11-29"), { fred: {} });
  await runNightAt(night("11-30"), { fred: {} });

  const lines = await seriesChangeLines();
  assertEquals(lines.length, count);
  const france = lines.filter((l) => l.series_id === seriesId);
  assertEquals(france.length, 1);
  assertEquals(new Date(france[0].logged_at).toISOString(), new Date(night("11-29")).toISOString());
  assertEquals(
    france[0].sentence,
    "Break in Unemployment rate, France, from January 2003: From this month, Eurostat's figures cover France with its overseas departments (Mayotte included since a change in October 2026); before, mainland France only",
  );
  const { data: franceBreak } = await visitor.from("breaks").select("id").eq("series_id", seriesId).single();
  assertEquals(france[0].details, { break_id: franceBreak!.id, period: "2003-01-01", importance: "major" });
});

Deno.test("every Break falls inside its Series' history, with values before and from it", async () => {
  await resetCollectedData();
  await runNightAt(night("11-29"), {
    fred: FRED_FULL_HISTORIES,
    eurostat: EUROSTAT_FULL_HISTORIES,
    ecb: ECB_FULL_HISTORIES,
    census: {
      "AI Core Questions.xlsx": "ai_core_questions_2026-12-06.xlsx",
      "National.xlsx": "National_2026-12-06.xlsx",
    },
    bls: BLS_LATEST_YEAR,
  });

  const { data: breaks, error } = await visitor.from("breaks").select("series_id, period");
  if (error) throw error;
  // The known Breaks of the collected Series: 29 of Eurostat's (ticket #24), 28 of FRED's from the Census
  // Bureau (ticket #65), 32 of FRED's from BEA and the Federal Reserve (ticket #67), and 26 of FRED's
  // from BLS (ticket #69), the Census Bureau's AI question reworded (ticket #29), and the 2005 US
  // bankruptcy law in US Courts' business filings (ticket #30), and 16 in BLS's employment in AI-exposed
  // occupations (ticket #32), and 5 in France's job openings (ticket #214).
  assertEquals(breaks.length, 138);
  for (const { series_id, period } of breaks) {
    const before = await visitor.from("series_values").select("period", { count: "exact", head: true })
      .eq("series_id", series_id).lt("period", period);
    const atOrAfter = await visitor.from("series_values").select("period", { count: "exact", head: true })
      .eq("series_id", series_id).gte("period", period);
    assert(before.count! > 0 && atOrAfter.count! > 0, `Series ${series_id}: no values on both sides of ${period}`);
  }
});

Deno.test("a Break whose reason Eurostat does not give is minor, so no chart shows a tick it cannot explain", async () => {
  const { data, error } = await visitor.from("breaks").select("importance")
    .eq("explanation", "Eurostat marks a break in the series here; its notes do not say why");
  if (error) throw error;
  assertEquals(data.length, 12);
  assertEquals(data.filter((b) => b.importance === "major").length, 0);
});

/** The id of a FRED Series, found by its Publisher's code, as a Visitor reads it. */
async function fredSeriesId(code: string): Promise<number> {
  const { data, error } = await visitor.from("series").select("id").eq("publisher_code", "FRED")
    .eq("publisher_series_code", code).single();
  if (error) throw error;
  return data.id as number;
}

/** A FRED Series' Breaks as a Visitor reads them, oldest first: "period importance". */
async function fredBreaks(code: string): Promise<string[]> {
  const { data, error: breaksError } = await visitor.from("breaks").select("period, importance")
    .eq("series_id", await fredSeriesId(code)).order("period");
  if (breaksError) throw breaksError;
  return data.map((b) => `${b.period} ${b.importance}`);
}

Deno.test("the US Series carry the changes of method the Census Bureau documents, labelled by the size of their step", async () => {
  // The 1994 redesign of the Current Population Survey, and the population
  // revisions the survey's technical paper 77 dates (ticket #65).
  assertEquals(await fredBreaks("UNRATE"), ["1994-01-01 minor"]);
  assertEquals(await fredBreaks("LNS14024887"), ["1994-01-01 major"]);
  // UNEMPLOY's Breaks, with BLS's yearly ones (ticket #69), are checked in the BLS test below.
  // A new industry classification, earlier figures not revised.
  assertEquals(await fredBreaks("LNU04032237"), ["2009-01-01 minor"]);
  // The footnotes of the Census Bureau's table H-4 that change how income is collected or weighted.
  assertEquals(await fredBreaks("GINIALLRH"), [
    "1971-01-01 minor",
    "1972-01-01 minor",
    "1974-01-01 minor",
    "1979-01-01 minor",
    "1984-01-01 minor",
    "1985-01-01 minor",
    "1987-01-01 minor",
    "1992-01-01 minor",
    "1993-01-01 major",
    "1994-01-01 minor",
    "1995-01-01 major",
    "1999-01-01 minor",
    "2000-01-01 minor",
    "2009-01-01 minor",
    "2010-01-01 minor",
    "2013-01-01 minor",
    "2017-01-01 major",
    "2020-01-01 minor",
    "2024-01-01 minor",
  ]);
});

Deno.test("the BEA Series carry the changes of definition and of key prices that BEA did not carry back", async () => {
  // Ticket #67: changes of definition from BEA's comprehensive rewrites of its history (1991 to 2023)
  // that start after a Series' first value, and new price measures for a
  // Series' own product. BEA's other method changes are left out (the Owner,
  // 2026-11-30).
  assertEquals(await fredBreaks("DSPIC96"), [
    "1971-01-01 major", // disasters (2009 revision)
    "1973-01-01 minor", // state and local taxes and benefit programs (1999)
    "1976-01-01 minor", // insurance by government enterprises (2009)
    "1979-01-01 minor", // mutual funds (2023)
    "1987-01-01 minor", // software originals become research and development (2018)
    "1991-01-01 minor", // farm inventories (2003)
    "1998-01-01 major", // federal mass transit benefits (2003)
    "2002-01-01 major", // dividends of real estate investment trusts (2023)
    "2007-01-01 minor", // return on capital in own-account software and research (2018)
  ]);
  assertEquals(await fredBreaks("PSAVERT"), [
    "1971-01-01 minor",
    "1973-01-01 major",
    "1976-01-01 minor",
    "1979-01-01 major",
    "1987-01-01 major",
    "1990-01-01 minor", // Indian tribal governments (2003)
    "1991-01-01 major",
    "1998-01-01 major",
    "2002-01-01 major",
    "2007-01-01 minor",
  ]);
  assertEquals(await fredBreaks("PCECC96"), [
    "1959-01-01 minor", // services of mutual funds and securities dealers (1991 and 1999)
    "1973-01-01 minor",
    "1990-01-01 minor",
  ]);
  assertEquals(await fredBreaks("PCEC96"), []);
  // Information processing equipment: medical scanners and mobile phones.
  assertEquals(await fredBreaks("Y034RA3Q086SBEA"), ["2002-01-01 major", "2014-01-01 major", "2018-01-01 major"]);
  // Software.
  assertEquals(await fredBreaks("B985RA3Q086SBEA"), [
    "1987-01-01 minor",
    "1997-01-01 major",
    "2007-01-01 major",
    "2013-01-01 major",
  ]);
  // Information industry: cloud computing prices.
  assertEquals(await fredBreaks("RVAI"), ["2016-01-01 minor"]);
});

Deno.test("the first night writes the software investment Break of 2013 in the Update log, in plain words", async () => {
  await resetCollectedData();
  const seriesId = await fredSeriesId("B985RA3Q086SBEA");

  await runNightAt(night("11-29"), { fred: {} });

  const lines = (await seriesChangeLines()).filter((l) => l.series_id === seriesId);
  assertEquals(
    lines.map((l) => l.sentence).find((s) => s.includes("2013")),
    "Break in Business investment in IT equipment and software (software), United States, from 2013 Q1: From this year, BEA counts more kinds of computer workers, such as web developers and database administrators, when it measures the software that businesses write for themselves (introduced by BEA in 2023)",
  );
});

Deno.test("the Federal Reserve's Series carry its changes of reporting forms and of survey panel", async () => {
  // Ticket #67. All banks moved to new Call Report forms in March 2001.
  assertEquals(await fredBreaks("DRCCLACBS"), ["2001-01-01 major"]);
  // The lending survey's panel grew by 20 smaller banks; the July 2012 survey was the first after it.
  assertEquals(await fredBreaks("DRTSCILM"), ["2012-07-01 minor"]);
});

Deno.test("the BLS Series carry the yearly population updates and the changes of method BLS did not carry back", async () => {
  // Ticket #65's Breaks of the number of unemployed people, then BLS's January population updates from 2005
  // on (ticket #69). From 2005, and for 2012, they are labelled by BLS's measured effect on the number of
  // unemployed people, never more than 105,000 against a usual move of 119,500 (ADR 0006).
  assertEquals(await fredBreaks("UNEMPLOY"), [
    "1994-01-01 minor",
    "1997-01-01 minor",
    "1999-01-01 minor",
    "2003-01-01 minor",
    "2004-01-01 minor",
    "2005-01-01 minor",
    "2006-01-01 minor",
    "2007-01-01 minor",
    "2008-01-01 minor",
    "2009-01-01 minor",
    "2010-01-01 minor",
    "2011-01-01 minor",
    "2012-01-01 minor",
    "2013-01-01 minor",
    "2014-01-01 minor",
    "2015-01-01 minor",
    "2016-01-01 minor",
    "2017-01-01 minor",
    "2018-01-01 minor",
    "2019-01-01 minor",
    "2020-01-01 minor",
    "2021-01-01 minor",
    "2022-01-01 minor",
    "2023-01-01 minor",
    "2024-01-01 minor",
    "2025-01-01 minor",
    "2026-01-01 minor",
  ]);
  // Productivity and costs: hours worked converted from hours paid with new ratios (1989), then measured from
  // all employees' hours (2006); real pay deflated with the research consumer price index from 1978.
  assertEquals(await fredBreaks("OPHNFB"), ["1989-01-01 minor", "2006-04-01 minor"]);
  assertEquals(await fredBreaks("COMPRNFB"), ["1978-01-01 major", "1989-01-01 minor", "2006-04-01 major"]);
  // BLS carried every other change back over these Series' whole history.
  for (
    const code of [
      "PAYEMS",
      "USINFO",
      "CES6054000001",
      "CES6054150001",
      "JTSJOL",
      "JTSJOR",
      "JTU5100JOR",
      "PRS85006173",
    ]
  ) {
    assertEquals(await fredBreaks(code), [], code);
  }
});

Deno.test("France's job openings carry the survey's change of method of 2015: major only where the step is large", async () => {
  const importance = async (indicator: string, industry: string, adjustment: string) => {
    const id = await eurostatSeriesId("jvs_q_r21", {
      nace_r2_1: industry,
      sizeclas: "TOTAL",
      s_adj: adjustment,
      indic_em: indicator,
      geo: "FR",
    });
    const { data, error } = await visitor.from("breaks").select("period, importance").eq("series_id", id);
    if (error) throw error;
    return data.map((b) => `${b.period} ${b.importance}`);
  };
  // The rate of all industries went from 1.1% to 1.2%, its usual move, and the count W5 uses rose by 1.9 times its own.
  assertEquals(await importance("JVR", "B-T", "SA"), ["2015-10-01 minor"]);
  assertEquals(await importance("JOBVAC", "B-T", "NSA"), ["2015-10-01 minor"]);
  // 1.1% to 2.0%, 1.8% to 3.2% and 1.1% to 1.4%: three to five times their usual moves.
  for (const industry of ["J", "K", "N_O"]) {
    assertEquals(await importance("JVR", industry, "NSA"), ["2015-10-01 major"], industry);
  }
});

Deno.test("the first night writes the US unemployment rate's Break in the Update log, in plain words", async () => {
  await resetCollectedData();
  const seriesId = await unrateSeriesId();

  await runNightAt(night("11-29"), { fred: {} });

  const lines = (await seriesChangeLines()).filter((l) => l.series_id === seriesId);
  assertEquals(lines.map((l) => l.sentence), [
    "Break in Unemployment rate, United States, from January 1994: From this month, the survey asks its questions with a new computer-based questionnaire and tighter definitions (the 1994 redesign of the Current Population Survey)",
  ]);
});
