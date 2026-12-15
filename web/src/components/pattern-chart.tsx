// A Pattern card's chart on the Signals dashboard (issue #157): a heatmap, one row per Indicator, each release
// shaded with the heat ramp by where its figure sits in the Indicator's own history, seen from the worrying side
// (Owner, 2026-12-15; design-system/data-visualisation.md, "Pattern chart"). It never changes with the card's
// status: a Detection banner sits above it, never on it.
import { type ChartPoint, defineChart, rect, text } from "@tanstack/charts";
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
import {
  latestWords,
  loadPatternFigures,
  type PatternCell,
  type PatternFigures,
  type Shade,
} from "@/lib/pattern-figures";

/** One row: its name above, then its strip of cells; in pixels, so a row reads the same on every screen. */
const NAME_HEIGHT = 22;
const STRIP_HEIGHT = 18;
const ROW_GAP = 12;
const ROW_HEIGHT = NAME_HEIGHT + STRIP_HEIGHT + ROW_GAP;
/** Room above the rows for the Historical episodes' names, and below for the years. */
const MARGIN = { top: 20, bottom: 28, left: 0, right: 0 };

const SHADES: readonly Shade[] = [0, 1, 2, 3, 4];

/** Written out, so Tailwind outputs the heat tokens the chart reads from CSS. */
const SWATCHES = ["bg-heat-1", "bg-heat-2", "bg-heat-3", "bg-heat-4", "bg-heat-5"];

/** How tall the chart is for this many rows. */
const chartHeight = (rows: number) => MARGIN.top + rows * ROW_HEIGHT - ROW_GAP + MARGIN.bottom;

/** "A, B and C". */
const listed = (names: string[]) => (names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`);

/** The chart of a Pattern card, loaded on its own so "Reload data" reloads it only; or why there is none. */
export function PatternFiguresView({
  relationship,
  question,
  region,
  period,
  rowCount,
}: {
  relationship: number;
  question: string;
  region: Region;
  period: Period;
  /** How many Indicators the Pattern has, so its place keeps one height while it loads. */
  rowCount: number;
}) {
  const figures = useQuery({
    queryKey: ["pattern", relationship, region, period],
    queryFn: () => loadPatternFigures(relationship, region, period),
    retry: 1,
  });
  useEffect(() => {
    if (figures.error) console.error(`Couldn't load W${relationship}:`, figures.error);
  }, [figures.error, relationship]);
  const height = chartHeight(rowCount);

  if (figures.isPending) {
    return (
      <div className="mt-auto flex flex-col gap-3" aria-busy="true">
        <span className="sr-only">Loading the chart</span>
        <Skeleton className="w-full rounded-md" style={{ height }} />
        <Legend />
      </div>
    );
  }
  if (figures.isError || !figures.data) {
    return (
      <div className="mt-auto flex flex-col items-center justify-center gap-4 text-center" style={{ height }}>
        <p className="text-label-1 text-muted-foreground">Couldn't load this chart</p>
        <Cta variant="secondary" onClick={() => figures.refetch()} disabled={figures.isFetching}>
          Reload data
        </Cta>
      </div>
    );
  }
  return (
    <div className="mt-auto flex min-w-0 flex-col gap-3">
      <PatternChart question={question} figures={figures.data} region={region} />
      <Legend />
    </div>
  );
}

/** The ramp's meaning, under the chart: the shades carry it, so it is never left to the tooltip. */
function Legend() {
  return (
    <div className="flex flex-col gap-1.5 text-label-2 text-muted-foreground">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <span>Usual side</span>
        <span className="inline-flex" aria-hidden="true">
          {SWATCHES.map((swatch) => (
            <span key={swatch} className={`h-3 w-[18px] ${swatch}`} />
          ))}
        </span>
        <span>Outside its Usual range, the worrying way</span>
      </div>
      <div className="flex items-center gap-2">
        <span
          aria-hidden="true"
          className="h-3 w-[18px] outline-1 outline-hairline"
          style={{ background: "repeating-linear-gradient(45deg, var(--color-hairline) 0 2px, transparent 2px 5px)" }}
        />
        <span>Too little history to judge</span>
      </div>
    </div>
  );
}

interface Cell extends PatternCell {
  row: number;
}

