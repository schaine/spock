// The daily problem issues job (spec #15 stories 26 to 30, ticket #19), run by
// GitHub Actions (.github/workflows/problem-issues.yml). It reads Spock's collection
// status as any Visitor can, then keeps one GitHub issue per Series problem,
// assigned to the Owner: opened when the problem starts, kept up to date
// while it lasts, and closed with a comment when it ends. It reads only
// public data, so it needs no Spock key; GitHub's built-in token lets it
// write issues.
import type { SupabaseClient } from "npm:@supabase/supabase-js@2.119.2";
import { type GitHub, GitHubIssues } from "./github.ts";

export interface ProblemIssuesInput {
  /** A database client with a Visitor's rights (the publishable key). */
  status: SupabaseClient;
  github: GitHub;
}

type Problem = "failing" | "late";

/** One Series problem; its issue is found again by these three. */
interface ProblemKey {
  seriesId: number;
  problem: Problem;
  /** When the problem started, as an ISO moment. */
  since: string;
}

interface SeriesStatus {
  id: number;
  publisherSeriesCode: string;
  /** "Unemployment rate, United States", as the Update log names the Series. */
  label: string;
  publisher: string;
  problem: Problem | null;
  problemSince: string | null;
  failedNights: number;
  failureReason: string | null;
  lastNewValueAt: string | null;
  lastSuccessAt: string | null;
  /** Set while the Series waits for the company's first machine-readable report. */
  firstReportExpectedBy: string | null;
}

interface Issue {
  number: number;
  title: string;
  body: string;
  state: "open" | "closed";
  key: ProblemKey;
}

export async function updateProblemIssues({ status, github }: ProblemIssuesInput): Promise<void> {
  const allSeries = await readStatus(status);
  const issues = new GitHubIssues(github);
  const problemIssues: Issue[] = (await issues.listJobIssues()).flatMap((i) => {
    const key = readMarker(i.body);
    return key ? [{ ...i, key }] : [];
  });

  for (const series of allSeries) {
    const key = problemKey(series);
    if (!key) continue;
    const issue = problemIssues.find((i) => sameKey(i.key, key));
    const title = issueTitle(series);
    const body = issueBody(series, key);
    if (!issue) {
      problemIssues.push({ ...await issues.open(title, body), key });
    } else if (issue.state === "open" && (issue.body !== body || issue.title !== title)) {
      await issues.edit(issue.number, { title, body });
    }
    // A closed issue for a problem that goes on was closed by the Owner: left closed.
  }

  // Problems that have ended. Runs after the openings above, so an issue
  // can point to the one of the Series' new problem.
  for (const issue of problemIssues.filter((i) => i.state === "open")) {
    const series = allSeries.find((s) => s.id === issue.key.seriesId);
    const current = series ? problemKey(series) : null;
    if (current && sameKey(current, issue.key)) continue;
    await issues.comment(issue.number, endComment(series, current, problemIssues));
    await issues.edit(issue.number, { state: "closed", state_reason: "completed" });
  }
}

/** The comment that closes the issue of a problem that has ended. */
function endComment(series: SeriesStatus | undefined, current: ProblemKey | null, problemIssues: Issue[]): string {
  if (!series) return "Back to normal: Spock no longer collects this Series.";
  const checked = series.lastSuccessAt
    ? `was checked successfully on ${parisDate(series.lastSuccessAt)}`
    : "no longer has this problem";
  if (!current) return `Back to normal: ${seriesName(series)}, ${checked}.`;
  const next = problemIssues.find((i) => sameKey(i.key, current));
  return `${seriesName(series)}, ${checked}, but it has another problem now` +
    (next ? `: see #${next.number}.` : ".");
}

