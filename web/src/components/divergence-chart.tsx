// A Divergence card's chart on the Insights dashboard (issue #156): its two Indicators as two lines, headline black
// and second grey, the gap between them shaded, over the Historical episodes (Owner, 2026-12-12;
// design-system/data-visualisation.md, "Divergence chart"); for W8, one Indicator in the three Regions (#158). It never changes with the card's status: a Detection
// banner sits above it, never on it.
import { type ChartPoint, crosshair, defineChart, dot, lineY, rect, ruleY, text, areaY } from "@tanstack/charts";
import { decorative } from "@tanstack/charts/mark/decorative";
import { Chart } from "@tanstack/charts/react";
import { scaleLinear } from "@tanstack/charts/scales/linear";
import { scaleUtc } from "@tanstack/charts/scales/time";
import { tooltip } from "@tanstack/charts/tooltip";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  CHART_HEIGHT,
  END_LABELS_MIN_WIDTH,
  MIN_CHART_HEIGHT,
  episodeLabel,
  spreadApart,
  TOOLTIP_STYLE,
  tokens,
  yearLabel,
  yearsBetween,
} from "@/components/indicator-chart";
import { Cta } from "@/components/ui/cta";
import { Skeleton } from "@/components/ui/skeleton";
import { type DivergenceFigures, type DivergenceScale, type LineStroke, loadDivergenceFigures } from "@/lib/divergence-figures";
import { formatNumber, formatPeriod } from "@/lib/format";
import { episodesBetween } from "@/lib/historical-episodes";
import type { Period, Region } from "@/lib/indicator-data";
import { cn } from "@/lib/utils";

/** The lines' strokes (data-visualisation.md, Series). Each is used once per chart, so it also identifies its line. */
const LINE_SAMPLE: Record<LineStroke, string> = { black: "Solid black line", grey: "Solid grey line", dashed: "Dashed black line" };
const lineColour = (stroke: LineStroke, colours: ReturnType<typeof tokens>) => (stroke === "grey" ? colours.grey : colours.black);
const lineShape = (stroke: LineStroke) =>
  stroke === "dashed" ? { strokeWidth: 1.5, strokeDasharray: "5 4" } : { strokeWidth: 2 };

/** The tags above the chart, the unit line and the chart: one fixed height, so every state of the card matches. */
const AREA_HEIGHT = "h-76";
/** The same on a Large view, shorter on a phone: what its card (38 rem, 32 rem) has left under the header. */
const LARGE_AREA_HEIGHT = "h-[31.5rem] max-md:h-[26.5rem]";

/** A value as the y-axis writes it: "4.4%", "7,200", "112.5". */
function onAxis(value: number, scale: DivergenceScale, decimals: number) {
  return scale === "percent" ? `${formatNumber(value, decimals)}%` : formatNumber(value, decimals);
}

/** A line's latest value in its tag: "9.3%", "350 thousand", "7.7 million", or how far it moved since it was Rebased, "+23.0%". */
function latestWords(value: number, scale: DivergenceScale) {
  switch (scale) {
    case "percent":
      return `${formatNumber(value, 1)}%`;
    case "thousand":
      return `${formatNumber(value, 0)} thousand`;
    case "million":
      return `${formatNumber(value, 1)} million`;
    case "index": {
      const change = value - 100;
      const shown = formatNumber(Math.abs(change), 1);
      const sign = Number(shown) === 0 ? "" : change > 0 ? "+" : "−";
      return `${sign}${shown}%`;
    }
  }
}

/** The unit written once, at the top of the y-axis; none for rates, whose ticks carry "%". */
function axisWords(figures: DivergenceFigures) {
  if (figures.rebasedAt) {
    return `${figures.measured ? `${figures.measured} index` : "Index"}, ${formatPeriod(figures.rebasedAt, figures.frequency)} = 100`;
  }
  if (figures.scale === "thousand") return "Thousand";
  return figures.scale === "million" ? "Million" : null;
}

/**
 * The chart of a Divergence card, loaded on its own so "Reload data" reloads it only; or why there is none.
 * `chartRegion` is null for a chart that is the same whatever the Region chosen: worldwide figures (W9), or the
 * three Regions compared (W8).
 */
