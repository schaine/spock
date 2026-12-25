// A Pattern card's chart on the Signals dashboard (issue #157): on top, how many of the Pattern's Indicators point
// the worrying way at once, month by month, against the count it needs; under it one strip per Indicator, marked
// in the worrying colour while it points the worrying way: an Unusual value open that way, named in the Pattern's
// words since the Signals dashboard never names Unusual values (ADR 0009) (Owner, 2026-12-19;
// design-system/data-visualisation.md, "Pattern chart"). It never changes with the card's status: a Detection
// banner sits above it, never on it.
import { areaY, type ChartCurve, type ChartPoint, defineChart, lineY, rect, ruleY, text } from "@tanstack/charts";
import { decorative } from "@tanstack/charts/mark/decorative";
import { Chart } from "@tanstack/charts/react";
import { scaleLinear } from "@tanstack/charts/scales/linear";
import { scaleUtc } from "@tanstack/charts/scales/time";
import { tooltip } from "@tanstack/charts/tooltip";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useId, useMemo } from "react";
import { episodeLabel, TOOLTIP_STYLE, tokens, yearLabel, yearsBetween } from "@/components/indicator-chart";
import { Cta } from "@/components/ui/cta";
import { Skeleton } from "@/components/ui/skeleton";
import { formatPeriod } from "@/lib/format";
import { episodesBetween } from "@/lib/historical-episodes";
import type { Period, Region } from "@/lib/indicator-data";
import { latestWords, loadPatternFigures, type PatternFigures, type PatternRow } from "@/lib/pattern-figures";

/** The count on top, in pixels: its height, and the room under it before the first strip. */
const COUNT_HEIGHT = 88;
/** The count's height on a Large view, where the strips keep theirs. */
const LARGE_COUNT_HEIGHT = 240;
const COUNT_GAP = 22;
/** One strip: its name above, then the strip; in pixels, so a row reads the same on every screen. */
const NAME_HEIGHT = 20;
const STRIP_HEIGHT = 10;
const ROW_GAP = 8;
const ROW_HEIGHT = NAME_HEIGHT + STRIP_HEIGHT + ROW_GAP;
/** Room above for the Historical episodes' names, left for the count's numbers, below for the years. */
const MARGIN = { top: 20, bottom: 28, left: 18, right: 0 };

/** How tall the chart is for this many rows under a count this tall. */
const chartHeight = (rows: number, countHeight: number) => MARGIN.top + countHeight + COUNT_GAP + rows * ROW_HEIGHT - ROW_GAP + MARGIN.bottom;

/** "A, B and C". */
const listed = (names: string[]) => (names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`);

/** A count holds until it changes: a flat line, then a vertical step. */
const stepAfter: ChartCurve = {
  line: (points) => points.map(([x, y], i) => (i === 0 ? `M${x},${y}` : `H${x}V${y}`)).join(""),
  area: (top, bottom) =>
    `${stepAfter.line(top)}${[...bottom].reverse().map(([x, y]) => `L${x},${y}`).join("")}Z`,
};

/** "Pattern needs 3", and on a wide card the Indicator it cannot open without. */
function neededWords(figures: PatternFigures, width: number) {
  const required = figures.rows.filter((r) => r.required).map((r) => r.name);
  const short = `Pattern needs ${figures.needed}`;
  return required.length && width >= 480 ? `${short}, ${listed(required)} among them` : short;
}

/** The chart of a Pattern card, loaded on its own so "Reload data" reloads it only; or why there is none. */
export function PatternFiguresView({
  relationship,
  question,
  region,
  period,
  rowCount,
  large = false,
}: {
  relationship: number;
  question: string;
  region: Region;
  period: Period;
  /** How many Indicators the Pattern has, so its place keeps one height while it loads. */
  rowCount: number;
  /** Drawn larger, on its Large view. */
  large?: boolean;
}) {
  const figures = useQuery({
    queryKey: ["pattern", relationship, region, period],
    queryFn: () => loadPatternFigures(relationship, region, period),
    retry: 1,
  });
  useEffect(() => {
    if (figures.error) console.error(`Couldn't load W${relationship}:`, figures.error);
  }, [figures.error, relationship]);
  const countHeight = large ? LARGE_COUNT_HEIGHT : COUNT_HEIGHT;
  const height = chartHeight(rowCount, countHeight);

  if (figures.isPending) {
    return (
      <div className="mt-auto flex flex-col gap-3" aria-busy="true">
        <span className="sr-only">Loading the chart</span>
        <Skeleton className="w-full rounded-md" style={{ height: height + 20 }} />
        <Legend />
      </div>
    );
  }
  if (figures.isError || !figures.data) {
    return (
      <div className="mt-auto flex flex-col items-center justify-center gap-4 text-center" style={{ height: height + 20 }}>
        <p className="text-label-1 text-muted-foreground">Couldn't load this chart</p>
        <Cta variant="secondary" onClick={() => figures.refetch()} disabled={figures.isFetching}>
          Reload data
        </Cta>
      </div>
    );
  }
  return (
    <div className="mt-auto flex min-w-0 flex-col gap-3">
      <PatternChart question={question} figures={figures.data} region={region} countHeight={countHeight} />
      <Legend />
    </div>
  );
}

