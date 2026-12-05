// AI model companies (Indicators 25 and 26, ticket #26): revenue and
// operating margin of CoreWeave and Anthropic, from their filings to the
// SEC; Anthropic's figures from its prospectus until its first
// machine-readable report, then the switch. Tested as a whole: nightly runs
// fed with saved SEC answers, the daily issues job against a stand-in
// GitHub, and what a Visitor or the Owner reads.
import { assert, assertEquals } from "jsr:@std/assert@1.0.19";
import {
  fakeGitHub,
  night,
  owner,
  resetCollectedData,
  runNightAt,
  runProblemIssuesJob,
  type SavedAnswer,
  SEC_FULL_HISTORIES,
  visitor,
} from "./harness.ts";

const PROSPECTUS_LINK = "https://www.sec.gov/Archives/edgar/data/2130357/000162828026074944/anthropicpbc-424b4.htm";

const ANTHROPIC_REVENUE = "2130357.RevenueFromContractWithCustomerExcludingAssessedTax";
const ANTHROPIC_OPERATING_INCOME = "2130357.OperatingIncomeLoss";

/** What the SEC answers today for a figure Anthropic has never filed in machine-readable form. */
const NOT_FILED_YET: SavedAnswer = { status: 404, body: "<Error><Code>NoSuchKey</Code></Error>" };
const BEFORE_FIRST_REPORT = { [ANTHROPIC_REVENUE]: NOT_FILED_YET, [ANTHROPIC_OPERATING_INCOME]: NOT_FILED_YET };

/**
 * Anthropic's first report, as the SEC would give it: the quarter to 30
 * September 2026 and the nine months to that day, against a year earlier,
 * taken from the prospectus's figures. Written here: the report does not exist yet, so there is no real
 * answer to save. Same shape as CoreWeave's saved answers. Its 2026 Q3
 * revenue (16,964) differs from the prospectus's (16,956), as a restated
 * figure might, so the Owner's comparison shows both.
 */
function firstReport(figures: { start: string; end: string; millions: number }[]): SavedAnswer {
  return {
    body: JSON.stringify({
      cik: 2130357,
      units: {
        USD: figures.map((f) => ({
          start: f.start,
          end: f.end,
          val: f.millions * 1e6,
          accn: "0001628280-26-099999",
          fy: 2026,
          fp: "Q3",
          form: "10-Q",
          filed: "2026-12-09",
        })),
      },
    }),
  };
}
const FIRST_REPORT = {
  [ANTHROPIC_REVENUE]: firstReport([
    { start: "2025-07-01", end: "2025-09-30", millions: 1382 },
    { start: "2026-07-01", end: "2026-09-30", millions: 16964 },
    { start: "2025-01-01", end: "2025-09-30", millions: 2545 },
    { start: "2026-01-01", end: "2026-09-30", millions: 33250 },
  ]),
  [ANTHROPIC_OPERATING_INCOME]: firstReport([
    { start: "2025-07-01", end: "2025-09-30", millions: -3089 },
    { start: "2026-07-01", end: "2026-09-30", millions: -567 },
    { start: "2025-01-01", end: "2025-09-30", millions: -5224 },
    { start: "2026-01-01", end: "2026-09-30", millions: -1260 },
  ]),
};