export function DivergenceFiguresView({
  relationship,
  question,
  region,
  chartRegion,
  period,
  large = false,
}: {
  relationship: number;
  question: string;
  /** The Region chosen for the page. */
  region: Region;
  /** The Region whose figures the chart draws, or null when the chart does not follow the Region chosen. */
  chartRegion: Region | null;
  period: Period;
  /** Drawn larger, on its Large view. */
  large?: boolean;
}) {
  const area = large ? LARGE_AREA_HEIGHT : AREA_HEIGHT;
  const figures = useQuery({
    queryKey: ["divergence", relationship, chartRegion, period],
    // Without one, any Region does: only worldwide Series, or each line's own Region, are chosen.
    queryFn: () => loadDivergenceFigures(relationship, chartRegion ?? "US", period),
    retry: 1,
  });
  useEffect(() => {
    if (figures.error) console.error(`Couldn't load W${relationship}:`, figures.error);
  }, [figures.error, relationship]);

  if (figures.isPending) {
    return (
      <div className={cn("mt-auto flex flex-col gap-3", area)} aria-busy="true">
        <span className="sr-only">Loading the chart</span>
        <div className="flex gap-3">
          <Skeleton className="h-7 w-32 rounded-full" />
          <Skeleton className="h-7 w-32 rounded-full" />
        </div>
        <Skeleton className="w-full flex-1 rounded-md" />
      </div>
    );
  }
  if (figures.isError) {
    return (
      <div className={cn("mt-auto flex flex-col items-center justify-center gap-4 text-center", area)}>
        <p className="text-label-1 text-muted-foreground">Couldn't load this chart</p>
        <Cta variant="secondary" onClick={() => figures.refetch()} disabled={figures.isFetching}>
          Reload data
        </Cta>
      </div>
    );
  }
  if (!figures.data) {
    // The card keeps its place and height, so the page does not jump (spec #149, story 9 of the card).
    return (
      <div className={cn("mt-auto flex items-center justify-center text-center", area)}>
        <p className="text-label-1 text-muted-foreground">No data for {region}</p>
      </div>
    );
  }
  const data = figures.data;
  const unit = axisWords(data);
  return (
    <div className={cn("mt-auto flex min-w-0 flex-col gap-3", area)}>
      {/* The tags are the chart's legend and carry each line's latest value, so the tooltip is never essential. */}
      <ul className="flex flex-wrap gap-2">
        {data.lines.map(({ name, stroke, latest }) => (
          // On a narrow card a long tag breaks between its name and its value, never inside either.
          <li
            key={stroke}
            className="inline-flex min-h-7 w-fit flex-wrap items-center gap-x-1.5 rounded-[14px] bg-chip px-3 py-1 text-[15px] leading-5 font-medium text-foreground"
          >
            <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
              <LineSample stroke={stroke} />
              {name}
            </span>
            {/* Read between the name and the value; the gap draws it on screen. */}
            {latest && " "}
            {latest && (
              <span className="whitespace-nowrap">
                <span className="font-semibold">{latestWords(latest.value, data.scale)}</span>
                <span className="text-muted-foreground">
                  {data.rebasedAt
                    ? ` since ${formatPeriod(data.rebasedAt, data.frequency)}`
                    : ` · ${formatPeriod(latest.period, data.frequency)}`}
                </span>
              </span>
            )}
          </li>
        ))}
        {data.missing.map((name) => (
          <li key={name} className="inline-flex min-h-7 items-center text-label-2 text-muted-foreground">
            No data for {name}
          </li>
        ))}
      </ul>
      <div className="flex min-h-0 flex-1 flex-col gap-1">
        {unit && <span className="text-label-2 text-muted-foreground">{unit}</span>}
        <DivergenceChart question={question} figures={data} place={chartRegion ?? "worldwide"} />
      </div>
    </div>
  );
}

function LineSample({ stroke }: { stroke: LineStroke }) {
  return (
    <svg role="img" aria-label={LINE_SAMPLE[stroke]} width="16" height="10" viewBox="0 0 16 10" className="shrink-0">
      <line
        x1="0"
        y1="5"
        x2="16"
        y2="5"
        stroke={stroke === "grey" ? "var(--color-grey)" : "var(--color-series-us)"}
        {...lineShape(stroke)}
      />
    </svg>
  );
}

interface Row {
  line: LineStroke;
  date: Date;
  value: number | null;
}

