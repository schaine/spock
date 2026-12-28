// A Pattern's chart on the Insights dashboard (issue #185): one bar per month, quarter or year, how many of the
// Pattern's Indicators show an unusual rise or fall at once, against the number it needs. The Large view adds, under
// the bars, a grid that says which Indicators make each of them (issue #186; Owner, 2026-12-25;
// design-system/data-visualisation.md, "Pattern chart"). It is the same whatever the card's status.
import { barY, type ChartPoint, type ChartTooltipContent, crosshair, defineChart, rect, ruleY, text } from "@tanstack/charts";
import { decorative } from "@tanstack/charts/mark/decorative";
import { Chart } from "@tanstack/charts/react/tooltip";
import { scaleLinear } from "@tanstack/charts/scales/linear";
import { scaleUtc } from "@tanstack/charts/scales/time";
import { tooltip } from "@tanstack/charts/tooltip";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useEffect, useId, useMemo, useRef } from "react";
import { CHART_HEIGHT, episodeLabel, TOOLTIP_STYLE, tokens, yearLabel } from "@/components/indicator-chart";
import { Cta } from "@/components/ui/cta";
import { Skeleton } from "@/components/ui/skeleton";
import { dataChoicesFor } from "@/lib/dashboard-choices";
import { formatPeriod } from "@/lib/format";
import { episodesBetween, type HistoricalEpisode } from "@/lib/historical-episodes";
import type { Period, Region } from "@/lib/indicator-data";
import { cn } from "@/lib/utils";
import {
  countWords,
  type GridCell,
  type GridRow,
  type GridState,
  latestWords,
  loadPatternFigures,
  nameWords,
  type PatternColumn,
  type PatternFigures,
} from "@/lib/pattern-figures";
import { useIsPhone } from "@/lib/use-is-phone";

/** The bars' height in pixels on a Large view, where the grid comes under them, and the room before its first row. */
const LARGE_BARS_HEIGHT = 240;
const BARS_GAP = 28;
/** A bar is never wider than this, on however wide a screen (data-visualisation.md, Axes and grid). */
const MAX_BAR_WIDTH = 26;
/** Room above for the Historical episodes' names, left for the numbers, below for the years. */
const MARGIN = { top: 20, bottom: 28, left: 18, right: 0 };

/** Where the grid's rows sit, in pixels, so a row reads the same on every screen. */
interface GridLayout {
  /** The room for a name above its row; none on a computer, where it sits on the left. */
  nameHeight: number;
  cellHeight: number;
  gap: number;
  /** The room left of the plot. */
  left: number;
}
// At least 40 px from one name to the next, or above a row, so each name is a link easy to hit (design-system/README.md, Polish).
const GRID_ON_COMPUTER: GridLayout = { nameHeight: 0, cellHeight: 32, gap: 8, left: 264 };
const GRID_ON_PHONE: GridLayout = { nameHeight: 40, cellHeight: 28, gap: 0, left: MARGIN.left };

const rowHeight = ({ nameHeight, cellHeight, gap }: GridLayout) => nameHeight + cellHeight + gap;
/** The top of a row's cells, from the top of the plot. */
const cellTop = (layout: GridLayout, row: number) => LARGE_BARS_HEIGHT + BARS_GAP + row * rowHeight(layout) + layout.nameHeight;

/** The row a height in the chart falls in, its name included. */
const rowAt = (layout: GridLayout, y: number) =>
  Math.max(0, Math.floor((y - MARGIN.top - cellTop(layout, 0) + layout.nameHeight + layout.gap / 2) / rowHeight(layout)));

/** As tall as the other cards' charts; on a Large view, as tall as its grid needs. */
const chartHeight = (rows: number, grid: GridLayout | null) =>
  grid ? MARGIN.top + LARGE_BARS_HEIGHT + BARS_GAP + rows * rowHeight(grid) - grid.gap + MARGIN.bottom : CHART_HEIGHT;

