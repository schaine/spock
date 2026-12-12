// The nightly collection: for each Series due tonight, ask its Publisher's
// collector for the values, then record the check in the database, which
// stores new values, replaces revised ones (ADR 0005: latest values only),
// writes the Update log and updates the check status in one transaction.
import type { SupabaseClient } from "npm:@supabase/supabase-js@2.119.2";
import { collectors } from "./collectors/index.ts";
import { type CollectorTools, type Observation, PublisherError, type SeriesToCollect } from "./collectors/collector.ts";
import { computations, type ComputedInput, type InputValues } from "./computed_series.ts";
import { runChecks } from "./checks.ts";

export interface NightlyRunInput extends CollectorTools {
  /** A database client with the collection's rights (the secret key). */
  db: SupabaseClient;
  now: Date;
  /** Milliseconds on a clock that only moves forward, to space a Publisher's requests. */
  clock: () => number;
  wait: (ms: number) => Promise<void>;
}

interface SeriesRow {
  id: number;
  publisher_code: string;
  publisher_series_code: string;
  publisher_options: Record<string, unknown>;
  /** Set for a Series computed by Spock: the Publisher figures it is computed from. */
  computed_from: ComputedInput[] | null;
  /** Set while the Series' figures come from a document, until the company's first machine-readable report. */
  entered_from: string | null;
  first_report_at: string | null;
  series_checks: { last_success_at: string | null } | null;
}

type Task = "collect" | "retry" | "nothing";

/**
 * Supabase Cron runs on UTC, so it calls the collection at both UTC times
 * that can be 23:30 or 05:30 in Paris (summer and winter time). Paris time
 * decides what each call does.
 */
function taskAt(now: Date): Task {
  const parisHour = Number(
    new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Paris", hour: "2-digit", hourCycle: "h23" }).format(now),
  );
  if (parisHour === 23) return "collect";
  if (parisHour === 5) return "retry";
  return "nothing";
}

/** At 05:30, a Series is collected again only if it has not succeeded since the evening before. */
const RETRY_WINDOW_MS = 12 * 60 * 60 * 1000;

function succeededTonight(series: SeriesRow, now: Date): boolean {
  const lastSuccess = series.series_checks?.last_success_at;
  return lastSuccess != null && now.getTime() - new Date(lastSuccess).getTime() < RETRY_WINDOW_MS;
}

export async function runNightlyCollection({ db, now, fetch, secret, clock, wait }: NightlyRunInput): Promise<void> {
  const task = taskAt(now);
  if (task === "nothing") return;

  const { data, error } = await db
    .from("series")
    .select(
      "id, publisher_code, publisher_series_code, publisher_options, computed_from, entered_from, first_report_at, " +
        "series_checks(last_success_at)",
    )
    .eq("status", "active")
    .order("id");
  if (error) throw error;

  // One fetch per Publisher, shared by all its Series, so its limit holds for the whole run.
  const fetches = new Map<string, typeof fetch>();
  const fetchFor = (publisher: string) => {
    if (!fetches.has(publisher)) {
      const limit = collectors[publisher]?.requestsPerMinute;
      fetches.set(publisher, limit ? pacedFetch(fetch, limit, clock, wait) : fetch);
    }
    return fetches.get(publisher)!;
  };

  for (const series of data as unknown as SeriesRow[]) {
    if (task === "retry" && succeededTonight(series, now)) continue;
    await checkSeries(db, series, now, (publisher) => ({ fetch: fetchFor(publisher), secret, now }));
  }

  // After the Series' own lines, so a first load reads "History loaded", then its Breaks.
  const { error: breaksError } = await db.rpc("log_new_breaks", { p_checked_at: now.toISOString() });
  if (breaksError) throw breaksError;

  // Last, once tonight's values, Revisions and Breaks are stored (spec #115).
  await runChecks(db, now);
}

/**
 * Starts each request at least 1/limit of a minute after the one before, so
 * no minute ever holds more than `requestsPerMinute` of them.
 */
