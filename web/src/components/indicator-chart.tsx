// One Indicator over time, with the Historical episodes shaded behind it
// (spec #71, stories 24 to 26, 31 and 39), styled per
// design-system/data-visualisation.md.
import { type ChartPoint, crosshair, defineChart, dot, lineY, rect, text } from "@tanstack/charts";
import { decorative } from "@tanstack/charts/mark/decorative";
import { Chart } from "@tanstack/charts/react";
import { scaleLinear } from "@tanstack/charts/scales/linear";
import { scaleUtc } from "@tanstack/charts/scales/time";
import { tooltip } from "@tanstack/charts/tooltip";
import type * as React from "react";
import { useMemo } from "react";
import { formatChange, formatPeriod, formatValue } from "@/lib/format";
import { episodesBetween, type HistoricalEpisode } from "@/lib/historical-episodes";
import type { IndicatorFigures, Region, RegionFigures } from "@/lib/indicator-data";

export const CHART_HEIGHT = 240;

// The tooltip looks like Spock's other pop-overs: paper, the overlay shadow, 12 px radius, label-2.
const TOOLTIP_STYLE = {
  "--ts-chart-tooltip-background": "var(--color-popover)",
  "--ts-chart-tooltip-color": "var(--color-popover-foreground)",
  "--ts-chart-tooltip-border": "none",
  "--ts-chart-tooltip-border-radius": "var(--radius-md)",
  "--ts-chart-tooltip-shadow": "var(--shadow-overlay)",
  "--ts-chart-tooltip-padding": "8px 12px",
  "--ts-chart-tooltip-font": "var(--text-label-2--font-weight) var(--text-label-2)/var(--text-label-2--line-height) var(--font-ui)",
} as React.CSSProperties;

interface Row {
  region: Region;
  date: Date;
  value: number | null;
}

/** Design tokens, read from CSS so a token change restyles the chart (design-system/README.md). */
function tokens() {
  const css = getComputedStyle(document.documentElement);
  const token = (name: string) => css.getPropertyValue(name).trim();
  return {
    us: token("--color-series-us"),
    fr: token("--color-series-fr"),
    black: token("--color-black"),
    episode: token("--color-episode"),
    muted: token("--color-muted-foreground"),
    hairline: token("--color-hairline"),
    // label-1 and label-2, in pixels, for the text the chart draws itself.
    label1: Number.parseFloat(token("--text-label-1")) * Number.parseFloat(css.fontSize),
    label2: Number.parseFloat(token("--text-label-2")) * Number.parseFloat(css.fontSize),
  };
}

/** Line styles per Region: EU is black and dashed, since silver is too faint for a line. */
function lineStyle(region: Region, colours: ReturnType<typeof tokens>) {
  switch (region) {
    case "US":
      return { stroke: colours.us, strokeWidth: 2 };
    case "FR":
      return { stroke: colours.fr, strokeWidth: 2 };
    case "EU":
      return { stroke: colours.black, strokeWidth: 1.5, strokeDasharray: "5 4" };
  }
}

/** The y range, rounded, so the episode bands can span exactly the whole plot. */
function valueDomain(regions: RegionFigures[]): [number, number] {
  const values = regions.flatMap((r) => r.points.flatMap((p) => (p.value === null ? [] : [p.value])));
  if (values.length === 0) return [0, 1];
  const [low, high] = scaleLinear()
    .domain([Math.min(...values), Math.max(...values)])
    .nice(5)
    .domain();
  return [low, high];
}

/** About one year label per 60 px; years shortened ("’18") on narrow charts. */
function yearLabel(width: number) {
  return (value: Date) => (width < 480 ? `’${String(value.getUTCFullYear()).slice(2)}` : String(value.getUTCFullYear()));
}

/** Keeps a band's full name only where it fits (Historical episode band). */
function episodeLabel(episode: HistoricalEpisode, plotWidth: number, start: Date, end: Date) {
  const bandWidth = ((episode.end.getTime() - episode.start.getTime()) / (end.getTime() - start.getTime())) * plotWidth;
  return bandWidth >= episode.name.length * 7 + 12 ? episode.name : episode.shortName;
}

// PROTOTYPE (roast of issue #77's chart): how the lines are named. Throwaway.
//   A: Region name at the end of each line, chips keep the header.
//   B: no labels on the chart; the chips are the key, and pointing at one lightens the other lines.
//   C: Region name and latest value at the end of each line; the header row goes.
export type Labelling = "A" | "B" | "C";

/** Spreads end-of-line labels apart so they never touch (values in the y unit). */
function dodge(ends: { region: Region; value: number }[], minGap: number) {
  const sorted = [...ends].sort((a, b) => a.value - b.value);
  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i].value - sorted[i - 1].value < minGap) sorted[i] = { ...sorted[i], value: sorted[i - 1].value + minGap };
  }
  return new Map(sorted.map((e) => [e.region, e.value]));
}

