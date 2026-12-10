// The ECB Series (ticket #22): bank lending standards for France and the
// member states using the euro, and the ECB's financial stress index for the
// three Regions. Tested as a whole: what a Visitor reads, and nightly runs
// fed with saved ECB answers.
import { assert, assertEquals } from "jsr:@std/assert@1.0.19";
import {
  ECB_FULL_HISTORIES,
  night,
  owner,
  resetCollectedData,
  runNightAt,
  type SavedAnswer,
  visitor,
} from "./harness.ts";

/** Every ECB Series, with the name of its saved answer (dataset, then key). */
async function ecbSeries() {
  const { data, error } = await visitor
    .from("series")
    .select("id, indicator_number, region_code, publisher_series_code, publisher_options, label, status, coverage")
    .eq("publisher_code", "ECB")
    .order("id");
  if (error) throw error;
  return data.map((s) => ({ ...s, answer: `${s.publisher_series_code}.${s.publisher_options.key}` }));
}

/** Each ECB Series' Update log sentences, by the name of its saved answer. */
async function sentencesByAnswer() {
  const answers = new Map((await ecbSeries()).map((s) => [s.id, s.answer]));
  // Break lines have their own tests (breaks_test.ts).
  const { data, error } = await visitor.from("update_log").select("sentence, series_id").is("details->break_id", null)
    .order("id");
  if (error) throw error;
  const lines: Record<string, string[]> = {};
  for (const line of data) {
    const answer = answers.get(line.series_id);
    if (answer) (lines[answer] ??= []).push(line.sentence);
  }
  return lines;
}

Deno.test("the first run loads every ECB Series' full history and writes one History loaded line for each", async () => {
  await resetCollectedData();

  await runNightAt(night("11-30"), { fred: {}, ecb: ECB_FULL_HISTORIES });

  // First and last periods in the ECB's own answers of 2026-11-30.
  assertEquals(await sentencesByAnswer(), {
    "BLS.Q.FR.ALL.O.E.Z.B3.ST.S.FNET": ["History loaded: 2003 Q1 to 2026 Q4"],
    "BLS.Q.U2.ALL.O.E.Z.B3.ST.S.WFNET": ["History loaded: 2003 Q1 to 2026 Q4"],
    "CISS.D.US.Z0Z.4F.EC.SS_CIN.IDX": ["History loaded: 2 January 1980 to 25 November 2026"],
    // The ECB lists France's days before February 1985 with no value.
    "CISS.D.FR.Z0Z.4F.EC.SS_CIN.IDX": ["History loaded: 4 February 1985 to 25 November 2026"],
    "CISS.D.U2.Z0Z.4F.EC.SS_CIN.IDX": ["History loaded: 3 January 1980 to 25 November 2026"],
  });
  // 12,244 days with a value for the US, as in the ECB's answer.
  const us = (await ecbSeries()).find((s) => s.answer === "CISS.D.US.Z0Z.4F.EC.SS_CIN.IDX")!;
  const { count } = await visitor.from("series_values").select("*", { count: "exact", head: true })
    .eq("series_id", us.id);
  assertEquals(count, 12244);
});

/** Every ECB answer as the ECB gave it before its latest release: without its last period. */
const BEFORE_LATEST_RELEASE: Record<string, SavedAnswer> = Object.fromEntries(
  Object.entries(ECB_FULL_HISTORIES).map(([name, file]) => [name, { withoutLatest: file }]),
);

/** Tonight's Update log lines, as a Visitor reads them, except Break lines (tested in breaks_test.ts). */
async function linesAfter(id: number) {
  const { data, error } = await visitor.from("update_log").select("id, kind, sentence, series_id, series_ids, details")
    .gt("id", id).is("details->break_id", null).order("id");
  if (error) throw error;
  return data;
}

async function lastLineId(): Promise<number> {
  const { data } = await visitor.from("update_log").select("id").order("id", { ascending: false }).limit(1);
  return data?.[0]?.id ?? 0;
}