/** What the strips' fills say, under the chart: never left to the tooltip. */
function Legend() {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-label-2 text-muted-foreground">
      <span className="flex items-center gap-2">
        <span aria-hidden="true" className="h-3 w-[18px] bg-series-worrying" />
        <span>Pointing the worrying way</span>
      </span>
      <span className="flex items-center gap-2">
        <span aria-hidden="true" className="h-3 w-[18px] bg-chip" />
        <span>Not pointing that way</span>
      </span>
      <span className="flex items-center gap-2">
        <span
          aria-hidden="true"
          className="h-3 w-[18px] outline-1 outline-hairline"
          style={{ background: "repeating-linear-gradient(45deg, var(--color-hairline) 0 2px, transparent 2px 5px)" }}
        />
        <span>Too little history to judge</span>
      </span>
    </div>
  );
}

/** A row on the month under the pointer: its state, its figure and its own period, since rows need not share dates. */
function tooltipWords(row: PatternRow, month: Date): string {
  const cell = row.cells?.filter((c) => c.start <= month).at(-1);
  const pointing = row.pointing.some((s) => s.start <= month && month < s.end);
  // The latest release up to that month: a quarter's figure holds until the next one is published.
  if (!cell) return pointing ? "Pointing" : "—";
  const period = formatPeriod(cell.start, row.frequency);
  if (pointing) return `Pointing, ${cell.figureWords} · ${period}`;
  return cell.judged ? `${cell.figureWords} · ${period}` : `Too little history · ${period}`;
}

interface Month {
  date: Date;
  pointing: number;
}