/** "A, B and C". */
const listed = (names: string[]) => (names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`);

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
  const isPhone = useIsPhone();
  const grid = large ? (isPhone ? GRID_ON_PHONE : GRID_ON_COMPUTER) : null;
  const height = chartHeight(rowCount, grid);
  // At least as tall as a Divergence's, whether or not a line says what each bar is, so the card keeps its height.
  const area = "mt-auto flex min-h-76 min-w-0 flex-col gap-3";

  if (figures.isPending) {
    return (
      <div className={area} aria-busy="true">
        <span className="sr-only">Loading the chart</span>
        <Skeleton className="w-full flex-1 rounded-md" style={{ minHeight: height }} />
        {large && <Legend />}
      </div>
    );
  }
  if (figures.isError || !figures.data) {
    return (
      <div className={area}>
        {/* The chart's height goes on what stands in for it, as while loading: on `area`, it would undo its least height. */}
        <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center" style={{ minHeight: height }}>
          <p className="text-label-1 text-muted-foreground">Couldn't load this chart</p>
          <Cta variant="secondary" onClick={() => figures.refetch()} disabled={figures.isFetching}>
            Reload data
          </Cta>
        </div>
      </div>
    );
  }
  return (
    <div className={cn(area, "justify-between")}>
      <PatternChart question={question} figures={figures.data} region={region} period={period} grid={grid} />
      {large && <Legend />}
    </div>
  );
}

/** What the grid's fills say, under the chart: never left to the tooltip. */
function Legend() {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-label-2 text-muted-foreground">
      <span className="flex items-center gap-2">
        <span aria-hidden="true" className="h-3 w-[18px] bg-black" />
        <span>Unusual rise or fall</span>
      </span>
      <span className="flex items-center gap-2">
        <span aria-hidden="true" className="h-3 w-[18px] bg-chip" />
        <span>None in the direction shown</span>
      </span>
      <span className="flex items-center gap-2">
        <span
          aria-hidden="true"
          className="h-3 w-[18px] outline-1 outline-hairline"
          style={{ background: "repeating-linear-gradient(-45deg, var(--color-heat-3) 0 1px, transparent 1px 5px)" }}
        />
        <span>Too little history to judge</span>
      </span>
    </div>
  );
}

/** What each bar is, when it covers more than a month. */
const BAR_WORDS = {
  monthly: null,
  quarterly: "Each bar: the highest month of the quarter",
  yearly: "Each bar: the highest month of the year",
} as const;

/** The middle of a column, where its bar stands. */
const middleOf = ({ start, end }: { start: Date; end: Date }) => new Date((start.getTime() + end.getTime()) / 2);

/** The years to name, round ones, about one per 60 px: at the middle of a year's bar, or at its first month or quarter. */
function yearTicks({ columns, columnFrequency }: PatternFigures, width: number): Date[] {
  const years = columns.filter((c) => c.start.getUTCMonth() === 0);
  const most = Math.max(2, Math.ceil(width / 60));
  const step = [1, 2, 5, 10, 20, 50].find((s) => years.length / s <= most) ?? 100;
  return years
    .filter((c) => c.start.getUTCFullYear() % step === 0)
    .map((c) => (columnFrequency === "yearly" ? middleOf(c) : c.start));
}

/** Each Historical episode's name at its band's start, or ending at its band's end where it would run into the next name. */
function episodeNames(episodes: HistoricalEpisode[], width: number, start: Date, end: Date) {
  const perPixel = (end.getTime() - start.getTime()) / width;
  return episodes.map((episode, i) => {
    const words = episodeLabel(episode, width, start, end);
    const next = episodes[i + 1]?.start.getTime() ?? Number.POSITIVE_INFINITY;
    const crowded = episode.start.getTime() + (words.length * 7 + 12) * perPixel > next;
    return { words, crowded, at: crowded ? episode.end : episode.start };
  });
}

function PatternChart({
  question,
  figures,
  region,
  period,
  grid,
}: {
  question: string;
  figures: PatternFigures;
  region: Region;
  period: Period;
  /** How the grid is laid out under the bars, on a Large view only. */
  grid: GridLayout | null;
}) {
  const { start, end, rows, columns, columnFrequency, now, needed } = figures;
  const episodes = useMemo(() => episodesBetween(start, end), [start, end]);
  // The hatching of "too little history" is an SVG pattern the cells point to by id: one per chart.
  const hatch = `hatch-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const outOf = rows.length;
  const height = chartHeight(outOf, grid);
  const plotHeight = height - MARGIN.top - MARGIN.bottom;
  const barsHeight = grid ? LARGE_BARS_HEIGHT : plotHeight;

  const gridFocus = useGridFocus(grid);

  const definition = useMemo(() => {
    const colours = tokens();
    // y counts pixels down from the top of the plot: the bars first, then a Large view's grid.
    const countY = (count: number) => barsHeight * (1 - count / outOf);
    const counts = Array.from({ length: outOf + 1 }, (_, i) => i);

    return defineChart({
      focus: grid ? gridFocus.strategy : "nearest-x",
      maxFocusDistance: Number.POSITIVE_INFINITY,
      tooltip: {
        use: tooltip,
        content: (points: readonly ChartPoint[]) => {
          const focused = points[0]?.datum as PatternColumn | PlacedCell | undefined;
          if (!focused) return { title: "", rows: [] };
          if (isCell(focused)) {
            const { row, column, words, value } = focused;
            return {
              title: `${nameWords(rows[row])} · ${formatPeriod(columns[column].start, columnFrequency)}:`,
              rows: [{ label: value ? `${words}.` : words, value: value ?? "" }],
            };
          }
          const column = focused;
          return {
            title: `${formatPeriod(column.start, columnFrequency)} · ${countWords(column.count, outOf)}`,
            rows: column.counting.map(({ name, value }) => ({ label: name, value })),
          };
        },
      },
      // Black on a Large view: a ring in the cell's own light grey would not show on it.
      focusRing: grid ? { stroke: colours.black } : true,
      margin: { ...MARGIN, left: grid?.left ?? MARGIN.left },
      chart: ({ width }) => ({
        marks: [
          // Episode bands sit under everything, and take no pointer focus.
          decorative(rect(episodes, { x1: "start", x2: "end", y1: () => 0, y2: () => plotHeight, fill: colours.episode, inset: 0 })),
          ...[false, true].map((crowded) =>
            decorative(
              text(episodeNames(episodes, width, start, end).filter((e) => e.crowded === crowded), {
                x: "at",
                y: () => 0,
                text: "words",
                anchor: crowded ? "end" : "start",
                dx: crowded ? 0 : 6,
                dy: -8,
                fontSize: colours.label2,
                fontWeight: 500,
                fill: colours.muted,
              }),
            ),
          ),
          // One dotted hairline per whole number, numbered on the left.
          decorative(ruleY(counts.map(countY), { stroke: colours.hairline, strokeWidth: 1, strokeOpacity: 1, strokeDasharray: "3 4" })),
          decorative(
            text(counts, {
              x: () => start,
              y: (c) => countY(c),
              text: (c) => String(c),
              anchor: "end",
              dx: -6,
              fontSize: colours.label2,
              fontWeight: 500,
              fill: colours.muted,
            }),
          ),
          crosshair({ x: true, y: false, stroke: colours.black, strokeOpacity: 0.5 }),
          // Every column takes the focus, a count of zero included, whose bar has no height.
          barY(columns, {
            id: BARS,
            x: middleOf,
            y1: () => countY(0),
            y2: (c) => countY(c.count),
            fill: (c) => (c.met ? colours.black : colours.heat3),
            maxThickness: MAX_BAR_WIDTH,
            radius: { end: 3 },
          }),
          // What the Pattern needs, named at its left end.
          decorative(ruleY([countY(needed)], { stroke: colours.black, strokeWidth: 1.5, strokeOpacity: 1, strokeDasharray: "4 3" })),
          decorative(
            text([needed], {
              x: () => start,
              y: (n) => countY(n),
              text: () => neededWords(figures, width),
              anchor: "start",
              dx: 4,
              dy: -10,
              fontSize: colours.label2,
              fontWeight: 500,
              fill: colours.muted,
            }),
          ),
          ...(grid ? gridMarks(figures, region, grid, width, `url(#${hatch})`, colours) : []),
        ],
        scales: {
          x: {
            scale: scaleUtc().domain([start, end]),
            axis: {
              ticks: { values: yearTicks(figures, width), format: yearLabel(width) },
              tickLabels: { fontSize: colours.label2, fontWeight: 500, opacity: 1 },
            },
          },
          y: { scale: scaleLinear().domain([plotHeight, 0]), axis: false },
        },
      }),
    });
  }, [figures, columns, columnFrequency, start, end, episodes, hatch, plotHeight, region, needed, outOf, barsHeight, grid, rows, gridFocus]);

  const nowWords = `Now: ${countWords(now, outOf)}; the Pattern needs ${needed}.`;
  const description = [question, nowWords, episodes.length ? `Shaded: ${episodes.map((e) => e.name).join(", ")}.` : ""]
    .join(" ")
    .trim();
  const periodWords = (column?: PatternColumn) => (column ? formatPeriod(column.start, columnFrequency) : "");
  return (
    <>
      <div className="flex flex-col gap-1 text-label-2 text-muted-foreground">
        <p>
          <span className="font-semibold text-foreground">How many show an unusual rise or fall?</span> · of {outOf}
        </p>
        {BAR_WORDS[columnFrequency] && <p>{BAR_WORDS[columnFrequency]}</p>}
        {grid && <p>Only the direction shown beside each Indicator counts.</p>}
      </div>
      <div className="relative min-w-0" onKeyDownCapture={gridFocus.onKeyDownCapture}>
        <svg width="0" height="0" className="absolute" aria-hidden="true" focusable="false">
          <defs>
            <pattern id={hatch} width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <line x1="0" y1="0" x2="0" y2="5" stroke="var(--color-heat-3)" strokeWidth="2" />
            </pattern>
          </defs>
        </svg>
        <Chart
          definition={definition}
          height={height}
          style={TOOLTIP_STYLE}
          // The words have a thin outline in the card's colour, so "Pattern needs 2" stays readable over a tall black bar.
          className="min-w-0 font-ui text-label-2 text-muted-foreground [&_text]:stroke-card [&_text]:stroke-3 [&_text]:[paint-order:stroke]"
          ariaLabel={`${listed(rows.map((r) => r.name))}, ${region}, ${periodWords(columns[0])} to ${periodWords(columns.at(-1))}`}
          ariaDescription={description}
          onFocusChange={gridFocus.onFocusChange}
          renderTooltipBody={({ content, points }) =>
            typeof content === "string" ? content : isCell(points[0]?.datum) ? <CellTooltip content={content} /> : <BarTooltip content={content} />
          }
        />
        {grid && <IndicatorNames rows={rows} region={region} period={period} grid={grid} />}
        {/* What the chart says, in words, for screen readers: the count now, and each Indicator's latest release. */}
        <ul className="sr-only" aria-label="Each Indicator's latest release">
          <li>{nowWords}</li>
          {rows.map((r) => (
            <li key={r.indicator}>{r.releases ? `${r.name}: ${latestWords(r)}.` : `${r.name}: no data for ${region}.`}</li>
          ))}
        </ul>
      </div>
    </>
  );
}

