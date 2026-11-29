// The daily alert job's entry point, run by .github/workflows/alerts.yml.
// Reads Spock's status with the publishable key, which every Visitor's
// browser holds anyway, and writes issues with GitHub's built-in token: no
// key is stored for this job.
import { createClient } from "npm:@supabase/supabase-js@2.119.2";
import { sendSeriesAlerts } from "./series_alerts.ts";

function setting(name: string): string {
  const value = Deno.env.get(name);
  if (!value) throw new Error(`${name} is not set (see .github/workflows/alerts.yml).`);
  return value;
}

await sendSeriesAlerts({
  status: createClient(setting("SUPABASE_URL"), setting("SUPABASE_PUBLISHABLE_KEY"), {
    auth: { persistSession: false },
  }),
  github: { repository: setting("GITHUB_REPOSITORY"), token: setting("GITHUB_TOKEN"), fetch },
});
