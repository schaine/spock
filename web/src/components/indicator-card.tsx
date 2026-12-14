// One Indicator's Chart card on the Data dashboard (spec #71, stories 15, 17,
// 19–23, 36–38, 72 and 73; design-system/components/ChartCard). Each card loads its
// own data, so "Reload data" reloads this card only.
import { ArrowsOutSimple } from "@phosphor-icons/react";
import { type UseQueryResult, useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Fragment, useEffect, useId, useRef, useState } from "react";
import { CHART_HEIGHT, IndicatorChart, rebasedOn } from "@/components/indicator-chart";
import { IndicatorInfo } from "@/components/indicator-info";
import { Card } from "@/components/ui/card";
import { Cta } from "@/components/ui/cta";
import { Skeleton } from "@/components/ui/skeleton";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { formatChange, formatNumberIn, formatPeriod, type Frequency, tileFigure, unitWords } from "@/lib/format";
import {
  type IndicatorFigures,
  loadIndicatorFigures,
  REGIONS,
  type Period,
  type Region,
  type RegionChoice,
  type RegionFigures,
} from "@/lib/indicator-data";
import { PERCENT_OF, type Timing } from "@/lib/indicator-notes";
import type { DashboardChoices } from "@/lib/dashboard-choices";
import { cn } from "@/lib/utils";

// Every state of the card (loading, failed, loaded) has the same size, so the grid never jumps.
// Design D's spacing: 32 px padding and 16 px between the header, the tiles and the chart; tall
// enough for a chart of about 270 px. On a phone the tiles stack.
const CARD_SIZE = "h-[30rem] gap-4 p-8 max-md:h-[40rem] max-md:p-5";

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
    <svg role="img" aria-label={LINE_SAMPLE[region]} width="20" height="4" viewBox="0 0 20 4" className="shrink-0">
      <line
        x1="0"
        y1="2"
        x2="20"
        y2="2"
        stroke={stroke}
        strokeWidth={region === "EU" ? 1.5 : 2}
        strokeDasharray={region === "EU" ? "5 4" : undefined}
      />
    </svg>
  );
}

/** The Region's name on its tile: written out, as the tiles have room for it (design D). */
const REGION_NAME: Record<Region, string> = { US: "United States", EU: "European Union", FR: "France" };

