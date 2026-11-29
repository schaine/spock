// The nightly collection, tested as a whole: a run fed with saved Publisher
// answers, checked on what a Visitor can see (spec #15, Testing Decisions).
import { assert, assertEquals } from "jsr:@std/assert@1.0.19";
import { owner, resetCollectedData, runNightAt, type SavedAnswer, TEST_FRED_KEY, visitor } from "./harness.ts";

// 23:30 in Paris on 23 November 2026 (winter time, UTC+1).
const WINTER_NIGHT = "2026-11-23T22:30:00Z";

async function unrateSeriesId() {
  const { data, error } = await visitor
    .from("series")
    .select("id")
    .eq("publisher_code", "FRED")
    .eq("publisher_series_code", "UNRATE")
    .single();
  if (error) throw error;
  return data.id as number;
}

async function storedValues(seriesId: number) {
  const { count } = await visitor
    .from("series_values")
    .select("*", { count: "exact", head: true })
    .eq("series_id", seriesId);
  const first = await visitor.from("series_values").select("period, value")
    .eq("series_id", seriesId).order("period").limit(1).single();
  const last = await visitor.from("series_values").select("period, value")
    .eq("series_id", seriesId).order("period", { ascending: false }).limit(1).single();
  return { count, first: first.data, last: last.data };
}

async function updateLog() {
  const { data, error } = await visitor
    .from("update_log")
    .select("kind, sentence, details, series_id")
    .order("id");
  if (error) throw error;
  return data;
}

Deno.test("the first run stores UNRATE's full history and writes one History loaded line", async () => {
  await resetCollectedData();

  await runNightAt(WINTER_NIGHT, { fred: { UNRATE: "UNRATE_through_2026-10.json" } });

  const id = await unrateSeriesId();
  // 946 months from January 1948 to October 2026, minus October 2025 (no value).
  assertEquals(await storedValues(id), {
    count: 945,
    first: { period: "1948-01-01", value: 3.4 },
    last: { period: "2026-10-01", value: 4.1 },
  });
  const log = await updateLog();
  assertEquals(log.map((e) => [e.kind, e.sentence, e.series_id]), [
    ["new_value", "History loaded: January 1948 to October 2026", id],
  ]);
});

Deno.test("a later run stores the new month, marks it as new and writes one new value line", async () => {
  await resetCollectedData();
  await runNightAt("2026-11-05T22:30:00Z", { fred: { UNRATE: "UNRATE_through_2026-09.json" } });

  await runNightAt(WINTER_NIGHT, { fred: { UNRATE: "UNRATE_through_2026-10.json" } });

  const id = await unrateSeriesId();
  const { data: newValues } = await visitor.from("series_values").select("period, value")
    .eq("series_id", id).eq("is_new", true);
  assertEquals(newValues, [{ period: "2026-10-01", value: 4.1 }]);
  assertEquals((await storedValues(id)).count, 945);
  const log = await updateLog();
  assertEquals(log.map((e) => [e.kind, e.sentence]), [
    ["new_value", "History loaded: January 1948 to September 2026"],
    ["new_value", "New value from FRED: Unemployment rate, United States, October 2026: 4.1%"],
  ]);
});

async function checkStatus(seriesId: number) {
  const { data, error } = await visitor.from("series_checks")
    .select("last_checked_at, last_success_at, consecutive_failed_nights")
    .eq("series_id", seriesId).single();
  if (error) throw error;
  return {
    lastChecked: new Date(data.last_checked_at).toISOString(),
    lastSuccess: new Date(data.last_success_at).toISOString(),
    failedNights: data.consecutive_failed_nights,
  };
}