/** A company's Series of an Indicator, as a Visitor reads it. */
async function seriesOf(indicator: 25 | 26, company: "Anthropic" | "CoreWeave") {
  const { data, error } = await visitor.from("series")
    .select("id, label, unit, status, region_code, entered_from, first_report_at")
    .eq("indicator_number", indicator).eq("name", company).single();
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

/** What screens show for a Series, by period: the value and, for a figure entered from a document, its label and link. */
async function shownOf(seriesId: number) {
  const { data, error } = await visitor.from("values_shown")
    .select("period, value, from_document, document_link").eq("series_id", seriesId).order("period");
  if (error) throw error;
  return Object.fromEntries(
    data.map((v) => [v.period, { value: Number(v.value), from: v.from_document, link: v.document_link }]),
  );
}

/** A Series' Update log sentences, oldest first. */
async function sentencesOf(seriesId: number): Promise<string[]> {
  const { data, error } = await visitor.from("update_log").select("sentence").eq("series_id", seriesId).order("id");
  if (error) throw error;
  return data.map((l) => l.sentence);
}

Deno.test("CoreWeave's revenue loads from its filings, each quarter alone, in million dollars", async () => {
  await resetCollectedData();

  await runNightAt(night("12-01"), { fred: {}, sec: { ...SEC_FULL_HISTORIES, ...BEFORE_FIRST_REPORT } });

  const revenue = await seriesOf(25, "CoreWeave");
  assertEquals(revenue.label, "Revenue of AI model companies (CoreWeave)");
  assertEquals(revenue.region_code, null);
  const values = await valuesOf(revenue.id);
  // Filed for the quarter alone.
  assertEquals(values["2026-07-01"], 3661);
  assertEquals(values["2024-01-01"], 188.684);
  // 2025 Q4: the year (5,131) minus the nine months to September (3,559).
  assertEquals(values["2025-10-01"], 1572);
  // CoreWeave filed only the whole year 2023: no quarter of it is guessed.
  assertEquals(await sentencesOf(revenue.id), ["History loaded: 2024 Q1 to 2026 Q3"]);
});

Deno.test("CoreWeave's operating margin is computed by Spock: operating income ÷ revenue, in percent", async () => {
  await resetCollectedData();

  await runNightAt(night("12-01"), { fred: {}, sec: { ...SEC_FULL_HISTORIES, ...BEFORE_FIRST_REPORT } });

  const margin = await seriesOf(26, "CoreWeave");
  assertEquals(margin.label, "Profitability of AI model companies (CoreWeave, computed by Spock)");
  assertEquals(margin.unit, "percent");
  const values = await valuesOf(margin.id);
  // 2026 Q3: 207 ÷ 3,661 = 5.65%. 2026 Q2, a loss: −49 ÷ 2,575 = −1.90%.
  assertEquals(values["2026-07-01"], 5.65);
  assertEquals(values["2026-04-01"], -1.9);
  // 2025 Q4, both worked out by subtraction: (−46 − 44) ÷ (5,131 − 3,559) = −5.73%.
  assertEquals(values["2025-10-01"], -5.73);
  assertEquals(await sentencesOf(margin.id), ["History loaded: 2024 Q1 to 2026 Q3"]);
});

Deno.test("before Anthropic's first report, the SEC not knowing its figures is no failed check, and no issue is opened", async () => {
  await resetCollectedData();
  const github = fakeGitHub();

  for (const day of ["12-01", "12-02", "12-03", "12-04"]) {
    await runNightAt(night(day), { fred: {}, sec: BEFORE_FIRST_REPORT });
  }
  await runProblemIssuesJob(github);

  for (const indicator of [25, 26] as const) {
    const series = await seriesOf(indicator, "Anthropic");
    assertEquals(series.status, "active");
    assertEquals(series.first_report_at, null);
    const { data: check, error } = await owner.from("series_checks")
      .select("consecutive_failed_nights, problem, last_error").eq("series_id", series.id).single();
    if (error) throw error;
    assertEquals(check, { consecutive_failed_nights: 0, problem: null, last_error: null });
    assertEquals(await valuesOf(series.id), {});
    assertEquals(await sentencesOf(series.id), []);
  }
  assertEquals(github.issues, []);
});

Deno.test("a figure the SEC does not know for CoreWeave is still a failed check", async () => {
  await resetCollectedData();

  await runNightAt(night("12-01"), {
    fred: {},
    sec: { "1769628.RevenueFromContractWithCustomerExcludingAssessedTax": NOT_FILED_YET },
  });

  const { data: check, error } = await visitor.from("series_checks")
    .select("failure_reason").eq("series_id", (await seriesOf(25, "CoreWeave")).id).single();
  if (error) throw error;
  assertEquals(check.failure_reason, "SEC answered 404");
});

Deno.test("Anthropic's prospectus figures are shown, labelled from the prospectus with a link, and its margin is computed from them", async () => {
  await resetCollectedData();
  const revenue = await seriesOf(25, "Anthropic");
  const margin = await seriesOf(26, "Anthropic");

  await runNightAt(night("12-01"), { fred: {}, sec: BEFORE_FIRST_REPORT });

  assertEquals(revenue.entered_from, "anthropic_prospectus");
  // The prospectus's quarterly table, in million dollars.
  const prospectus = (value: number) => ({ value, from: "from the prospectus", link: PROSPECTUS_LINK });
  assertEquals(await shownOf(revenue.id), {
    "2025-01-01": prospectus(376),
    "2025-04-01": prospectus(787),
    "2025-07-01": prospectus(1382),
    "2025-10-01": prospectus(2040),
    "2026-01-01": prospectus(4731),
    "2026-04-01": prospectus(11555),
    "2026-07-01": prospectus(16956),
  });
  // Operating income ÷ revenue: 2025 Q1, −935 ÷ 376; 2026 Q2, a profit: 974 ÷ 11,555; 2026 Q3, −567 ÷ 16,956.
  const margins = await shownOf(margin.id);
  assertEquals(margins["2025-01-01"], prospectus(-248.67));
  assertEquals(margins["2026-04-01"], prospectus(8.43));
  assertEquals(margins["2026-07-01"], prospectus(-3.34));
  // Not the SEC's values: the nightly run leaves them as they are.
  assertEquals(await valuesOf(revenue.id), {});
});

Deno.test("Anthropic's first machine-readable report switches its Series to it, says so in the Update log, and opens one issue for the Owner", async () => {
  await resetCollectedData();
  const github = fakeGitHub();
  const revenue = await seriesOf(25, "Anthropic");
  const margin = await seriesOf(26, "Anthropic");
  await runNightAt(night("12-08"), { fred: {}, sec: BEFORE_FIRST_REPORT });

  // Anthropic files its report on 9 December.
  await runNightAt(night("12-09"), { fred: {}, sec: FIRST_REPORT });

  assert((await seriesOf(25, "Anthropic")).first_report_at !== null);
  assertEquals(await valuesOf(revenue.id), { "2025-07-01": 1382, "2026-07-01": 16964 });
  // −567 ÷ 16,964 = −3.34%; a year earlier, −3,089 ÷ 1,382 = −223.52%.
  assertEquals(await valuesOf(margin.id), { "2025-07-01": -223.52, "2026-07-01": -3.34 });
  assertEquals(await sentencesOf(revenue.id), [
    "Revenue of AI model companies (Anthropic): now collected from its reports to the SEC, in place of Anthropic's prospectus of 19 November 2026",
    "History loaded: 2025 Q3 to 2026 Q3",
  ]);
  assertEquals(
    (await sentencesOf(margin.id))[0],
    "Profitability of AI model companies (Anthropic, computed by Spock): now collected from its reports to the SEC, in place of Anthropic's prospectus of 19 November 2026",
  );
  // The report's figure replaces the prospectus's; a quarter only the prospectus gives stays, labelled.
  const shown = await shownOf(revenue.id);
  assertEquals(shown["2025-07-01"], { value: 1382, from: null, link: null });
  assertEquals(shown["2026-04-01"], { value: 11555, from: "from the prospectus", link: PROSPECTUS_LINK });
  assertEquals(shown["2026-07-01"], { value: 16964, from: null, link: null });

  await runProblemIssuesJob(github);

  assertEquals(github.issues.length, 1);
  const [issue] = github.issues;
  assertEquals(issue.title, "Compare the first report with Anthropic's prospectus of 19 November 2026");
  assertEquals(issue.assignees, ["schaine"]);
  assertEquals(issue.state, "open");
  assert(issue.body.includes(`[Anthropic's prospectus of 19 November 2026](${PROSPECTUS_LINK})`), issue.body);
  assert(issue.body.includes("### Revenue of AI model companies (Anthropic)"), issue.body);
  assert(issue.body.includes("| 2026 Q3 | 16956 million dollars | 16964 million dollars |"), issue.body);
  assert(issue.body.includes("| 2026 Q2 | 11555 million dollars | not in the reports yet |"), issue.body);
  assert(issue.body.includes("| 2026 Q3 | -3.34% | -3.34% |"), issue.body);
  assert(issue.body.includes("### Profitability of AI model companies (Anthropic, computed by Spock)"), issue.body);
});

Deno.test("after the switch, later nights and mornings neither switch again nor open another issue, even once the Owner closes it", async () => {
  await resetCollectedData();
  const github = fakeGitHub();
  const revenue = await seriesOf(25, "Anthropic");
  await runNightAt(night("12-09"), { fred: {}, sec: FIRST_REPORT });
  await runProblemIssuesJob(github);

  await runNightAt(night("12-10"), { fred: {}, sec: FIRST_REPORT });
  await runProblemIssuesJob(github);
  assertEquals(github.issues.length, 1);

  github.issues[0].state = "closed";
  await runNightAt(night("12-11"), { fred: {}, sec: FIRST_REPORT });
  await runProblemIssuesJob(github);

  assertEquals(github.issues.length, 1);
  assertEquals(github.issues[0].state, "closed");
  const changes = (await sentencesOf(revenue.id)).filter((s) => s.includes("now collected from its reports"));
  assertEquals(changes.length, 1);
});

Deno.test("after the switch, Anthropic's figures missing at the SEC is a failed check like any company's", async () => {
  await resetCollectedData();
  await runNightAt(night("12-09"), { fred: {}, sec: FIRST_REPORT });

  await runNightAt(night("12-10"), { fred: {}, sec: BEFORE_FIRST_REPORT });

  const { data: check, error } = await visitor.from("series_checks")
    .select("failure_reason").eq("series_id", (await seriesOf(25, "Anthropic")).id).single();
  if (error) throw error;
  assertEquals(check.failure_reason, "SEC answered 404");
});

Deno.test("no first report from Anthropic by 15 April 2027: its Series are late, and the Owner gets a problem issue", async () => {
  await resetCollectedData();
  const github = fakeGitHub();
  // 23:30 in Paris (summer time).
  const parisNight = (day: string) => `2027-${day}T21:30:00Z`;

  await runNightAt(parisNight("04-15"), { fred: {}, sec: BEFORE_FIRST_REPORT });
  await runProblemIssuesJob(github);
  assertEquals(github.issues, []);

  await runNightAt(parisNight("04-16"), { fred: {}, sec: BEFORE_FIRST_REPORT });
  await runProblemIssuesJob(github);

  const revenue = await seriesOf(25, "Anthropic");
  assertEquals(await sentencesOf(revenue.id), [
    "Missed check: no first report from SEC for Revenue of AI model companies (Anthropic); it was expected by 15 April 2027",
  ]);
  const titles = github.issues.map((i) => i.title).sort();
  assertEquals(titles, [
    "Late Series: Profitability of AI model companies (Anthropic, computed by Spock), from SEC",
    "Late Series: Revenue of AI model companies (Anthropic), from SEC",
  ]);
  const issue = github.issues.find((i) => i.title.includes("Revenue"))!;
  assert(
    issue.body.includes("the company's first machine-readable report was expected by 15 April 2027, and none has come"),
    issue.body,
  );

  // The report comes at last: back to normal, and the issue is closed.
  await runNightAt(parisNight("04-20"), { fred: {}, sec: FIRST_REPORT });
  await runProblemIssuesJob(github);

  assertEquals(issue.state, "closed");
  assert(
    (await sentencesOf(revenue.id)).includes("Back to normal: Revenue of AI model companies (Anthropic), from SEC"),
  );
});
