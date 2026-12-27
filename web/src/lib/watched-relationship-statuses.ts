// What the checks found for each Watched relationship in each Region (issue #152, ADR 0007, ADR 0009),
// read as any Visitor (ADR 0002) from the checks' tables (supabase/migrations/20261212180000_unusual_values.sql).
// Only Divergences and Patterns: Unusual values belong to the Data dashboard.
import { formatDay, formatPeriod } from "@/lib/format";
import { REGIONS, type Region } from "@/lib/indicator-data";
import { visitorDatabase } from "@/lib/supabase";
import { REGIONS_IN_INSIGHTS_ORDER } from "@/lib/watched-relationships";

/** How many of a Pattern's Indicators point the same way, out of those the Region has (GLOSSARY.md). */
export interface Breadth {
  pointing: number;
  outOf: number;
}

/** What the checks say of a Watched relationship in a Region, or of a pair of Regions for W8. Dates are ISO strings, so the page can carry them. */
export type WatchedRelationshipStatus =
  | {
      status: "open";
      kind: "divergence" | "pattern";
      /** The two Regions compared, for W8 only. */
      pair: [Region, Region] | null;
      /** The latest one, for a Pattern only. It shows in the Status grid and nowhere else (ADR 0007). */
      breadth: Breadth | null;
      openedPeriod: string;
      /** The factual sentence the checks wrote (ADR 0007). */
      sentence: string;
      /** "Found on [date], from today's figures", for one found on the checks' first run. */
      foundLabel: string | null;
    }
  | { status: "nothing_detected"; checkedAt: string }
  | { status: "too_little_history" }
  | { status: "missing_data" }
  | { status: "not_checked_yet" };

/** A Divergence or Pattern that is no longer Open, which stays on record (ADR 0007). */
export interface PastOpening {
  id: number;
  openedPeriod: string;
  /** Null for one that was marked before it ended. */
  endedPeriod: string | null;
  /** The factual sentence the checks wrote, ending with why it ended. */
  sentence: string;
  /** "Found on [date], from today's figures", for one found on the checks' first run. */
  foundLabel: string | null;
  /** "No longer met after the Revision of [date]", or after a change to the checks. */
  noLongerMetMark: string | null;
}

export interface WatchedRelationshipStatuses {
  /** When the checks last ran, or null before their first run. */
  checksRanAt: string | null;
  /** Keyed by `statusKey`; a missing key reads "Not checked yet". */
  byRelationshipAndRegion: Record<string, WatchedRelationshipStatus[]>;
  /** Newest first, keyed by `statusKey`; a missing key has none. */
  pastByRelationshipAndRegion: Record<string, PastOpening[]>;
}

const statusKey = (relationship: number, region: Region) => `${relationship}-${region}`;

/**
 * The status of a Watched relationship in a Region: always exactly one, except for W8, which has one for each pair
 * of Regions with an Open Divergence. W8's and W9's are the same whatever the Region.
 */
export function statusesOf(statuses: WatchedRelationshipStatuses, relationship: number, region: Region): WatchedRelationshipStatus[] {
  return statuses.byRelationshipAndRegion[statusKey(relationship, region)] ?? [{ status: "not_checked_yet" }];
}

/** The Divergences or Patterns of a Watched relationship that are no longer Open in a Region, newest first. */
export function pastOf(statuses: WatchedRelationshipStatuses, relationship: number, region: Region): PastOpening[] {
  return statuses.pastByRelationshipAndRegion[statusKey(relationship, region)] ?? [];
}

/** When a past one opened and ended: "Jan 2025 to Jun 2025", or "Opened Jan 2025" for one that never ended. */
export function pastDates({ openedPeriod, endedPeriod }: PastOpening): string {
  const opened = formatPeriod(new Date(openedPeriod), "monthly");
  return endedPeriod === null ? `Opened ${opened}` : `${opened} to ${formatPeriod(new Date(endedPeriod), "monthly")}`;
}

/** A status in full words: "Divergence detected", with "US against FR" (W8) and "since Apr 2026" apart for an Open one. */
export function statusWords(status: WatchedRelationshipStatus): { words: string; pair?: string; since?: string } {
  switch (status.status) {
    case "open":
      return {
        words: status.kind === "divergence" ? "Divergence detected" : "Pattern detected",
        pair: status.pair?.join(" against "),
        since: `since ${formatPeriod(new Date(status.openedPeriod), "monthly")}`,
      };
    case "nothing_detected":
      return { words: "Nothing detected" };
    case "too_little_history":
      return { words: "Too little history to check yet" };
    case "missing_data":
      return { words: "Not checked: missing data" };
    case "not_checked_yet":
      return { words: "Not checked yet" };
  }
}

/** A Breadth in words, for a Visitor who cannot see its level: "3 of 4 Indicators". */
export const breadthWords = ({ pointing, outOf }: Breadth) => `${pointing} of ${outOf} Indicators`;

/** A status in the few characters a phone's cell has room for. */
export function shortStatusWords(status: WatchedRelationshipStatus): string {
  if (status.status === "open") {
    if (status.kind === "divergence") return "Divergence";
    return status.breadth ? `Pattern ${status.breadth.pointing}/${status.breadth.outOf}` : "Pattern";
  }
  return status.status === "nothing_detected" ? "—" : "n/a";
}

/** The day a moment fell on in Paris, where the checks run: "4 Dec 2026". */
export const checkedDay = (moment: string) => formatDay(new Date(moment));

/** Pairs of Regions in the order of the columns: US against FR, US against EU, FR against EU. */
function pairOrder(status: WatchedRelationshipStatus): number {
  if (status.status !== "open" || !status.pair) return 0;
  const [first, second] = status.pair.map((region) => REGIONS_IN_INSIGHTS_ORDER.indexOf(region));
  return first * REGIONS_IN_INSIGHTS_ORDER.length + second;
}

