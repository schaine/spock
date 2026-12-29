// The issue that tells the Owner the nightly checks did not finish. Without
// it, checks cut off by Supabase would go missing in silence: what they had
// not found yet simply never shows. Run by the morning issues job. One issue
// per interruption, closed with a comment once the checks finish again.
import type { SupabaseClient } from "npm:@supabase/supabase-js@2.119.2";
import { parisDate } from "./dates.ts";
import { type GitHub, GitHubIssues } from "./github.ts";

export interface UnfinishedChecksInput {
  /** A database client with a Visitor's rights (the publishable key). */
  status: SupabaseClient;
  github: GitHub;
  now: Date;
}

/**
 * The checks run at 23:40 and 05:40 in Paris, and this job after 06:00: with
 * both missed, the last to finish is more than 24 hours old; with one
 * finished, never, even when the Owner starts the job by hand later that day.
 */
const TOO_OLD_MS = 24 * 60 * 60 * 1000;

const TITLE = "The nightly checks did not finish";

export async function updateUnfinishedChecksIssue({ status, github, now }: UnfinishedChecksInput): Promise<void> {
  const lastFinished = await lastFinishedChecks(status);
  const unfinished = lastFinished === null || now.getTime() - Date.parse(lastFinished) > TOO_OLD_MS;
  const current = marker(lastFinished);

  const issues = new GitHubIssues(github);
  const existing = (await issues.listJobIssues()).filter((i) => i.body.includes(MARKER_START));
  // One the Owner closed while the checks still do not finish is not opened again.
  if (unfinished && !existing.some((i) => i.body.includes(current))) {
    await issues.open(TITLE, issueBody(lastFinished));
  }
  for (const issue of existing.filter((i) => i.state === "open" && !i.body.includes(current))) {
    await issues.comment(issue.number, `Back to normal: the checks finished on ${parisDate(lastFinished!)}.`);
    await issues.edit(issue.number, { state: "closed", state_reason: "completed" });
  }
}

/** When the last checks that finished ran: they write every check status at once, last. */
async function lastFinishedChecks(db: SupabaseClient): Promise<string | null> {
  const { data, error } = await db.from("check_status").select("checked_at")
    .order("checked_at", { ascending: false }).limit(1);
  if (error) throw new Error(`Reading Spock's check status failed: ${error.message}`);
  return data.length > 0 ? new Date(data[0].checked_at).toISOString() : null;
}

function issueBody(lastFinished: string | null): string {
  return [
    "Spock's checks for Unusual values, Divergences and Patterns did not finish last night, neither in the evening " +
    "nor at the early morning retry.",
    "",
    `- **Last finished:** ${lastFinished ? parisDate(lastFinished) : "never"}`,
    "",
    "Until they finish, something new may be missing from the Insights dashboard. Nothing already recorded is lost.",
    "",
    "**What to do:** ask an agent session to look into this issue. It is closed with a comment once the checks " +
    "finish again.",
    "",
    "For the agent: read the logs of the `check` Edge Function in Supabase. The shutdown reason says which limit " +
    "stopped it: `CPUTime` (2 s of computing) or `WallClockTime` (150 s in all).",
    "",
    marker(lastFinished),
  ].join("\n");
}

const MARKER_START = "<!-- spock-unfinished-checks ";

/** A hidden line that lets the job find the issue of an interruption again. */
const marker = (lastFinished: string | null) => `${MARKER_START}last=${lastFinished ?? "never"} -->`;