function pacedFetch(
  fetch: typeof globalThis.fetch,
  requestsPerMinute: number,
  clock: () => number,
  wait: (ms: number) => Promise<void>,
): typeof globalThis.fetch {
  const gap = 60_000 / requestsPerMinute;
  let lastStart: number | null = null;
  return async (input, init) => {
    if (lastStart !== null) {
      const remaining = lastStart + gap - clock();
      if (remaining > 0) await wait(remaining);
    }
    lastStart = clock();
    return await fetch(input, init);
  };
}

function collect(
  publisher: string,
  series: SeriesToCollect,
  toolsFor: (publisher: string) => CollectorTools,
): Promise<Observation[]> {
  const collector = collectors[publisher];
  if (!collector) throw new Error(`No collector for the Publisher ${publisher}.`);
  return collector.collect(series, toolsFor(publisher));
}

/**
 * Computes a Series from its inputs' full histories, read tonight. An input
 * that cannot be read fails the whole check: a value is never computed from
 * part of its inputs.
 */
async function compute(
  publisherSeriesCode: string,
  inputs: ComputedInput[],
  awaitingFirstReport: boolean,
  toolsFor: (publisher: string) => CollectorTools,
): Promise<Observation[]> {
  const computation = computations[publisherSeriesCode];
  if (!computation) throw new Error(`No computation for ${publisherSeriesCode}.`);
  const values: InputValues = {};
  for (const input of inputs) {
    try {
      values[input.role] = await collect(
        input.publisher,
        { publisherSeriesCode: input.code, publisherOptions: input.options, awaitingFirstReport },
        toolsFor,
      );
    } catch (problem) {
      // The Owner needs to know which input failed; the public reason stays the Publisher's.
      const message = `Input ${input.role} (${input.code}): ${problem instanceof Error ? problem.message : problem}`;
      throw problem instanceof PublisherError ? new PublisherError(problem.problem, message) : new Error(message);
    }
  }
  return computation(values);
}

/** Storing failed after the Publisher answered. */
class StoringError extends Error {}

/** Checks one Series. A failure is recorded, never thrown, so it cannot stop the others. */
async function checkSeries(
  db: SupabaseClient,
  series: SeriesRow,
  now: Date,
  toolsFor: (publisher: string) => CollectorTools,
) {
  try {
    const awaitingFirstReport = series.entered_from !== null && series.first_report_at === null;
    const values = series.computed_from
      ? await compute(series.publisher_series_code, series.computed_from, awaitingFirstReport, toolsFor)
      : await collect(series.publisher_code, {
        publisherSeriesCode: series.publisher_series_code,
        publisherOptions: series.publisher_options,
        awaitingFirstReport,
      }, toolsFor);
    // The first machine-readable figures switch the Series to them (spec #15, story 16).
    const recording = awaitingFirstReport && values.length > 0
      ? "record_first_report_check"
      : "record_successful_check";
    const { error } = await db.rpc(recording, {
      p_series_id: series.id,
      p_values: values,
      p_checked_at: now.toISOString(),
    });
    if (error) throw new StoringError(`Storing the values failed: ${error.message}`);
  } catch (problem) {
    const message = problem instanceof Error ? problem.message : String(problem);
    // Only the kind leaves here for the public short reason; the database
    // writes its sentence from a fixed list.
    const reason = problem instanceof PublisherError
      ? problem.problem
      : problem instanceof StoringError
      ? { kind: "storing_failed" }
      : { kind: "unexpected_error" };
    const { error } = await db.rpc("record_failed_check", {
      p_series_id: series.id,
      p_error: message,
      p_reason_kind: reason.kind,
      p_status: "status" in reason ? reason.status : null,
      p_checked_at: now.toISOString(),
    });
    // Nothing more can be recorded: leave a trace in the function's logs.
    if (error) console.error(`Series ${series.id}: ${message}; recording the failure failed: ${error.message}`);
  }
}
