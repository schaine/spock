// What a Pattern card of the Signals dashboard draws (issue #157): a heatmap, one row per Indicator, each
// release shaded by where its figure sits in the Indicator's own history, seen from the worrying side, darkest
// outside its Usual range the worrying way (Owner, 2026-12-15; docs/research/pattern-charts.md).
// Each release is judged as the nightly checks judge it (ADR 0007; supabase/functions/_shared/checks.ts): on its
// level or its change over a year, against the releases before it only, with 5 years and 20 past values needed.
// Read as any Visitor (ADR 0002).
import { type Frequency, formatNumber, formatPeriod, formatValue } from "@/lib/format";
import { loadValues, type Period, periodStart, type Region, YEARS_IN } from "@/lib/indicator-data";
import { visitorDatabase } from "@/lib/supabase";

/** The checks' rules (ADR 0007): the Usual range leaves out the top and bottom 5%; 5 years and 20 past values first. */
const USUAL_SHARE = 0.95;
const MINIMUM_YEARS = 5;
const MINIMUM_PAST_VALUES = 20;

/**
 * Where a release sits, from the worrying side, on the `heat-1…5` ramp (Owner, 2026-12-15): 0 on the usual
 * side, 1 in the worrying half of its history, 2 the worrying quarter, 3 the worrying 10%, 4 outside its Usual
 * range the worrying way. Null: too little history to judge.
 */
export type Shade = 0 | 1 | 2 | 3 | 4;

export const SHADE_WORDS: Record<Shade, string> = {
  0: "on the usual side",
  1: "in the worrying half of its history",
  2: "in the worrying quarter of its history",
  3: "in the worrying 10% of its history",
  4: "outside its Usual range, the worrying way",
};
export const TOO_LITTLE_HISTORY = "too little history to judge";

/** The frequency a row is drawn at: faster Series are averaged by month, as the checks judge them. */
export type RowFrequency = "monthly" | "quarterly" | "yearly";

export interface PatternCell {
  /** The release's period, and the day after it ends: a yearly cell spans the whole year. */
  start: Date;
  end: Date;
  shade: Shade | null;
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
  frequency: RowFrequency;
  /** Its releases in the period, in time order; null when the Region has none for this Indicator. */
  cells: PatternCell[] | null;
}

export interface PatternFigures {
  start: Date;
  end: Date;
  /** The Pattern's Indicators in order, its required one first (W2's AI-exposed occupations). */
  rows: PatternRow[];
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

/** Each release, judged against the releases before it, as the checks do; and its shade from the worrying side. */
function judgedCells(
  values: { date: Date; value: number }[],
  series: SeriesRow,
  judgedOnLevel: boolean,
  worryingUp: boolean,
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
      shade: enoughHistory ? shadeOf(figure, past, worryingUp) : null,
      figureWords: figureWords(figure, judged, series),
    });
    past.push(figure);
  }
  return cells;
}

/**
 * The Usual range of a history is [x(n+1-k), x(k)] in the sorted history, with k = ceil(95% of n), as the checks
 * compute it; within it, the share of the past on the usual side of the figure sets the shade.
 */
function shadeOf(figure: number, past: number[], worryingUp: boolean): Shade {
  const sorted = [...past].sort((a, b) => a - b);
  const k = Math.ceil(USUAL_SHARE * sorted.length);
  const low = sorted[sorted.length - k];
  const high = sorted[k - 1];
  if (worryingUp ? figure > high : figure < low) return 4;
  const usualSide = past.filter((x) => (worryingUp ? x < figure : x > figure)).length / past.length;
  return usualSide >= 0.9 ? 3 : usualSide >= 0.75 ? 2 : usualSide >= 0.5 ? 1 : 0;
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

async function rowOf(member: MemberRow, series: SeriesRow | undefined): Promise<PatternRow> {
  const row = {
    indicator: member.indicator_number,
    name: SHORT_NAMES[member.indicator_number] ?? member.indicators.name,
    worrying: member.worrying_words ?? member.worrying_direction,
    worldwide: series?.region_code === null,
    frequency: series ? rowFrequency(series.frequency) : ("monthly" as const),
  };
  if (!series) return { ...row, cells: null };
  const [raw, majorBreaks] = await Promise.all([loadValues(series.id, SINCE_ALWAYS), majorBreaksOf(series.id)]);
  const values = row.frequency === "monthly" && series.frequency !== "monthly" ? byMonth(raw) : raw;
  if (values.length === 0) return { ...row, cells: null };
  const cells = judgedCells(
    values,
    series,
    member.indicators.judged_on === "level",
    member.worrying_direction === "up",
    majorBreaks.map((b) => periodStartOf(b, row.frequency)),
  );
  return { ...row, cells };
}

/** The Pattern chart of a Watched relationship in a Region, over a period; null when it is not a Pattern. */
export async function loadPatternFigures(relationship: number, region: Region, period: Period): Promise<PatternFigures | null> {
  const db = visitorDatabase();
  const members = await db
    .from("watched_relationship_indicators")
    .select("indicator_number, position, worrying_direction, worrying_words, required, indicators(name, judged_on)")
    .eq("watched_relationship_number", relationship)
    .not("worrying_direction", "is", null)
    .overrideTypes<MemberRow[], { merge: false }>();
  if (members.error) throw members.error;
  if (members.data.length === 0) return null;
  const ordered = [...members.data].sort((a, b) => Number(b.required) - Number(a.required) || a.position - b.position);
  // The Series the checks judge for each Indicator: in the Region, or worldwide.
  const series = await db
    .from("series")
    .select("id, indicator_number, region_code, unit, decimals, frequency")
    .eq("judged", true)
    .eq("status", "active")
    .in("indicator_number", ordered.map((m) => m.indicator_number))
    .or(`region_code.eq.${region},region_code.is.null`)
    .overrideTypes<SeriesRow[], { merge: false }>();
  if (series.error) throw series.error;
  const rows = await Promise.all(ordered.map((m) => rowOf(m, series.data.find((s) => s.indicator_number === m.indicator_number))));

  const today = new Date();
  const firsts = rows.flatMap((r) => (r.cells?.[0] ? [r.cells[0].start.getTime()] : []));
  // MAX reaches back to the oldest row, since each row is judged on its own: rows need not share dates.
  const start =
    period === "MAX"
      ? new Date(firsts.length ? Math.min(...firsts) : periodStart(today, YEARS_IN["10Y"]).getTime())
      : periodStart(today, YEARS_IN[period]);
  return {
    start,
    end: today,
    rows: rows.map((r) => ({ ...r, cells: r.cells && r.cells.filter((c) => c.end > start) })),
  };
}

/** A row's latest release in words, for the chart's description: "Q3 2026, outside its Usual range, the worrying way". */
export function latestWords(row: PatternRow): string {
  const latest = row.cells?.at(-1);
  if (!latest) return "";
  return `${formatPeriod(latest.start, row.frequency)}, ${latest.shade === null ? TOO_LITTLE_HISTORY : SHADE_WORDS[latest.shade]}`;
}
