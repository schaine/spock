// A Pattern's chart on the Signals dashboard (issue #185): one bar per month, quarter or year, how many of the
// Pattern's Indicators show an unusual rise or fall at once, against the number it needs. The Large view adds, under
// the bars, one strip per Indicator, until the grid replaces them (Owner, 2026-12-25;
// design-system/data-visualisation.md, "Pattern chart"). It is the same whatever the card's status.
import { barY, type ChartPoint, type ChartTooltipContent, crosshair, defineChart, rect, ruleY, text } from "@tanstack/charts";
import { decorative } from "@tanstack/charts/mark/decorative";
import { Chart } from "@tanstack/charts/react/tooltip";
import { scaleLinear } from "@tanstack/charts/scales/linear";
import { scaleUtc } from "@tanstack/charts/scales/time";
import { tooltip } from "@tanstack/charts/tooltip";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useId, useMemo } from "react";
import { CHART_HEIGHT, episodeLabel, TOOLTIP_STYLE, tokens, yearLabel } from "@/components/indicator-chart";
import { Cta } from "@/components/ui/cta";
import { Skeleton } from "@/components/ui/skeleton";
import { formatPeriod } from "@/lib/format";
import { episodesBetween, type HistoricalEpisode } from "@/lib/historical-episodes";
import type { Period, Region } from "@/lib/indicator-data";
import { cn } from "@/lib/utils";
import { countWords, latestWords, loadPatternFigures, type PatternColumn, type PatternFigures } from "@/lib/pattern-figures";

/** The bars' height in pixels on a Large view, where the strips come under them, and the room before the first strip. */
const LARGE_BARS_HEIGHT = 240;
const BARS_GAP = 22;
/** A bar is never wider than this, on however wide a screen (data-visualisation.md, Axes and grid). */
const MAX_BAR_WIDTH = 26;
/** One strip: its name above, then the strip; in pixels, so a row reads the same on every screen. */
const NAME_HEIGHT = 20;
const STRIP_HEIGHT = 10;
const ROW_GAP = 8;
const ROW_HEIGHT = NAME_HEIGHT + STRIP_HEIGHT + ROW_GAP;
/** Room above for the Historical episodes' names, left for the numbers, below for the years. */
const MARGIN = { top: 20, bottom: 28, left: 18, right: 0 };

/** As tall as the other cards' charts; on a Large view, as tall as its strips need. */
const chartHeight = (rows: number, large: boolean) =>
  large ? MARGIN.top + LARGE_BARS_HEIGHT + BARS_GAP + rows * ROW_HEIGHT - ROW_GAP + MARGIN.bottom : CHART_HEIGHT;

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
  const height = chartHeight(rowCount, large);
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
      <div className={cn(area, "items-center justify-center gap-4 text-center")} style={{ minHeight: height }}>
        <p className="text-label-1 text-muted-foreground">Couldn't load this chart</p>
        <Cta variant="secondary" onClick={() => figures.refetch()} disabled={figures.isFetching}>
          Reload data
        </Cta>
      </div>
    );
  }
  return (
    <div className={cn(area, "justify-between")}>
      <PatternChart question={question} figures={figures.data} region={region} large={large} />
      {large && <Legend />}
    </div>
  );
}

