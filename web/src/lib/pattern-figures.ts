// What a Pattern's chart draws on the Signals dashboard (issue #185): column by column, how many of its Indicators
// show an unusual rise or fall at once, against the number the Pattern needs; and on the Large view, one strip per
// Indicator (Owner, 2026-12-25; design-system/data-visualisation.md, "Pattern chart").
// What counts is the checks' own rule (ADR 0007; supabase/functions/_shared/checks.ts, runPatternChecks): the
// Unusual values recorded in `openings`, in the direction the Pattern watches, so the bars and the Status grid agree.
// Each release's figure is judged as the checks judge it, for the tooltip and to tell where there is too little
// history to judge. Read as any Visitor (ADR 0002).
import { type Frequency, formatNumber, formatPeriod, formatValue } from "@/lib/format";
import { loadValues, type Period, periodStart, type Region, YEARS_IN } from "@/lib/indicator-data";
import { visitorDatabase } from "@/lib/supabase";

/** The checks' rules (ADR 0007): a release is judged once there are 5 years and 20 past values before it. */
const MINIMUM_YEARS = 5;
const MINIMUM_PAST_VALUES = 20;

/** The frequency a row is drawn at: faster Series are averaged by month, as the checks judge them. */
export type RowFrequency = "monthly" | "quarterly" | "yearly";

export interface PatternCell {
  /** The release's period, and the day after it ends: a yearly cell spans the whole year. */
  start: Date;
  end: Date;
  /** False while there is too little history to judge it. */
  judged: boolean;
  /** The figure judged, as a Visitor reads it: "+2.1 points over a year", "40.0%". */
  figureWords: string;
}

export interface PatternRow {
  indicator: number;
  name: string;
  /** The direction the Pattern watches: "up", "down", "tighter". */
  watched: string;
  /** What it shows while it counts: "unusual rise", or "unusually tight" when judged on its level. */
  unusualWords: string;
  /** What it shows while it does not: "no unusual rise", "not unusually tight". */
  usualWords: string;
  /** Worldwide figures, the same in every Region (ADR 0007). */
  worldwide: boolean;
  /** Must count for the Pattern to open: W2's AI-exposed occupations. */
  required: boolean;
  frequency: RowFrequency;
  /** Its releases in the period, in time order; null when the Region has none for this Indicator. */
  cells: PatternCell[] | null;
  /** While it counts: an Unusual value open in the direction watched, from the release that opened it to the one that ended it. */
  counts: Span[];
}

export interface Span {
  start: Date;
  end: Date;
}

/** An Indicator that counts in a column, with its latest figure there, as the bar's tooltip lists it. */
export interface CountingIndicator {
  name: string;
  /** "40.0% · Q3 2026"; empty when it has no release yet. */
  value: string;
}

/** One bar: a month, a quarter or a year. */
export interface PatternColumn {
  start: Date;
  /** The day after it ends. */
  end: Date;
  /** The highest count reached in any single month of it, never a sum. */
  count: number;
  /** Whether the Pattern's conditions are met in at least one of its months. */
  met: boolean;
  /** The Indicators that count in its highest month. */
  counting: CountingIndicator[];
}

export interface PatternFigures {
  /** The first day of the first column, and the day after the last one ends. */
  start: Date;
  end: Date;
  /** What one column covers, by the period shown. */
  columnFrequency: RowFrequency;
  columns: PatternColumn[];
  /** The Pattern's Indicators in order, its required one first (W2's AI-exposed occupations). */
  rows: PatternRow[];
  /** How many of them count this month. */
  now: number;
  /** How many must count at once for the Pattern to open, its required one included. */
  needed: number;
}

/** Columns wide enough to see on a phone (data-visualisation.md, "What counts"). */
const COLUMN_FREQUENCY: Record<Period, RowFrequency> = { "5Y": "monthly", "10Y": "quarterly", "30Y": "yearly", MAX: "yearly" };

/** Short names, so a row's name and direction hold on one line on a phone. Full names stay in "Linked to". */
const SHORT_NAMES: Record<number, string> = {
  5: "AI-exposed occupations",
  11: "Disposable income",
  12: "Real consumption",
  13: "Saving rate",
  14: "Unemployment fears",
  15: "Business failures",
  16: "New businesses",
  17: "Lending standards",
  18: "Financial stress",
  19: "Household arrears",
  20: "Hyperscaler spending",
  21: "IT investment",
  22: "Firms using AI",
  23: "Data-centre building",
  25: "AI model revenue",
};