Deno.test("each Series records when it was last checked and when it last succeeded", async () => {
  await resetCollectedData();
  await runNightAt(WINTER_NIGHT, { fred: { UNRATE: "UNRATE_through_2026-10.json" } });
  const id = await unrateSeriesId();
  assertEquals(await checkStatus(id), {
    lastChecked: "2026-11-23T22:30:00.000Z",
    lastSuccess: "2026-11-23T22:30:00.000Z",
    failedNights: 0,
  });

  // The next night, FRED is down.
  await runNightAt("2026-11-24T22:30:00Z", { fred: { UNRATE: { status: 503 } } });

  assertEquals(await checkStatus(id), {
    lastChecked: "2026-11-24T22:30:00.000Z",
    lastSuccess: "2026-11-23T22:30:00.000Z",
    failedNights: 1,
  });
  assertEquals((await storedValues(id)).count, 945);
});

Deno.test("a Visitor can read what the collection stored but can write nothing", async () => {
  await resetCollectedData();
  await runNightAt(WINTER_NIGHT, { fred: { UNRATE: "UNRATE_through_2026-10.json" } });
  const id = await unrateSeriesId();
  const before = await storedValues(id);

  const attempts = [
    await visitor.from("series_values").insert({ series_id: id, period: "2026-11-01", value: 9.9 }),
    await visitor.from("series_values").update({ value: 9.9 }).eq("series_id", id),
    await visitor.from("series_values").delete().eq("series_id", id),
    await visitor.from("update_log").insert({ kind: "new_value", series_id: id, sentence: "Fake" }),
    await visitor.from("series_checks").update({ consecutive_failed_nights: 0 }).eq("series_id", id),
    await visitor.from("series").update({ status: "coming_soon" }).eq("id", id),
    await visitor.from("indicators").insert({ number: 99, name: "Fake", core_family: "x", timing: "leading" }),
    await visitor.rpc("record_successful_check", {
      p_series_id: id,
      p_values: [{ period: "2026-11-01", value: 9.9 }],
      p_checked_at: "2026-11-24T22:30:00Z",
    }),
    await visitor.rpc("record_failed_check", {
      p_series_id: id,
      p_error: "Fake",
      p_checked_at: "2026-11-24T22:30:00Z",
    }),
    await visitor.rpc("update_series_problem", { p_series_id: id, p_checked_at: "2027-06-01T22:30:00Z" }),
  ];

  for (const attempt of attempts) assert(attempt.error, `A Visitor's write was accepted: ${JSON.stringify(attempt)}`);
  assertEquals(await storedValues(id), before);
  assertEquals((await updateLog()).length, 1);
  // The technical error text is for the Owner only.
  assert((await visitor.from("series_checks").select("last_error")).error);
});

// Supabase Cron runs on UTC, so the collection is called at both possible
// UTC times of 23:30 and 05:30 Paris time, and only the right one collects.
Deno.test("the collection runs at 23:30 Paris time in summer and winter, and at no other call", async () => {
  const saved = { fred: { UNRATE: "UNRATE_through_2026-10.json" } };
  const fredRequests = async (moment: string) => {
    await resetCollectedData();
    return (await runNightAt(moment, saved)).requests.length;
  };

  assertEquals(await fredRequests("2026-07-15T21:30:00Z"), 1, "23:30 in Paris, summer time");
  assertEquals(await fredRequests("2026-07-15T22:30:00Z"), 0, "00:30 in Paris, summer time");
  assertEquals(await fredRequests("2026-11-23T22:30:00Z"), 1, "23:30 in Paris, winter time");
  assertEquals(await fredRequests("2026-11-23T21:30:00Z"), 0, "22:30 in Paris, winter time");
  // The night clocks go forward (29 March 2026) and back (25 October 2026).
  assertEquals(await fredRequests("2026-03-28T22:30:00Z"), 1, "23:30 in Paris before clocks go forward");
  assertEquals(await fredRequests("2026-10-24T21:30:00Z"), 1, "23:30 in Paris before clocks go back");
});