Deno.test("the next night, the three financial stress values share one Update log line for the ECB", async () => {
  await resetCollectedData();
  await runNightAt(night("11-29"), { fred: {}, ecb: BEFORE_LATEST_RELEASE });
  const before = await lastLineId();

  await runNightAt(night("11-30"), { fred: {}, ecb: ECB_FULL_HISTORIES });

  const series = await ecbSeries();
  const idOf = (answer: string) => series.find((s) => s.answer === answer)!.id;
  const lines = await linesAfter(before);
  // Latest values of the ECB's own answers, with the ECB's 4 decimals for the index.
  assertEquals(lines.map((l) => [l.kind, l.sentence]), [
    ["new_value", "New value from ECB: Bank lending standards, France, 2026 Q4: 27.3%"],
    [
      "new_value",
      "New value from ECB: Bank lending standards, European Union (member states using the euro), 2026 Q4: 8.6%",
    ],
    [
      "new_value",
      "New values from ECB for 25 November 2026: Financial stress index, United States: 0.0100 index (0 to 1); " +
      "Financial stress index, France: 0.1443 index (0 to 1); " +
      "Financial stress index, European Union (member states using the euro): 0.0381 index (0 to 1)",
    ],
  ]);
  // The grouped line belongs to no single Series, but names the three, so a
  // Visitor filtering by Region or Indicator finds it, with every value.
  const grouped = lines[2];
  const ciss = ["CISS.D.US.Z0Z.4F.EC.SS_CIN.IDX", "CISS.D.FR.Z0Z.4F.EC.SS_CIN.IDX", "CISS.D.U2.Z0Z.4F.EC.SS_CIN.IDX"]
    .map(idOf);
  assertEquals(grouped.series_id, null);
  assertEquals(grouped.series_ids, ciss);
  assertEquals(grouped.details.values, [
    { series_id: ciss[0], period: "2026-11-25", value: 0.010021279089799977 },
    { series_id: ciss[1], period: "2026-11-25", value: 0.14433147642125194 },
    { series_id: ciss[2], period: "2026-11-25", value: 0.03806786870828527 },
  ]);
  const { data: inFrance } = await visitor.from("update_log").select("id").gt("id", before)
    .overlaps("series_ids", [ciss[1]]);
  assertEquals(inFrance!.map((l) => l.id), [grouped.id]);
  // Lines of a single Series name it in both places.
  assertEquals(lines[0].series_ids, [lines[0].series_id]);
});

/** The ECB's saved answer without its last `days` periods, as the ECB gave it that many releases earlier. */
async function withoutLast(name: string, days: number): Promise<SavedAnswer> {
  const text = await Deno.readTextFile(new URL(`./saved_answers/ecb/${ECB_FULL_HISTORIES[name]}`, import.meta.url));
  return { body: text.trimEnd().split("\n").slice(0, -days).join("\n") + "\n" };
}

Deno.test("a night that brings two days of financial stress still writes one line for the ECB, with the latest of each", async () => {
  await resetCollectedData();
  const twoDaysEarlier: Record<string, SavedAnswer> = {};
  for (const region of ["US", "FR", "U2"]) {
    const name = `CISS.D.${region}.Z0Z.4F.EC.SS_CIN.IDX`;
    twoDaysEarlier[name] = await withoutLast(name, 2);
  }
  await runNightAt(night("11-25"), { fred: {}, ecb: twoDaysEarlier });
  const before = await lastLineId();

  await runNightAt(night("11-26"), { fred: {}, ecb: ECB_FULL_HISTORIES });

  const ciss = (await linesAfter(before)).filter((l) => l.series_id === null);
  assertEquals(ciss.map((l) => l.sentence), [
    "6 new values from ECB, 24 November 2026 to 25 November 2026; latest: " +
    "Financial stress index, United States, 25 November 2026: 0.0100 index (0 to 1); " +
    "Financial stress index, France, 25 November 2026: 0.1443 index (0 to 1); " +
    "Financial stress index, European Union (member states using the euro), 25 November 2026: 0.0381 index (0 to 1)",
  ]);
  assertEquals(ciss[0].details.count, 6);
});

Deno.test("every ECB Series is collected, and the European Union ones say they cover only the member states using the euro", async () => {
  const series = await ecbSeries();

  assertEquals(series.map((s) => [s.indicator_number, s.region_code, s.status, s.coverage, s.label]), [
    [17, "FR", "active", null, "Bank lending standards, France"],
    [
      17,
      "EU",
      "active",
      "member states using the euro",
      "Bank lending standards, European Union (member states using the euro)",
    ],
    [18, "US", "active", null, "Financial stress index, United States"],
    [18, "FR", "active", null, "Financial stress index, France"],
    [
      18,
      "EU",
      "active",
      "member states using the euro",
      "Financial stress index, European Union (member states using the euro)",
    ],
  ]);
  // Every other Series covers its whole Region.
  const { count } = await visitor.from("series").select("*", { count: "exact", head: true })
    .not("coverage", "is", null);
  assertEquals(count, 2);
});

const US_STRESS = "CISS.D.US.Z0Z.4F.EC.SS_CIN.IDX";

async function checkOf(answer: string) {
  const series = (await ecbSeries()).find((s) => s.answer === answer)!;
  const { data, error } = await owner.from("series_checks")
    .select("failure_reason, last_error, consecutive_failed_nights, problem").eq("series_id", series.id).single();
  if (error) throw error;
  const { count } = await visitor.from("series_values").select("*", { count: "exact", head: true })
    .eq("series_id", series.id);
  return { ...data, values: count };
}

