// One Indicator's Chart card on the Data dashboard (spec #71, stories 15, 17,
// 19–23, 36–38, 72 and 73; design-system/components/ChartCard). Each card loads its
// own data, so "Reload data" reloads this card only.
import { ArrowsOutSimple } from "@phosphor-icons/react";
import { type UseQueryResult, useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { DetectionBanner } from "@/components/detection-banner";
import { ICON_BUTTON, ICON_BUTTONS_GAP } from "@/components/icon-button";
import { CHART_HEIGHT, IndicatorChart, rebasedOn } from "@/components/indicator-chart";
import { type ChartExplained, IndicatorInfo } from "@/components/indicator-info";
import { MeasureSwitch } from "@/components/measure-switch";
import { Card } from "@/components/ui/card";
import { Cta } from "@/components/ui/cta";
import { Skeleton } from "@/components/ui/skeleton";
import { Toggle } from "@/components/ui/toggle";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { formatChange, formatPeriod, type Frequency, tileFigure } from "@/lib/format";
import {
  drawsLine,
  type IndicatorFigures,
  loadIndicatorFigures,
  isRegion,
  type LineFigures,
  type Period,
  REGIONS,
  type Region,
  type Scope,
} from "@/lib/indicator-data";
import { LINE_STYLES, type LineStyle } from "@/lib/line-styles";
import { PERCENT_OF, type Timing } from "@/lib/indicator-notes";
import { inMeasure, type Measure, type MeasuredFigures, measuresFor } from "@/lib/measures";
import { loadOpenUnusualValues, type UnusualValue } from "@/lib/unusual-values";
import type { DashboardChoices } from "@/lib/dashboard-choices";
import { cn } from "@/lib/utils";

// Every state of the card (loading, failed, loaded) has the same size, so the grid never jumps.
// Design D's spacing: 32 px padding and 16 px between the header, the Measure switch, the tiles and the chart; tall
// enough for a Detection banner and a readable chart. On a phone the tiles stack.
const CARD_SIZE = "h-[33.5rem] gap-4 p-8 max-md:h-[43.5rem] max-md:p-5";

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
function LineSample({ style }: { style: LineStyle }) {
  const { stroke, width, dash, words } = LINE_STYLES[style];
  return (
    <svg role="img" aria-label={words} width="20" height="4" viewBox="0 0 20 4" className="shrink-0">
      <line x1="0" y1="2" x2="20" y2="2" stroke={stroke} strokeWidth={width} strokeDasharray={dash} />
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
  scope,
  period,
  expandTo,
}: {
  number: number;
  name: string;
  timing: Timing;
  seriesIds: number[];
  scope: Scope;
  period: Period;
  expandTo: ExpandTo;
}) {
  const titleId = useId();
  const figures = useIndicatorFigures(number, name, seriesIds, scope, period);
  const measured = useMeasure(figures.data, scope);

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
        <div className={`flex shrink-0 items-center ${ICON_BUTTONS_GAP}`}>
          <IndicatorInfo {...infoProps(number, name, timing, measured?.figures)} />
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
      <IndicatorFiguresView number={number} name={name} figures={figures} measured={measured} scope={scope} />
    </Card>
  );
}

/** What a card or a large view shows for the Region (or the companies) and period chosen: its figures and its Open Unusual values. */
export type ShownFigures = IndicatorFigures & { unusualValues: UnusualValue[] };

/**
 * One Indicator's figures and Open Unusual values, loaded on their own so "Reload data" reloads them only. They come
 * together, so a banner never pushes a chart already drawn, and one that could not be read never passes for none.
 */
export function useIndicatorFigures(number: number, name: string, seriesIds: number[], scope: Scope, period: Period) {
  const figures = useQuery({
    queryKey: ["indicator", number, seriesIds, scope, period],
    queryFn: async (): Promise<ShownFigures> => {
      const [figures, unusualValues] = await Promise.all([
        loadIndicatorFigures(seriesIds, scope, period),
        loadOpenUnusualValues(number, scope),
      ]);
      return { ...figures, unusualValues };
    },
    retry: 1,
  });
  // The card stays calm; the reason it failed goes to the browser's console, for diagnosis.
  useEffect(() => {
    if (figures.error) console.error(`Couldn't load ${name}:`, figures.error);
  }, [figures.error, name]);
  return figures;
}

/** The figures in the Measure shown, and what the Measure switch needs to change it. */
export interface MeasureShown {
  figures: MeasuredFigures;
  offered: Measure[];
  choose: (measure: Measure) => void;
}

