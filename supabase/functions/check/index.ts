// The nightly checks' Edge Function, called by Supabase Cron with the secret
// key ten minutes after each collection (see
// supabase/migrations/*_checks_own_call.sql). Apart from the collection, so
// that each has Supabase's limits per run (2 s of computing, 150 s in all on
// the free plan) to itself.
import { withSupabase } from "npm:@supabase/server@1.9.2";
import { runNightlyChecks } from "../_shared/checks.ts";

export default {
  fetch: withSupabase({ auth: "secret" }, async (_request, ctx) => {
    await runNightlyChecks({ db: ctx.supabaseAdmin, now: new Date() });
    return Response.json({ ok: true });
  }),
};
