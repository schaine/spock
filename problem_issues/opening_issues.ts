// One issue for the Owner per new Unusual value, Divergence or Pattern (ADR
// 0007; spec #115, stories 59 to 62; ticket #121). Run by the morning issues
// job. It reads the openings as any Visitor can. An issue says what Spock
// found that day: it is never edited, closed or opened again by the job.
import type { SupabaseClient } from "npm:@supabase/supabase-js@2.119.2";
import { parisDate } from "./dates.ts";
import { type GitHub, GitHubIssues } from "./github.ts";

export interface OpeningIssuesInput {
  /** A database client with a Visitor's rights (the publishable key). */
  status: SupabaseClient;
  github: GitHub;
}

export const KIND_NAMES = { unusual_value: "Unusual value", divergence: "Divergence", pattern: "Pattern" };

interface Opening {
  id: number;
  kind: keyof typeof KIND_NAMES;
  found_on: string;
  sentence: string;
  /** "No longer met after the Revision of [date]", if it already is when its issue opens. */
  no_longer_met_mark: string | null;
}

export async function openOpeningIssues({ status, github }: OpeningIssuesInput): Promise<void> {
  // The newest first: the API returns at most 1,000 rows, and the older ones have had their issue.
  const { data, error } = await status
    .from("openings")
    .select("id, kind, found_on, sentence, no_longer_met_mark")
    .eq("found_on_first_run", false)
    .order("id", { ascending: false });
  if (error) throw new Error(`Reading Spock's openings failed: ${error.message}`);
  if (data.length === 0) return;

  const issues = new GitHubIssues(github);
  const notified = new Set((await issues.listJobIssues()).map((i) => readMarker(i.body)));
  for (const opening of (data as Opening[]).reverse()) {
    if (!notified.has(opening.id)) await issues.open(issueTitle(opening), issueBody(opening));
  }
}

/** "Unusual value: Unemployment rate, United States": every sentence starts with its subject, then a colon. */
function issueTitle({ kind, sentence }: Opening): string {
  return `${KIND_NAMES[kind]}: ${sentence.split(": ")[0]}`;
}

function issueBody(opening: Opening): string {
  return [
    opening.sentence,
    "",
    `- **Found on:** ${parisDate(opening.found_on)}`,
    ...(opening.no_longer_met_mark ? [`- **Since then:** ${opening.no_longer_met_mark}`] : []),
    "",
    "Spock never closes this issue: close it once you have read it.",
    "",
    marker(opening.id),
  ].join("\n");
}

/** A hidden line that lets the job find the issue of an opening again. */
function marker(id: number): string {
  return `<!-- spock-opening id=${id} -->`;
}

function readMarker(body: string): number | null {
  const found = body.match(/<!-- spock-opening id=(\d+) -->/);
  return found ? Number(found[1]) : null;
}
