// One Indicator over time, with the Historical episodes shaded behind it
// (spec #71, stories 24 to 26, 31 and 39), styled per
// design-system/data-visualisation.md.
import { type ChartPoint, crosshair, defineChart, dot, lineY, rect, ruleY, text } from "@tanstack/charts";
import { decorative } from "@tanstack/charts/mark/decorative";
import { Chart } from "@tanstack/charts/react";
import { scaleLinear } from "@tanstack/charts/scales/linear";
import { scaleUtc } from "@tanstack/charts/scales/time";
import { tooltip } from "@tanstack/charts/tooltip";
import type * as React from "react";
import { BreakTicks, type TimeAxis } from "@/components/break-ticks";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { formatNumberIn, formatPeriod, formatSigned, formatValue, tileFigureInOneLine, unitWords } from "@/lib/format";
import { cn } from "@/lib/utils";
import { episodesBetween, type HistoricalEpisode } from "@/lib/historical-episodes";
import { drawsLine, type LineFigures } from "@/lib/indicator-data";
import { LINE_STYLES, type LineStyle } from "@/lib/line-styles";
import type { MeasuredFigures } from "@/lib/measures";

export const CHART_HEIGHT = 240;

/** How much of a hidden line stays: a faint trace. */
const HIDDEN_STRENGTH = 0.08;
const NOTHING_HIDDEN: ReadonlySet<string> = new Set();

/** The date a Rebased chart sets every Region to 100, as its axis and its "i" panel write it; null when not Rebased. */
export function rebasedOn({ rebasedAt, frequencies }: MeasuredFigures): string | null {
  // It reads like the most frequent line's periods, as the tooltip's date does.
  return rebasedAt ? formatPeriod(rebasedAt, frequencies[0] ?? "monthly") : null;
}

/**
 * The Regions' units, each named with its Regions, when the lines drawn as they are do not share one
 * ("US: percent · EU, FR: balance of answers"); null when they do.
 */
function mixedUnits({ lines, measure }: MeasuredFigures): string | null {
  const drawn = lines.filter(drawsLine);
  const units = [...new Set(drawn.map((r) => r.unit))];
  if (measure !== "Level" || units.length < 2) return null;
  return units.map((u) => `${drawn.filter((r) => r.unit === u).map((r) => r.name).join(", ")}: ${u}`).join(" · ");
}

/** Below this, a chart is too short to read; the card's latest values never take that much room. */
export const MIN_CHART_HEIGHT = 160;

// The tooltip looks like Spock's other pop-overs: paper, the overlay shadow, 12 px radius, label-2.
export const TOOLTIP_STYLE = {
  "--ts-chart-tooltip-background": "var(--color-popover)",
  "--ts-chart-tooltip-color": "var(--color-popover-foreground)",
  "--ts-chart-tooltip-border": "none",
  "--ts-chart-tooltip-border-radius": "var(--radius-md)",
  "--ts-chart-tooltip-shadow": "var(--shadow-overlay)",
  "--ts-chart-tooltip-padding": "8px 12px",
  "--ts-chart-tooltip-font": "var(--text-label-2--font-weight) var(--text-label-2)/var(--text-label-2--line-height) var(--font-ui)",
} as React.CSSProperties;

/**
 * The library stops a tooltip at 80% of the chart's width; on a phone, an index or a change and its real figure need more,
 * or the Region's name breaks to one letter a line.
 */
const WIDE_TOOLTIP_STYLE = { ...TOOLTIP_STYLE, "--ts-chart-tooltip-max-width": "min(24rem, 100%)" } as React.CSSProperties;

interface Row {
  line: string;
  date: Date;
  value: number | null;
  /** The real figure, on a Rebased line or a 12-month change. */
  real?: number | null;
}

/** Design tokens, read from CSS so a token change restyles the chart (design-system/README.md). */
export function tokens() {
  const css = getComputedStyle(document.documentElement);
  const token = (name: string) => css.getPropertyValue(name).trim();
  return {
    us: token("--color-series-us"),
    grey: token("--color-grey"),
    fr: token("--color-series-fr"),
    black: token("--color-black"),
    episode: token("--color-episode"),
    gapWash: token("--color-gap-wash"),
    chip: token("--color-chip"),
    card: token("--color-card"),
    // A Pattern chart's bars below the number needed; the leaders to the companies' names.
    heat3: token("--color-heat-3"),
    muted: token("--color-muted-foreground"),
    hairline: token("--color-hairline"),
    // label-1 and label-2, in pixels, for the text the chart draws itself.
    label1: Number.parseFloat(token("--text-label-1")) * Number.parseFloat(css.fontSize),
    label2: Number.parseFloat(token("--text-label-2")) * Number.parseFloat(css.fontSize),
  };
}

