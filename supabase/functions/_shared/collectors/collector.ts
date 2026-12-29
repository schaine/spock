// The one interface every Publisher's collector follows. A later Publisher
// only adds a collector (and registers it in `collectors/index.ts`); storing,
// the Update log and check status are shared (see `nightly_collection.ts`).

/** What a collector needs to know about one Series. */
export interface SeriesToCollect {
  /** The Publisher's own label, such as `UNRATE` at FRED. */
  publisherSeriesCode: string;
  /** Extra request options, such as Eurostat filters, or how to read the answer, such as `multiplied_by` (FRED). */
  publisherOptions: Record<string, unknown>;
  /**
   * True while the company has filed no machine-readable report yet (its
   * figures come from a document, such as Anthropic's prospectus): the
   * Publisher not knowing the figure then means "not filed yet", not a failure.
   */
  awaitingFirstReport?: boolean;
}

/** One dated value, as the Publisher gives it today. */
export interface Observation {
  /** First day of the period, as `YYYY-MM-DD`. */
  period: string;
  value: number;
}

export interface CollectorTools {
  fetch: typeof fetch;
  /** When the run started, for a Publisher whose requests depend on the date (US Courts' files, BLS's years). */
  now: Date;
  /** Reads a private setting (an Edge Function secret), such as `FRED_API_KEY`. */
  secret: (name: string) => string | undefined;
}

/**
 * What went wrong at the Publisher. The run turns it into the public short
 * reason ("FRED answered 503"); any other error reads "unexpected error".
 * The sentences are written by `short_failure_reason` in the database
 * (latest version in supabase/migrations/20261227220000_publisher_closed_reason.sql):
 * a new kind goes there too.
 */
export type PublisherProblem =
  | { kind: "publisher_answered"; status: number }
  | { kind: "publisher_unreachable" }
  /** The Publisher itself says its service is closed for a while. */
  | { kind: "publisher_closed" }
  | { kind: "unexpected_answer" };

/** A failure at the Publisher. Its message is the private technical error. */
export class PublisherError extends Error {
  constructor(readonly problem: PublisherProblem, message: string) {
    super(message);
  }
}

export interface Collector {
  /**
   * The most requests the Publisher accepts per minute, if it sets a limit.
   * The run spaces this Publisher's requests evenly to stay within it.
   */
  requestsPerMinute?: number;
  /**
   * Returns every value the Publisher has for the Series. Periods without a
   * value are left out, never filled in. Throws a `PublisherError` when the
   * Publisher cannot be read; the error message must never contain a key.
   */
  collect(series: SeriesToCollect, tools: CollectorTools): Promise<Observation[]>;
}
