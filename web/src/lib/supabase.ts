import { createClient, type SupabaseClient } from "@supabase/supabase-js";

// Spock's database, in Ireland (ADR 0003), and its publishable key. Both are
// public by design: every Visitor's browser holds them, and the key only
// lets Visitors read (ADR 0002). Keeping them here, not in Cloudflare's build
// settings, means every build and preview can load data with no setup.
const SPOCK_DATABASE_URL = "https://bzvsfjrthsyepiurmmno.supabase.co";
const SPOCK_PUBLISHABLE_KEY = "sb_publishable_U8awo5sSW_mZiiHzDu2aUQ_iDlc3f3P";

let client: SupabaseClient | undefined;

/** What any Visitor's browser may read. The browser tests point both settings at the test database. */
export function visitorDatabase(): SupabaseClient {
  client ??= createClient(
    import.meta.env.VITE_SUPABASE_URL || SPOCK_DATABASE_URL,
    import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || SPOCK_PUBLISHABLE_KEY,
    {
      auth: { persistSession: false, autoRefreshToken: false },
      // Each card retries once itself (TanStack Query), then offers "Reload data".
      db: { retry: false },
    },
  );
  return client;
}