async function readStatus(db: SupabaseClient): Promise<SeriesStatus[]> {
  const { data, error } = await db
    .from("series")
    .select(
      "id, publisher_series_code, label, first_report_expected_by, first_report_at, publishers(name), " +
        "series_checks(problem, problem_since, consecutive_failed_nights, failure_reason, last_new_value_at, " +
        "last_success_at)",
    )
    .eq("status", "active")
    .order("id");
  if (error) throw new Error(`Reading Spock's status failed: ${error.message}`);

  // deno-lint-ignore no-explicit-any
  return (data as any[]).map((row) => {
    const check = row.series_checks;
    return {
      id: row.id,
      publisherSeriesCode: row.publisher_series_code,
      label: row.label,
      publisher: row.publishers.name,
      problem: check?.problem ?? null,
      problemSince: check?.problem_since ?? null,
      failedNights: check?.consecutive_failed_nights ?? 0,
      failureReason: check?.failure_reason ?? null,
      lastNewValueAt: check?.last_new_value_at ?? null,
      lastSuccessAt: check?.last_success_at ?? null,
      firstReportExpectedBy: row.first_report_at ? null : row.first_report_expected_by,
    };
  });
}

function problemKey(series: SeriesStatus): ProblemKey | null {
  if (!series.problem || !series.problemSince) return null;
  return { seriesId: series.id, problem: series.problem, since: new Date(series.problemSince).toISOString() };
}

function sameKey(a: ProblemKey, b: ProblemKey): boolean {
  return a.seriesId === b.seriesId && a.problem === b.problem && a.since === b.since;
}

/** A date as the Owner reads it, in Paris time: "24 November 2026". */
function parisDate(isoMoment: string): string {
  return new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Paris", dateStyle: "long" }).format(
    new Date(isoMoment),
  );
}

function seriesName(series: SeriesStatus): string {
  return `${series.label}, from ${series.publisher}`;
}

function issueTitle(series: SeriesStatus): string {
  return `${series.problem === "failing" ? "Failing" : "Late"} Series: ${seriesName(series)}`;
}

function issueBody(series: SeriesStatus, key: ProblemKey): string {
  const lines = [
    `- **Series:** ${series.label} (\`${series.publisherSeriesCode}\`)`,
    `- **Publisher:** ${series.publisher}`,
  ];
  if (key.problem === "failing") {
    lines.push(
      `- **Problem:** its check has failed ${series.failedNights} nights in a row`,
      `- **Reason:** ${series.failureReason ?? "not recorded"}`,
    );
  } else if (!series.lastNewValueAt && series.firstReportExpectedBy) {
    lines.push(
      `- **Problem:** the company's first machine-readable report was expected by ` +
        `${parisDate(series.firstReportExpectedBy)}, and none has come`,
    );
  } else {
    const lastNewValue = series.lastNewValueAt ? parisDate(series.lastNewValueAt) : "Spock started collecting it";
    lines.push(`- **Problem:** no new value has come since ${lastNewValue}`);
  }
  lines.push(`- **Since:** ${parisDate(key.since)}`);

  return [
    `Spock's nightly collection has a problem with this Series.`,
    "",
    ...lines,
    "",
    "This issue is kept up to date every morning while the problem lasts, and closed with a comment when the " +
    "Series is back to normal.",
    "",
    key.problem === "failing"
      ? "For the agent: the full technical error is in `series_checks.last_error`, readable only with Spock's " +
        "secret key."
      : !series.lastNewValueAt && series.firstReportExpectedBy
      ? "For the agent: check the company's filings at the SEC. If it has filed its report, its figures may be " +
        "tagged differently from what the Series asks for."
      : "For the agent: check whether the Publisher has released a new value, changed its release calendar, or " +
        "moved or closed the Series.",
    "",
    marker(key),
  ].join("\n");
}

/** A hidden line that lets the job find the issue of a problem again. */
function marker(key: ProblemKey): string {
  return `<!-- spock-series-problem series=${key.seriesId} problem=${key.problem} since=${key.since} -->`;
}

function readMarker(body: string): ProblemKey | null {
  const found = body.match(/<!-- spock-series-problem series=(\d+) problem=(failing|late) since=(\S+) -->/);
  if (!found) return null;
  return { seriesId: Number(found[1]), problem: found[2] as Problem, since: found[3] };
}
