// One Indicator's Chart card on the Data dashboard (spec #71, stories 15, 17,
// 19–23, 36–38, 72 and 73; design-system/components/ChartCard). Each card loads its
// own data, so "Reload data" reloads this card only.
import { ArrowsOutSimple } from "@phosphor-icons/react";
import { type UseQueryResult, useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Fragment, useEffect, useId, useState } from "react";
import { CHART_HEIGHT, IndicatorChart, rebasedOn } from "@/components/indicator-chart";
import { IndicatorInfo } from "@/components/indicator-info";
import { Card } from "@/components/ui/card";
import { Cta } from "@/components/ui/cta";
import { Skeleton } from "@/components/ui/skeleton";
import { formatChange, formatNumberIn, formatPeriod, type Frequency, unitWords } from "@/lib/format";
import {
  type IndicatorFigures,
  loadIndicatorFigures,
  REGIONS,
  type Period,
  type Region,
  type RegionChoice,
  type RegionFigures,
} from "@/lib/indicator-data";
import type { Timing } from "@/lib/indicator-notes";
import type { DashboardChoices } from "@/lib/dashboard-choices";
import { cn } from "@/lib/utils";

// Every state of the card (loading, failed, loaded) has the same size, so the grid never jumps.
const CARD_SIZE = "h-[29.5rem] max-md:p-5";

const FREQUENCY_LABEL: Record<Frequency, string> = {
  daily: "Daily",
  every_two_weeks: "Every two weeks",
  weekly: "Weekly",
  monthly: "Monthly",
  quarterly: "Quarterly",
  yearly: "Yearly",
};

// Region tags double as the chart's legend (Region tag): each shows a sample of its line,
// so EU's tag shows the black dashed line the chart draws, not the silver of its bars.
const LINE_SAMPLE: Record<Region, string> = { US: "Solid black line", EU: "Dashed black line", FR: "Solid grey line" };

function LineSample({ region }: { region: Region }) {
  const stroke = region === "FR" ? "var(--color-series-fr)" : "var(--color-series-us)";
  return (
    <svg role="img" aria-label={LINE_SAMPLE[region]} width="16" height="10" viewBox="0 0 16 10" className="shrink-0">
      <line
        x1="0"
        y1="5"
        x2="16"
        y2="5"
        stroke={stroke}
        strokeWidth={region === "EU" ? 1.5 : 2}
        strokeDasharray={region === "EU" ? "5 4" : undefined}
      />
    </svg>
  );
}

/** A Region with no data, as its tag says it with All regions: the hidden Region tag, with no line sample (spec #71, story 36). */
function NoDataTag({ region }: { region: Region }) {
  return (
    <li className="flex min-w-0 flex-col items-start">
      <span className="inline-flex h-7 w-fit items-center rounded-full px-3 text-[15px] font-medium text-muted-foreground shadow-[inset_0_0_0_1px_var(--color-hairline)]">
        No data for {region}
      </span>
    </li>
  );
}

/** A chip naming the Region, with a sample of its line: the chart's legend (Region tag). */
function RegionTag({ region }: { region: Region }) {
  return (
    <span className="inline-flex h-7 w-fit items-center gap-1.5 rounded-full bg-chip px-3 text-[15px] font-medium text-foreground">
      <LineSample region={region} />
      {region}
    </span>
  );
}

/** Where a card's Expand button leads: its large view, starting from the Data dashboard's choices (spec #71, story 45). */
export interface ExpandTo {
  slug: string;
  search: { region?: Region; period?: Period };
  /** The Data dashboard as the Visitor left it, so "← Back" returns to it. */
  dashboard: DashboardChoices;
}