Deno.test("a key the ECB no longer knows is a failed check, with the ECB's own explanation kept for the Owner", async () => {
  await resetCollectedData();

  // The ECB's real answer for a key it does not know (asked with the region code XX).
  const notFound = '{"detail":"No Series was returned for the query: <DataQuery dataflowId=\\"CISS\\">",' +
    '"status":404,"title":"Not Found"}';
  await runNightAt(night("11-30"), { fred: {}, ecb: { [US_STRESS]: { status: 404, body: notFound } } });

  const check = await checkOf(US_STRESS);
  assertEquals([check.failure_reason, check.consecutive_failed_nights, check.values], ["ECB answered 404", 1, 0]);
  assert(check.last_error?.includes("No Series was returned"), `Not kept for the Owner: ${check.last_error}`);
});

Deno.test("the ECB out of reach is a failed check that says so", async () => {
  await resetCollectedData();

  await runNightAt(night("11-30"), { fred: {}, ecb: { [US_STRESS]: "unreachable" } });

  const check = await checkOf(US_STRESS);
  assertEquals([check.failure_reason, check.consecutive_failed_nights], ["ECB could not be reached", 1]);
});

Deno.test("an answer holding another Series than the one asked for is refused", async () => {
  await resetCollectedData();
  const france = await Deno.readTextFile(
    new URL(`./saved_answers/ecb/${ECB_FULL_HISTORIES["CISS.D.FR.Z0Z.4F.EC.SS_CIN.IDX"]}`, import.meta.url),
  );

  await runNightAt(night("11-30"), { fred: {}, ecb: { [US_STRESS]: { body: france } } });

  const check = await checkOf(US_STRESS);
  assertEquals([check.failure_reason, check.values], ["ECB's answer had an unexpected shape", 0]);
});

// Financial stress comes out with gaps of up to a week; its usual gap is 5
// days, so it is late 5 + 7.5 = 12.5 days after its last new value.
Deno.test("financial stress quiet for a week is not late; quiet for 13 days, it is", async () => {
  await resetCollectedData();
  const before = { fred: {}, ecb: { [US_STRESS]: await withoutLast(US_STRESS, 1) } };
  await runNightAt("2027-03-25T22:30:00Z", before);

  // A week with no release, Easter included.
  await runNightAt("2027-04-01T21:30:00Z", before);
  assertEquals((await checkOf(US_STRESS)).problem, null);

  await runNightAt("2027-04-07T21:30:00Z", before);
  assertEquals((await checkOf(US_STRESS)).problem, "late");
});

const STRESS_ANSWERS = ["US", "FR", "U2"].map((region) => `CISS.D.${region}.Z0Z.4F.EC.SS_CIN.IDX`);

/**
 * The ECB's answer of 10 December 2026 for a financial stress Series: its
 * saved answer of 30 November up to 1 November, then the days the ECB gave
 * again, revised, and the new ones, as saved in `2026-12-10/`. With `only`,
 * just those days are taken from the later answer.
 */
async function tenDecember(name: string, only?: string[]): Promise<SavedAnswer> {
  const read = (file: string) =>
    Deno.readTextFile(new URL(`./saved_answers/ecb/${file}`, import.meta.url)).then((t) => t.trimEnd().split("\n"));
  const earlier = await read(ECB_FULL_HISTORIES[name]);
  const later = (await read(`2026-12-10/${name}.csv`)).slice(1);
  const periodOf = (line: string) => line.split(",")[8];
  const given = new Map(later.map((line) => [periodOf(line), line]));
  const lines = only
    ? earlier.map((line) => (only.includes(periodOf(line)) ? given.get(periodOf(line))! : line))
    : [earlier[0], ...earlier.slice(1).filter((line) => periodOf(line) < "2026-11-02"), ...later];
  return { body: lines.join("\n") + "\n" };
}