interface MemberRow {
  indicator_number: number;
  position: number;
  worrying_direction: "up" | "down";
  worrying_words: string | null;
  required: boolean;
  indicators: { name: string; judged_on: "change" | "level" };
}

interface SeriesRow {
  id: number;
  indicator_number: number;
  region_code: Region | null;
  unit: string;
  decimals: number;
  frequency: Frequency;
}

const SINCE_ALWAYS = new Date(Date.UTC(1800, 0, 1));
const MONTHS_IN: Record<RowFrequency, number> = { monthly: 1, quarterly: 3, yearly: 12 };

/** Keeps the decimals a subtraction of two published values really has, as the checks do, so a figure at the edge of its Usual range is judged the same way. */
const clean = (x: number) => Number(x.toFixed(10));

/** The first day of the period a date falls in: a Break dated mid-quarter is moved to its quarter, as the checks do. */
const periodStartOf = (date: Date, frequency: RowFrequency) =>
  new Date(Date.UTC(date.getUTCFullYear(), Math.floor(date.getUTCMonth() / MONTHS_IN[frequency]) * MONTHS_IN[frequency], 1));

const addMonths = (date: Date, months: number) =>
  new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + months, 1));
const monthsBetween = (from: Date, to: Date) =>
  (to.getUTCFullYear() - from.getUTCFullYear()) * 12 + to.getUTCMonth() - from.getUTCMonth();

/** Daily, weekly and fortnightly values averaged by month, each month dated by its first day (ADR 0007). */
function byMonth(values: { date: Date; value: number }[]) {
  const months = new Map<number, number[]>();
  for (const { date, value } of values) {
    const month = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1);
    months.set(month, [...(months.get(month) ?? []), value]);
  }
  return [...months].map(([time, all]) => ({ date: new Date(time), value: clean(all.reduce((a, b) => a + b, 0) / all.length) }));
}

/** What the checks judge (ADR 0007): the level, or the change over a year, in points for a rate or a share. */
type JudgedOn = "level" | "points" | "per cent";

function figureWords(figure: number, judged: JudgedOn, series: SeriesRow): string {
  const sign = figure > 0 ? "+" : figure < 0 ? "−" : "";
  switch (judged) {
    case "level":
      return formatValue(figure, series.unit, series.decimals);
    case "points":
      return `${sign}${formatNumber(Math.abs(figure), 1)} points over a year`;
    case "per cent":
      return `${sign}${formatNumber(Math.abs(figure), 1)}% over a year`;
  }
}

/** Each release, with its figure as the checks judge it, and whether there was history enough to judge it then. */
function judgedCells(
  values: { date: Date; value: number }[],
  series: SeriesRow,
  judgedOnLevel: boolean,
  majorBreaks: Date[],
): PatternCell[] {
  const frequency = rowFrequency(series.frequency);
  const judged: JudgedOn = judgedOnLevel ? "level" : series.unit.startsWith("percent") ? "points" : "per cent";
  const byTime = new Map(values.map((v) => [v.date.getTime(), v.value]));
  const first = values[0]?.date;
  const past: number[] = [];
  const cells: PatternCell[] = [];
  for (const { date, value } of values) {
    const yearBefore = addMonths(date, -12);
    const earlier = byTime.get(yearBefore.getTime());
    let figure: number;
    if (judged === "level") {
      figure = value;
    } else if (earlier === undefined || majorBreaks.some((b) => yearBefore < b && b <= date)) {
      // A change over a year that spans a major Break is never judged, nor counted in the history (ADR 0007).
      continue;
    } else if (judged === "points") {
      figure = clean(value - earlier);
    } else if (earlier > 0) {
      figure = clean((value / earlier - 1) * 100);
    } else {
      continue;
    }
    const enoughHistory = past.length >= MINIMUM_PAST_VALUES && first && monthsBetween(first, date) / 12 >= MINIMUM_YEARS;
    cells.push({
      start: date,
      end: addMonths(date, MONTHS_IN[frequency]),
      judged: Boolean(enoughHistory),
      figureWords: figureWords(figure, judged, series),
    });
    past.push(figure);
  }
  return cells;
}

const rowFrequency = (frequency: Frequency): RowFrequency =>
  frequency === "quarterly" || frequency === "yearly" ? frequency : "monthly";

async function majorBreaksOf(seriesId: number): Promise<Date[]> {
  const rows = await visitorDatabase()
    .from("breaks")
    .select("period")
    .eq("series_id", seriesId)
    .eq("importance", "major")
    .overrideTypes<{ period: string }[], { merge: false }>();
  if (rows.error) throw rows.error;
  return rows.data.map((b) => new Date(`${b.period}T00:00:00Z`));
}