/**
 * The Measure of one card or large view (ADR 0008): the Visitor's choice while the chart offers it, or the one it opens
 * on. The choice is kept here, not in the address, and is dropped for good once the Region changes.
 */
export function useMeasure(figures: IndicatorFigures | undefined, scope: Scope): MeasureShown | null {
  const [choice, setChoice] = useState<{ scope: Scope; measure: Measure | null }>({ scope, measure: null });
  if (choice.scope !== scope) setChoice({ scope, measure: null });
  const chosen = choice.scope === scope ? choice.measure : null;
  return useMemo(() => {
    if (!figures) return null;
    const { offered, opensOn } = measuresFor(figures, scope);
    const measure = chosen && offered.includes(chosen) ? chosen : opensOn;
    return { figures: inMeasure(figures, measure, scope), offered, choose: (measure) => setChoice({ scope, measure }) };
  }, [figures, scope, chosen]);
}

/** The frequencies of the Series drawn, as the header writes them: "Quarterly · Yearly". */
export function frequencyWords(figures: IndicatorFigures | undefined): string | undefined {
  return figures?.frequencies.map((f) => FREQUENCY_LABEL[f]).join(" · ");
}

/** What the "i" panel says beyond the Indicator: what its Measure means, and which Regions or companies are not updated. */
export function infoProps(number: number, name: string, timing: Timing, figures: MeasuredFigures | undefined) {
  return {
    number,
    name,
    timing,
    chart: figures ? explained(figures) : null,
    notUpdated: (figures?.lines ?? []).flatMap((line) =>
      line.latest && line.notUpdatedSince ? [{ name: line.name, since: line.notUpdatedSince }] : [],
    ),
  };
}

/** What the "i" panel explains of the chart; nothing when it shows the values as they are. */
function explained(figures: MeasuredFigures): ChartExplained | null {
  if (!figures.lines.some(drawsLine)) return null;
  const lineCount = figures.lines.filter(drawsLine).length;
  const date = rebasedOn(figures);
  if (date) return { measure: "Index 100", date, oneLine: lineCount === 1, notOnSameScale: figures.notOnSameScale };
  return figures.measure === "12-month change" ? { measure: "12-month change", inPoints: figures.inPoints } : null;
}

/**
 * Under the header of a card or of a large view: the Measure switch, the Detection banner, the tiles with the latest values and the
 * chart, or why there is none (spec #71, stories 36, 37 and 73).
 */
export function IndicatorFiguresView({
  number,
  name,
  figures,
  measured,
  scope,
  showBreaks = true,
}: {
  number: number;
  name: string;
  figures: Exclude<UseQueryResult<ShownFigures>, { status: "pending" }>;
  measured: MeasureShown | null;
  scope: Scope;
  /** Whether the chart shows its major Breaks (the large view can hide them; story 51). */
  showBreaks?: boolean;
}) {
  // The line the mouse is on, so the chart can fade the other lines.
  const [focusLine, setFocusLine] = useState<string | null>(null);
  // The Regions or companies whose tile the Visitor turned off: their lines all but disappear (Owner, 2026-12-14, design D).
  const [hidden, setHidden] = useState<ReadonlySet<string>>(() => new Set());
  const toggle = (line: string) =>
    setHidden((previous) => {
      const next = new Set(previous);
      if (!next.delete(line)) next.add(line);
      return next;
    });
  if (figures.isError || !measured) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-4 rounded-md text-center">
        <p className="text-label-1 text-muted-foreground">Couldn't load this chart</p>
        <Cta variant="secondary" onClick={() => figures.refetch()} disabled={figures.isFetching}>
          Reload data
        </Cta>
      </div>
    );
  }
  const banner = <DetectionBanner unusualValues={figures.data.unusualValues} scope={scope} />;
  if (isRegion(scope) && !hasData(figures.data)) {
    // The card keeps its place, so the Visitor sees why it is empty (spec #71, story 37). The checks may judge another
    // Series than the one drawn, so what they found still shows.
    return (
      <>
        {banner}
        <div className="flex flex-1 items-center justify-center rounded-md text-center">
          <p className="text-label-1 text-muted-foreground">No data for {scope}</p>
        </div>
      </>
    );
  }
  // Tiles show and judge the real figures, whatever the Measure: one with no change a year back is still in the period shown.
  /** What a tile needs to hide and show its line; nothing without a line in the period shown, since there is nothing to hide. */
  const toggling = (line: LineFigures) =>
    drawsLine(line) ? { shown: !hidden.has(line.name), onToggle: () => toggle(line.name) } : {};
  const total = figures.data.lines.find((line) => line.isTotal);
  return (
    <>
      <MeasureSwitch offered={measured.offered} measure={measured.figures.measure} onChoose={measured.choose} />
      {banner}
      {total ? (
        <TotalAndCompanies
          total={total}
          partialTotal={figures.data.partialTotal}
          companies={figures.data.lines.filter((line) => line !== total)}
          toggling={toggling}
        />
      ) : (
        // With one Region, its tile alone, in the first column (Owner, 2026-12-14); the chart takes the room left, so the
        // card keeps its height. Two companies share the row: their figures can move by hundreds of points, too wide for a third of it.
        <ul
          className={cn(
            "grid gap-4 max-md:grid-cols-1 max-md:gap-2",
            scope === "Worldwide" && figures.data.lines.length === 2 ? "grid-cols-2" : "grid-cols-3",
          )}
        >
          {scope === "All regions"
            ? REGIONS.map((region) => {
                const r = figures.data.lines.find((line) => line.name === region);
                return r?.latest ? (
                  <LatestValue key={region} line={r} percentOf={PERCENT_OF[number]} {...toggling(r)} />
                ) : (
                  <NoDataTag key={region} region={region} />
                );
              })
            : figures.data.lines.map((line) => (
                <LatestValue key={line.name} line={line} percentOf={PERCENT_OF[number]} {...(scope === "Worldwide" && toggling(line))} />
              ))}
        </ul>
      )}
      <IndicatorChart
        name={name}
        figures={measured.figures}
        percentOf={PERCENT_OF[number]}
        focusLine={focusLine}
        onFocusLine={setFocusLine}
        hiddenLines={isRegion(scope) ? undefined : hidden}
        showBreaks={showBreaks}
      />
    </>
  );
}