Deno.test("the 05:30 retry does nothing after a successful night", async () => {
  await resetCollectedData();
  await runNightAt(WINTER_NIGHT, { fred: { UNRATE: "UNRATE_through_2026-10.json" } });

  // 05:30 in Paris the next morning.
  const retry = await runNightAt("2026-11-24T04:30:00Z", { fred: { UNRATE: "UNRATE_through_2026-10.json" } });

  assertEquals(retry.requests.length, 0);
});

Deno.test("the 05:30 retry collects a Series whose 23:30 check failed", async () => {
  await resetCollectedData();
  await runNightAt(WINTER_NIGHT, { fred: { UNRATE: { status: 503 } } });

  await runNightAt("2026-11-24T04:30:00Z", { fred: { UNRATE: "UNRATE_through_2026-10.json" } });

  const id = await unrateSeriesId();
  assertEquals((await storedValues(id)).count, 945);
  assertEquals(await checkStatus(id), {
    lastChecked: "2026-11-24T04:30:00.000Z",
    lastSuccess: "2026-11-24T04:30:00.000Z",
    failedNights: 0,
  });
});

Deno.test("the 05:30 retry also runs in summer time", async () => {
  await resetCollectedData();
  await runNightAt("2026-07-15T21:30:00Z", { fred: { UNRATE: { status: 503 } } });

  const retry = await runNightAt("2026-07-16T03:30:00Z", { fred: { UNRATE: "UNRATE_through_2026-10.json" } });
  const wrongHour = await runNightAt("2026-07-16T04:30:00Z", { fred: { UNRATE: "UNRATE_through_2026-10.json" } });

  assertEquals([retry.requests.length, wrongHour.requests.length], [1, 0]);
});

Deno.test("a night counts as one failed night even when the 05:30 retry fails too", async () => {
  await resetCollectedData();
  const down = { fred: { UNRATE: { status: 503 } } };
  await runNightAt(WINTER_NIGHT, down);
  await runNightAt("2026-11-24T04:30:00Z", down);
  const id = await unrateSeriesId();
  assertEquals((await checkStatus(id)).failedNights, 1);

  await runNightAt("2026-11-24T22:30:00Z", down);

  assertEquals((await checkStatus(id)).failedNights, 2);
});

Deno.test("when FRED cannot be reached, the error kept for the Owner never holds the FRED key", async () => {
  await resetCollectedData();

  await runNightAt(WINTER_NIGHT, { fred: { UNRATE: "unreachable" } });

  const { data, error } = await owner.from("series_checks").select("last_error").single();
  if (error) throw error;
  assert(data.last_error, "The failure was not recorded");
  assert(!data.last_error.includes(TEST_FRED_KEY), `The key was stored: ${data.last_error}`);
});

// Revisions (ADR 0005): the corrected value replaces the stored one, and the
// Update log keeps the old and the new value.
async function storedValueAt(seriesId: number, period: string) {
  const { data, error } = await visitor.from("series_values").select("value, is_new")
    .eq("series_id", seriesId).eq("period", period);
  if (error) throw error;
  return data;
}

Deno.test("a Publisher revises one past month: the latest value is stored and the Update log shows old and new", async () => {
  await resetCollectedData();
  // FRED's real answers of 9 and 10 January 2020, trimmed to start in May 2018.
  await runNightAt("2020-01-09T22:30:00Z", { fred: { UNRATE: "UNRATE_vintage_2020-01-09_from_2018-05.json" } });

  // FRED publishes December 2019 and revises July 2018 from 3.9% to 3.8%.
  await runNightAt("2020-01-10T22:30:00Z", { fred: { UNRATE: "UNRATE_vintage_2020-01-10_from_2018-05.json" } });

  const id = await unrateSeriesId();
  assertEquals(await storedValueAt(id, "2018-07-01"), [{ value: 3.8, is_new: false }]);
  assertEquals((await storedValues(id)).count, 20);
  const log = await updateLog();
  assertEquals(log.map((e) => [e.kind, e.sentence, e.details]), [
    ["new_value", "History loaded: May 2018 to November 2019", { first: "2018-05-01", last: "2019-11-01", count: 19 }],
    ["new_value", "New value from FRED: Unemployment rate, United States, December 2019: 3.5%", {
      period: "2019-12-01",
      value: 3.5,
    }],
    ["revision", "Revision from FRED: Unemployment rate, United States, July 2018: 3.9% → 3.8%", {
      period: "2018-07-01",
      old_value: 3.9,
      new_value: 3.8,
    }],
  ]);
});