/** A bar's tooltip. The library's own rows squeeze a name to one letter a line on a phone: here a long value goes under it. */
function BarTooltip({ content }: { content: ChartTooltipContent }) {
  return (
    <div className="rounded-md bg-popover px-3 py-2 text-label-2 text-popover-foreground shadow-overlay">
      <p className="font-semibold">{content.title}</p>
      {content.rows.map((row) => (
        <p key={row.label} className="mt-1 flex flex-wrap justify-between gap-x-3">
          <span>{row.label}</span>
          <span>{row.value}</span>
        </p>
      ))}
    </div>
  );
}

/** A cell's tooltip, one sentence: "Saving rate · Q2 2020: unusual rise, 3 of 3 months. +11.2 points over a year". */
function CellTooltip({ content }: { content: ChartTooltipContent }) {
  return (
    <p className="max-w-72 rounded-md bg-popover px-3 py-2 text-label-2 text-popover-foreground shadow-overlay">
      <span className="font-semibold">{content.title}</span>{" "}
      {content.rows.map(({ label, value }) => `${label} ${value}`.trim())}
    </p>
  );
}

/** Each row's Indicator and the direction watched: left of its cells on a computer, above them on a phone. */
function IndicatorNames({ rows, region, period, grid }: { rows: GridRow[]; region: Region; period: Period; grid: GridLayout }) {
  const beside = grid.nameHeight === 0;
  return (
    <ul aria-label="Indicators">
      {rows.map((r, row) => (
        <li
          key={r.indicator}
          // Not cn(): it takes text-label-2 (a size) and text-foreground (a colour) for one another.
          className={`absolute flex whitespace-pre text-label-2 font-semibold text-foreground ${beside ? "items-center" : "items-end [&>*]:pb-1"}`}
          style={{
            left: beside ? 0 : grid.left,
            top: MARGIN.top + cellTop(grid, row) - grid.nameHeight,
            height: beside ? grid.cellHeight : grid.nameHeight,
          }}
        >
          <Link
            to="/data"
            search={dataChoicesFor(region, period)}
            hash={r.slug}
            className={cn(
              "relative flex h-full underline-offset-4 hover:underline active:text-muted-foreground focus-visible:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
              // The gap between two rows, on a computer.
              beside ? "hit-area items-center" : "items-end",
            )}
          >
            {nameWords(r)}
          </Link>
          <span>{` · ${r.watched}`}</span>
        </li>
      ))}
    </ul>
  );
}

