// The checks run in a call of their own, ten minutes after each collection,
// so that neither uses up the other's limits at Supabase; and the morning
// issues job tells the Owner when they did not finish. Tested on what a
// Visitor reads and on the issues the Owner would see.
import { assert, assertEquals } from "jsr:@std/assert@1.0.19";
import {
  ECB_FULL_HISTORIES,
  EUROSTAT_FULL_HISTORIES,
  fakeGitHub,
  FRED_FULL_HISTORIES,
  night,
  resetCollectedData,
  runNightAt,
  runUnfinishedChecksJob,
  SEC_FULL_HISTORIES,
  visitor,
} from "./harness.ts";

const UNRATE_FULL = { fred: { UNRATE: FRED_FULL_HISTORIES.UNRATE } };
const EVERY_HISTORY = {
  fred: FRED_FULL_HISTORIES,
  eurostat: EUROSTAT_FULL_HISTORIES,
  ecb: ECB_FULL_HISTORIES,
  sec: SEC_FULL_HISTORIES,
};

async function count(table: "openings" | "check_status"): Promise<number> {
  const { count, error } = await visitor.from(table).select("*", { count: "exact", head: true });
  if (error) throw error;
  return count!;
}

Deno.test("a night's checks need few database requests, however many Series they judge", async () => {
  await resetCollectedData();
  const first = await runNightAt(night("12-01"), EVERY_HISTORY);
  assert(await count("openings") > 100, "the first run finds the past");
  const second = await runNightAt(night("12-02"), EVERY_HISTORY);

  // One request or more per subject would be about a hundred, and use up the computing Supabase allows.
  for (const { checksDatabaseRequests } of [first, second]) {
    assert(checksDatabaseRequests <= 20, `${checksDatabaseRequests} requests`);
  }
});

Deno.test("the 05:40 checks find what the evening's checks, cut off, did not", async () => {
  await resetCollectedData();
  await runNightAt(night("12-01"), UNRATE_FULL, { withoutChecks: true });
  assertEquals(await count("check_status"), 0);

  await runNightAt("2026-12-02T04:30:00Z", UNRATE_FULL);

  assertEquals(await count("check_status"), 95);
  assert(await count("openings") > 0);
});

Deno.test("the checks run at 23:40 and 05:40 in Paris, in summer and winter, and at no other call", async () => {
  for (
    const [moment, runs] of [
      ["2026-07-15T21:30:00Z", true],
      ["2026-07-15T22:30:00Z", false],
      ["2026-07-16T03:30:00Z", true],
      ["2026-07-16T04:30:00Z", false],
      ["2026-12-01T21:30:00Z", false],
      ["2026-12-01T22:30:00Z", true],
      ["2026-12-02T03:30:00Z", false],
      ["2026-12-02T04:30:00Z", true],
    ] as const
  ) {
    await resetCollectedData();
    await runNightAt(moment, { fred: {} });
    assertEquals(await count("check_status") > 0, runs, moment);
  }
});

Deno.test("a Visitor cannot read the view made for the checks", async () => {
  const { error } = await visitor.from("values_to_judge").select("series_id").limit(1);
  assert(error);
});

Deno.test("checks that did not finish give the Owner one issue, closed once they finish again", async () => {
  await resetCollectedData();
  const github = fakeGitHub();
  await runNightAt("2026-12-01T04:30:00Z", UNRATE_FULL);

  // The evening's checks are cut off, but the retry's finish: nothing to say.
  await runNightAt(night("12-01"), UNRATE_FULL, { withoutChecks: true });
  await runNightAt("2026-12-02T04:30:00Z", UNRATE_FULL);
  await runUnfinishedChecksJob(github, "2026-12-02T05:17:00Z");
  assertEquals(github.issues, []);

  // Both are cut off, two nights in a row.
  await runUnfinishedChecksJob(github, "2026-12-03T05:17:00Z");
  await runUnfinishedChecksJob(github, "2026-12-04T05:17:00Z");
  assertEquals(github.issues.map((i) => [i.title, i.assignees, i.state]), [
    ["The nightly checks did not finish", ["schaine"], "open"],
  ]);
  assert(github.issues[0].body.includes("- **Last finished:** 2 December 2026"), github.issues[0].body);

  await runNightAt(night("12-04"), UNRATE_FULL);
  await runUnfinishedChecksJob(github, "2026-12-05T05:17:00Z");
  assertEquals(github.issues.map((i) => i.state), ["closed"]);
  assert(github.issues[0].comments[0].includes("Back to normal"), github.issues[0].comments[0]);
});