Deno.test("a run that revises several months writes one grouped line with the count and largest change, listing every change", async () => {
  await resetCollectedData();
  // FRED's real answers of 8 and 9 January 2026: the December 2025 release
  // came with the yearly re-estimate of past months.
  await runNightAt("2026-01-08T22:30:00Z", { fred: { UNRATE: "UNRATE_vintage_2026-01-08.json" } });

  await runNightAt("2026-01-09T22:30:00Z", { fred: { UNRATE: "UNRATE_vintage_2026-01-09.json" } });

  const id = await unrateSeriesId();
  assertEquals(await storedValueAt(id, "2025-11-01"), [{ value: 4.5, is_new: false }]);
  assertEquals(await storedValueAt(id, "2025-12-01"), [{ value: 4.4, is_new: true }]);
  const log = await updateLog();
  assertEquals(log.slice(1).map((e) => [e.kind, e.sentence, e.details]), [
    ["new_value", "New value from FRED: Unemployment rate, United States, December 2025: 4.4%", {
      period: "2025-12-01",
      value: 4.4,
    }],
    [
      "revision",
      // Every change is 0.1 point, so the earliest month is named.
      "8 Revisions from FRED: Unemployment rate, United States, November 2021 to November 2025; " +
      "largest change: November 2021, 4.2% → 4.1%",
      {
        count: 8,
        largest: { period: "2021-11-01", old_value: 4.2, new_value: 4.1 },
        changes: [
          { period: "2021-11-01", old_value: 4.2, new_value: 4.1 },
          { period: "2022-02-01", old_value: 3.8, new_value: 3.9 },
          { period: "2023-09-01", old_value: 3.8, new_value: 3.7 },
          { period: "2024-05-01", old_value: 4.0, new_value: 3.9 },
          { period: "2025-02-01", old_value: 4.1, new_value: 4.2 },
          { period: "2025-05-01", old_value: 4.2, new_value: 4.3 },
          { period: "2025-07-01", old_value: 4.2, new_value: 4.3 },
          { period: "2025-11-01", old_value: 4.6, new_value: 4.5 },
        ],
      },
    ],
  ]);
});

Deno.test("a grouped line names the month that changed most, not the earliest one", async () => {
  await resetCollectedData();
  // FRED's real answers of 4 and 5 January 2024, from January 2020: the
  // yearly re-estimate moved April 2020 by 0.2 point and every other month by 0.1.
  await runNightAt("2024-01-04T22:30:00Z", { fred: { UNRATE: "UNRATE_vintage_2024-01-04_from_2020-01.json" } });

  await runNightAt("2024-01-05T22:30:00Z", { fred: { UNRATE: "UNRATE_vintage_2024-01-05_from_2020-01.json" } });

  const revision = (await updateLog()).find((e) => e.kind === "revision");
  assertEquals(
    revision?.sentence,
    "13 Revisions from FRED: Unemployment rate, United States, January 2020 to October 2023; " +
      "largest change: April 2020, 14.7% → 14.9%",
  );
  assertEquals(revision?.details.largest, { period: "2020-04-01", old_value: 14.7, new_value: 14.9 });
});

Deno.test("a run where the Publisher changed nothing writes nothing to the Update log", async () => {
  await resetCollectedData();
  await runNightAt("2026-11-23T22:30:00Z", { fred: { UNRATE: "UNRATE_through_2026-10.json" } });

  await runNightAt("2026-11-24T22:30:00Z", { fred: { UNRATE: "UNRATE_through_2026-10.json" } });

  assertEquals((await updateLog()).map((e) => e.sentence), ["History loaded: January 1948 to October 2026"]);
});

