// The Data dashboard's choices as its address keeps them (spec #71, story 14):
// the open tab, the Region and the period. The defaults (Jobs, All regions, 10Y)
// are left out of the address. The Signals dashboard keeps its Region and period the same way.
import { type CoreFamilySlug, isCoreFamily } from "@/lib/core-families";
import { isPeriod, isRegion, type Period, type Region } from "@/lib/indicator-data";

export interface DashboardChoices {
  tab?: CoreFamilySlug;
  region?: Region;
  period?: Period;
}

/** The Region and period of an address, defaults left out; anything else is dropped. */
export function regionAndPeriodFrom(search: Record<string, unknown>): { region?: Region; period?: Period } {
  return {
    ...(isRegion(search.region) && { region: search.region }),
    ...(isPeriod(search.period) && search.period !== "10Y" && { period: search.period }),
  };
}

/**
 * The Signals dashboard's Region and period (spec #149): one Region, US by default; the defaults are left out.
 * Both keys are always given, even undefined, so an address's own value ("All regions") never shows through.
 */
export function signalsChoicesFrom(search: Record<string, unknown>): { region?: Region; period?: Period } {
  const { region, period } = regionAndPeriodFrom(search);
  return { region: region === "US" ? undefined : region, period };
}

export function dashboardChoicesFrom(search: Record<string, unknown>): DashboardChoices {
  return { ...(isCoreFamily(search.tab) && { tab: search.tab }), ...regionAndPeriodFrom(search) };
}

// A large view remembers, in the browser's history, the Data dashboard it was opened from, so its
// "← Back" link returns to it as the Visitor left it (spec #71, story 45). Not in the address: a
// shared link carries the large view's own choices only.
declare module "@tanstack/react-router" {
  interface HistoryState {
    dashboard?: DashboardChoices;
  }
}