/** A Region with no data, in its tile's place with All regions: a dashed tile, which toggles nothing (spec #71, story 36). */
function NoDataTag({ region }: { region: Region }) {
  return (
    <li className="grid min-w-0 rounded-md border border-dashed border-border bg-white px-4 py-3.5 text-label-2 text-muted-foreground">
      <span className="col-start-1 row-start-1 self-center">No data for {region}</span>
      {/* An empty copy of a tile's three lines, so this tile is as tall as the others and lines up with them. */}
      <span aria-hidden="true" className="invisible col-start-1 row-start-1 flex flex-col gap-2.5 max-md:hidden">
        <span>&nbsp;</span>
        <span className="font-display text-metric-1">&nbsp;</span>
        <span className="-mt-1">&nbsp;</span>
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

  return (
    <Card
      role="region"
      aria-labelledby={titleId}
      // The skeleton fades into the card (data-visualisation.md, First load).
      className={cn(CARD_SIZE, "transition-opacity duration-200 ease-out starting:opacity-0 motion-reduce:transition-none")}
    >
      {/* Design D: the name and the two buttons only; the frequency is left to the large view. */}
      <header className="flex items-start justify-between gap-4">
        <h3 id={titleId} className="min-w-0 font-display text-heading-3">
          {name}
        </h3>
        <div className="flex shrink-0 items-center gap-1">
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
      <IndicatorFiguresView number={number} name={name} figures={figures} regionChoice={regionChoice} />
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
  number,
  name,
  figures,
  regionChoice,
  showBreaks = true,
}: {
  number: number;
  name: string;
  figures: Exclude<UseQueryResult<IndicatorFigures>, { status: "pending" }>;
  regionChoice: RegionChoice;
  /** Whether the chart shows its major Breaks (the large view can hide them; story 51). */
  showBreaks?: boolean;
}) {
  // The line the mouse is on, so the chart can fade the other lines.
  const [focusRegion, setFocusRegion] = useState<Region | null>(null);
  // The Regions whose tile the Visitor turned off: their lines all but disappear (Owner, 2026-12-14, design D).
  const [hidden, setHidden] = useState<ReadonlySet<Region>>(() => new Set());
  const toggle = (region: Region) =>
    setHidden((previous) => {
      const next = new Set(previous);
      if (!next.delete(region)) next.add(region);
      return next;
    });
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
      <ul className={cn("grid", regionChoice === "All regions" ? "grid-cols-3 gap-4 max-md:grid-cols-1 max-md:gap-2" : "grid-cols-1 gap-3")}>
        {regionChoice === "All regions"
          ? REGIONS.map((region) => {
              const r = figures.data.regions.find((f) => f.region === region);
              return r?.latest ? (
                <LatestValue
                  key={region}
                  regionFigures={r}
                  percentOf={PERCENT_OF[number]}
                  shown={!hidden.has(region)}
                  onToggle={() => toggle(region)}
                />
              ) : (
                <NoDataTag key={region} region={region} />
              );
            })
          : figures.data.regions.map((r) => <LargeLatestValue key={r.region} regionFigures={r} />)}
      </ul>
      <IndicatorChart
        name={name}
        figures={figures.data}
        focusRegion={focusRegion}
        onFocusRegion={setFocusRegion}
        hiddenRegions={regionChoice === "All regions" ? hidden : undefined}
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

/**
 * A Region's tile (design D, option C; Owner 2026-12-14): its line sample and name, then its latest
 * value with its change over a year in a pill, then one line saying what the figure is. Every tile
 * has these three lines, each on one line, so tiles line up from one card to the next. Pressing it
 * hides or shows the Region's line, so the tiles are also the chart's legend.
 */
function LatestValue({
  regionFigures,
  percentOf,
  shown,
  onToggle,
}: {
  regionFigures: RegionFigures;
  percentOf: string | undefined;
  shown: boolean;
  onToggle: () => void;
}) {
  const { region, latest, yearBefore, unit, decimals } = regionFigures;
  if (!latest) return null;
  // The change over a year is worked out from the real values, at the tile's one decimal.
  const { figure, description } = tileFigure(latest.value, unit, decimals, percentOf);
  return (
    <li className="flex min-w-0">
      <button
        type="button"
        aria-pressed={shown}
        onClick={onToggle}
        className={cn(
          "flex w-full min-w-0 cursor-pointer flex-col items-start gap-2.5 rounded-md border bg-white px-4 py-3.5 text-left transition-opacity duration-150 motion-reduce:transition-none",
          "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
          shown ? "border-muted" : "border-dashed border-border opacity-55",
        )}
      >
        {/* On a phone the name and the value share one line, so the stacked tiles stay short. */}
        <span className="flex w-full min-w-0 flex-col items-start gap-2.5 max-md:flex-row max-md:items-center max-md:justify-between max-md:gap-3">
          <span className="flex w-full min-w-0 items-center gap-1 text-label-2 whitespace-nowrap text-muted-foreground max-md:w-auto max-md:shrink-0">
            <LineSample region={region} />
            <span className="truncate">{REGION_NAME[region]}</span>
          </span>
          <span className="flex items-center gap-2 whitespace-nowrap">
            <span className="font-display text-metric-1 text-foreground">{figure}</span>
            {yearBefore !== null && (
              <span className="rounded-full bg-muted px-2 py-1 text-label-2 leading-none text-foreground">
                {formatChange(latest.value, yearBefore, unit, Math.min(decimals, 1), { withPeriod: false })}
              </span>
            )}
          </span>
        </span>
        <OneLine text={description} className="-mt-1 text-label-2 text-muted-foreground" />
      </button>
    </li>
  );
}

/** A line of text kept on one line: cut with "…" where it does not fit, and then shown in full on hover. */
function OneLine({ text, className }: { text: string; className?: string }) {
  const line = useRef<HTMLSpanElement>(null);
  const [cut, setCut] = useState(false);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const element = line.current;
    if (!element) return;
    const measure = () => setCut(element.scrollWidth > element.clientWidth);
    measure();
    document.fonts.ready.then(measure);
    // The tile narrows and widens with the window, and the font may arrive after the first measure.
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [text]);
  return (
    <Tooltip open={open && cut} onOpenChange={setOpen}>
      <TooltipTrigger asChild>
        {/* Not cn(): it takes text-label-2 (a size) and text-muted-foreground (a colour) for one another. */}
        <span ref={line} className={`w-full truncate ${className ?? ""}`}>
          {text}
        </span>
      </TooltipTrigger>
      {/* Below the line, so it never covers the figure above it. */}
      <TooltipContent side="bottom">{text}</TooltipContent>
    </Tooltip>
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
      <div className="grid grid-cols-3 gap-4 max-md:grid-cols-1 max-md:gap-2">
        <Skeleton className="h-20 rounded-md max-md:h-14" />
        <Skeleton className="h-20 rounded-md max-md:h-14" />
        <Skeleton className="h-20 rounded-md max-md:h-14" />
      </div>
      <Skeleton className="w-full rounded-md" style={{ height: CHART_HEIGHT }} />
    </Card>
  );
}