// A value the Publisher stops giving is kept, and the Update log says so once
// (decided by the Owner on 2026-11-28).
Deno.test("a Publisher stops giving August: the last value stays and the Update log says so once", async () => {
  await resetCollectedData();
  await runNightAt("2026-11-23T22:30:00Z", { fred: { UNRATE: "UNRATE_through_2026-10.json" } });

  await runNightAt("2026-11-24T22:30:00Z", { fred: { UNRATE: "UNRATE_through_2026-10_august_withdrawn.json" } });
  await runNightAt("2026-11-25T22:30:00Z", { fred: { UNRATE: "UNRATE_through_2026-10_august_withdrawn.json" } });

  const id = await unrateSeriesId();
  assertEquals(await storedValueAt(id, "2026-08-01"), [{ value: 4.1, is_new: false }]);
  const log = await updateLog();
  assertEquals(log.slice(1).map((e) => [e.kind, e.sentence, e.details]), [
    [
      "revision",
      "FRED no longer gives a value for Unemployment rate, United States, August 2026; " +
      "Spock keeps the last one it gave: 4.1%",
      { period: "2026-08-01", old_value: 4.1, new_value: null },
    ],
  ]);
});

Deno.test("a Publisher stops giving several months: one grouped line lists them all", async () => {
  await resetCollectedData();
  await runNightAt("2026-11-23T22:30:00Z", { fred: { UNRATE: "UNRATE_through_2026-10.json" } });

  await runNightAt("2026-11-24T22:30:00Z", { fred: { UNRATE: "UNRATE_through_2026-10_july_august_withdrawn.json" } });

  const log = await updateLog();
  assertEquals(log.slice(1).map((e) => [e.kind, e.sentence, e.details]), [
    [
      "revision",
      "FRED no longer gives 2 values of Unemployment rate, United States, July 2026 to August 2026; " +
      "Spock keeps the last ones it gave",
      {
        count: 2,
        changes: [
          { period: "2026-07-01", old_value: 4.1, new_value: null },
          { period: "2026-08-01", old_value: 4.1, new_value: null },
        ],
      },
    ],
  ]);
});

Deno.test("a value given again unchanged writes nothing, and stopping again is logged again", async () => {
  await resetCollectedData();
  await runNightAt("2026-11-23T22:30:00Z", { fred: { UNRATE: "UNRATE_through_2026-10.json" } });
  await runNightAt("2026-11-24T22:30:00Z", { fred: { UNRATE: "UNRATE_through_2026-10_august_withdrawn.json" } });

  // August comes back unchanged, then goes away again.
  await runNightAt("2026-11-25T22:30:00Z", { fred: { UNRATE: "UNRATE_through_2026-10.json" } });
  await runNightAt("2026-11-26T22:30:00Z", { fred: { UNRATE: "UNRATE_through_2026-10_august_withdrawn.json" } });

  const log = await updateLog();
  assertEquals(log.slice(1).map((e) => e.details), [
    { period: "2026-08-01", old_value: 4.1, new_value: null },
    { period: "2026-08-01", old_value: 4.1, new_value: null },
  ]);
});

// FRED writes UNRATE with one decimal: a round value reads "5.0%", not "5%".
Deno.test("round values keep their decimal in new value and Revision lines", async () => {
  await resetCollectedData();
  await runNightAt("2016-01-07T22:30:00Z", { fred: { UNRATE: "UNRATE_vintage_2016-01-07_from_2014-09.json" } });

  // FRED publishes December 2015 (5.0) and revises September 2014 from 5.9 to 6.0.
  await runNightAt("2016-01-08T22:30:00Z", { fred: { UNRATE: "UNRATE_vintage_2016-01-08_from_2014-09.json" } });

  assertEquals((await updateLog()).map((e) => e.sentence), [
    "History loaded: September 2014 to November 2015",
    "New value from FRED: Unemployment rate, United States, December 2015: 5.0%",
    "Revision from FRED: Unemployment rate, United States, September 2014: 5.9% → 6.0%",
  ]);
});