export function IndicatorChart({
  name,
  figures,
  labelling = "A",
  focusRegion = null,
}: { name: string; figures: IndicatorFigures; labelling?: Labelling; focusRegion?: Region | null }) {
  const { start, end, regions } = figures;
  const episodes = useMemo(() => episodesBetween(start, end), [start, end]);
  const definition = useMemo(() => {
    const colours = tokens();
    const [low, high] = valueDomain(regions);
    const figuresOf = new Map(regions.map((r) => [r.region, r]));
    // PROTOTYPE, variant C: the header row is gone, so the chart takes its height.
    const height = labelling === "C" ? CHART_HEIGHT + 60 : CHART_HEIGHT;
    const withLatest = regions.flatMap((r) => (r.latest ? [{ ...r, latest: r.latest }] : []));

    // PROTOTYPE: labels at the end of the lines (variants A and C). Dropped under 480 px for A (rule 7).
    const endLabels = (width: number) => {
      if (labelling === "B" || (labelling === "A" && width < 480)) return [];
      const plotHeight = height - 50;
      const lineHeight = labelling === "C" ? colours.label1 + colours.label2 + 6 : colours.label1 + 4;
      const placed = dodge(
        withLatest.map((r) => ({ region: r.region, value: r.latest.value })),
        (lineHeight / plotHeight) * (high - low),
      );
      const rows = withLatest.map((r) => ({
        region: r.region,
        date: r.latest.period,
        value: placed.get(r.region) ?? r.latest.value,
        name: labelling === "C" ? `${r.region} ${formatValue(r.latest.value, r.unit, r.decimals)}` : r.region,
        change: r.yearBefore === null ? "" : formatChange(r.latest.value, r.yearBefore, r.unit, r.decimals),
        colour: lineStyle(r.region, colours).stroke,
      }));
      const marks = [
        decorative(
          text(rows, {
            id: "end-name",
            x: "date",
            y: "value",
            text: "name",
            anchor: "start",
            dx: 8,
            dy: labelling === "C" ? -colours.label2 / 2 - 1 : 0,
            fontSize: colours.label1,
            fontWeight: 600,
            fill: (row) => row.colour,
          }),
        ),
      ];
      if (labelling === "C")
        marks.push(
          decorative(
            text(rows, {
              id: "end-change",
              x: "date",
              y: "value",
              text: "change",
              anchor: "start",
              dx: 8,
              dy: colours.label1 / 2 + 2,
              fontSize: colours.label2,
              fontWeight: 500,
              fill: colours.muted,
            }),
          ),
        );
      return marks;
    };

    return defineChart({
      focus: "group-x",
      maxFocusDistance: Number.POSITIVE_INFINITY,
      tooltip: {
        use: tooltip,
        content: (points: readonly ChartPoint[]) => ({
          title: points[0] ? formatPeriod(points[0].xValue as Date, figures.frequency) : "",
          rows: points.flatMap((point) => {
            const row = point.datum as Row;
            const region = figuresOf.get(row.region);
            return row.value === null || !region
              ? []
              : [{ label: row.region, value: formatValue(row.value, region.unit, region.decimals) }];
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
              text: (e) => episodeLabel(e, width - 48, start, end),
              anchor: "start",
              dx: 6,
              // Above the plot, so a peak can never run into the name.
              dy: -10,
              fontSize: colours.label2,
              fontWeight: 500,
              fill: colours.muted,
            }),
          ),
          crosshair({ x: true, y: false, stroke: colours.black, strokeOpacity: 0.5 }),
          ...regions.map((r) =>
            lineY(
              r.points.map((p) => ({ region: r.region, date: p.date, value: p.value })),
              {
                id: `line-${r.region}`,
                x: "date",
                y: "value",
                z: "region",
                ...lineStyle(r.region, colours),
                strokeOpacity: focusRegion && focusRegion !== r.region ? 0.2 : 1,
              },
            ),
          ),
          // The latest point: a 4 px dot in the line's colour (data-visualisation.md, Axes and grid).
          ...regions.map((r) =>
            decorative(
              dot(r.latest ? [{ date: r.latest.period, value: r.latest.value }] : [], {
                id: `latest-${r.region}`,
                x: "date",
                y: "value",
                r: 2,
                fill: lineStyle(r.region, colours).stroke,
              }),
            ),
          ),
          ...endLabels(width),
        ],
        scales: {
          x: {
            scale: scaleUtc().domain([start, end]),
            axis: {
              ticks: { count: Math.max(2, Math.floor(width / 60)), format: yearLabel(width) },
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
              ticks: { count: 4, size: 0, format: (v: number) => formatValue(v, regions[0]?.unit ?? "", Number.isInteger(v) ? 0 : (regions[0]?.decimals ?? 1)) },
            },
          },
        },
      }),
    });
  }, [regions, start, end, episodes, figures.frequency, labelling, focusRegion]);

  const episodeNames = episodes.map((e) => e.name);
  return (
    <Chart
      definition={definition}
      height={labelling === "C" ? CHART_HEIGHT + 60 : CHART_HEIGHT}
      style={TOOLTIP_STYLE}
      className="min-w-0 font-ui text-label-2 text-muted-foreground"
      ariaLabel={`${name}, ${regions.map((r) => r.region).join(", ")}, ${formatPeriod(start, "monthly")} to ${formatPeriod(end, "monthly")}`}
      ariaDescription={episodeNames.length ? `Shaded: ${episodeNames.join(", ")}.` : undefined}
    />
  );
}