interface OpeningRow {
  indicator_number: number;
  region_code: Region | null;
  direction: "up" | "down";
  opened_period: string;
  ended_period: string | null;
}

const dateOf = (period: string) => new Date(`${period}T00:00:00Z`);

/** While an Indicator had an Unusual value open in the direction its Pattern watches, in the Series the checks judge for it. */
function spansOf(member: MemberRow, series: SeriesRow, openings: OpeningRow[], stillOpen: Date): Span[] {
  return openings
    .filter(
      (o) =>
        o.indicator_number === member.indicator_number &&
        o.region_code === series.region_code &&
        o.direction === member.worrying_direction,
    )
    .map((o) => ({ start: dateOf(o.opened_period), end: o.ended_period ? dateOf(o.ended_period) : stillOpen }))
    .sort((a, b) => a.start.getTime() - b.start.getTime());
}

/** What an Indicator shows while it counts; never "Unusual value", which the Signals dashboard does not name (ADR 0009). */
function unusualWords({ worrying_direction: direction, worrying_words: words, indicators }: MemberRow): string {
  if (indicators.judged_on === "change") return direction === "up" ? "unusual rise" : "unusual fall";
  if (words === "tighter") return "unusually tight";
  return direction === "up" ? "unusually high" : "unusually low";
}

async function rowOf(
  member: MemberRow,
  series: SeriesRow | undefined,
  openings: OpeningRow[],
  stillOpen: Date,
): Promise<PatternRow> {
  const row = {
    indicator: member.indicator_number,
    name: SHORT_NAMES[member.indicator_number] ?? member.indicators.name,
    watched: member.worrying_words ?? member.worrying_direction,
    unusualWords: unusualWords(member),
    usualWords: `${member.indicators.judged_on === "level" ? "not" : "no"} ${unusualWords(member)}`,
    worldwide: series?.region_code === null,
    required: member.required,
    frequency: series ? rowFrequency(series.frequency) : ("monthly" as const),
  };
  if (!series) return { ...row, cells: null, counts: [] };
  const [raw, majorBreaks] = await Promise.all([loadValues(series.id, SINCE_ALWAYS), majorBreaksOf(series.id)]);
  const values = row.frequency === "monthly" && series.frequency !== "monthly" ? byMonth(raw) : raw;
  if (values.length === 0) return { ...row, cells: null, counts: [] };
  const cells = judgedCells(
    values,
    series,
    member.indicators.judged_on === "level",
    majorBreaks.map((b) => periodStartOf(b, row.frequency)),
  );
  return { ...row, cells, counts: spansOf(member, series, openings, stillOpen) };
}

/** Whether a span covers a month, as the checks count it: open from the release that opened it until the one that ended it. */
const covers = (span: Span, month: Date) => span.start <= month && month < span.end;

/** An Indicator's name on the chart, saying when its figures are worldwide. */
export const nameWords = (row: PatternRow) => (row.worldwide ? `${row.name} (worldwide)` : row.name);

const isCounting = (row: PatternRow, month: Date) => row.counts.some((s) => covers(s, month));

/** Its latest figure before a date, as the checks judge it, with its own period, since a quarter's figure holds until the next. */
function valueBefore(row: PatternRow, date: Date): string {
  const cell = row.cells?.filter((c) => c.start < date).at(-1);
  return cell ? `${cell.figureWords} · ${formatPeriod(cell.start, row.frequency)}` : "";
}

/** The column that starts on a date, up to this month: a future month holds nothing to count. */
function columnFrom(start: Date, frequency: RowFrequency, thisMonth: Date, rows: PatternRow[], needed: number): PatternColumn {
  const end = addMonths(start, MONTHS_IN[frequency]);
  const months: { counting: PatternRow[]; met: boolean }[] = [];
  for (let month = start; month < end && month <= thisMonth; month = addMonths(month, 1)) {
    const counting = rows.filter((r) => isCounting(r, month));
    months.push({ counting, met: counting.length >= needed && rows.every((r) => !r.required || counting.includes(r)) });
  }
  const count = Math.max(...months.map((m) => m.counting.length));
  const highest = months.filter((m) => m.counting.length === count);
  // Of several months as high, the tooltip names one that meets the Pattern's conditions if any does, and the latest of those.
  const shown = highest.filter((m) => m.met).at(-1) ?? highest.at(-1);
  return {
    start,
    end,
    count,
    met: months.some((m) => m.met),
    counting: (shown?.counting ?? []).map((r) => ({
      name: nameWords(r),
      value: valueBefore(r, end),
    })),
  };
}

