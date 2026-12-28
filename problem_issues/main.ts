// The daily problem issues job's entry point, run by .github/workflows/problem-issues.yml.
// Reads Spock's status with the publishable key, which every Visitor's
// browser holds anyway, and writes issues with GitHub's built-in token: no
// key is stored for this job.
import { createClient } from "npm:@supabase/supabase-js@2.119.2";
import { updateFirstReportIssues } from "./first_report_issues.ts";
import { openOpeningIssues } from "./opening_issues.ts";
import { updateProblemIssues } from "./series_problem_issues.ts";
import { sendWeeklySummary } from "./weekly_summary.ts";

function setting(name: string): string {
  const value = Deno.env.get(name);
  if (!value) throw new Error(`${name} is not set (see .github/workflows/problem-issues.yml).`);
  return value;
}

const job = {
  status: createClient(setting("SUPABASE_URL"), setting("SUPABASE_PUBLISHABLE_KEY"), {
    auth: { persistSession: false },
  }),
  github: { repository: setting("GITHUB_REPOSITORY"), token: setting("GITHUB_TOKEN"), fetch },
};
await updateProblemIssues(job);
await updateFirstReportIssues(job);
await openOpeningIssues(job);
await sendWeeklySummary({ ...job, now: new Date() });
