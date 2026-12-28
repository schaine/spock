// An Indicator's Series sorted into breakdowns (industries, occupations, types of
// investment) and frequencies (spec #71, stories 47 to 50; issue #85). A card
// draws each Region's default Series; the large view lets a Visitor pick the group
// and, where both exist, the frequency.
import type { Frequency } from "@/lib/format";
import { REGIONS, type Region } from "@/lib/indicator-data";

/** A Series as the Data dashboard reads it. */
export interface ShownSeries {
  id: number;
  indicator_number: number;
  /** Null for a company's Series, tied to no Region. */
  region_code: Region | null;
  name: string | null;
  frequency: Frequency;
}

/** The two frequencies a Visitor can switch between where a Series comes in both (story 50). */
export const SWITCHABLE_FREQUENCIES = ["monthly", "quarterly"] as const;
export type SwitchableFrequency = (typeof SWITCHABLE_FREQUENCIES)[number];
export const isSwitchableFrequency = (value: unknown): value is SwitchableFrequency =>
  SWITCHABLE_FREQUENCIES.some((f) => f === value);

/** One choice of the breakdown dropdown: the total (group null) or one group. */
export interface Breakdown {
  group: string | null;
  /** On screen: "Total", "Publishing, broadcasting and content". */
  label: string;
  /** In the address: "total", "publishing-broadcasting-and-content". */
  slug: string;
}

// A Series that comes both monthly and quarterly is named after its frequency
// ("quarterly", "information and communication, monthly"): stripping it gives
// the group it belongs to, null for the Indicator's main Series.
const FREQUENCY_IN_NAME = /(?:^|, )(?:monthly|quarterly)$/;
const withoutFrequency = (s: ShownSeries) => s.name?.replace(FREQUENCY_IN_NAME, "") || null;

/** Lower case words joined by hyphens: "Publishing, broadcasting and content" → "publishing-broadcasting-and-content". */
export const slugOf = (words: string) =>
  words
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

/**
 * Each Series' group in its Region, null for the total. Where a Region has no unnamed Series but its
 * first one names what the others break down ("vacancy rate", then "vacancy rate, publishing, …":
 * the EU counts job openings as a rate, not a number), that first one is the Region's total and the
 * others belong to the group after the comma, as in the other Regions.
 */
function groupsOf(series: ShownSeries[]): Map<number, string | null> {
  const groups = new Map<number, string | null>();
  for (const region of REGIONS) {
    const inRegion = series.filter((s) => s.region_code === region).sort((a, b) => a.id - b.id);
    const named = inRegion.map((s) => ({ id: s.id, group: withoutFrequency(s) }));
    const first = named[0]?.group;
    const totalNamed =
      first && named.every((s) => s.group !== null) && named.some((s) => s.group?.startsWith(`${first}, `)) ? first : null;
    for (const { id, group } of named) {
      if (totalNamed && group === totalNamed) groups.set(id, null);
      else if (totalNamed && group?.startsWith(`${totalNamed}, `)) groups.set(id, group.slice(totalNamed.length + 2));
      else groups.set(id, group);
    }
  }
  return groups;
}

/** The quarterly Series where a group comes in both frequencies (story 50), unless the Visitor chose another. */
function seriesOfFrequency(inGroup: ShownSeries[], frequency: SwitchableFrequency): ShownSeries | undefined {
  return inGroup.find((s) => s.frequency === frequency) ?? inGroup.find((s) => s.frequency === "quarterly") ?? inGroup[0];
}

/**
 * The Series a card draws in each Region: the total, or the Region's first group in the research
 * note's order where there is none (the lowest id: Series were entered in that order).
 */
export function cardSeries(series: ShownSeries[]): number[] {
  const groups = groupsOf(series);
  return REGIONS.flatMap((region) => {
    const inRegion = series.filter((s) => s.region_code === region).sort((a, b) => a.id - b.id);
    if (inRegion.length === 0) return [];
    const group = inRegion.some((s) => groups.get(s.id) === null) ? null : groups.get(inRegion[0].id);
    const chosen = seriesOfFrequency(
      inRegion.filter((s) => groups.get(s.id) === group),
      "quarterly",
    );
    return chosen ? [chosen.id] : [];
  });
}

