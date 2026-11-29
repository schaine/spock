// The daily alert job, tested as a whole: nightly runs fed with saved
// Publisher answers, then the job reads the status as a Visitor and works
// on a stand-in GitHub, checked on the issues the Owner would see.
import { assert, assertEquals } from "jsr:@std/assert@1.0.19";
import { fakeGitHub, resetCollectedData, runAlertJob, runNightAt, visitor } from "./harness.ts";

const FRED_DOWN = { fred: { UNRATE: { status: 503 } } };
const UNRATE_TO_OCTOBER = { fred: { UNRATE: "UNRATE_through_2026-10.json" } };

/** 23:30 in Paris (winter time, UTC+1) on the given day of 2026, as "MM-DD". */
const night = (day: string) => `2026-${day}T22:30:00Z`;

async function visitorSeriesId(): Promise<number> {
  const { data, error } = await visitor.from("series").select("id").eq("publisher_series_code", "UNRATE").single();
  if (error) throw error;
  return data.id;
}

async function nights(days: string[], answers: Parameters<typeof runNightAt>[1]) {
  for (const day of days) await runNightAt(night(day), answers);
}

Deno.test("a Series without a problem gets no issue", async () => {
  await resetCollectedData();
  await runNightAt(night("11-23"), UNRATE_TO_OCTOBER);
  await nights(["11-24", "11-25"], FRED_DOWN);
  const github = fakeGitHub();

  await runAlertJob(github);

  assertEquals(github.issues, []);
});

Deno.test("a Series failing 3 nights in a row gets one issue for the Owner, with its Publisher, reason and start", async () => {
  await resetCollectedData();
  await runNightAt(night("11-23"), UNRATE_TO_OCTOBER);
  await nights(["11-24", "11-25", "11-26"], FRED_DOWN);
  const github = fakeGitHub();

  await runAlertJob(github);

  assertEquals(github.issues.length, 1);
  const [issue] = github.issues;
  assertEquals(issue.state, "open");
  assertEquals(issue.assignees, ["schaine"]);
  assertEquals(issue.title, "Failing Series: Unemployment rate, United States, from FRED");
  for (
    const line of [
      "- **Series:** Unemployment rate, United States (`UNRATE`)",
      "- **Publisher:** FRED",
      "- **Problem:** its check has failed 3 nights in a row",
      "- **Reason:** FRED answered 503",
      "- **Since:** 24 November 2026",
    ]
  ) assert(issue.body.includes(line), `Missing "${line}" in:\n${issue.body}`);
});

Deno.test("a problem that lasts many days keeps one issue, updated with the latest reason", async () => {
  await resetCollectedData();
  await runNightAt(night("11-23"), UNRATE_TO_OCTOBER);
  const github = fakeGitHub();
  await nights(["11-24", "11-25", "11-26"], FRED_DOWN);
  await runAlertJob(github);

  await nights(["11-27", "11-28"], { fred: { UNRATE: "unreachable" } });
  await runAlertJob(github);
  await runAlertJob(github);

  assertEquals(github.issues.length, 1);
  const [issue] = github.issues;
  assertEquals(issue.state, "open");
  assert(issue.body.includes("- **Problem:** its check has failed 5 nights in a row"), issue.body);
  assert(issue.body.includes("- **Reason:** FRED could not be reached"), issue.body);
  assert(issue.body.includes("- **Since:** 24 November 2026"), issue.body);
  assertEquals(issue.comments, []);
});

Deno.test("a late Series gets an issue saying no new value has come, and since when it is late", async () => {
  await resetCollectedData();
  await runNightAt(night("11-23"), UNRATE_TO_OCTOBER);
  await runNightAt("2027-02-08T22:30:00Z", UNRATE_TO_OCTOBER);
  const github = fakeGitHub();

  await runAlertJob(github);

  assertEquals(github.issues.length, 1);
  const [issue] = github.issues;
  assertEquals(issue.assignees, ["schaine"]);
  assertEquals(issue.title, "Late Series: Unemployment rate, United States, from FRED");
  for (
    const line of [
      "- **Series:** Unemployment rate, United States (`UNRATE`)",
      "- **Publisher:** FRED",
      "- **Problem:** no new value has come since 23 November 2026",
      "- **Since:** 8 February 2027",
    ]
  ) assert(issue.body.includes(line), `Missing "${line}" in:\n${issue.body}`);
  assert(!issue.body.includes("**Reason:**"), issue.body);
});

