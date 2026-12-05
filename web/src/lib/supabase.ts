import { createClient, type SupabaseClient } from "@supabase/supabase-js";

// Spock's database, in Ireland (ADR 0003). Not a secret.
const SPOCK_DATABASE_URL = "https://bzvsfjrthsyepiurmmno.supabase.co";

let client: SupabaseClient | undefined;

/**
 * What any Visitor's browser may read (ADR 0002). The publishable key is
 * public by design; it comes from the build settings, and the tests point
 * both settings at the test database.
 */
export function visitorDatabase(): SupabaseClient {
  if (!client) {
    const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
    // Throwing here, inside a card's loading, shows "Couldn't load this chart"
    // instead of breaking the whole page.
    if (!key) throw new Error("The database's publishable key is not set (VITE_SUPABASE_PUBLISHABLE_KEY).");
    client = createClient(import.meta.env.VITE_SUPABASE_URL || SPOCK_DATABASE_URL, key, {
      auth: { persistSession: false, autoRefreshToken: false },
      // Each card retries once itself (TanStack Query), then offers "Reload data".
      db: { retry: false },
    });
  }
  return client;
}