function PatternChart({
  question,
  figures,
  region,
  countHeight,
}: {
  question: string;
  figures: PatternFigures;
  region: Region;
  countHeight: number;
}) {
  const { start, end, rows, count, needed } = figures;
  const episodes = useMemo(() => episodesBetween(start, end), [start, end]);
  // The hatching of "too little history" is an SVG pattern the strips point to by id: one per chart.
  const hatch = `hatch-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const height = chartHeight(rows.length, countHeight);
  const plotHeight = height - MARGIN.top - MARGIN.bottom;
  const outOf = rows.length;

  // One point a month, so the tooltip can name any month; and one at the end, so the line reaches it.
  const months = useMemo(() => {
    const all: Month[] = [];
    count.forEach((step, i) => {
      const until = count[i + 1]?.start ?? end;
      for (let d = step.start; d < until; d = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1))) {
        all.push({ date: d < start ? start : d, pointing: step.pointing });
      }
    });
    return all;
  }, [count, start, end]);

  const definition = useMemo(() => {
    const colours = tokens();
    // y counts pixels down from the top of the plot: the count first, then the strips.
    const countY = (pointing: number) => countHeight * (1 - pointing / outOf);
    const top = (row: number) => countHeight + COUNT_GAP + row * ROW_HEIGHT;
    const clip = <T extends { start: Date; end: Date }>(s: T) => ({
      ...s,
      start: s.start < start ? start : s.start,
      end: s.end > end ? end : s.end,
    });
    const cells = rows.flatMap((r, row) => (r.cells ?? []).map((c) => ({ ...clip(c), row })));
    const spans = rows.flatMap((r, row) => r.pointing.map((s) => ({ ...clip(s), row })));
    const strip = (data: { start: Date; end: Date; row: number }[], id: string, fill: string) =>
      decorative(
        rect(data, {
          id,
          x1: "start",
          x2: "end",
          y1: (c) => top(c.row) + NAME_HEIGHT,
          y2: (c) => top(c.row) + NAME_HEIGHT + STRIP_HEIGHT,
          fill,
          inset: 0,
        }),
      );
    const names = rows.map((r, row) => ({ row, words: `${r.name}${r.worldwide ? " (worldwide)" : ""} · ${r.worrying}` }));
    const noData = rows.flatMap((r, row) => (r.cells === null ? [{ row }] : []));
    const steps = [...months, ...(months.length ? [{ date: end, pointing: months.at(-1)!.pointing }] : [])];
    const counts = Array.from({ length: outOf + 1 }, (_, i) => i);

    return defineChart({
      focus: "nearest-x",
      maxFocusDistance: Number.POSITIVE_INFINITY,
      tooltip: {
        use: tooltip,
        // The count on the month under the pointer, then every row on it.
        content: (points: readonly ChartPoint[]) => {
          const focused = points[0]?.datum as Month | undefined;
          if (!focused) return { title: "", rows: [] };
          return {
            title: formatPeriod(focused.date, "monthly"),
            rows: [
              { label: "Pointing the worrying way", value: `${focused.pointing} of ${outOf}` },
              ...rows.map((r) => ({ label: r.name, value: tooltipWords(r, focused.date) })),
            ],
          };
        },
      },
      margin: MARGIN,
      chart: ({ width }) => ({
        marks: [
          // Episode bands sit under everything, and take no pointer focus.
          decorative(rect(episodes, { x1: "start", x2: "end", y1: () => 0, y2: () => plotHeight, fill: colours.episode, inset: 0 })),
          decorative(
            text(episodes, {
              x: "start",
              y: () => 0,
              text: (e) => episodeLabel(e, width, start, end),
              anchor: "start",
              dx: 6,
              dy: -8,
              fontSize: colours.label2,
              fontWeight: 500,
              fill: colours.muted,
            }),
          ),
          // The count's grid, one dotted hairline per whole number, numbered on the left.
          decorative(ruleY(counts.map(countY), { stroke: colours.hairline, strokeWidth: 1, strokeDasharray: "3 4" })),
          decorative(
            text(counts, {
              x: () => start,
              y: (c) => countY(c),
              text: (c) => String(c),
              anchor: "end",
              dx: -6,
              dy: 4,
              fontSize: colours.label2,
              fontWeight: 500,
              fill: colours.muted,
            }),
          ),
          // What the Pattern needs: black, dashed, named at its left end, away from today's count on the right.
          decorative(ruleY([countY(needed)], { stroke: colours.black, strokeWidth: 1.5, strokeDasharray: "4 3" })),
          decorative(
            text([needed], {
              x: () => start,
              y: (n) => countY(n),
              text: () => neededWords(figures, width),
              anchor: "start",
              dx: 4,
              dy: -5,
              fontSize: colours.label2,
              fontWeight: 500,
              fill: colours.muted,
            }),
          ),
          decorative(
            areaY(steps, { x: "date", y: (m) => countY(m.pointing), y1: () => countY(0), fill: colours.chip, curve: stepAfter }),
          ),
          lineY(steps, { id: "count", x: "date", y: (m) => countY(m.pointing), stroke: colours.black, strokeWidth: 1.75, curve: stepAfter }),
          decorative(
            text(names, {
              x: () => start,
              y: (n) => top(n.row) + NAME_HEIGHT - 6,
              text: "words",
              anchor: "start",
              fontSize: colours.label2,
              fontWeight: 600,
              fill: colours.black,
            }),
          ),
          decorative(
            text(noData, {
              x: () => start,
              y: (n) => top(n.row) + NAME_HEIGHT + STRIP_HEIGHT,
              text: () => `No data for ${region}`,
              anchor: "start",
              fontSize: colours.label2,
              fontWeight: 500,
              fill: colours.muted,
            }),
          ),
          strip(cells.filter((c) => c.judged), "judged", colours.chip),
          strip(cells.filter((c) => !c.judged), "unjudged", `url(#${hatch})`),
          strip(spans, "pointing", colours.worrying),
        ],
        scales: {
          x: {
            scale: scaleUtc().domain([start, end]),
            axis: {
              ticks: { count: Math.max(2, Math.min(Math.floor(width / 60), yearsBetween(start, end))), format: yearLabel(width) },
              tickLabels: { fontSize: colours.label2, fontWeight: 500, opacity: 1 },
            },
          },
          y: { scale: scaleLinear().domain([plotHeight, 0]), axis: false },
        },
      }),
    });
  }, [figures, rows, start, end, episodes, hatch, plotHeight, region, months, needed, outOf, countHeight]);

  const latest = count.at(-1)?.pointing ?? 0;
  const description = [
    question,
    `Pointing the worrying way now: ${latest} of ${outOf}; the Pattern needs ${needed}.`,
    episodes.length ? `Shaded: ${episodes.map((e) => e.name).join(", ")}.` : "",
  ]
    .join(" ")
    .trim();
  return (
    <div className="relative min-w-0">
      <svg width="0" height="0" className="absolute" aria-hidden="true" focusable="false">
        <defs>
          <pattern id={hatch} width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <line x1="0" y1="0" x2="0" y2="5" stroke="var(--color-hairline)" strokeWidth="2" />
          </pattern>
        </defs>
      </svg>
      <p className="mb-1 text-label-2 font-semibold text-foreground">
        How many point the worrying way <span className="font-normal text-muted-foreground">· of {outOf}</span>
      </p>
      <Chart
        definition={definition}
        height={height}
        style={TOOLTIP_STYLE}
        className="min-w-0 font-ui text-label-2 text-muted-foreground"
        ariaLabel={`${listed(rows.map((r) => r.name))}, ${region}, ${formatPeriod(start, "monthly")} to ${formatPeriod(end, "monthly")}`}
        ariaDescription={description}
      />
      {/* What the chart says, in words, for screen readers: the count now, and each row's latest release. */}
      <ul className="sr-only" aria-label="Each row's latest release">
        <li>{`Pointing the worrying way now: ${latest} of ${outOf}; the Pattern needs ${needed}.`}</li>
        {rows.map((r) => (
          <li key={r.indicator}>
            {r.cells === null || r.cells.length === 0
              ? `${r.name}: no data for ${region}.`
              : `${r.name}, worrying ${r.worrying}: ${latestWords(r)}.`}
          </li>
        ))}
      </ul>
    </div>
  );
}