/** A line's stroke, as the chart library takes it. */
function strokeOf(style: LineStyle) {
  const { stroke, width, dash } = LINE_STYLES[style];
  return { stroke, strokeWidth: width, strokeDasharray: dash };
}

/** The y range, rounded, so the episode bands can span exactly the whole plot. */
function valueDomain(lines: LineFigures[], showsChange: boolean): [number, number] {
  const values = lines.flatMap((r) => r.points.flatMap((p) => (p.value === null ? [] : [p.value])));
  if (values.length === 0) return [0, 1];
  // A change is read against zero, so its line is always in view, even above or below every value.
  if (showsChange) values.push(0);
  if (showsChange && values.every((v) => v === 0)) return [-1, 1];
  const [low, high] = scaleLinear()
    .domain([Math.min(...values), Math.max(...values)])
    .nice(5)
    .domain();
  return [low, high];
}

/** About one year label per 60 px; years shortened ("’18") on narrow charts. */
export function yearLabel(width: number) {
  return (value: Date) => (width < 480 ? `’${String(value.getUTCFullYear()).slice(2)}` : String(value.getUTCFullYear()));
}

export const yearsBetween = (start: Date, end: Date) => Math.floor((end.getTime() - start.getTime()) / (365.25 * 24 * 3600 * 1000));

/** Keeps a band's full name only where it fits (Historical episode band). */
export function episodeLabel(episode: HistoricalEpisode, plotWidth: number, start: Date, end: Date) {
  const bandWidth = ((episode.end.getTime() - episode.start.getTime()) / (end.getTime() - start.getTime())) * plotWidth;
  return bandWidth >= episode.name.length * 7 + 12 ? episode.name : episode.shortName;
}

/** Pushes end-of-line labels apart, in the y unit, so two close lines' names never touch. */
export function spreadApart<K>(ends: { key: K; value: number }[], minGap: number) {
  const sorted = [...ends].sort((a, b) => a.value - b.value);
  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i].value - sorted[i - 1].value < minGap) sorted[i] = { ...sorted[i], value: sorted[i - 1].value + minGap };
  }
  return new Map(sorted.map((e) => [e.key, e.value]));
}

/** The share of the time axis left free after today for the leaders, from lines drawn alike to their names. */
const LEADER_ROOM = 0.06;

/** About how wide, in pixels, the companies' names at the right are. */
const NAMES_WIDTH = 72;

/** How close, in pixels, the pointer must be to a line to put it forward. */
const LINE_REACH = 16;

/** How long the mouse rests on a line before the others fade, so sweeping across the chart does not flicker. */
const REST_BEFORE_FADE = 80;

/**
 * Labels lines at their end only from this width; below it the Region tags stay the key (rule 7), except where lines
 * look alike and only their names tell them apart (the companies next to their total).
 */
export const END_LABELS_MIN_WIDTH = 480;

