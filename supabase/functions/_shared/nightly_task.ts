// Which of the two nightly times a call of Supabase Cron falls at, shared by
// the collection (23:30 and 05:30 in Paris) and the checks (ten minutes later).

export type NightlyTask = "collect" | "retry" | "nothing";

/**
 * Supabase Cron runs on UTC, so it calls each function at both UTC times
 * that can be the evening's or the retry's in Paris (summer and winter
 * time). Paris time decides what each call does.
 */
export function taskAt(now: Date): NightlyTask {
  const parisHour = Number(
    new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Paris", hour: "2-digit", hourCycle: "h23" }).format(now),
  );
  if (parisHour === 23) return "collect";
  if (parisHour === 5) return "retry";
  return "nothing";
}
