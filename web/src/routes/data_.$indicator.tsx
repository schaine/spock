// The large view of one Indicator (spec #71, stories 44 to 51; issue #85): a full
// page with its own address, opened by a card's Expand button. It starts from the
// Data dashboard's Region and period and changes them for this Indicator only; it
// adds the choice of breakdown, Monthly or Quarterly where both exist, and a switch
// for the Break ticks. Its address keeps Region, period, breakdown and frequency.
import { ArrowLeft } from "@phosphor-icons/react";
import { createFileRoute, Link, notFound, useRouterState } from "@tanstack/react-router";
import { useEffect, useId, useState } from "react";
import { frequencyWords, IndicatorFiguresView, infoProps, useIndicatorFigures } from "@/components/indicator-card";
import { CHART_HEIGHT } from "@/components/indicator-chart";
import { IndicatorInfo } from "@/components/indicator-info";
import { Page } from "@/components/page";
import { RegionAndPeriod } from "@/components/region-and-period";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { Card } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Toggle } from "@/components/ui/toggle";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import {
  breakdownsOf,
  isSwitchableFrequency,
  regionsWithBothFrequencies,
  type SwitchableFrequency,
  seriesForBreakdown,
} from "@/lib/breakdowns";
import { loadIndicatorInDepth } from "@/lib/core-families";
import { type DashboardChoices, regionAndPeriodFrom } from "@/lib/dashboard-choices";
import type { Period, Region, RegionChoice } from "@/lib/indicator-data";

interface LargeViewSearch {
  region?: Region;
  period?: Period;
  /** The group shown, by its name in the address; the default (the total, or the first group) is left out. */
  breakdown?: string;
  /** Monthly where the Visitor chose it; Quarterly, the default, is left out. */
  frequency?: SwitchableFrequency;
}

export const Route = createFileRoute("/data_/$indicator")({
  validateSearch: (search: Record<string, unknown>): LargeViewSearch => ({
    ...regionAndPeriodFrom(search),
    ...(typeof search.breakdown === "string" && search.breakdown && { breakdown: search.breakdown }),
    ...(isSwitchableFrequency(search.frequency) && search.frequency !== "quarterly" && { frequency: search.frequency }),
  }),
  loader: async ({ params }) => {
    const indicator = await loadIndicatorInDepth(params.indicator);
    if (!indicator) throw notFound();
    return indicator;
  },
  staleTime: Number.POSITIVE_INFINITY,
  head: ({ loaderData }) => ({ meta: [{ title: `${loaderData?.name ?? "Data"} · Spock` }] }),
  component: LargeView,
});

// One height in every state, as a card's, so the page does not jump while the chart loads.
const VIEW_SIZE = "h-[38rem] max-md:h-[32rem] max-md:p-5";

const FREQUENCY_CHOICES: { value: SwitchableFrequency; label: string }[] = [
  { value: "monthly", label: "Monthly" },
  { value: "quarterly", label: "Quarterly" },
];

