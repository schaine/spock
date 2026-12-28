// Which Indicator cards each Core family tab of the Data dashboard shows, and
// which Series each card draws in each Region (spec #71, stories 1 to 3, 7,
// 50 and 52; ticket #78), read as any Visitor (ADR 0002).
import { cardSeries, companySeries, comparedCardSeries, type ShownSeries, slugOf } from "@/lib/breakdowns";
import type { Timing } from "@/lib/indicator-notes";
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
  /** Its name in the address of its large view: "job-openings". */
  slug: string;
  /** Whether the Indicator is Leading or Lagging, for its "i" panel. */
  timing: Timing;
  /** Whether it is a company Indicator, tied to no Region: it draws the same Series whatever the Region (issue #86). */
  worldwide: boolean;
  /** The ids of the Series the card draws for one Region chosen, one per Region at most. */
  seriesIds: number[];
  /** Those it draws with All regions. */
  comparedSeriesIds: number[];
}

/** The cards of each Core family, in the order of the research note (the Indicators' numbers). */
export type DataDashboardCards = Record<CoreFamilySlug, DashboardCard[]>;

/** The Core family whose tab shows the card of the Indicator named `slug`, or undefined when no tab does. */
export const coreFamilyOf = (cards: DataDashboardCards, slug: string) =>
  CORE_FAMILIES.find((family) => cards[family.slug].some((card) => card.slug === slug));

interface SeriesRow extends ShownSeries {
  for_watched_relationships_only?: boolean;
}

interface IndicatorRow {
  number: number;
  name: string;
  core_family: string;
  timing: Timing;
}

/**
 * The Series the Data dashboard may show, of one Indicator or of all: active ones only, since a Series
 * "coming soon" counts as no data, and never one that only feeds Watched relationships (story 52).
 */
async function loadShownSeries(indicatorNumber?: number): Promise<ShownSeries[]> {
  let query = visitorDatabase()
    .from("series")
    // Every column, not only those used: the preview of a pull request reads Spock's database before
    // its migration adding `for_watched_relationships_only` is applied, at the merge.
    .select("*")
    .eq("status", "active");
  if (indicatorNumber !== undefined) query = query.eq("indicator_number", indicatorNumber);
  const series = await query.overrideTypes<SeriesRow[], { merge: false }>();
  if (series.error) throw series.error;
  return series.data.filter((s) => s.for_watched_relationships_only !== true);
}

function indicatorsQuery() {
  return visitorDatabase()
    .from("indicators")
    .select("number, name, core_family, timing")
    .order("number")
    .overrideTypes<IndicatorRow[], { merge: false }>();
}

export async function loadDataDashboardCards(): Promise<DataDashboardCards> {
  const [indicators, shownSeries] = await Promise.all([indicatorsQuery(), loadShownSeries()]);
  if (indicators.error) throw indicators.error;

  const cards = Object.fromEntries(CORE_FAMILIES.map((f) => [f.slug, []])) as unknown as DataDashboardCards;
  for (const indicator of indicators.data) {
    const family = CORE_FAMILIES.find((f) => f.name === indicator.core_family);
    const own = shownSeries.filter((s) => s.indicator_number === indicator.number);
    const companies = companySeries(own);
    const worldwide = companies.length > 0;
    const shown = worldwide ? companies : cardSeries(own);
    // An Indicator with no active Series has no card: the grid closes the gap.
    if (family && shown.length > 0) {
      cards[family.slug].push({
        number: indicator.number,
        name: indicator.name,
        slug: slugOf(indicator.name),
        timing: indicator.timing,
        worldwide,
        seriesIds: shown,
        comparedSeriesIds: worldwide ? companies : comparedCardSeries(own),
      });
    }
  }
  return cards;
}

/** One Indicator, for its large view (issue #85): found by the name in its address, with its Core family and every Series it may show. */
export interface IndicatorInDepth {
  number: number;
  name: string;
  timing: Timing;
  family: (typeof CORE_FAMILIES)[number];
  series: ShownSeries[];
}

/** The Indicator whose address name is `slug`, or null when there is none, or none with data to show. */
export async function loadIndicatorInDepth(slug: string): Promise<IndicatorInDepth | null> {
  const indicators = await indicatorsQuery();
  if (indicators.error) throw indicators.error;
  const indicator = indicators.data.find((i) => slugOf(i.name) === slug);
  const family = CORE_FAMILIES.find((f) => f.name === indicator?.core_family);
  if (!indicator || !family) return null;
  const series = await loadShownSeries(indicator.number);
  if (series.length === 0) return null;
  return { number: indicator.number, name: indicator.name, timing: indicator.timing, family, series };
}