export function IndicatorCard({
  number,
  name,
  timing,
  seriesIds,
  regionChoice,
  period,
  expandTo,
}: {
  number: number;
  name: string;
  timing: Timing;
  seriesIds: number[];
  regionChoice: RegionChoice;
  period: Period;
  expandTo: ExpandTo;
}) {
  const titleId = useId();
  const figures = useIndicatorFigures(name, seriesIds, regionChoice, period);

  if (figures.isPending) return <CardSkeleton name={name} />;
  const frequencies = frequencyWords(figures.data);

  return (
    <Card
      role="region"
      aria-labelledby={titleId}
      // The skeleton fades into the card (data-visualisation.md, First load).
      className={cn(CARD_SIZE, "transition-opacity duration-200 ease-out starting:opacity-0 motion-reduce:transition-none")}
    >
      <header className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-2">
          <h3 id={titleId} className="font-display text-heading-3">
            {name}
          </h3>
          {/* On a phone the frequency sits under the name, which keeps the width it needs. */}
          {frequencies && <span className="text-label-2 text-muted-foreground md:hidden">{frequencies}</span>}
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {frequencies && <span className="mr-2 text-label-2 text-muted-foreground max-md:hidden">{frequencies}</span>}
          <IndicatorInfo {...infoProps(number, name, timing, figures.data)} />
          <Link
            to="/data/$indicator"
            params={{ indicator: expandTo.slug }}
            search={expandTo.search}
            state={{ dashboard: expandTo.dashboard }}
            aria-label={`Expand ${name}`}
            className={ICON_BUTTON}
          >
            <ArrowsOutSimple size={20} weight="bold" aria-hidden="true" />
          </Link>
        </div>
      </header>
      <IndicatorFiguresView name={name} figures={figures} regionChoice={regionChoice} />
    </Card>
  );
}

/** One Indicator's figures for the Region and period chosen, loaded on their own so "Reload data" reloads them only. */
export function useIndicatorFigures(name: string, seriesIds: number[], regionChoice: RegionChoice, period: Period) {
  const figures = useQuery({
    queryKey: ["indicator", seriesIds, regionChoice, period],
    queryFn: () => loadIndicatorFigures(seriesIds, regionChoice, period),
    retry: 1,
  });
  // The card stays calm; the reason it failed goes to the browser's console, for diagnosis.
  useEffect(() => {
    if (figures.error) console.error(`Couldn't load ${name}:`, figures.error);
  }, [figures.error, name]);
  return figures;
}

/** The frequencies of the Series drawn, as the header writes them: "Quarterly · Yearly". */
export function frequencyWords(figures: IndicatorFigures | undefined): string | undefined {
  return figures?.frequencies.map((f) => FREQUENCY_LABEL[f]).join(" · ");
}

/** What the "i" panel says beyond the Indicator: whether the chart is Rebased, and which Regions are not updated. */
export function infoProps(number: number, name: string, timing: Timing, figures: IndicatorFigures | undefined) {
  return {
    number,
    name,
    timing,
    rebasedOn: figures ? rebasedOn(figures) : null,
    notUpdated: (figures?.regions ?? []).flatMap((r) =>
      r.latest && r.notUpdatedSince ? [{ region: r.region, since: r.notUpdatedSince }] : [],
    ),
  };
}

/**
 * Under the header of a card or of a large view: the Region tags with their latest values and the
 * chart, or why there is none (spec #71, stories 36, 37 and 73).
 */
export function IndicatorFiguresView({
  name,
  figures,
  regionChoice,
  showBreaks = true,
}: {
  name: string;
  figures: Exclude<UseQueryResult<IndicatorFigures>, { status: "pending" }>;
  regionChoice: RegionChoice;
  /** Whether the chart shows its major Breaks (the large view can hide them; story 51). */
  showBreaks?: boolean;
}) {
  // The line the mouse is on, so the chart can fade the other lines.
  const [focusRegion, setFocusRegion] = useState<Region | null>(null);
  if (figures.isError) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-4 rounded-md text-center">
        <p className="text-label-1 text-muted-foreground">Couldn't load this chart</p>
        <Cta variant="secondary" onClick={() => figures.refetch()} disabled={figures.isFetching}>
          Reload data
        </Cta>
      </div>
    );
  }
  if (regionChoice !== "All regions" && !hasData(figures.data)) {
    // The card keeps its place, so the Visitor sees why it is empty (spec #71, story 37).
    return (
      <div className="flex flex-1 items-center justify-center rounded-md text-center">
        <p className="text-label-1 text-muted-foreground">No data for {regionChoice}</p>
      </div>
    );
  }
  return (
    <>
      {/* With one Region, one larger block (spec #71, story 18); the chart takes the room left, so the card keeps its height. */}
      <ul className={cn("grid gap-3", regionChoice === "All regions" ? "grid-cols-3" : "grid-cols-1")}>
        {regionChoice === "All regions"
          ? REGIONS.map((region) => {
              const r = figures.data.regions.find((f) => f.region === region);
              return r?.latest ? <LatestValue key={region} regionFigures={r} /> : <NoDataTag key={region} region={region} />;
            })
          : figures.data.regions.map((r) => <LargeLatestValue key={r.region} regionFigures={r} />)}
      </ul>
      <IndicatorChart
        name={name}
        figures={figures.data}
        focusRegion={focusRegion}
        onFocusRegion={setFocusRegion}
        showBreaks={showBreaks}
      />
    </>
  );
}