function PatternChart({ question, figures, region }: { question: string; figures: PatternFigures; region: Region }) {
  const { start, end, rows } = figures;
  const episodes = useMemo(() => episodesBetween(start, end), [start, end]);
  // The hatching of "too little history" is an SVG pattern the cells point to by id: one per chart.
  const hatch = `hatch-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const height = chartHeight(rows.length);
  const plotHeight = height - MARGIN.top - MARGIN.bottom;

  const definition = useMemo(() => {
    const colours = tokens();
    const top = (row: number) => row * ROW_HEIGHT;
    const cells: Cell[] = rows.flatMap((r, row) =>
      (r.cells ?? []).map((c) => ({ ...c, row, start: c.start < start ? start : c.start, end: c.end > end ? end : c.end })),
    );
    // Cells of one shade share a mark, since a rectangle's fill is one colour.
    const cellMark = (shade: Shade | null) =>
      rect(
        cells.filter((c) => c.shade === shade),
        {
          id: `cells-${shade ?? "unjudged"}`,
          key: (c) => `${c.row}-${c.start.getTime()}`,
          x1: "start",
          x2: "end",
          y1: (c) => top(c.row) + NAME_HEIGHT,
          y2: (c) => top(c.row) + NAME_HEIGHT + STRIP_HEIGHT,
          fill: shade === null ? `url(#${hatch})` : colours.heat[shade],
          inset: 0,
        },
      );
    const names = rows.map((r, row) => ({ row, words: `${r.name}${r.worldwide ? " (worldwide)" : ""} · ${r.worrying}` }));
    const noData = rows.flatMap((r, row) => (r.cells === null ? [{ row }] : []));

    return defineChart({
      focus: "nearest-x",
      maxFocusDistance: Number.POSITIVE_INFINITY,
      tooltip: {
        use: tooltip,
        // Every row on the date under the pointer, each with its figure as the checks judge it and its period.
        content: (points: readonly ChartPoint[]) => {
          const focused = points[0]?.datum as Cell | undefined;
          if (!focused) return { title: "", rows: [] };
          const at = focused.start.getTime();
          return {
            title: formatPeriod(focused.start, rows[focused.row].frequency),
            rows: rows.map((r) => {
              const cell = r.cells?.find((c) => c.start.getTime() <= at && at < c.end.getTime());
              // Each row names its own period: a yearly row's 2025 sits beside a monthly row's Oct 2025.
              return { label: r.name, value: cell ? `${cell.figureWords} · ${formatPeriod(cell.start, r.frequency)}` : "—" };
            }),
          };
        },
      },
      margin: MARGIN,
      chart: ({ width }) => ({
        marks: [
          // Episode bands sit under the rows, showing between them, and take no pointer focus.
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
          decorative(
            text(names, {
              x: () => start,
              y: (n) => top(n.row) + NAME_HEIGHT - 8,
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
              y: (n) => top(n.row) + NAME_HEIGHT + STRIP_HEIGHT - 4,
              text: () => `No data for ${region}`,
              anchor: "start",
              fontSize: colours.label2,
              fontWeight: 500,
              fill: colours.muted,
            }),
          ),
          cellMark(null),
          ...SHADES.map(cellMark),
        ],
        scales: {
          x: {
            scale: scaleUtc().domain([start, end]),
            axis: {
              ticks: { count: Math.max(2, Math.min(Math.floor(width / 60), yearsBetween(start, end))), format: yearLabel(width) },
              tickLabels: { fontSize: colours.label2, fontWeight: 500, opacity: 1 },
            },
          },
          // Rows go down from the top: the y axis counts pixels, row by row.
          y: { scale: scaleLinear().domain([plotHeight, 0]), axis: false },
        },
      }),
    });
  }, [rows, start, end, episodes, hatch, plotHeight, region]);

  const description = [question, episodes.length ? `Shaded: ${episodes.map((e) => e.name).join(", ")}.` : ""].join(" ").trim();
  return (
    <div className="relative min-w-0">
      <svg width="0" height="0" className="absolute" aria-hidden="true" focusable="false">
        <defs>
          <pattern id={hatch} width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <line x1="0" y1="0" x2="0" y2="5" stroke="var(--color-hairline)" strokeWidth="2" />
          </pattern>
        </defs>
      </svg>
      <Chart
        definition={definition}
        height={height}
        style={TOOLTIP_STYLE}
        className="min-w-0 font-ui text-label-2 text-muted-foreground"
        ariaLabel={`${listed(rows.map((r) => r.name))}, ${region}, ${formatPeriod(start, "monthly")} to ${formatPeriod(end, "monthly")}`}
        ariaDescription={description}
      />
      {/* What the shades say, in words, for screen readers: each row's latest release. */}
      <ul className="sr-only" aria-label="Each row's latest release">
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