function DivergenceChart({ question, figures, place }: { question: string; figures: DivergenceFigures; place: string }) {
  const { measured, start, end, lines, gaps, scale, rebasedAt, frequency } = figures;
  const episodes = useMemo(() => episodesBetween(start, end), [start, end]);
  // The chart takes the room the tags leave it, so tags wrapping on a narrow card never push it out of the card.
  const frame = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState(CHART_HEIGHT);
  useLayoutEffect(() => {
    const element = frame.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => setHeight(Math.max(MIN_CHART_HEIGHT, Math.floor(entry.contentRect.height))));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  const decimals = scale === "thousand" ? 0 : 1;
  const definition = useMemo(() => {
    const colours = tokens();
    const values = lines.flatMap((l) => l.points.flatMap((p) => (p.value === null ? [] : [p.value])));
    // An index always shows its 100 line, so the start of the period stays in view.
    if (rebasedAt) values.push(100);
    const [low, high] = values.length
      ? scaleLinear().domain([Math.min(...values), Math.max(...values)]).nice(5).domain()
      : [0, 1];
    const withLatest = lines.flatMap(({ stroke, latest, name }) =>
      latest ? [{ line: stroke, period: latest.period, value: latest.value, name }] : [],
    );
    // Each line named at its end, in its colour, where the chart is wide enough (rule 6).
    const endLabels = (width: number) => {
      if (width < END_LABELS_MIN_WIDTH) return [];
      const placed = spreadApart(
        withLatest.map((r) => ({ region: r.line, value: r.value })),
        ((colours.label1 + 4) / (height - 50)) * (high - low),
      );
      const rows = withLatest.map((r) => ({ ...r, value: placed.get(r.line) ?? r.value }));
      return [
        decorative(
          text(rows, {
            id: "end-labels",
            x: "period",
            y: "value",
            text: "name",
            anchor: "start",
            dx: 8,
            fontSize: colours.label1,
            fontWeight: 600,
            fill: (row) => lineColour(row.line, colours),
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
          title: points[0] ? formatPeriod(points[0].xValue as Date, frequency) : "",
          rows: points.flatMap((point) => {
            const row = point.datum as Row;
            const line = lines.find((l) => l.stroke === row.line);
            if (row.value === null || !line) return [];
            const real = line.realAt.get(row.date.getTime());
            // A Rebased line shows its value on the chart and its real figure (ADR 0008).
            const value = rebasedAt && real ? `${onAxis(row.value, scale, 1)} · ${real}` : (real ?? onAxis(row.value, scale, decimals));
            return [{ label: line.name, value }];
          }),
        }),
      },
      chart: ({ width }) => ({
        marks: [
          // Episode bands sit under everything, and take no pointer focus.
          decorative(rect(episodes, { x1: "start", x2: "end", y1: () => low, y2: () => high, fill: colours.episode, inset: 0 })),
          decorative(
            text(episodes, {
              x: "start",
              y: () => high,
              text: (e) => episodeLabel(e, width - 48, start, end),
              anchor: "start",
              dx: 6,
              dy: -10,
              fontSize: colours.label2,
              fontWeight: 500,
              fill: colours.muted,
            }),
          ),
          // The gap between the lines, the light cyan wash (data-visualisation.md, "Divergence chart"). With three lines
          // the gaps of the three pairs cover every place between the highest and the lowest exactly twice, so each is half as strong.
          ...gaps.map((gap, i) =>
            decorative(
              areaY(gap, {
                id: `gap-${i}`,
                x: "date",
                y1: "other",
                y2: "one",
                fill: colours.gapWash,
                fillOpacity: 1 / (lines.length - 1),
              }),
            ),
          ),
          ...(rebasedAt ? [decorative(ruleY([100], { stroke: colours.grey, strokeWidth: 1, strokeDasharray: "3 3" }))] : []),
          crosshair({ x: true, y: false, stroke: colours.black, strokeOpacity: 0.5 }),
          ...lines.map(({ stroke, points }) =>
            lineY(points.map((p): Row => ({ line: stroke, date: p.date, value: p.value })), {
              id: `line-${stroke}`,
              x: "date",
              y: "value",
              z: "line",
              stroke: lineColour(stroke, colours),
              ...lineShape(stroke),
            }),
          ),
          // The latest point: a 4 px dot in the line's colour.
          ...withLatest.map((r) =>
            decorative(
              dot([r], { id: `latest-${r.line}`, x: "period", y: "value", r: 2, fill: lineColour(r.line, colours) }),
            ),
          ),
          ...endLabels(width),
        ],
        scales: {
          x: {
            scale: scaleUtc().domain([start, end]),
            axis: {
              ticks: { count: Math.max(2, Math.min(Math.floor(width / 60), yearsBetween(start, end))), format: yearLabel(width) },
              tickLabels: { fontSize: colours.label2, fontWeight: 500, opacity: 1 },
            },
          },
          y: {
            scale: scaleLinear().domain([low, high]),
            grid: { stroke: colours.hairline, strokeOpacity: 1, strokeDasharray: "3 4" },
            axis: {
              line: false,
              tickLabels: { fontSize: colours.label2, fontWeight: 500, opacity: 1 },
              ticks: { count: 4, size: 0, format: (v: number) => onAxis(v, scale, Number.isInteger(v) ? 0 : 1) },
            },
          },
        },
      }),
    });
  }, [lines, gaps, scale, rebasedAt, frequency, start, end, episodes, decimals, height]);

  const names = new Intl.ListFormat("en-GB").format(lines.map((l) => l.name));
  const episodeNames = episodes.map((e) => e.name);
  return (
    <div ref={frame} className="relative min-h-0 min-w-0 flex-1">
    <Chart
      definition={definition}
      height={height}
      style={TOOLTIP_STYLE}
      className="min-w-0 font-ui text-label-2 text-muted-foreground"
      ariaLabel={`${measured ? `${measured}: ${names}` : `${names}, ${place}`}, ${formatPeriod(start, "monthly")} to ${formatPeriod(end, "monthly")}`}
      ariaDescription={[`${question}`, episodeNames.length ? `Shaded: ${episodeNames.join(", ")}.` : ""].join(" ").trim()}
    />
    </div>
  );
}