/** Whether any Region shown has a value: a Region whose Series has none yet has no data either. */
const hasData = (figures: IndicatorFigures) => figures.regions.some((r) => r.latest !== null);

// A 32 px round hit area for an icon (design-system/components/ChartCard).
const ICON_BUTTON =
  "inline-flex size-8 items-center justify-center rounded-full text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";

/** A Region's latest value, its period and its change over a year. Plain text: nothing happens on pointing or tapping (Owner, 2026-12-06). */
function LatestValue({ regionFigures }: { regionFigures: RegionFigures }) {
  const { region, latest, yearBefore, unit, decimals, frequency } = regionFigures;
  return (
    <li className="flex min-w-0 flex-col items-start gap-2">
      <RegionTag region={region} />
      {latest && (
        <>
          <span className="font-display text-metric-1 max-md:text-metric-2">
            <BreakAfterCommas text={formatNumberIn(latest.value, unit, decimals)} />
          </span>
          {/* The unit in small type, so a long one ("billion chained 2017 dollars, annual rate") fits the column. */}
          {unitWords(unit) && <span className="-mt-1 text-label-2 text-muted-foreground">{unitWords(unit)}</span>}
          <span className="flex flex-col gap-0.5 text-label-2">
            <span className="text-muted-foreground">{formatPeriod(latest.period, frequency)}</span>
            {yearBefore !== null && <span>{formatChange(latest.value, yearBefore, unit, decimals)}</span>}
          </span>
        </>
      )}
    </li>
  );
}

/** The one Region chosen: its value in a larger figure, its unit beside it, then its period and change on one line. */
function LargeLatestValue({ regionFigures }: { regionFigures: RegionFigures }) {
  const { region, latest, yearBefore, unit, decimals, frequency } = regionFigures;
  return (
    <li className="flex min-w-0 flex-col items-start gap-2">
      <RegionTag region={region} />
      {latest && (
        <>
          <span className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-1">
            <span className="font-display text-metric-0 max-md:text-metric-1">
              <BreakAfterCommas text={formatNumberIn(latest.value, unit, decimals)} />
            </span>
            {unitWords(unit) && <span className="text-label-2 text-muted-foreground">{unitWords(unit)}</span>}
          </span>
          <span className="flex gap-2 text-label-2">
            <span className="text-muted-foreground">{formatPeriod(latest.period, frequency)}</span>
            {yearBefore !== null && <span>{formatChange(latest.value, yearBefore, unit, decimals)}</span>}
          </span>
        </>
      )}
    </li>
  );
}

/** A long number may wrap on a phone, but only after a thousands comma: "1,989,⏎647.5", never mid-digit. */
function BreakAfterCommas({ text }: { text: string }) {
  return text.split(",").map((part, i) => (
    <Fragment key={i}>
      {i > 0 && (
        <>
          ,<wbr />
        </>
      )}
      {part}
    </Fragment>
  ));
}

/** The card's exact shape while its data loads (Loading skeleton). */
function CardSkeleton({ name }: { name: string }) {
  return (
    <Card className={CARD_SIZE} aria-busy="true">
      <span className="sr-only">Loading {name}</span>
      <Skeleton className="h-[22px] w-3/5" />
      <div className="flex gap-3">
        <Skeleton className="h-7 w-13 rounded-full" />
        <Skeleton className="h-7 w-13 rounded-full" />
        <Skeleton className="h-7 w-13 rounded-full" />
      </div>
      <Skeleton className="w-full rounded-md" style={{ height: CHART_HEIGHT }} />
    </Card>
  );
}