/**
 * A company Indicator's Series, tied to no Region (spec #71, stories 53 and 54): its cards and its large view
 * draw them all, one line each. Empty for the other Indicators.
 */
export const companySeries = (series: ShownSeries[]): number[] => series.filter((s) => s.region_code === null).map((s) => s.id);

/**
 * The group a card compares with All regions where the Regions' first groups answer different questions, by
 * Indicator number: consumer confidence, which the United States has no Series for (Owner, 2026-12-28).
 */
const COMPARED_GROUP: Record<number, string> = { 14: "confidence" };

/** The Series a card draws with All regions: a Region without the compared group draws none. */
export function comparedCardSeries(series: ShownSeries[]): number[] {
  const drawn = cardSeries(series);
  const compared = COMPARED_GROUP[series[0]?.indicator_number];
  if (!compared) return drawn;
  const groups = groupsOf(series);
  return drawn.filter((id) => groups.get(id) === compared);
}

/**
 * What a total adds up, named in the dropdown: "All industries". Every Indicator whose breakdown has a
 * total is broken down by industry (unemployment, job openings, business failures and creations, firms
 * using AI); the others (occupations, investment types, survey questions) have no total. A new kind
 * of breakdown with a total needs its own words here.
 */
const TOTAL_LABELS: Record<number, string> = {
  1: "All industries",
  3: "All industries",
  15: "All industries",
  16: "All industries",
  22: "All industries",
};
const totalLabel = (series: ShownSeries[]) => TOTAL_LABELS[series[0]?.indicator_number] ?? "Total";

const capitalised = (words: string) => words.charAt(0).toUpperCase() + words.slice(1);

/**
 * The breakdown dropdown's choices: the total first where any Region has one, then each group in
 * alphabetical order; the large view starts on the first (story 48). A group in only some Regions is
 * still offered (story 49).
 */
export function breakdownsOf(series: ShownSeries[]): Breakdown[] {
  const groups = groupsOf(series);
  const unique = [...new Set(series.map((s) => groups.get(s.id) ?? null))];
  // The total first, then the groups in alphabetical order (Owner, 2026-12-11).
  const sorted = unique.sort((a, b) =>
    a === null ? -1 : b === null ? 1 : a.localeCompare(b, "en", { sensitivity: "base" }),
  );
  return sorted.map((group) =>
    group === null
      ? { group, label: totalLabel(series), slug: "total" }
      : { group, label: capitalised(group), slug: slugOf(group) },
  );
}

/** The Series of one breakdown in one Region, in the research note's order. */
function inBreakdown(series: ShownSeries[], breakdown: Breakdown, region: Region): ShownSeries[] {
  const groups = groupsOf(series);
  return series
    .filter((s) => s.region_code === region && groups.get(s.id) === breakdown.group)
    .sort((a, b) => a.id - b.id);
}

/** What the large view draws for a breakdown: one Series per Region that has the group (story 49). */
export function seriesForBreakdown(series: ShownSeries[], breakdown: Breakdown, frequency: SwitchableFrequency): number[] {
  return REGIONS.flatMap((region) => {
    const chosen = seriesOfFrequency(inBreakdown(series, breakdown, region), frequency);
    return chosen ? [chosen.id] : [];
  });
}

/** The Regions that have this breakdown both monthly and quarterly, where the Visitor can switch (story 50). */
export function regionsWithBothFrequencies(series: ShownSeries[], breakdown: Breakdown): Region[] {
  return REGIONS.filter((region) => {
    const inGroup = inBreakdown(series, breakdown, region);
    return SWITCHABLE_FREQUENCIES.every((f) => inGroup.some((s) => s.frequency === f));
  });
}