// Missed checks and late Series (ticket #18): the Update log says so in plain
// words, and the check status tells Visitors when a figure is not current.
const FRED_DOWN = { fred: { UNRATE: { status: 503 } } };
const UNRATE_TO_OCTOBER = { fred: { UNRATE: "UNRATE_through_2026-10.json" } };

/** 23:30 in Paris (winter time) on the given November or December 2026 day. */
const night = (day: string) => `2026-${day}T22:30:00Z`;

Deno.test("3 failed nights in a row write one missed check line, in plain words", async () => {
  await resetCollectedData();
  await runNightAt(night("11-23"), UNRATE_TO_OCTOBER);

  for (const day of ["11-24", "11-25", "11-26", "11-27"]) await runNightAt(night(day), FRED_DOWN);

  const log = await updateLog();
  assertEquals(log.slice(1).map((e) => [e.kind, e.sentence]), [
    ["missed_check", "Missed check: FRED could not be read for Unemployment rate, United States, 3 nights in a row"],
  ]);
  assertEquals(log[1].details, { problem: "failing", since: "2026-11-24T22:30:00+00:00", failed_nights: 3 });
});

async function problemStatus(seriesId: number) {
  const { data, error } = await visitor.from("series_checks")
    .select("problem, problem_since, not_updated_since")
    .eq("series_id", seriesId).single();
  if (error) throw error;
  const iso = (moment: string | null) => (moment ? new Date(moment).toISOString() : null);
  return {
    problem: data.problem,
    problemSince: iso(data.problem_since),
    notUpdatedSince: iso(data.not_updated_since),
  };
}

Deno.test("when a failing Series recovers, a back to normal line follows and its problem clears", async () => {
  await resetCollectedData();
  await runNightAt(night("11-23"), UNRATE_TO_OCTOBER);
  for (const day of ["11-24", "11-25", "11-26"]) await runNightAt(night(day), FRED_DOWN);
  const id = await unrateSeriesId();
  assertEquals((await problemStatus(id)).problem, "failing");

  await runNightAt(night("11-27"), UNRATE_TO_OCTOBER);

  assertEquals(await problemStatus(id), { problem: null, problemSince: null, notUpdatedSince: null });
  assertEquals((await updateLog()).slice(1).map((e) => [e.kind, e.sentence, e.details]), [
    ["missed_check", "Missed check: FRED could not be read for Unemployment rate, United States, 3 nights in a row", {
      problem: "failing",
      since: "2026-11-24T22:30:00+00:00",
      failed_nights: 3,
    }],
    ["missed_check", "Back to normal: Unemployment rate, United States, from FRED", {
      problem: "back_to_normal",
      ended: "failing",
    }],
  ]);
});

Deno.test("the technical error is kept for the Owner, never written in the Update log", async () => {
  await resetCollectedData();
  for (const day of ["11-23", "11-24", "11-25"]) await runNightAt(night(day), FRED_DOWN);

  const { data, error } = await owner.from("series_checks").select("last_error").single();
  if (error) throw error;
  assertEquals(data.last_error, "FRED answered 503 for UNRATE.");
  const log = await updateLog();
  assertEquals(log.map((e) => e.kind), ["missed_check"]);
  assert(!JSON.stringify(log).includes("503"), `The error reached the Update log: ${JSON.stringify(log)}`);
});

async function shortReason(seriesId: number) {
  const { data, error } = await visitor.from("series_checks").select("failure_reason")
    .eq("series_id", seriesId).single();
  if (error) throw error;
  return data.failure_reason;
}

Deno.test("a failed check saves a short reason a Visitor can read: the Publisher's error status", async () => {
  await resetCollectedData();

  await runNightAt(night("11-23"), FRED_DOWN);

  assertEquals(await shortReason(await unrateSeriesId()), "FRED answered 503");
});

