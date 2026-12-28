// The Owner's notices (ticket #121, spec #115, ADR 0007), tested as a whole:
// nightly runs fed with FRED's real UNRATE history, then the morning issues
// job reads the openings as a Visitor and works on a stand-in GitHub, checked
// on the issues the Owner would see.
import { assert, assertEquals } from "jsr:@std/assert@1.0.19";
import {
  fakeGitHub,
  FRED_FULL_HISTORIES,
  night,
  resetCollectedData,
  runNightAt,
  runProblemIssuesJob,
} from "./harness.ts";

const TO_APRIL_2020 = { fred: { UNRATE: "UNRATE_through_2020-04.json" } };
const UNRATE_FULL = { fred: { UNRATE: FRED_FULL_HISTORIES.UNRATE } };

const RISE_OF_2020 =
  "Unemployment rate, United States: up 9.6 points over the year to May 2020, for the second month " +
  "in a row. A bigger rise than in 95% of the past since 1948. The largest since April 2020. " +
  "Ended in February 2021, after two releases back in its Usual range.";

Deno.test("each new opening gives the Owner one issue with its sentence, and a second run of the job adds nothing", async () => {
  await resetCollectedData();
  await runNightAt(night("11-24"), TO_APRIL_2020);
  // The next night brings the rest of the history: the rise of 2020 and the fall of 2021 open.
  await runNightAt(night("11-25"), UNRATE_FULL);
  const github = fakeGitHub();

  await runProblemIssuesJob(github);

  assertEquals(github.issues.map((i) => [i.title, i.assignees, i.state]), [
    ["Unusual value: Unemployment rate, United States", ["schaine"], "open"],
    ["Unusual value: Unemployment rate, United States", ["schaine"], "open"],
  ]);
  assert(github.issues[0].body.includes(RISE_OF_2020), github.issues[0].body);
  assert(github.issues[0].body.includes("- **Found on:** 25 November 2026"), github.issues[0].body);
  assert(github.issues[1].body.includes("over the year to May 2021"), github.issues[1].body);

  // Closed by the Owner or not, neither is opened again.
  github.issues[0].state = "closed";
  await runProblemIssuesJob(github);
  assertEquals(github.issues.map((i) => i.state), ["closed", "open"]);
});

Deno.test("the openings of the first run give no issue", async () => {
  await resetCollectedData();
  await runNightAt(night("11-24"), UNRATE_FULL);
  const github = fakeGitHub();

  await runProblemIssuesJob(github);

  assertEquals(github.issues, []);
});

// FRED's real answers of 4 and 5 February 2010: the yearly benchmark lowered past months, so the fall of 2009 now
// opens in January 2009, a month earlier than first recorded.
const BEFORE_THE_BENCHMARK = { fred: { PAYEMS: "PAYEMS_vintage_2010-02-04.json" } };
const AFTER_THE_BENCHMARK = { fred: { PAYEMS: "PAYEMS_vintage_2010-02-05.json" } };

Deno.test("an opening found through a Revision gives an issue too", async () => {
  await resetCollectedData();
  await runNightAt("2010-02-04T22:30:00Z", BEFORE_THE_BENCHMARK);
  await runNightAt("2010-02-05T22:30:00Z", AFTER_THE_BENCHMARK);
  const github = fakeGitHub();

  await runProblemIssuesJob(github);

  assertEquals(github.issues.map((i) => i.title), ["Unusual value: Total employment, United States"]);
  assert(github.issues[0].body.includes("down 3.2% over the year to January 2009"), github.issues[0].body);
});

/** The job's usual time, 05:17 UTC, on a day of 2026. 30 November is a Monday. */
const morning = (day: string) => `2026-${day}T05:17:00Z`;

const summaries = (github: ReturnType<typeof fakeGitHub>) =>
  github.issues.filter((i) => i.title.startsWith("Weekly summary"));

const FALL_OF_2021 = "Unemployment rate, United States: down 7.4 points over the year to May 2021, for the second " +
  "month in a row.";

Deno.test("on a Monday, one summary issue lists what opened and what ended from Monday to Sunday just ended", async () => {
  await resetCollectedData();
  // The Friday before that week, the rise of 2020 is still open, found on the first run.
  await runNightAt(night("11-20"), { fred: { UNRATE: "UNRATE_through_2020-12.json" } });
  // On the week's Sunday, the rest of the history ends it, and opens the fall of 2021, already ended.
  await runNightAt(night("11-29"), UNRATE_FULL);
  const github = fakeGitHub();

  await runProblemIssuesJob(github, morning("11-30"));

  const [summary, ...others] = summaries(github);
  assertEquals(others, []);
  assertEquals(summary.title, "Weekly summary: 23 November 2026 to 29 November 2026");
  assertEquals(summary.assignees, ["schaine"]);
  const [opened, ended] = summary.body.split("### Ended");
  assert(opened.includes("### Opened"), summary.body);
  assert(opened.includes(`- **Unusual value.** ${FALL_OF_2021}`), summary.body);
  assert(!opened.includes("May 2020"), summary.body);
  assert(ended.includes(`- **Unusual value.** ${RISE_OF_2020}`), summary.body);
  assert(ended.includes(`- **Unusual value.** ${FALL_OF_2021}`), summary.body);
  // Nothing else the first run found: it all ended years ago.
  assertEquals(ended.match(/Unusual value/g)?.length, 2);

  // The Monday after, that week is over.
  await runProblemIssuesJob(github, morning("12-07"));
  assert(summaries(github)[1].body.includes("Nothing opened or ended this week."), summaries(github)[1].body);
});

Deno.test("with no opening and no end, the summary says so, once for the week and only on a Monday", async () => {
  await resetCollectedData();
  // The first run's openings, all from the past, are no news.
  await runNightAt(night("11-29"), UNRATE_FULL);
  const github = fakeGitHub();

  for (const day of ["11-29", "12-01", "12-02", "12-03", "12-04", "12-05", "12-06"]) {
    await runProblemIssuesJob(github, morning(day));
  }
  assertEquals(github.issues, []);

  await runProblemIssuesJob(github, morning("11-30"));
  await runProblemIssuesJob(github, morning("11-30"));

  assertEquals(github.issues.length, 1);
  const [summary] = github.issues;
  assertEquals(summary.assignees, ["schaine"]);
  assert(summary.body.includes("Nothing opened or ended this week."), summary.body);
  assert(summary.body.includes("Spock's checks last ran on 29 November 2026."), summary.body);

  // Closed by the Owner, it is not sent again.
  summary.state = "closed";
  await runProblemIssuesJob(github, morning("11-30"));
  assertEquals(github.issues.length, 1);
});

Deno.test("an Unusual value no longer met while still Open is listed as ended, with its dated mark", async () => {
  await resetCollectedData();
  await runNightAt("2010-02-04T22:30:00Z", BEFORE_THE_BENCHMARK);
  await runNightAt("2010-02-05T22:30:00Z", AFTER_THE_BENCHMARK);
  const github = fakeGitHub();

  // 5 February 2010 was a Friday.
  await runProblemIssuesJob(github, "2010-02-08T05:17:00Z");

  const [opened, ended] = summaries(github)[0].body.split("### Ended");
  assert(opened.includes("over the year to January 2009"), opened);
  assert(ended.includes("over the year to February 2009"), ended);
  assert(ended.includes("No longer met after the Revision of 5 February 2010."), ended);
});
