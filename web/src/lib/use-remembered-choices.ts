import { useRouterState } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import type { DashboardChoices, InsightsChoices } from "@/lib/dashboard-choices";

/**
 * The choices of the Dashboard a Large view was opened from, kept in the browser's history; undefined from a
 * shared link. The server cannot see the history: it is read once in the browser, so both draw the same page first.
 */
export function useRememberedChoices(from: "dashboard"): DashboardChoices | undefined;
export function useRememberedChoices(from: "insights"): InsightsChoices | undefined;
export function useRememberedChoices(from: "dashboard" | "insights") {
  const remembered = useRouterState({ select: (s) => s.location.state[from] });
  const [choices, setChoices] = useState<DashboardChoices>();
  useEffect(() => setChoices(remembered), [remembered]);
  return choices;
}