Deno.test("a Publisher that cannot be reached reads as such in the short reason", async () => {
  await resetCollectedData();

  await runNightAt(night("11-23"), { fred: { UNRATE: "unreachable" } });

  assertEquals(await shortReason(await unrateSeriesId()), "FRED could not be reached");
});

Deno.test("an answer that is not FRED's usual shape reads as an unexpected shape", async () => {
  await resetCollectedData();

  await runNightAt(night("11-23"), { fred: { UNRATE: { body: "<html>Service unavailable</html>" } } });
  const id = await unrateSeriesId();
  assertEquals(await shortReason(id), "FRED's answer had an unexpected shape");

  await runNightAt(night("11-24"), { fred: { UNRATE: { body: '{"error_message":"Bad Request"}' } } });
  assertEquals(await shortReason(id), "FRED's answer had an unexpected shape");
  assertEquals((await storedValues(id)).count, 0);
});

Deno.test("a failure that matches no reason of the list reads unexpected error", async () => {
  await resetCollectedData();

  await runNightAt(night("11-23"), UNRATE_TO_OCTOBER, { withoutFredKey: true });

  assertEquals(await shortReason(await unrateSeriesId()), "unexpected error");
});

Deno.test("a successful check clears the short reason", async () => {
  await resetCollectedData();
  await runNightAt(night("11-23"), FRED_DOWN);

  await runNightAt(night("11-24"), UNRATE_TO_OCTOBER);

  assertEquals(await shortReason(await unrateSeriesId()), null);
});

Deno.test("the short reason a Visitor reads never holds a key or the full error text", async () => {
  const failures: [string, SavedAnswer, { withoutFredKey?: boolean }][] = [
    ["503", { status: 503 }, {}],
    ["unreachable", "unreachable", {}],
    ["unexpected shape", { body: "<html>Service unavailable</html>" }, {}],
    ["missing key", "UNRATE_through_2026-10.json", { withoutFredKey: true }],
  ];
  for (const [name, answer, options] of failures) {
    await resetCollectedData();
    await runNightAt(night("11-23"), { fred: { UNRATE: answer } }, options);
    const id = await unrateSeriesId();

    const reason = await shortReason(id);
    const { data, error } = await owner.from("series_checks").select("last_error").eq("series_id", id).single();
    if (error) throw error;
    assert(data.last_error, `${name}: the full error was not kept for the Owner`);
    assert(!reason.includes(TEST_FRED_KEY), `${name}: the short reason holds the key: ${reason}`);
    assert(!reason.includes(data.last_error), `${name}: the short reason holds the full error: ${reason}`);
    assert(!reason.includes("UNRATE"), `${name}: the short reason holds a detail of the error: ${reason}`);
    const visitorRead = await visitor.from("series_checks").select("last_error").eq("series_id", id);
    assert(visitorRead.error, `${name}: a Visitor can read the full error`);
  }
});

Deno.test("a new run of failed nights after a recovery starts counting again", async () => {
  await resetCollectedData();
  await runNightAt(night("11-23"), UNRATE_TO_OCTOBER);
  for (const day of ["11-24", "11-25"]) await runNightAt(night(day), FRED_DOWN);
  await runNightAt(night("11-26"), UNRATE_TO_OCTOBER);

  for (const day of ["11-27", "11-28", "11-29"]) await runNightAt(night(day), FRED_DOWN);

  const id = await unrateSeriesId();
  assertEquals(await problemStatus(id), {
    problem: "failing",
    problemSince: "2026-11-27T22:30:00.000Z",
    notUpdatedSince: null,
  });
});

// UNRATE is monthly: its usual gap is a month. Its next value is due a month
// after the last new value, and it is late 1.5 months (1 month 15 days) after that.
Deno.test("a monthly Series whose next value isn't due yet is not reported", async () => {
  await resetCollectedData();
  await runNightAt(night("11-23"), UNRATE_TO_OCTOBER);

  await runNightAt(night("12-22"), UNRATE_TO_OCTOBER);

  const id = await unrateSeriesId();
  assertEquals(await problemStatus(id), { problem: null, problemSince: null, notUpdatedSince: null });
  assertEquals((await updateLog()).length, 1);
});

