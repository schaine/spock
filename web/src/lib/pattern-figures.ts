// What a Pattern card of the Signals dashboard draws (issue #157): how many of its Indicators point the worrying
// way at once, month by month, against the count the Pattern needs; and under it one strip per Indicator, marked
// while it has an Unusual value open the worrying way (Owner, 2026-12-19; docs/research/pattern-charts.md).
// "Pointing the worrying way" is the checks' own rule (ADR 0007; supabase/functions/_shared/checks.ts,
// runPatternChecks): the Unusual values recorded in `openings`, so the count and the Pattern banner always agree.
// Each release's figure is judged as the checks judge it, for the tooltip and to tell where there is too little
// history to judge. Read as any Visitor (ADR 0002).
import { type Frequency, formatNumber, formatPeriod, formatValue } from "@/lib/format";
import { loadValues, type Period, periodStart, type Region, YEARS_IN } from "@/lib/indicator-data";
import { visitorDatabase } from "@/lib/supabase";

/** The checks' rules (ADR 0007): a release is judged once there are 5 years and 20 past values before it. */
const MINIMUM_YEARS = 5;
const MINIMUM_PAST_VALUES = 20;

// The Signals dashboard never names Unusual values (ADR 0009): a row says it points the worrying way, as a Pattern does.
export const POINTING = "pointing the worrying way";
export const NOT_POINTING = "not pointing the worrying way";
export const TOO_LITTLE_HISTORY = "too little history to judge";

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
  /** Its worrying way, in the Pattern's words: "up", "down", "tighter". */
  worrying: string;
  /** Worldwide figures, the same in every Region (ADR 0007). */
  worldwide: boolean;
  /** Must point the worrying way for the Pattern to open, outside its count: W2's AI-exposed occupations. */
  required: boolean;
  frequency: RowFrequency;
  /** Its releases in the period, in time order; null when the Region has none for this Indicator. */
  cells: PatternCell[] | null;
  /** While it had an Unusual value open the worrying way, within the period: from the release that opened it to the one that ended it. */
  pointing: Span[];
}

export interface Span {
  start: Date;
  end: Date;
}

/** How many of the Pattern's Indicators point the worrying way, from one month on. */
export interface CountStep {
  start: Date;
  pointing: number;
}

export interface PatternFigures {
  start: Date;
  end: Date;
  /** The Pattern's Indicators in order, its required one first (W2's AI-exposed occupations). */
  rows: PatternRow[];
  /** Month by month over the period, how many of them point the worrying way. */
  count: CountStep[];
  /** How many must point the worrying way at once for the Pattern to open, its required one included. */
  needed: number;
}

/** Short names, so a row's name and worrying way hold on one line on a phone. Full names stay in "Linked to". */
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

/** While an Indicator had an Unusual value open the worrying way, in the Series the checks judge for it. */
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

async function rowOf(
  member: MemberRow,
  series: SeriesRow | undefined,
  openings: OpeningRow[],
  stillOpen: Date,
): Promise<PatternRow> {
  const row = {
    indicator: member.indicator_number,
    name: SHORT_NAMES[member.indicator_number] ?? member.indicators.name,
    worrying: member.worrying_words ?? member.worrying_direction,
    worldwide: series?.region_code === null,
    required: member.required,
    frequency: series ? rowFrequency(series.frequency) : ("monthly" as const),
  };
  if (!series) return { ...row, cells: null, pointing: [] };
  const [raw, majorBreaks] = await Promise.all([loadValues(series.id, SINCE_ALWAYS), majorBreaksOf(series.id)]);
  const values = row.frequency === "monthly" && series.frequency !== "monthly" ? byMonth(raw) : raw;
  if (values.length === 0) return { ...row, cells: null, pointing: [] };
  const cells = judgedCells(
    values,
    series,
    member.indicators.judged_on === "level",
    majorBreaks.map((b) => periodStartOf(b, row.frequency)),
  );
  return { ...row, cells, pointing: spansOf(member, series, openings, stillOpen) };
}

/** Whether a span covers a month, as the checks count it: open from the release that opened it until the one that ended it. */
const covers = (span: Span, month: Date) => span.start <= month && month < span.end;

/** Month by month from the start, how many rows point the worrying way; one step each time the count changes. */
function countOver(rows: PatternRow[], start: Date, end: Date): CountStep[] {
  const steps: CountStep[] = [];
  for (let month = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), 1)); month < end; month = addMonths(month, 1)) {
    const pointing = rows.filter((r) => r.pointing.some((s) => covers(s, month))).length;
    if (steps.at(-1)?.pointing !== pointing) steps.push({ start: month, pointing });
  }
  return steps;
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
  // One still open runs past today, so it covers the current month; the chart clips it to the period.
  const stillOpen = addMonths(new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1)), 1);
  const rows = await Promise.all(
    ordered.map((m) => rowOf(m, series.data.find((s) => s.indicator_number === m.indicator_number), openings.data, stillOpen)),
  );
  const firsts = rows.flatMap((r) => (r.cells?.[0] ? [r.cells[0].start.getTime()] : []));
  // MAX reaches back to the oldest row, since each row is judged on its own: rows need not share dates.
  const start =
    period === "MAX"
      ? new Date(firsts.length ? Math.min(...firsts) : periodStart(today, YEARS_IN["10Y"]).getTime())
      : periodStart(today, YEARS_IN[period]);
  return {
    start,
    end: today,
    rows: rows.map((r) => ({
      ...r,
      cells: r.cells && r.cells.filter((c) => c.end > start),
      pointing: r.pointing.filter((s) => s.end > start),
    })),
    count: countOver(rows, start, today),
    needed: pattern.data.pattern_count + ordered.filter((m) => m.required).length,
  };
}

/** A row on a date: pointing the worrying way (an Unusual value open that way), not pointing that way, or too little history to judge. */
export function rowWordsAt(row: PatternRow, date: Date): string {
  const cell = row.cells?.filter((c) => c.start <= date).at(-1);
  if (row.pointing.some((s) => covers(s, date))) return POINTING;
  if (!cell) return "";
  return cell.judged ? NOT_POINTING : TOO_LITTLE_HISTORY;
}

/** A row's latest release in words, for the chart's description: "Q3 2026, pointing the worrying way". */
export function latestWords(row: PatternRow): string {
  const latest = row.cells?.at(-1);
  if (!latest) return "";
  return `${formatPeriod(latest.start, row.frequency)}, ${rowWordsAt(row, latest.start)}`;
}