/** Whether any Region shown has a value: a Region whose Series has none yet has no data either. One older than the period shown counts. */
const hasData = (figures: IndicatorFigures) => figures.lines.some((line) => line.latest !== null);

/**
 * Above the hyperscaler chart (spec #71, stories 54 and 55): the total in one low tile, then one chip per company with
 * its latest value, since eight tiles would leave the chart no room. While some companies have not reported the latest
 * quarter, the total keeps the last full quarter's figure, with its period, and says how many have reported since.
 */
function TotalAndCompanies({
  total,
  partialTotal,
  companies,
  toggling,
}: {
  total: LineFigures;
  partialTotal: string | null;
  companies: LineFigures[];
  toggling: (line: LineFigures) => { shown?: boolean; onToggle?: () => void };
}) {
  const { latest } = total;
  const { shown = true, onToggle } = toggling(total);
  const { figure, description } = latest ? tileFigure(latest.value, total.unit, total.decimals) : { figure: "", description: "" };
  const Tile = onToggle ? "button" : "div";
  return (
    <ul className="flex flex-wrap gap-x-2">
      <li className="mb-1 flex w-full min-w-0">
        <Tile
          {...(onToggle && { type: "button" as const, "aria-pressed": shown, onClick: onToggle })}
          className={cn(TILE, "flex-wrap items-center justify-between gap-x-3 gap-y-2 py-2.5", onToggle && [TILE_BUTTON, pressed(shown)], shown ? TILE_ON : TILE_OFF)}
        >
          <span className="flex items-center gap-2 whitespace-nowrap">
            <LineSample style={total.style} />
            <span className="text-label-2 text-muted-foreground">Total</span>
            {latest && <FigureAndChange line={total} figure={figure} value={latest.value} />}
          </span>
          <span className="flex flex-col gap-1 text-label-2 text-muted-foreground">
            {latest && <span>{partialTotal ? `${description} · ${formatPeriod(latest.period, total.frequency)}` : description}</span>}
            {partialTotal && <span>{partialTotal}</span>}
          </span>
        </Tile>
      </li>
      {companies.map((company) => {
        if (!company.latest) return null;
        const { shown = true, onToggle } = toggling(company);
        return (
          <li key={company.name}>
            {/* Several rows of chips: 40 px each, so their hit areas never overlap. */}
            <Toggle className="h-10" pressed={shown} onPressedChange={onToggle} disabled={!onToggle}>
              {company.name}
              <span className="text-muted-foreground">
                {tileFigure(company.latest.value, company.unit, company.decimals).figure}
                {/* A company ahead of the total says its quarter, or its figure would pass for a part of that total. */}
                {partialTotal && latest && company.latest.period > latest.period && ` · ${formatPeriod(company.latest.period, "quarterly").split(" ")[0]}`}
              </span>
            </Toggle>
          </li>
        );
      })}
    </ul>
  );
}

