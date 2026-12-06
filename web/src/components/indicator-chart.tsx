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
import { formatPeriod, formatValue } from "@/lib/format";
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
    // label-2, in pixels, for the text the chart draws itself.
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

export function IndicatorChart({ name, figures }: { name: string; figures: IndicatorFigures }) {
  const { start, end, regions } = figures;
  const episodes = useMemo(() => episodesBetween(start, end), [start, end]);
  const definition = useMemo(() => {
    const colours = tokens();
    const [low, high] = valueDomain(regions);
    const figuresOf = new Map(regions.map((r) => [r.region, r]));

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
              dy: 11,
              fontSize: colours.label2,
              fontWeight: 500,
              fill: colours.muted,
            }),
          ),
          crosshair({ x: true, y: false, stroke: colours.black, strokeOpacity: 0.5 }),
          ...regions.map((r) =>
            lineY(
              r.points.map((p) => ({ region: r.region, date: p.date, value: p.value })),
              { id: `line-${r.region}`, x: "date", y: "value", z: "region", ...lineStyle(r.region, colours) },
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
        ],
        scales: {
          x: {
            scale: scaleUtc().domain([start, end]),
            axis: { ticks: { count: Math.max(2, Math.floor(width / 60)), format: yearLabel(width) } },
          },
          y: {
            scale: scaleLinear().domain([low, high]),
            grid: { stroke: colours.hairline, strokeOpacity: 1, strokeDasharray: "3 4" },
            axis: {
              line: false,
              ticks: { count: 4, size: 0, format: (v: number) => formatValue(v, regions[0]?.unit ?? "", Number.isInteger(v) ? 0 : (regions[0]?.decimals ?? 1)) },
            },
          },
        },
      }),
    });
  }, [regions, start, end, episodes, figures.frequency]);

  const episodeNames = episodes.map((e) => e.name);
  return (
    <Chart
      definition={definition}
      height={CHART_HEIGHT}
      style={TOOLTIP_STYLE}
      className="min-w-0 font-ui text-label-2 text-muted-foreground"
      ariaLabel={`${name}, ${regions.map((r) => r.region).join(", ")}, ${formatPeriod(start, "monthly")} to ${formatPeriod(end, "monthly")}`}
      ariaDescription={episodeNames.length ? `Shaded: ${episodeNames.join(", ")}.` : undefined}
    />
  );
}
