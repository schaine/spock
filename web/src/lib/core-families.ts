// Which Indicator cards each Core family tab of the Data dashboard shows, and
// which Series each card draws in each Region (spec #71, stories 1 to 3, 7,
// 50 and 52; ticket #78), read as any Visitor (ADR 0002).
import type { Frequency } from "@/lib/format";
import type { Timing } from "@/lib/indicator-notes";
import { REGIONS, type Region } from "@/lib/indicator-data";
import { visitorDatabase } from "@/lib/supabase";

/** The Core families in priority order, with their short tab name and their name in the address. */
export const CORE_FAMILIES = [
  { slug: "jobs", tab: "Jobs", name: "Jobs and labour markets" },
  { slug: "wages-and-productivity", tab: "Wages & productivity", name: "Productivity, wages and income distribution" },
  { slug: "households", tab: "Households", name: "Household income and consumption" },
  { slug: "finance-and-failures", tab: "Finance & failures", name: "Financial conditions and business failures" },
  { slug: "ai-investment", tab: "AI investment", name: "AI investment and technological adoption" },
] as const;

export type CoreFamilySlug = (typeof CORE_FAMILIES)[number]["slug"];

export const isCoreFamily = (value: unknown): value is CoreFamilySlug => CORE_FAMILIES.some((f) => f.slug === value);

/** One Indicator card: the Indicator, and the Series it draws. */
export interface DashboardCard {
  number: number;
  name: string;
  /** Whether the Indicator is Leading or Lagging, for its "i" panel. */
  timing: Timing;
  /** The ids of the Series the card draws, one per Region at most. */
  seriesIds: number[];
}

/** The cards of each Core family, in the order of the research note (the Indicators' numbers). */
export type DataDashboardCards = Record<CoreFamilySlug, DashboardCard[]>;

interface SeriesRow {
  id: number;
  indicator_number: number;
  region_code: Region | null;
  name: string | null;
  frequency: Frequency;
  for_watched_relationships_only?: boolean;
}

// A Series that comes both monthly and quarterly is named after its frequency
// ("quarterly", "information and communication, monthly"): stripping it gives
// the group it belongs to, null for the Indicator's main Series.
const FREQUENCY_IN_NAME = /(?:^|, )(?:monthly|quarterly)$/;
const groupOf = (s: SeriesRow) => s.name?.replace(FREQUENCY_IN_NAME, "") || null;

/**
 * The Series a card draws in one Region: the main Series (no name), or the first group in the
 * research note's order where there is none (the lowest id: Series were entered in that order);
 * the quarterly one where the group comes both monthly and quarterly.
 */
function seriesShown(inRegion: SeriesRow[]): SeriesRow | undefined {
  const byOrder = [...inRegion].sort((a, b) => a.id - b.id);
  if (byOrder.length === 0) return undefined;
  const main = byOrder.find((s) => groupOf(s) === null);
  const group = main ? null : groupOf(byOrder[0]);
  const inGroup = byOrder.filter((s) => groupOf(s) === group);
  return inGroup.find((s) => s.frequency === "quarterly") ?? inGroup[0];
}

export async function loadDataDashboardCards(): Promise<DataDashboardCards> {
  const db = visitorDatabase();
  const [indicators, series] = await Promise.all([
    db
      .from("indicators")
      .select("number, name, core_family, timing")
      .order("number")
      .overrideTypes<{ number: number; name: string; core_family: string; timing: Timing }[], { merge: false }>(),
    db
      .from("series")
      // Every column, not only those used: the preview of a pull request reads Spock's database before
      // its migration adding `for_watched_relationships_only` is applied, at the merge.
      .select("*")
      // A Series "coming soon" counts as no data.
      .eq("status", "active")
      // Company Indicators, tied to no Region, come with their own ticket (#86).
      .not("region_code", "is", null)
      .overrideTypes<SeriesRow[], { merge: false }>(),
  ]);
  if (indicators.error) throw indicators.error;
  if (series.error) throw series.error;

  const cards = Object.fromEntries(CORE_FAMILIES.map((f) => [f.slug, []])) as unknown as DataDashboardCards;
  // A Series that only feeds Watched relationships is never shown (spec #71, story 52).
  const shownSeries = series.data.filter((s) => s.for_watched_relationships_only !== true);
  for (const indicator of indicators.data) {
    const family = CORE_FAMILIES.find((f) => f.name === indicator.core_family);
    const own = shownSeries.filter((s) => s.indicator_number === indicator.number);
    const shown = REGIONS.flatMap((region) => {
      const s = seriesShown(own.filter((row) => row.region_code === region));
      return s ? [s.id] : [];
    });
    // An Indicator with no active Series has no card: the grid closes the gap.
    if (family && shown.length > 0) cards[family.slug].push({ number: indicator.number, name: indicator.name, timing: indicator.timing, seriesIds: shown });
  }
  return cards;
}