/** The Pattern chart of a Watched relationship in a Region, over a period; null when it is not a Pattern. */
export async function loadPatternFigures(relationship: number, region: Region, period: Period): Promise<PatternFigures | null> {
  const db = visitorDatabase();
  const [members, pattern] = await Promise.all([
    db
      .from("watched_relationship_indicators")
      .select("indicator_number, position, worrying_direction, worrying_words, required, indicators(name, judged_on)")
      .eq("watched_relationship_number", relationship)
      .not("worrying_direction", "is", null)
      .overrideTypes<MemberRow[], { merge: false }>(),
    db
      .from("watched_relationships")
      .select("pattern_count")
      .eq("number", relationship)
      .maybeSingle()
      .overrideTypes<{ pattern_count: number | null }, { merge: false }>(),
  ]);
  if (members.error) throw members.error;
  if (pattern.error) throw pattern.error;
  if (members.data.length === 0 || !pattern.data?.pattern_count) return null;
  const ordered = [...members.data].sort((a, b) => Number(b.required) - Number(a.required) || a.position - b.position);
  const numbers = ordered.map((m) => m.indicator_number);
  const [series, openings] = await Promise.all([
    // The Series the checks judge for each Indicator: in the Region, or worldwide.
    db
      .from("series")
      .select("id, indicator_number, region_code, unit, decimals, frequency")
      .eq("judged", true)
      .eq("status", "active")
      .in("indicator_number", numbers)
      .or(`region_code.eq.${region},region_code.is.null`)
      .overrideTypes<SeriesRow[], { merge: false }>(),
    // Its Unusual values, those no longer met left out, as the checks count a Pattern (ADR 0007).
    db
      .from("openings")
      .select("indicator_number, region_code, direction, opened_period, ended_period")
      .eq("kind", "unusual_value")
      .is("no_longer_met_on", null)
      .in("indicator_number", numbers)
      .or(`region_code.eq.${region},region_code.is.null`)
      .overrideTypes<OpeningRow[], { merge: false }>(),
  ]);
  if (series.error) throw series.error;
  if (openings.error) throw openings.error;

  const today = new Date();
  const thisMonth = periodStartOf(today, "monthly");
  // One still open runs to the end of this month.
  const stillOpen = addMonths(thisMonth, 1);
  const rows = await Promise.all(
    ordered.map((m) => rowOf(m, series.data.find((s) => s.indicator_number === m.indicator_number), openings.data, stillOpen)),
  );
  const firsts = rows.flatMap((r) => (r.cells?.[0] ? [r.cells[0].start.getTime()] : []));
  // MAX reaches back to the oldest row, since each row is judged on its own: rows need not share dates.
  const from =
    period === "MAX"
      ? new Date(firsts.length ? Math.min(...firsts) : periodStart(today, YEARS_IN["10Y"]).getTime())
      : periodStart(today, YEARS_IN[period]);
  // The chart starts and ends on whole columns: a bar cut to a month or two would not be its quarter's or year's highest.
  const columnFrequency = COLUMN_FREQUENCY[period];
  const start = periodStartOf(from, columnFrequency);
  const needed = pattern.data.pattern_count + ordered.filter((m) => m.required).length;
  const columns: PatternColumn[] = [];
  for (let column = start; column <= thisMonth; column = addMonths(column, MONTHS_IN[columnFrequency])) {
    columns.push(columnFrom(column, columnFrequency, thisMonth, rows, needed));
  }
  return {
    start,
    end: columns.at(-1)?.end ?? stillOpen,
    columnFrequency,
    columns,
    rows: rows.map((r) => ({
      ...r,
      cells: r.cells && r.cells.filter((c) => c.end > start),
      counts: r.counts.filter((s) => s.end > start),
    })),
    now: rows.filter((r) => isCounting(r, thisMonth)).length,
    needed,
  };
}

/** "2 of 4 show an unusual rise or fall". */
export const countWords = (count: number, outOf: number) => `${count} of ${outOf} ${count === 1 ? "shows" : "show"} an unusual rise or fall`;

/** A row's latest release in words, for screen readers: "Q3 2026, unusually tight", "Q3 2026, no unusual rise". */
export function latestWords(row: PatternRow): string {
  const latest = row.cells?.at(-1);
  if (!latest) return "";
  const words = isCounting(row, latest.start)
    ? row.unusualWords
    : latest.judged
      ? row.usualWords
      : "too little history to judge";
  return `${formatPeriod(latest.start, row.frequency)}, ${words}`;
}