interface CheckStatusRow {
  kind: "unusual_value" | "divergence" | "pattern";
  watched_relationship_number: number | null;
  region_code: Region | null;
  /** W8 only: the Region compared with region_code. Missing before the database has the column. */
  compared_region_code?: Region | null;
  status: "checked" | "too_little_history" | "missing_data";
  checked_at: string;
}

interface OpeningRow {
  id: number;
  kind: "divergence" | "pattern";
  watched_relationship_number: number;
  region_code: Region | null;
  compared_region_code?: Region | null;
  opened_period: string;
  ended_period: string | null;
  no_longer_met_on: string | null;
  no_longer_met_mark: string | null;
  sentence: string;
  label: string | null;
  /** A Pattern's Breadth on each period it changed, with any corrected later, in no set order; none for a Divergence. */
  breadths: { period: string; pointing: number; out_of: number; found_on: string }[];
}

/** The Breadth of the latest period it changed, as the checks last found it, or null when none is recorded. */
function latestBreadth(breadths: OpeningRow["breadths"]): Breadth | null {
  if (breadths.length === 0) return null;
  // ISO dates, so they compare as text.
  const latest = breadths.reduce((a, b) => (b.period + b.found_on > a.period + a.found_on ? b : a));
  return { pointing: latest.pointing, outOf: latest.out_of };
}

/**
 * The status of each Watched relationship in each Region, and its past Divergences or Patterns. An Open one wins
 * over the check status; one that is no longer Open goes to the past instead. A worldwide row (no Region) counts for
 * every Region. So does the status of a pair of Regions (W8), which is about the comparison, not the Region chosen
 * (ADR 0009); a pair's past Divergences count for its two Regions only (#154).
 */
export async function loadWatchedRelationshipStatuses(): Promise<WatchedRelationshipStatuses> {
  const db = visitorDatabase();
  const [checks, openings] = await Promise.all([
    // Every kind, Unusual values included, so that "Checked [date]" is the last run of the checks, whatever they judged.
    db
      .from("check_status")
      // Every column, so that a build published before its migration still reads the rows (#178).
      .select("*")
      .overrideTypes<CheckStatusRow[], { merge: false }>(),
    db
      .from("openings")
      .select("*, breadths(period, pointing, out_of, found_on)")
      .in("kind", ["divergence", "pattern"])
      .order("opened_period", { ascending: false })
      .overrideTypes<OpeningRow[], { merge: false }>(),
  ]);
  if (checks.error) throw checks.error;
  if (openings.error) throw openings.error;

  const byRelationshipAndRegion: Record<string, WatchedRelationshipStatus[]> = {};
  const pairOf = (row: Pick<CheckStatusRow, "region_code" | "compared_region_code">): [Region, Region] | null =>
    row.region_code && row.compared_region_code ? [row.region_code, row.compared_region_code] : null;
  const regionsWithStatus = (row: Pick<CheckStatusRow, "region_code" | "compared_region_code">) =>
    row.region_code === null || pairOf(row) ? REGIONS : [row.region_code];
  // Of the pairs of Regions, the one checked furthest wins: written last.
  const rank = { missing_data: 0, too_little_history: 1, checked: 2 };
  for (const row of [...checks.data].sort((a, b) => rank[a.status] - rank[b.status])) {
    if (row.kind === "unusual_value" || row.watched_relationship_number === null) continue;
    const status: WatchedRelationshipStatus =
      row.status === "checked" ? { status: "nothing_detected", checkedAt: row.checked_at } : { status: row.status };
    for (const region of regionsWithStatus(row)) {
      byRelationshipAndRegion[statusKey(row.watched_relationship_number, region)] = [status];
    }
  }
  const pastByRelationshipAndRegion: Record<string, PastOpening[]> = {};
  // Newest first, so that of two Open at once on the same subject the oldest is written last: the one open the
  // longest gives the "since" date. Pairs of Regions are separate subjects, kept side by side.
  for (const row of openings.data) {
    // One a Revision or a change to the checks no longer opens stays on record, but is not Open (ADR 0007).
    const isOpen = row.ended_period === null && row.no_longer_met_on === null;
    const pair = pairOf(row);
    if (!isOpen) {
      for (const region of pair ?? regionsWithStatus(row)) {
        (pastByRelationshipAndRegion[statusKey(row.watched_relationship_number, region)] ??= []).push({
          id: row.id,
          openedPeriod: row.opened_period,
          endedPeriod: row.ended_period,
          sentence: row.sentence,
          foundLabel: row.label,
          noLongerMetMark: row.no_longer_met_mark,
        });
      }
      continue;
    }
    const open: WatchedRelationshipStatus = {
      status: "open",
      kind: row.kind,
      pair,
      breadth: latestBreadth(row.breadths),
      openedPeriod: row.opened_period,
      sentence: row.sentence,
      foundLabel: row.label,
    };
    for (const region of regionsWithStatus(row)) {
      const key = statusKey(row.watched_relationship_number, region);
      const otherPairs = (byRelationshipAndRegion[key] ?? []).filter(
        (s) => s.status === "open" && s.pair?.join() !== pair?.join(),
      );
      byRelationshipAndRegion[key] = [...otherPairs, open].sort((a, b) => pairOrder(a) - pairOrder(b));
    }
  }

  const lastRun = checks.data.reduce<string | null>(
    (latest, row) => (latest === null || new Date(row.checked_at) > new Date(latest) ? row.checked_at : latest),
    null,
  );
  return { checksRanAt: lastRun, byRelationshipAndRegion, pastByRelationshipAndRegion };
}