const TILE = "flex w-full min-w-0 rounded-md border bg-white px-4 text-left transition-opacity duration-150 motion-reduce:transition-none";
const TILE_BUTTON = "cursor-pointer hover:bg-background focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";
const TILE_ON = "border-muted";
const TILE_OFF = "border-dashed border-border opacity-55";
/** Pressing fades a tile, a hidden one from its own 55%. */
const pressed = (shown: boolean) => (shown ? "active:opacity-70" : "active:opacity-40");

/** A latest value, with its change over a year in a pill where it is known. */
function FigureAndChange({ line, figure, value }: { line: LineFigures; figure: string; value: number }) {
  const change =
    line.yearBefore === null
      ? null
      : formatChange(value, line.yearBefore, line.unit, Math.min(line.decimals, 1), { withPeriod: false });
  return (
    <span className="flex items-center gap-2 whitespace-nowrap">
      <span className="font-display text-metric-1 text-foreground">{figure}</span>
      {change && (
        <span className="rounded-full bg-muted px-2 py-1 text-label-2 leading-none text-foreground">{change}</span>
      )}
    </span>
  );
}

/**
 * The tile of a Region, or of a company where there are few (design D, option C; Owner 2026-12-14): its line sample and name, then its latest
 * value with its change over a year in a pill, then one line saying what the figure is. Every tile
 * has these three lines, each on one line, so tiles line up from one card to the next. With All
 * regions, pressing it hides or shows the Region's line, so the tiles are also the chart's legend;
 * with one Region, the same tile shows alone and toggles nothing. A latest value older than the period
 * shown carries its period, first on the last line so that it is never cut, and has no line to toggle.
 */
function LatestValue({
  line,
  percentOf,
  shown = true,
  onToggle,
}: {
  line: LineFigures;
  percentOf: string | undefined;
  shown?: boolean;
  /** Absent when its tile toggles nothing: with one Region, or without a line in the period shown. */
  onToggle?: () => void;
}) {
  const { name, style, latest, unit, decimals, frequency } = line;
  if (!latest) return null;
  // The change over a year is worked out from the real values, at the tile's one decimal.
  const { figure, description } = tileFigure(latest.value, unit, decimals, percentOf);
  const caption = drawsLine(line) ? description : `${formatPeriod(latest.period, frequency)} · ${description}`;
  const Tile = onToggle ? "button" : "div";
  return (
    <li className="flex min-w-0">
      <Tile
        {...(onToggle && { type: "button" as const, "aria-pressed": shown, onClick: onToggle })}
        className={cn(TILE, "flex-col items-start gap-2.5 py-3.5", onToggle && [TILE_BUTTON, pressed(shown)], shown ? TILE_ON : TILE_OFF)}
      >
        {/* On a phone the name and the value share one line, so the stacked tiles stay short. */}
        <span className="flex w-full min-w-0 flex-col items-start gap-2.5 max-md:flex-row max-md:items-center max-md:justify-between max-md:gap-3">
          <span className="flex w-full min-w-0 items-center gap-1 text-label-2 whitespace-nowrap text-muted-foreground max-md:w-auto max-md:shrink-0">
            <LineSample style={style} />
            <span className="truncate">{isRegion(name) ? REGION_NAME[name] : name}</span>
          </span>
          <FigureAndChange line={line} figure={figure} value={latest.value} />
        </span>
        <OneLine text={caption} className="-mt-1 text-label-2 text-muted-foreground" />
      </Tile>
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

/** The card's exact shape while its data loads (Loading skeleton). */
function CardSkeleton({ name }: { name: string }) {
  return (
    <Card className={CARD_SIZE} aria-busy="true">
      <span className="sr-only">Loading {name}</span>
      <Skeleton className="h-[22px] w-3/5" />
      <Skeleton className="h-9 w-72 max-w-full shrink-0 rounded-full" />
      <div className="grid grid-cols-3 gap-4 max-md:grid-cols-1 max-md:gap-2">
        <Skeleton className="h-20 rounded-md max-md:h-14" />
        <Skeleton className="h-20 rounded-md max-md:h-14" />
        <Skeleton className="h-20 rounded-md max-md:h-14" />
      </div>
      <Skeleton className="w-full rounded-md" style={{ height: CHART_HEIGHT }} />
    </Card>
  );
}