export function IndicatorChart({
  name,
  figures,
  percentOf,
  focusLine = null,
  onFocusLine,
  hiddenLines = NOTHING_HIDDEN,
  showBreaks = true,
}: {
  name: string;
  figures: MeasuredFigures;
  /** What a plain "percent" is a percentage of, as on the Region tiles. */
  percentOf?: string;
  /** The line the mouse is on: the other lines fade. */
  focusLine?: string | null;
  /** Called with the line the mouse is on, or null when it leaves the lines. */
  onFocusLine?: (line: string | null) => void;
  /** The lines the Visitor turned off with their tile: they are nearly gone and leave the tooltip, the scale stays. */
  hiddenLines?: ReadonlySet<string>;
  /** Whether the major Breaks' ticks show; a large view can hide them (spec #71, story 51). */
  showBreaks?: boolean;
}) {
  const { start, end, lines, measure, rebasedAt, inPoints } = figures;
  const showsChange = measure === "12-month change";
  // Otherwise the scale is in the unit of the first line drawn: one without values in the period is not.
  const scaleLine = lines.find(drawsLine) ?? lines[0];
  // With no line at all, the value axis would measure nothing, so it says nothing.
  const empty = !lines.some(drawsLine);
  // Lines drawn alike are told apart by their names only.
  const alike = new Set(lines.map((l) => l.style)).size < lines.length;
  const mixed = mixedUnits(figures);
  // A rebased chart reads in index points, one decimal, with no unit (spec #71, story 29). Without one
  // unit for every line, or on a 12-month change, whose axis names it, the ticks are plain numbers.
  const unit = rebasedAt ? "index" : mixed || showsChange ? "" : (scaleLine?.unit ?? "percent");
  const decimals = rebasedAt || showsChange ? 1 : (scaleLine?.decimals ?? 1);
  // Where the time axis ends: today, or a little after it where leaders need room.
  const axisEnd = useMemo(
    () => (alike ? new Date(end.getTime() + (end.getTime() - start.getTime()) * LEADER_ROOM) : end),
    [alike, start, end],
  );
  // Each line's point at the date under the pointer, as the chart reports them.
  const pointsAtDate = useRef<readonly ChartPoint[]>([]);
  // The line waiting for the mouse to rest on it, and its timer.
  const pending = useRef<{ line: string; timer: ReturnType<typeof setTimeout> } | null>(null);
  const cancelPending = () => {
    if (pending.current) clearTimeout(pending.current.timer);
    pending.current = null;
  };
  useEffect(() => cancelPending, []);
  /** Puts a line forward once the mouse has rested on it; brings every line back at once. */
  const settleOn = (line: string | null) => {
    if (line === null || line === focusLine) {
      cancelPending();
      if (line !== focusLine) onFocusLine?.(null);
      return;
    }
    if (pending.current?.line === line) return;
    cancelPending();
    pending.current = {
      line,
      timer: setTimeout(() => {
        pending.current = null;
        onFocusLine?.(line);
      }, REST_BEFORE_FADE),
    };
  };
  // TanStack Charts does not put a line forward on hover by itself, so the nearest
  // line to the mouse, within reach, is found from the points at that date.
  const followPointer = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== "mouse" || !onFocusLine) return;
    const y = e.clientY - e.currentTarget.getBoundingClientRect().top;
    let nearest: { line: string; distance: number } | null = null;
    for (const point of pointsAtDate.current) {
      const row = point.datum as Row;
      if (row.value === null || hiddenLines.has(row.line)) continue;
      const distance = Math.abs(point.y - y);
      if (distance <= LINE_REACH && (!nearest || distance < nearest.distance)) nearest = { line: row.line, distance };
    }
    settleOn(nearest?.line ?? null);
  };
  // The chart fills the room the card leaves it, so a long unit above it never pushes it out of the card.
  const frame = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState(CHART_HEIGHT);
  useLayoutEffect(() => {
    const element = frame.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) =>
      setHeight(Math.max(MIN_CHART_HEIGHT, Math.floor(entry.contentRect.height))),
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  // Where the chart drew its time axis, so the Break ticks sit on it (issue #82).
  const [axis, setAxis] = useState<{ left: number; width: number; bottom: number } | null>(null);
  const timeAxis = useMemo<TimeAxis | null>(() => {
    if (!axis) return null;
    // The time scale is linear in time, from the chart's start to its end.
    const span = axisEnd.getTime() - start.getTime();
    return { x: (date) => axis.left + ((date.getTime() - start.getTime()) / span) * axis.width, bottom: axis.bottom };
  }, [axis, start, axisEnd]);
  const episodes = useMemo(() => episodesBetween(start, end), [start, end]);
  // The date in the tooltip reads like the most frequent line's periods, the ones it can land on.
  const tooltipFrequency = figures.frequencies[0] ?? "monthly";
  const definition = useMemo(() => {
    const colours = tokens();
    const [low, high] = valueDomain(lines, showsChange);
    const figuresOf = new Map(lines.map((l) => [l.name, l]));
    // Fades a line, latest point and name while the mouse is on another line
    // (Motion and interaction, Hover highlight).
    // A hidden line keeps a trace, so the Visitor sees where it was (Owner, 2026-12-14, design D).
    const strength = (line: string) =>
      hiddenLines.has(line) ? HIDDEN_STRENGTH : focusLine && focusLine !== line ? 0.2 : 1;
    const withLatest = lines.flatMap((r) =>
      r.latest && r.latestOnChart !== null && !hiddenLines.has(r.name) ? [{ ...r, period: r.latest.period, value: r.latestOnChart }] : [],
    );

    // Each line named at its end, in its colour (data-visualisation.md, rule 6).
    const endLabels = (width: number) => {
      if (width < END_LABELS_MIN_WIDTH && !alike) return [];
      // Many names, so smaller ones, in one column at the right, each led to by a thin line from its last point:
      // pushed apart, a name may sit beside another line's end.
      const fontSize = alike ? colours.label2 : colours.label1;
      // The plot is the chart minus the x-axis and the episode names above it.
      const plotHeight = height - 50;
      const placed = spreadApart(
        withLatest.map((r) => ({ key: r.name, value: r.value })),
        ((fontSize + 4) / plotHeight) * (high - low),
      );
      const rows = withLatest.map((r) => ({
        name: r.name,
        date: alike ? axisEnd : r.period,
        value: placed.get(r.name) ?? r.value,
        colour: `color-mix(in srgb, ${strokeOf(r.style).stroke} ${strength(r.name) * 100}%, transparent)`,
      }));
      const leaders = alike
        ? withLatest.map((r) =>
            decorative(
              lineY(
                [
                  { date: r.period, value: r.value },
                  { date: axisEnd, value: placed.get(r.name) ?? r.value },
                ],
                { id: `leader-${r.name}`, x: "date", y: "value", stroke: colours.heat3, strokeWidth: 1, strokeOpacity: strength(r.name) },
              ),
            ),
          )
        : [];
      return [
        ...leaders,
        decorative(
          text(rows, {
            id: "end-labels",
            x: "date",
            y: "value",
            text: "name",
            anchor: "start",
            dx: alike ? 4 : 8,
            fontSize,
            fontWeight: 600,
            fill: (row) => row.colour,
          }),
        ),
      ];
    };

    return defineChart({
      focus: "group-x",
      maxFocusDistance: Number.POSITIVE_INFINITY,
      tooltip: {
        use: tooltip,
        content: (points: readonly ChartPoint[]) => ({
          title: points[0] ? formatPeriod(points[0].xValue as Date, tooltipFrequency) : "",
          rows: points.flatMap((point) => {
            const row = point.datum as Row;
            const line = figuresOf.get(row.line);
            if (row.value === null || !line || hiddenLines.has(row.line)) return [];
            // A Rebased line or a 12-month change shows its value on the chart and its real figure (ADR 0008).
            const onChart = rebasedAt
              ? formatNumberIn(row.value, unit, decimals)
              : showsChange
                ? // As the tile writes its change over a year.
                  formatSigned(row.value, inPoints, Math.min(line.decimals, 1))
                : formatValue(row.value, line.unit, line.decimals);
            const real = row.real == null ? "" : ` · ${tileFigureInOneLine(row.real, line.unit, line.decimals, percentOf)}`;
            return [{ label: row.line, value: `${onChart}${real}` }];
          }),
        }),
      },
      chart: ({ width }) => ({
        marks: [
          // Episode bands sit under everything, and take no pointer focus.
          decorative(
            rect(episodes, { x1: "start", x2: "end", y1: () => low, y2: () => high, fill: colours.episode, inset: 0 }),
          ),
          decorative(
            text(episodes, {
              x: "start",
              y: () => high,
              text: (e) => episodeLabel(e, width - (alike ? NAMES_WIDTH : 0) - 48, start, axisEnd),
              anchor: "start",
              dx: 6,
              // Above the plot, so a peak can never run into the name.
              dy: -10,
              fontSize: colours.label2,
              fontWeight: 500,
              fill: colours.muted,
            }),
          ),
          // The index-100 line of a rebased chart: grey, dashed 3/3 (data-visualisation.md, Axes and grid).
          ...(rebasedAt ? [decorative(ruleY([100], { stroke: colours.grey, strokeWidth: 1, strokeDasharray: "3 3" }))] : []),
          // The zero line of a 12-month change: solid, so it stands apart from the dashed gridlines.
          ...(showsChange ? [decorative(ruleY([0], { stroke: colours.hairline, strokeWidth: 1 }))] : []),
          crosshair({ x: true, y: false, stroke: colours.black, strokeOpacity: 0.5 }),
          ...lines.map((r) =>
            lineY(
              r.points.map((p) => ({ line: r.name, date: p.date, value: p.value, real: p.real })),
              {
                id: `line-${r.name}`,
                x: "date",
                y: "value",
                z: "line",
                ...strokeOf(r.style),
                strokeOpacity: strength(r.name),
              },
            ),
          ),
          // The latest point: a 4 px dot in the line's colour (data-visualisation.md, Axes and grid).
          ...lines.map((r) =>
            decorative(
              dot(r.latest && r.latestOnChart !== null ? [{ date: r.latest.period, value: r.latestOnChart }] : [], {
                id: `latest-${r.name}`,
                x: "date",
                y: "value",
                r: 2,
                fill: strokeOf(r.style).stroke,
                fillOpacity: strength(r.name),
              }),
            ),
          ),
          ...endLabels(width),
        ],
        scales: {
          x: {
            scale: scaleUtc().domain([start, axisEnd]),
            axis: {
              // At most one label a year: a wide chart (a large view) would otherwise repeat a year.
              ticks: { count: Math.max(2, Math.min(Math.floor(width / 60), yearsBetween(start, end))), format: (date: Date) => (date > end ? "" : yearLabel(width)(date)) },
              // label-2 at full strength: the library's default is 10–11 px at 76% opacity.
              tickLabels: { fontSize: colours.label2, fontWeight: 500, opacity: 1 },
            },
          },
          y: {
            scale: scaleLinear().domain([low, high]),
            grid: { stroke: colours.hairline, strokeOpacity: 1, strokeDasharray: "3 4" },
            axis: {
              line: false,
              tickLabels: { fontSize: colours.label2, fontWeight: 500, opacity: 1 },
              ticks: { count: 4, size: 0, format: (v: number) => empty ? "" :
                  // Numbers only: the unit's words sit once above the axis, and would crowd the plot on every tick.
                  formatNumberIn(v, unit, Number.isInteger(v) ? 0 : decimals),
              },
            },
          },
        },
      }),
    });
  }, [lines, alike, rebasedAt, showsChange, inPoints, percentOf, unit, decimals, empty, start, end, axisEnd, episodes, tooltipFrequency, focusLine, hiddenLines, height]);

  const episodeNames = episodes.map((e) => e.name);
  // The y-axis is labelled with its unit once, at its top (data-visualisation.md, Axes and grid); "%" is on every tick.
  // A rebased chart says so there instead of a unit (spec #71, story 29).
  const axisUnit = empty
    ? null
    : rebasedAt
      ? `Index, ${rebasedOn(figures)} = 100`
      : showsChange
        ? `12-month change, ${inPoints ? "points" : "%"}`
        : (mixed ?? unitWords(unit));
  const linesShown = lines.filter((l) => !hiddenLines.has(l.name) && drawsLine(l));
  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-1">
      {axisUnit && <span className="text-label-2 text-muted-foreground">{axisUnit}</span>}
      <div
        ref={frame}
        className="relative min-h-0 min-w-0 flex-1"
        onPointerMove={followPointer}
        onPointerLeave={(e) => e.pointerType === "mouse" && settleOn(null)}
      >
      <Chart
        definition={definition}
        height={height}
        style={measure === "Level" ? TOOLTIP_STYLE : WIDE_TOOLTIP_STYLE}
        // Lines fade out in 250 ms, settling gently, and come back in 150 ms; nothing moves
        // under reduced motion (data-visualisation.md, Motion and interaction).
        className={cn(
          "min-w-0 font-ui text-label-2 text-muted-foreground",
          "[&_:is(path,circle,text)]:transition-[stroke-opacity,fill-opacity,fill] motion-reduce:[&_:is(path,circle,text)]:transition-none",
          focusLine
            ? "[&_:is(path,circle,text)]:duration-250 [&_:is(path,circle,text)]:ease-out"
            : "[&_:is(path,circle,text)]:duration-150 [&_:is(path,circle,text)]:ease-in-out",
        )}
        ariaLabel={`${name}, ${empty ? "no values" : linesShown.map((l) => l.name).join(", ")}, ${formatPeriod(start, "monthly")} to ${formatPeriod(end, "monthly")}`}
        ariaDescription={episodeNames.length ? `Shaded: ${episodeNames.join(", ")}.` : undefined}
        onFocusGroupChange={(points) => {
          pointsAtDate.current = points;
        }}
        onRender={({ scene }) => {
          const { x, width, y, height: plotHeight } = scene.chart;
          const next = { left: x, width, bottom: y + plotHeight };
          setAxis((previous) =>
            previous && previous.left === next.left && previous.width === next.width && previous.bottom === next.bottom
              ? previous
              : next,
          );
        }}
      />
      {showBreaks && timeAxis && <BreakTicks
          lines={linesShown}
          axis={timeAxis}
          focusLine={focusLine}
        />}
      </div>
    </div>
  );
}