Deno.test("the ECB revising days of financial stress it gives again writes one Revision line for the ECB, with the count, the largest change and every change", async () => {
  await resetCollectedData();
  await runNightAt(night("11-30"), { fred: {}, ecb: ECB_FULL_HISTORIES });
  const before = await lastLineId();
  const answers: Record<string, SavedAnswer> = { ...ECB_FULL_HISTORIES };
  for (const name of STRESS_ANSWERS) answers[name] = await tenDecember(name);

  await runNightAt(night("12-10"), { fred: {}, ecb: answers });

  const series = await ecbSeries();
  const ciss = STRESS_ANSWERS.map((answer) => series.find((s) => s.answer === answer)!.id);
  const revisions = (await linesAfter(before)).filter((l) => l.kind === "revision");
  // Counted from the two saved answers: 18 Revisions for the United
  // States, 3 for France and 5 for the member states using the euro that
  // show at the index's 4 decimals; 3 and 13 more change only further
  // decimals. The largest is the United States on 25 November.
  assertEquals(revisions.map((l) => l.sentence), [
    "26 Revisions from ECB, 2 November 2026 to 25 November 2026; largest change: " +
    "Financial stress index, United States, 25 November 2026: 0.0100 index (0 to 1) → 0.0216 index (0 to 1)",
  ]);
  const [line] = revisions;
  assertEquals(line.series_id, null);
  assertEquals(line.series_ids, ciss);
  assertEquals(line.details.count, 26);
  assertEquals(line.details.largest, {
    series_id: ciss[0],
    period: "2026-11-25",
    old_value: 0.010021279089799977,
    new_value: 0.021558754761737443,
  });
  const changes: { series_id: number; old_value: number; new_value: number }[] = line.details.changes;
  assertEquals(ciss.map((id) => changes.filter((c) => c.series_id === id).length), [18, 3, 5]);
  // Every change shows: no line reads the same value twice.
  assert(changes.every((c) => c.old_value.toFixed(4) !== c.new_value.toFixed(4)));
});

Deno.test("a change that shows only past the index's 4 decimals is not a Revision, but the new value is stored", async () => {
  await resetCollectedData();
  await runNightAt(night("11-30"), { fred: {}, ecb: ECB_FULL_HISTORIES });
  const before = await lastLineId();
  const france = STRESS_ANSWERS[1];

  // On 10 December the ECB gave 18 November as 0.09643138151305101, not
  // 0.09642489702486148: 0.0964 either way.
  await runNightAt(night("12-10"), {
    fred: {},
    ecb: { ...ECB_FULL_HISTORIES, [france]: await tenDecember(france, ["2026-11-18"]) },
  });

  assertEquals((await linesAfter(before)).filter((l) => l.kind === "revision"), []);
  const id = (await ecbSeries()).find((s) => s.answer === france)!.id;
  const { data } = await visitor.from("series_values").select("value").eq("series_id", id).eq("period", "2026-11-18")
    .single();
  assertEquals(data!.value, 0.09643138151305101);
});

Deno.test("a single Revision of financial stress is one line for the ECB, with its old and new value", async () => {
  await resetCollectedData();
  await runNightAt(night("11-30"), { fred: {}, ecb: ECB_FULL_HISTORIES });
  const before = await lastLineId();
  const france = STRESS_ANSWERS[1];

  await runNightAt(night("12-10"), {
    fred: {},
    ecb: { ...ECB_FULL_HISTORIES, [france]: await tenDecember(france, ["2026-11-25"]) },
  });

  const revisions = (await linesAfter(before)).filter((l) => l.kind === "revision");
  assertEquals(revisions.map((l) => [l.series_id, l.sentence]), [[
    null,
    // 0.14433147642125194 on 30 November, 0.1448028444506259 on 10 December.
    "Revision from ECB: Financial stress index, France, 25 November 2026: 0.1443 index (0 to 1) → 0.1448 index (0 to 1)",
  ]]);
  assertEquals(revisions[0].details.count, 1);
});

Deno.test("a second run the same day adds its Revisions to the ECB's Revision line of the day", async () => {
  await resetCollectedData();
  await runNightAt(night("11-30"), { fred: {}, ecb: ECB_FULL_HISTORIES });
  const before = await lastLineId();
  const [us, france] = [STRESS_ANSWERS[0], STRESS_ANSWERS[1]];
  await runNightAt(night("12-10"), {
    fred: {},
    ecb: { ...ECB_FULL_HISTORIES, [france]: await tenDecember(france, ["2026-11-25"]) },
  });

  // Twenty minutes later, the same evening in Paris.
  await runNightAt("2026-12-10T22:50:00Z", {
    fred: {},
    ecb: {
      ...ECB_FULL_HISTORIES,
      [france]: await tenDecember(france, ["2026-11-25"]),
      [us]: await tenDecember(us, ["2026-11-25"]),
    },
  });

  const revisions = (await linesAfter(before)).filter((l) => l.kind === "revision");
  assertEquals(revisions.map((l) => l.sentence), [
    "2 Revisions from ECB for 25 November 2026; largest change: " +
    "Financial stress index, United States: 0.0100 index (0 to 1) → 0.0216 index (0 to 1)",
  ]);
  const series = await ecbSeries();
  assertEquals(revisions[0].series_ids, [us, france].map((answer) => series.find((s) => s.answer === answer)!.id));
});