Deno.test("when the Series recovers, its issue gets a back to normal comment and is closed", async () => {
  await resetCollectedData();
  await runNightAt(night("11-23"), UNRATE_TO_OCTOBER);
  await nights(["11-24", "11-25", "11-26"], FRED_DOWN);
  const github = fakeGitHub();
  await runAlertJob(github);

  await runNightAt(night("11-27"), UNRATE_TO_OCTOBER);
  await runAlertJob(github);
  await runAlertJob(github);

  assertEquals(github.issues.length, 1);
  const [issue] = github.issues;
  assertEquals(issue.comments, [
    "Back to normal: Unemployment rate, United States, from FRED, was checked successfully on 27 November 2026.",
  ]);
  assertEquals([issue.state, issue.stateReason], ["closed", "completed"]);
});

Deno.test("a late Series that gets a new value has its issue closed as back to normal", async () => {
  await resetCollectedData();
  await runNightAt(night("11-05"), { fred: { UNRATE: "UNRATE_through_2026-09.json" } });
  await runNightAt("2027-01-21T22:30:00Z", { fred: { UNRATE: "UNRATE_through_2026-09.json" } });
  const github = fakeGitHub();
  await runAlertJob(github);

  await runNightAt("2027-01-22T22:30:00Z", UNRATE_TO_OCTOBER);
  await runAlertJob(github);

  const [issue] = github.issues;
  assertEquals(issue.comments, [
    "Back to normal: Unemployment rate, United States, from FRED, was checked successfully on 22 January 2027.",
  ]);
  assertEquals(issue.state, "closed");
});

Deno.test("an issue the Owner closed while the problem goes on stays closed, and no other is opened", async () => {
  await resetCollectedData();
  await runNightAt(night("11-23"), UNRATE_TO_OCTOBER);
  await nights(["11-24", "11-25", "11-26"], FRED_DOWN);
  const github = fakeGitHub();
  await runAlertJob(github);
  github.issues[0].state = "closed";

  await nights(["11-27", "11-28"], FRED_DOWN);
  await runAlertJob(github);

  assertEquals(github.issues.length, 1);
  assertEquals(github.issues[0].state, "closed");
  assertEquals(github.issues[0].comments, []);
});

Deno.test("a new problem after a recovery gets a new issue", async () => {
  await resetCollectedData();
  await runNightAt(night("11-23"), UNRATE_TO_OCTOBER);
  const github = fakeGitHub();
  await nights(["11-24", "11-25", "11-26"], FRED_DOWN);
  await runAlertJob(github);
  await runNightAt(night("11-27"), UNRATE_TO_OCTOBER);
  await runAlertJob(github);

  await nights(["11-28", "11-29", "11-30"], FRED_DOWN);
  await runAlertJob(github);

  assertEquals(github.issues.map((i) => [i.number, i.state]), [[1, "closed"], [2, "open"]]);
  assert(github.issues[1].body.includes("- **Since:** 28 November 2026"), github.issues[1].body);
});

Deno.test("a failing Series that turns late gets a new issue, and the first one points to it", async () => {
  await resetCollectedData();
  await runNightAt(night("11-23"), UNRATE_TO_OCTOBER);
  // Due on 23 December, late after 6 February 2027; FRED fails from 3 February.
  for (const day of ["02-03", "02-04", "02-05"]) await runNightAt(`2027-${day}T22:30:00Z`, FRED_DOWN);
  const github = fakeGitHub();
  await runAlertJob(github);
  assertEquals(github.issues[0].title, "Failing Series: Unemployment rate, United States, from FRED");

  // FRED answers again, but still without a new month.
  await runNightAt("2027-02-08T22:30:00Z", UNRATE_TO_OCTOBER);
  await runAlertJob(github);

  assertEquals(github.issues.map((i) => [i.title, i.state]), [
    ["Failing Series: Unemployment rate, United States, from FRED", "closed"],
    ["Late Series: Unemployment rate, United States, from FRED", "open"],
  ]);
  assertEquals(github.issues[0].comments, [
    "Unemployment rate, United States, from FRED, was checked successfully on 8 February 2027, but it has " +
    "another problem now: see #2.",
  ]);
});

Deno.test("an issue someone else opened with the job's hidden line is left alone", async () => {
  await resetCollectedData();
  await runNightAt(night("11-23"), UNRATE_TO_OCTOBER);
  await nights(["11-24", "11-25", "11-26"], FRED_DOWN);
  const github = fakeGitHub();
  const id = await visitorSeriesId();
  const lookalike = github.openByHand(
    "Fake",
    `<!-- spock-series-alert series=${id} problem=failing since=2026-11-24T22:30:00.000Z -->`,
    "someone",
  );

  await runAlertJob(github);

  assertEquals(github.issues.length, 2);
  assertEquals([lookalike.state, lookalike.comments], ["open", []]);
  assertEquals(github.issues[1].assignees, ["schaine"]);
});