Deno.test("a monthly Series not yet 1.5 months past its due date is not reported", async () => {
  await resetCollectedData();
  await runNightAt(night("11-23"), UNRATE_TO_OCTOBER);

  // Due on 23 December; exactly 1 month 15 days later: overdue, but not late yet.
  await runNightAt("2027-02-07T22:30:00Z", UNRATE_TO_OCTOBER);

  const id = await unrateSeriesId();
  assertEquals(await problemStatus(id), { problem: null, problemSince: null, notUpdatedSince: null });
  assertEquals((await updateLog()).length, 1);
});

Deno.test("a monthly Series with no new value more than 1.5 months after it was due is late, and says so once", async () => {
  await resetCollectedData();
  await runNightAt(night("11-23"), UNRATE_TO_OCTOBER);

  await runNightAt("2027-02-08T22:30:00Z", UNRATE_TO_OCTOBER);
  await runNightAt("2027-02-09T22:30:00Z", UNRATE_TO_OCTOBER);

  const id = await unrateSeriesId();
  assertEquals(await problemStatus(id), {
    problem: "late",
    problemSince: "2027-02-08T22:30:00.000Z",
    notUpdatedSince: "2026-11-23T22:30:00.000Z",
  });
  assertEquals((await updateLog()).slice(1).map((e) => [e.kind, e.sentence, e.details]), [
    [
      "missed_check",
      "Missed check: no new value from FRED for Unemployment rate, United States since 23 November 2026; " +
      "the latest is October 2026",
      { problem: "late", since: "2027-02-08T22:30:00+00:00", last_new_value_at: "2026-11-23T22:30:00+00:00" },
    ],
  ]);
});

Deno.test("a late Series that gets a new value is back to normal and its note clears", async () => {
  await resetCollectedData();
  await runNightAt(night("11-05"), { fred: { UNRATE: "UNRATE_through_2026-09.json" } });
  // Due on 5 December, late after 20 January.
  await runNightAt("2027-01-21T22:30:00Z", { fred: { UNRATE: "UNRATE_through_2026-09.json" } });
  const id = await unrateSeriesId();
  assertEquals((await problemStatus(id)).problem, "late");

  await runNightAt("2027-01-22T22:30:00Z", UNRATE_TO_OCTOBER);

  assertEquals(await problemStatus(id), { problem: null, problemSince: null, notUpdatedSince: null });
  assertEquals((await updateLog()).slice(-2).map((e) => [e.kind, e.sentence]), [
    ["new_value", "New value from FRED: Unemployment rate, United States, October 2026: 4.1%"],
    ["missed_check", "Back to normal: Unemployment rate, United States, from FRED"],
  ]);
});

Deno.test("a Series failing for more than a week shows Visitors a not updated since note", async () => {
  await resetCollectedData();
  await runNightAt(night("11-23"), UNRATE_TO_OCTOBER);
  const id = await unrateSeriesId();

  // From 24 November to 1 December: failing for exactly a week.
  for (const day of ["11-24", "11-25", "11-26", "11-27", "11-28", "11-29", "11-30", "12-01"]) {
    await runNightAt(night(day), FRED_DOWN);
  }
  assertEquals(await problemStatus(id), {
    problem: "failing",
    problemSince: "2026-11-24T22:30:00.000Z",
    notUpdatedSince: null,
  });

  await runNightAt(night("12-02"), FRED_DOWN);

  assertEquals((await problemStatus(id)).notUpdatedSince, "2026-11-23T22:30:00.000Z");
  // Still one missed check line for the whole problem.
  assertEquals((await updateLog()).filter((e) => e.kind === "missed_check").length, 1);
});