/** What the strips' fills say, under the chart: never left to the tooltip. */
function Legend() {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-label-2 text-muted-foreground">
      <span className="flex items-center gap-2">
        <span aria-hidden="true" className="h-3 w-[18px] bg-series-worrying" />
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
          style={{ background: "repeating-linear-gradient(45deg, var(--color-hairline) 0 2px, transparent 2px 5px)" }}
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
  large,
}: {
  question: string;
  figures: PatternFigures;
  region: Region;
  large: boolean;
}) {
  const { start, end, rows, columns, columnFrequency, now, needed } = figures;
  const episodes = useMemo(() => episodesBetween(start, end), [start, end]);
  // The hatching of "too little history" is an SVG pattern the strips point to by id: one per chart.
  const hatch = `hatch-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const outOf = rows.length;
  const height = chartHeight(outOf, large);
  const plotHeight = height - MARGIN.top - MARGIN.bottom;
  const barsHeight = large ? LARGE_BARS_HEIGHT : plotHeight;

  const definition = useMemo(() => {
    const colours = tokens();
    // y counts pixels down from the top of the plot: the bars first, then a Large view's strips.
    const countY = (count: number) => barsHeight * (1 - count / outOf);
    const counts = Array.from({ length: outOf + 1 }, (_, i) => i);

    return defineChart({
      focus: "nearest-x",
      maxFocusDistance: Number.POSITIVE_INFINITY,
      tooltip: {
        use: tooltip,
        content: (points: readonly ChartPoint[]) => {
          const column = points[0]?.datum as PatternColumn | undefined;
          if (!column) return { title: "", rows: [] };
          return {
            title: `${formatPeriod(column.start, columnFrequency)} · ${countWords(column.count, outOf)}`,
            rows: column.counting.map(({ name, value }) => ({ label: name, value })),
          };
        },
      },
      margin: MARGIN,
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
            id: "bars",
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
          ...(large ? stripMarks(figures, region, barsHeight + BARS_GAP, `url(#${hatch})`, colours) : []),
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
  }, [figures, columns, columnFrequency, start, end, episodes, hatch, plotHeight, region, needed, outOf, barsHeight, large]);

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
      </div>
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
          // The words have a thin outline in the card's colour, so "Pattern needs 2" stays readable over a tall black bar.
          className="min-w-0 font-ui text-label-2 text-muted-foreground [&_text]:stroke-card [&_text]:stroke-3 [&_text]:[paint-order:stroke]"
          ariaLabel={`${listed(rows.map((r) => r.name))}, ${region}, ${periodWords(columns[0])} to ${periodWords(columns.at(-1))}`}
          ariaDescription={description}
          renderTooltipBody={({ content }) => (typeof content === "string" ? content : <BarTooltip content={content} />)}
        />
        {/* What the chart says, in words, for screen readers: the count now, and each Indicator's latest release. */}
        <ul className="sr-only" aria-label="Each Indicator's latest release">
          <li>{nowWords}</li>
          {rows.map((r) => (
            <li key={r.indicator}>{r.cells?.length ? `${r.name}: ${latestWords(r)}.` : `${r.name}: no data for ${region}.`}</li>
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

/** A Large view's strips, one per Indicator from `top` down: its name and the direction watched, then when it counted. */
function stripMarks(
  { rows, start, end }: PatternFigures,
  region: Region,
  top: number,
  hatching: string,
  colours: ReturnType<typeof tokens>,
) {
  const stripTop = (row: number) => top + row * ROW_HEIGHT + NAME_HEIGHT;
  const clip = <T extends { start: Date; end: Date }>(s: T) => ({
    ...s,
    start: s.start < start ? start : s.start,
    end: s.end > end ? end : s.end,
  });
  const cells = rows.flatMap((r, row) => (r.cells ?? []).map((c) => ({ ...clip(c), row })));
  const spans = rows.flatMap((r, row) => r.counts.map((s) => ({ ...clip(s), row })));
  const names = rows.map((r, row) => ({ row, words: `${r.name}${r.worldwide ? " (worldwide)" : ""} · ${r.watched}` }));
  const noData = rows.flatMap((r, row) => (r.cells === null ? [{ row }] : []));
  const strip = (data: { start: Date; end: Date; row: number }[], id: string, fill: string) =>
    decorative(
      rect(data, {
        id,
        x1: "start",
        x2: "end",
        y1: (c) => stripTop(c.row),
        y2: (c) => stripTop(c.row) + STRIP_HEIGHT,
        fill,
        inset: 0,
      }),
    );
  return [
    decorative(
      text(names, {
        x: () => start,
        y: (n) => stripTop(n.row) - 9,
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
        y: (n) => stripTop(n.row) + STRIP_HEIGHT,
        text: () => `No data for ${region}`,
        anchor: "start",
        fontSize: colours.label2,
        fontWeight: 500,
        fill: colours.muted,
      }),
    ),
    strip(cells.filter((c) => c.judged), "judged", colours.chip),
    strip(cells.filter((c) => !c.judged), "unjudged", hatching),
    strip(spans, "counts", colours.worrying),
  ];
}
