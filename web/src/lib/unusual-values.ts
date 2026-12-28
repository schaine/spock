// The Open Unusual values of one Indicator (issue #199, ADR 0007), read as any Visitor (ADR 0002) from the checks'
// table (supabase/migrations/20261212180000_unusual_values.sql). Only the Data dashboard shows them.
import { formatPeriod, type Frequency } from "@/lib/format";
import type { Region, RegionChoice } from "@/lib/indicator-data";
import { visitorDatabase } from "@/lib/supabase";
import { REGIONS_IN_INSIGHTS_ORDER } from "@/lib/watched-relationships";

export interface UnusualValue {
  /** Null for a worldwide Indicator's. */
  region: Region | null;
  /** The release that opened it, as Visitors read it: "Sep 2026", "Q2 2026", "2025". */
  opened: string;
  /** The factual sentence the checks wrote (ADR 0007). */
  sentence: string;
  /** "Found on [date], from today's figures", for one found on the checks' first run. */
  foundLabel: string | null;
}

interface OpeningRow {
  region_code: Region | null;
  opened_period: string;
  sentence: string;
  label: string | null;
  /** The Series the checks judge, one per Region. */
  indicators: { series: { region_code: Region | null; frequency: Frequency }[] };
}

/** The period in the words of the figures judged; the checks average anything faster than monthly by month (ADR 0007). */
function openedWords(row: OpeningRow): string {
  const judged = row.indicators.series.find((s) => s.region_code === row.region_code)?.frequency;
  return formatPeriod(new Date(row.opened_period), judged === "quarterly" || judged === "yearly" ? judged : "monthly");
}

/**
 * An Indicator's Open Unusual values for the Region chosen, at most one per Region, in the order US, FR, EU.
 * A worldwide one counts whatever the Region.
 */
export async function loadOpenUnusualValues(indicator: number, regionChoice: RegionChoice): Promise<UnusualValue[]> {
  const rows = await visitorDatabase()
    .from("openings")
    .select("region_code, opened_period, sentence, label, indicators(series(region_code, frequency))")
    .eq("indicators.series.judged", true)
    .eq("kind", "unusual_value")
    .eq("indicator_number", indicator)
    // One a Revision or a change to the checks no longer opens stays on record, but is not Open (ADR 0007).
    .is("ended_period", null)
    .is("no_longer_met_on", null)
    .order("opened_period")
    .overrideTypes<OpeningRow[], { merge: false }>();
  if (rows.error) throw rows.error;
  return [null, ...REGIONS_IN_INSIGHTS_ORDER].flatMap((region) => {
    if (region !== null && regionChoice !== "All regions" && region !== regionChoice) return [];
    // Of two Open at once in a Region, the one open the longest, as in the Status grid.
    const row = rows.data.find((r) => r.region_code === region);
    return row ? [{ region, opened: openedWords(row), sentence: row.sentence, foundLabel: row.label }] : [];
  });
}