/** A cell with its place in the grid, as the chart draws it and the focus finds it. */
interface PlacedCell extends GridCell {
  row: number;
  column: number;
  start: Date;
  end: Date;
}

const BARS = "bars";
const isCell = (datum: unknown): datum is PlacedCell => typeof datum === "object" && datum !== null && "row" in datum;

/** A Large view's grid: one row per Indicator, on the bars' own columns. */
function gridMarks(
  { rows, columns, start, end }: PatternFigures,
  region: Region,
  layout: GridLayout,
  width: number,
  hatching: string,
  colours: ReturnType<typeof tokens>,
) {
  const placed: PlacedCell[] = rows.flatMap((r, row) =>
    r.cells.flatMap((cell, column) => (cell ? [{ ...cell, row, column, start: columns[column].start, end: columns[column].end }] : [])),
  );
  const noData = rows.flatMap((r, row) => (r.releases === null ? [row] : []));
  const fills: Record<GridState, string> = { counted: colours.black, judged: colours.chip, unjudged: hatching };
  const cellsIn = (state: GridState) =>
    rect(
      placed.filter((c) => c.state === state),
      {
        id: state,
        key: (c) => `${c.row}-${c.column}`,
        x1: "start",
        x2: "end",
        y1: (c) => cellTop(layout, c.row),
        y2: (c) => cellTop(layout, c.row) + layout.cellHeight,
        fill: fills[state],
        // Narrow columns keep most of their width for the cell.
        inset: width / columns.length < 8 ? 0.5 : 1,
        radius: 2,
      },
    );
  // An empty place shows the card, not a Historical episode's shade, which would pass for a grey cell.
  const backed = rows.flatMap((_, row) => (noData.includes(row) ? [] : [{ row, start, end }]));
  return [
    decorative(
      rect(backed, {
        x1: "start",
        x2: "end",
        y1: ({ row }) => cellTop(layout, row),
        y2: ({ row }) => cellTop(layout, row) + layout.cellHeight,
        fill: colours.card,
        inset: 0,
      }),
    ),
    decorative(
      text(noData, {
        x: () => start,
        y: (row) => cellTop(layout, row) + layout.cellHeight / 2,
        text: () => `No data for ${region}`,
        anchor: "start",
        fontSize: colours.label2,
        fontWeight: 500,
        fill: colours.muted,
      }),
    ),
    cellsIn("judged"),
    cellsIn("unjudged"),
    cellsIn("counted"),
  ];
}

