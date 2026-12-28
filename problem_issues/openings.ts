// What the two kinds of Owner's notices share: an issue per opening
// (opening_issues.ts) and the weekly summary (weekly_summary.ts).

/** An Unusual value, a Divergence or a Pattern, as any Visitor reads it. */
export interface Opening {
  kind: keyof typeof KIND_NAMES;
  /** The day in Paris the nightly run found it. */
  found_on: string;
  sentence: string;
  /** "No longer met after the Revision of [date]". */
  no_longer_met_mark: string | null;
}

export const KIND_NAMES = { unusual_value: "Unusual value", divergence: "Divergence", pattern: "Pattern" };

export const NEVER_CLOSED = "Spock never closes this issue: close it once you have read it.";
