// The daily problem issues job (spec #15 stories 26 to 30, ticket #19), run by
// GitHub Actions (.github/workflows/problem-issues.yml). It reads Spock's collection
// status as any Visitor can, then keeps one GitHub issue per Series problem,
// assigned to the Owner: opened when the problem starts, kept up to date
// while it lasts, and closed with a comment when it ends. It reads only
// public data, so it needs no Spock key; GitHub's built-in token lets it
// write issues.
import type { SupabaseClient } from "npm:@supabase/supabase-js@2.119.2";

export interface ProblemIssuesInput {
  /** A database client with a Visitor's rights (the publishable key). */
  status: SupabaseClient;
  github: {
    /** "owner/name". */
    repository: string;
    /** GitHub's built-in token for the workflow run. */
    token: string;
    fetch: typeof fetch;
  };
}

const OWNER = "schaine";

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
  /** "Unemployment rate, United States". */
  label: string;
  publisher: string;
  problem: Problem | null;
  problemSince: string | null;
  failedNights: number;
  failureReason: string | null;
  lastNewValueAt: string | null;
  lastSuccessAt: string | null;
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
  const problemIssues = await issues.listProblemIssues();

  for (const series of allSeries) {
    const key = problemKey(series);
    if (!key) continue;
    const issue = problemIssues.find((i) => sameKey(i.key, key));
    const title = issueTitle(series);
    const body = issueBody(series, key);
    if (!issue) {
      problemIssues.push(await issues.open(title, body, key));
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
      "id, publisher_series_code, indicators(name), regions(name), publishers(name), " +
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
      label: [row.indicators.name, row.regions?.name].filter(Boolean).join(", "),
      publisher: row.publishers.name,
      problem: check?.problem ?? null,
      problemSince: check?.problem_since ?? null,
      failedNights: check?.consecutive_failed_nights ?? 0,
      failureReason: check?.failure_reason ?? null,
      lastNewValueAt: check?.last_new_value_at ?? null,
      lastSuccessAt: check?.last_success_at ?? null,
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

/** The few calls the job makes to GitHub's REST API. */
class GitHubIssues {
  constructor(private readonly github: ProblemIssuesInput["github"]) {}

  private async call(method: string, path: string, body?: unknown): Promise<unknown> {
    const response = await this.github.fetch(`https://api.github.com/repos/${this.github.repository}${path}`, {
      method,
      headers: {
        authorization: `Bearer ${this.github.token}`,
        accept: "application/vnd.github+json",
        "x-github-api-version": "2022-11-28",
        ...(body === undefined ? {} : { "content-type": "application/json" }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (!response.ok) {
      await response.body?.cancel();
      throw new Error(`GitHub answered ${response.status} to ${method} ${path}.`);
    }
    return await response.json();
  }

  /** The issues this job opened, open or closed. Anyone can open an issue on a public repo: theirs are ignored. */
  async listProblemIssues(): Promise<Issue[]> {
    const found: Issue[] = [];
    for (let page = 1;; page++) {
      const listed = await this.call("GET", `/issues?state=all&per_page=100&page=${page}`) as {
        number: number;
        title: string;
        body: string | null;
        state: "open" | "closed";
        user: { type: string } | null;
        pull_request?: unknown;
      }[];
      for (const item of listed) {
        const key = item.body ? readMarker(item.body) : null;
        // The workflow's built-in token writes as a bot account; a person
        // cannot, so a copy of the hidden line in a person's issue is ignored.
        if (key && !item.pull_request && item.user?.type === "Bot") {
          found.push({ number: item.number, title: item.title, body: item.body ?? "", state: item.state, key });
        }
      }
      if (listed.length < 100) return found;
    }
  }

  async open(title: string, body: string, key: ProblemKey): Promise<Issue> {
    const created = await this.call("POST", "/issues", { title, body, assignees: [OWNER] }) as { number: number };
    return { number: created.number, title, body, state: "open", key };
  }

  async edit(
    number: number,
    changes: { title?: string; body?: string; state?: "closed"; state_reason?: "completed" },
  ): Promise<void> {
    await this.call("PATCH", `/issues/${number}`, changes);
  }

  async comment(number: number, body: string): Promise<void> {
    await this.call("POST", `/issues/${number}/comments`, { body });
  }
}
