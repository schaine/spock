// The Owner's weekly summary (ADR 0007; spec #115, stories 63 to 65; ticket
// #121): every Monday, one issue listing what opened and what ended from
// Monday to Sunday just ended, sent even when nothing did, so the Owner knows
// the checks run. Run by the morning issues job. It reads the openings as any
// Visitor can. Once sent, a summary is never edited, closed or sent again.
import type { SupabaseClient } from "npm:@supabase/supabase-js@2.119.2";
import { parisDate } from "./dates.ts";
import { type GitHub, GitHubIssues } from "./github.ts";
import { KIND_NAMES } from "./opening_issues.ts";

export interface WeeklySummaryInput {
  /** A database client with a Visitor's rights (the publishable key). */
  status: SupabaseClient;
  github: GitHub;
  now: Date;
}

/** A week's first and last days in Paris, such as 2026-11-23 and 2026-11-29. */
interface Week {
  monday: string;
  sunday: string;
}

interface Opening {
  kind: keyof typeof KIND_NAMES;
  found_on: string;
  found_on_first_run: boolean;
  no_longer_open_on: string | null;
  sentence: string;
  no_longer_met_mark: string | null;
}

export async function sendWeeklySummary({ status, github, now }: WeeklySummaryInput): Promise<void> {
  const week = weekJustEnded(now);
  if (!week) return;
  const issues = new GitHubIssues(github);
  if ((await issues.listJobIssues()).some((i) => i.body.includes(marker(week)))) return;

  const title = `Weekly summary: ${parisDate(week.monday)} to ${parisDate(week.sunday)}`;
  const opened = (await readWeek(status, "found_on", week)).filter((o) => !o.found_on_first_run);
  // What the first run found already ended is the past, not this week's news.
  const ended = (await readWeek(status, "no_longer_open_on", week))
    .filter((o) => !(o.found_on_first_run && o.no_longer_open_on === o.found_on));
  await issues.open(title, summaryBody(opened, ended, await lastChecked(status), week));
}

/** The week that ended yesterday, or null when today is not a Monday in Paris, where the nightly run's day is counted. */
function weekJustEnded(now: Date): Week | null {
  const today = new Date(new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" }).format(now));
  if (today.getUTCDay() !== 1) return null;
  const daysAgo = (days: number) => new Date(today.getTime() - days * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  return { monday: daysAgo(7), sunday: daysAgo(1) };
}

async function readWeek(db: SupabaseClient, day: "found_on" | "no_longer_open_on", week: Week): Promise<Opening[]> {
  const { data, error } = await db
    .from("openings")
    .select("kind, found_on, found_on_first_run, no_longer_open_on, sentence, no_longer_met_mark")
    .gte(day, week.monday)
    .lte(day, week.sunday)
    .order("id");
  if (error) throw new Error(`Reading Spock's openings failed: ${error.message}`);
  return data as Opening[];
}

/** The moment the checks last ran, so that a week without news is not taken for a week without checks. */
async function lastChecked(db: SupabaseClient): Promise<string | null> {
  const { data, error } = await db.from("check_status").select("checked_at")
    .order("checked_at", { ascending: false }).limit(1).maybeSingle();
  if (error) throw new Error(`Reading Spock's check status failed: ${error.message}`);
  return data?.checked_at ?? null;
}

function summaryBody(opened: Opening[], ended: Opening[], checkedAt: string | null, week: Week): string {
  const section = (heading: string, openings: Opening[]) => [
    `### ${heading}`,
    "",
    ...(openings.length === 0 ? ["Nothing this week."] : openings.map(line)),
    "",
  ];
  return [
    ...(opened.length + ended.length === 0
      ? ["Nothing opened or ended this week.", ""]
      : [...section("Opened", opened), ...section("Ended", ended)]),
    checkedAt ? `Spock's checks last ran on ${parisDate(checkedAt)}.` : "Spock's checks have not run yet.",
    "",
    "Spock never closes this issue: close it once you have read it.",
    "",
    marker(week),
  ].join("\n");
}

function line({ kind, sentence, no_longer_met_mark }: Opening): string {
  return `- **${KIND_NAMES[kind]}.** ${sentence}${no_longer_met_mark ? ` ${no_longer_met_mark}.` : ""}`;
}

/** A hidden line that lets the job see that a week's summary was sent. */
function marker({ monday }: Week): string {
  return `<!-- spock-weekly-summary week=${monday} -->`;
}