function LargeView() {
  const indicator = Route.useLoaderData();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const titleId = useId();
  const regionChoice: RegionChoice = search.region ?? "All regions";
  const period = search.period ?? "10Y";
  const breakdowns = breakdownsOf(indicator.series);
  // The total by default, or the first group in alphabetical order where there is none (story 48); an unknown name in a link falls back to it too.
  const breakdown = breakdowns.find((b) => b.slug === search.breakdown) ?? breakdowns[0];
  // The switch shows only where a Region shown has the group both monthly and quarterly (story 50);
  // elsewhere a Monthly left in the address from another choice is ignored.
  const canSwitchFrequency = regionsWithBothFrequencies(indicator.series, breakdown).some(
    (r) => regionChoice === "All regions" || r === regionChoice,
  );
  const frequency = canSwitchFrequency ? (search.frequency ?? "quarterly") : "quarterly";
  const seriesIds = seriesForBreakdown(indicator.series, breakdown, frequency);
  const figures = useIndicatorFigures(indicator.name, seriesIds, regionChoice, period);
  const [showBreaks, setShowBreaks] = useState(true);
  const hasBreaks = figures.data?.regions.some((r) => r.breaks.length > 0) ?? false;

  // Choices replace the address rather than add to the history, so the breadcrumb and the browser's Back
  // both return to the Data dashboard; the dashboard it came from stays in the history's state.
  const choose = (change: LargeViewSearch) =>
    navigate({ search: (previous) => ({ ...previous, ...change }), replace: true, state: true, resetScroll: false });

  const frequencies = frequencyWords(figures.data);
  // The breakdown and the frequency sit with Region and period, on the title's line (Owner, 2026-12-11).
  const choices = (
    <div className="flex flex-wrap items-center gap-3 max-md:w-full">
      {breakdowns.length > 1 && (
        <Select
          value={breakdown.slug}
          onValueChange={(slug) => choose({ breakdown: slug === breakdowns[0].slug ? undefined : slug })}
        >
          <SelectTrigger aria-label="Breakdown" className="w-72 max-w-full max-md:w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {breakdowns.map((b) => (
              <SelectItem key={b.slug} value={b.slug}>
                {b.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}
      {canSwitchFrequency && (
        <ToggleGroup
          type="single"
          aria-label="Frequency"
          value={frequency}
          onValueChange={(value: string) =>
            isSwitchableFrequency(value) && choose({ frequency: value === "quarterly" ? undefined : value })
          }
        >
          {FREQUENCY_CHOICES.map((choice) => (
            <ToggleGroupItem key={choice.value} value={choice.value}>
              {choice.label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      )}
      <RegionAndPeriod region={regionChoice} period={period} onChange={choose} />
    </div>
  );

  return (
    <Page
      title={indicator.name}
      heading={<TrailFromDashboard tab={indicator.family.slug} tabName={indicator.family.tab} title={indicator.name} />}
      actions={choices}
    >
      {figures.isPending ? (
        <Card className={`mt-8 ${VIEW_SIZE}`} aria-busy="true">
          <span className="sr-only">Loading {indicator.name}</span>
          <Skeleton className="h-[22px] w-1/4" />
          <div className="flex gap-3">
            <Skeleton className="h-7 w-13 rounded-full" />
            <Skeleton className="h-7 w-13 rounded-full" />
            <Skeleton className="h-7 w-13 rounded-full" />
          </div>
          <Skeleton className="w-full flex-1 rounded-md" style={{ minHeight: CHART_HEIGHT }} />
        </Card>
      ) : (
        <Card role="region" aria-labelledby={titleId} className={`mt-8 ${VIEW_SIZE}`}>
          <header className="flex items-center justify-between gap-3">
            <span className="text-label-2 text-muted-foreground">{frequencies}</span>
            {/* The chart's accessible name; the page's title already shows it. */}
            <span id={titleId} className="sr-only">
              {indicator.name}
            </span>
            <div className="flex items-center gap-2">
              {hasBreaks && (
                <Toggle pressed={showBreaks} onPressedChange={setShowBreaks}>
                  Method changes
                </Toggle>
              )}
              <IndicatorInfo {...infoProps(indicator.number, indicator.name, indicator.timing, figures.data)} />
            </div>
          </header>
          <IndicatorFiguresView
            number={indicator.number}
            name={indicator.name}
            figures={figures}
            regionChoice={regionChoice}
            showBreaks={showBreaks}
          />
        </Card>
      )}
    </Page>
  );
}

/**
 * The page's title as breadcrumbs, "← Jobs / Unemployment rate" (Owner, 2026-12-11). The tab leads back to
 * the Data dashboard as the Visitor left it, kept in the browser's history; from a shared link, to the
 * Indicator's tab.
 */
function TrailFromDashboard({
  tab,
  tabName,
  title,
}: {
  tab: DashboardChoices["tab"];
  tabName: string;
  title: string;
}) {
  const remembered = useRouterState({ select: (s) => s.location.state.dashboard });
  // The server cannot see the history: the link reads it once in the browser, so both draw the same page first.
  const [dashboard, setDashboard] = useState<DashboardChoices>({ tab });
  useEffect(() => setDashboard(remembered ?? { tab }), [remembered, tab]);
  return (
    <Breadcrumb className="font-ui text-label-1">
      <BreadcrumbList>
        <BreadcrumbItem>
          <BreadcrumbLink asChild>
            <Link to="/data" search={dashboard} className="inline-flex items-baseline gap-1.5">
              <ArrowLeft size={14} weight="bold" aria-hidden="true" className="self-center" />
              {tabName}
            </Link>
          </BreadcrumbLink>
        </BreadcrumbItem>
        <BreadcrumbSeparator />
        <BreadcrumbItem>
          <h1>
            <BreadcrumbPage>{title}</BreadcrumbPage>
          </h1>
        </BreadcrumbItem>
      </BreadcrumbList>
    </Breadcrumb>
  );
}