/**
 * How the bars and the grid take the focus together: the pointer, the column under it, in the bars or in the row it is
 * on; the arrow keys, left and right along a row, up and down a column, the bars being the first row. The library
 * walks one list of points, asked for at each key press: here, the row or the column the focus is in.
 */
function useGridFocus(grid: GridLayout | null) {
  const current = useRef<ChartPoint | null>(null);
  const vertical = useRef(false);
  return useMemo(() => {
    const rowOf = (point: ChartPoint) => (isCell(point.datum) ? point.datum.row : -1);
    const columnOf = (point: ChartPoint) => (isCell(point.datum) ? point.datum.column : point.datumIndex);
    const nearest = <T,>(items: readonly T[], distance: (item: T) => number): T | undefined =>
      items.reduce<T | undefined>((best, item) => (best === undefined || distance(item) < distance(best) ? item : best), undefined);
    const strategy = {
      resolve<P extends ChartPoint>(points: readonly P[], { x, y }: { x: number; y: number }): P[] {
        const bar = nearest(points.filter((p) => p.markId === BARS), (p) => Math.abs(p.x - x));
        // Left of the plot are the names and the numbers: they belong to no column.
        if (!grid || !bar || x < grid.left) return [];
        if (y < MARGIN.top + LARGE_BARS_HEIGHT + BARS_GAP / 2) return [bar];
        const row = rowAt(grid, y);
        // An empty place, with no release, shows nothing.
        return points.filter((p) => rowOf(p) === row && columnOf(p) === columnOf(bar));
      },
      group: <P extends ChartPoint>(_points: readonly P[], { point }: { point: P }): P[] => [point],
      navigation<P extends ChartPoint>(points: readonly P[]): P[] {
        const from = current.current;
        if (from && vertical.current) {
          return points.filter((p) => columnOf(p) === columnOf(from)).sort((a, b) => rowOf(a) - rowOf(b));
        }
        const row = from ? rowOf(from) : -1;
        return points.filter((p) => rowOf(p) === row).sort((a, b) => columnOf(a) - columnOf(b));
      },
    };
    return {
      strategy,
      onFocusChange: (point: ChartPoint | null) => {
        current.current = point;
      },
      onKeyDownCapture: (e: React.KeyboardEvent) => {
        vertical.current = e.key === "ArrowUp" || e.key === "ArrowDown";
      },
    };
  }, [grid]);
}
