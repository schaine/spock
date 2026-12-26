// The Data dashboard's choices as its address keeps them (spec #71, story 14):
// the open tab, the Region and the period. The defaults (Jobs, All regions, 10Y)
// are left out of the address. The Insights dashboard keeps its Region and period the same way.
import { type CoreFamilySlug, isCoreFamily } from "@/lib/core-families";
import { isPeriod, isRegion, type Period, type Region } from "@/lib/indicator-data";

export interface DashboardChoices {
  tab?: CoreFamilySlug;
  region?: Region;
  period?: Period;
}

/** The Insights dashboard's choices, US and 10Y left out; a Watched relationship's Large view keeps its own the same way. */
export type InsightsChoices = Pick<DashboardChoices, "region" | "period">;

/** The Region and period of an address, defaults left out; anything else is dropped. */
export function regionAndPeriodFrom(search: Record<string, unknown>): { region?: Region; period?: Period } {
  return {
    ...(isRegion(search.region) && { region: search.region }),
    ...(isPeriod(search.period) && search.period !== "10Y" && { period: search.period }),
  };
}

/**
 * The Insights dashboard's Region and period (spec #149): one Region, US by default; the defaults are left out.
 * Both keys are always given, even undefined, so an address's own value ("All regions") never shows through.
 */
export function insightsChoicesFrom(search: Record<string, unknown>): InsightsChoices {
  const { region, period } = regionAndPeriodFrom(search);
  return { region: region === "US" ? undefined : region, period };
}

/**
 * The Region and period of a link from the Insights dashboard to the Data dashboard. The Region is always named, since
 * the Data dashboard opens on All regions otherwise; 10Y, the default of both, is left out.
 */
export const dataChoicesFor = (region: Region, period: Period): DashboardChoices => regionAndPeriodFrom({ region, period });

export function dashboardChoicesFrom(search: Record<string, unknown>): DashboardChoices {
  return { ...(isCoreFamily(search.tab) && { tab: search.tab }), ...regionAndPeriodFrom(search) };
}

// A Large view remembers, in the browser's history, the Dashboard it was opened from (the Data or the Insights dashboard), so its
// link back returns to it as the Visitor left it (spec #71, story 45). Not in the address: a
// shared link carries the Large view's own choices only.
declare module "@tanstack/react-router" {
  interface HistoryState {
    dashboard?: DashboardChoices;
    insights?: InsightsChoices;
  }
}
