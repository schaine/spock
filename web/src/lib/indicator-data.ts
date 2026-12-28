// What one Indicator card needs, read as any Visitor (ADR 0002): the Series
// it draws, one per Region or one per company (chosen in core-families.ts), their
// values over the period shown, and when Spock last checked them.
import { FREQUENCIES, formatPeriod, type Frequency } from "@/lib/format";
import type { LineStyle } from "@/lib/line-styles";
import { visitorDatabase } from "@/lib/supabase";

export const REGIONS = ["US", "EU", "FR"] as const;
export type Region = (typeof REGIONS)[number];

/** The Region control: every Region, or one (spec #71, story 8). */
export const REGION_CHOICES = ["All regions", ...REGIONS] as const;
export type RegionChoice = (typeof REGION_CHOICES)[number];
export const isRegion = (value: unknown): value is Region => REGIONS.some((r) => r === value);

/**
 * What a card shows: the Region choice, or, for a company Indicator, tied to no Region, its companies'
 * worldwide figures whatever that choice (spec #71, story 53).
 */
export type Scope = RegionChoice | "Worldwide";

/** The period control (spec #71, story 9). */
export const PERIODS = ["5Y", "10Y", "30Y", "MAX"] as const;
export type Period = (typeof PERIODS)[number];
export const isPeriod = (value: unknown): value is Period => PERIODS.some((p) => p === value);
export const YEARS_IN: Record<Exclude<Period, "MAX">, number> = { "5Y": 5, "10Y": 10, "30Y": 30 };

/** One point of a line; a null value leaves a gap (spec #71, story 39). */
export interface LinePoint {
  date: Date;
  value: number | null;
  /** The value a year before, for the 12-month change; null where the Publisher gave none, or where a major Break falls in between. */
  yearBefore?: number | null;
  /** On a Rebased line or a 12-month change, the real figure behind the value, for the tooltip (ADR 0008). */
  real?: number | null;
}

/** A major Break of the Series drawn (spec #71, stories 32 and 33): its first period measured the new way. */
export interface Break {
  period: Date;
  /** One line, in plain words, read by Visitors. */
  explanation: string;
}

const REGION_STYLE: Record<Region, LineStyle> = { US: "black", EU: "dashed-black", FR: "grey" };

/** One line of an Indicator's chart: a Region's, or a company's. */
export interface LineFigures {
  /** The Region ("US"), the company ("Microsoft"), or "Total". */
  name: string;
  style: LineStyle;
  /** Whether it adds up the other lines: the hyperscaler total. */
  isTotal: boolean;
  unit: string;
  decimals: number;
  frequency: Frequency;
  /**
   * When the Series' last new value arrived, while it is failing for more than a week or late (the rule
   * of spec #15, worked out by the collection); null while it is up to date (spec #71, story 38).
   */
  notUpdatedSince: Date | null;
  /** The line the chart draws: real values, until `inMeasure` (measures.ts) turns them into another Measure. */
  points: LinePoint[];
  /** The latest value, always real, even when older than the period shown (spec #71, story 23); null when there is none at all. */
  latest: { period: Date; value: number } | null;
  /** The latest point as the chart draws it: real, or in the chart's Measure; null when it has none. */
  latestOnChart: number | null;
  /** The value one year before the latest one, if the Publisher gave it. */
  yearBefore: number | null;
  /** Major Breaks in the period shown; minor ones never reach charts (spec #71, story 35). */
  breaks: Break[];
}

/**
 * Whether the chart draws this line: it has a value in the period shown. One without a line may still
 * have an older latest value, which its tile shows with its period.
 */
export const drawsLine = (line: LineFigures) => line.points.some((p) => p.value !== null);

export interface IndicatorFigures {
  /** The frequencies of the Series drawn, from the most frequent. */
  frequencies: Frequency[];
  /** First day of the period shown. */
  start: Date;
  /** The day the chart ends: today. */
  end: Date;
  lines: LineFigures[];
  /**
   * How far the latest quarter's total is from complete, "Q4 2026: 4 of 7 reported", while some companies have
   * not reported it (spec #71, story 55); null otherwise.
   */
  partialTotal: string | null;
}

interface SeriesRow {
  id: number;
  region_code: Region | null;
  publisher_series_code: string;
  name: string | null;
  unit: string;
  decimals: number;
  frequency: Frequency;
  series_checks: { not_updated_since: string | null } | null;
}

/** The first day of this month, `years` years ago (10Y on 5 Dec 2026 starts on 1 Dec 2016). */
export function periodStart(today: Date, years: number): Date {
  return new Date(Date.UTC(today.getUTCFullYear() - years, today.getUTCMonth(), 1));
}

const toDate = (period: string) => new Date(`${period}T00:00:00Z`);

function addMonths(date: Date, months: number): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + months, date.getUTCDate()));
}

/**
 * Whether one of these Breaks falls in the year up to a date: its figure and the one a year before are then
 * measured in different ways, so their change is never judged nor drawn (ADR 0007).
 */
export function yearSpansBreak(date: Date, breaks: Date[]): boolean {
  const yearBefore = addMonths(date, -12);
  return breaks.some((b) => yearBefore < b && b <= date);
}

const MONTHS_BETWEEN: Partial<Record<Frequency, number>> = { monthly: 1, quarterly: 3, yearly: 12 };

/** Puts a null point where a period is missing, so the line is not joined across it. */
export function withGaps(values: { date: Date; value: number }[], frequency: Frequency): LinePoint[] {
  const step = MONTHS_BETWEEN[frequency];
  const points: LinePoint[] = [];
  for (const point of values) {
    const previous = points.at(-1);
    if (step && previous && point.date > addMonths(previous.date, step)) {
      points.push({ date: addMonths(previous.date, step), value: null });
    }
    points.push(point);
  }
  return points;
}

/**
 * The value one year before each date: the same period a year earlier, or, for daily and weekly figures, the last
 * one in the month up to that day. An older one is left out: the change would cover more than a year.
 */
function valuesAYearBefore(values: { date: Date; value: number }[], frequency: Frequency): (date: Date) => number | null {
  if (MONTHS_BETWEEN[frequency]) {
    const byTime = new Map(values.map((v) => [v.date.getTime(), v.value]));
    return (date) => byTime.get(addMonths(date, -12).getTime()) ?? null;
  }
  return (date) => {
    const target = addMonths(date, -12);
    // The values are in date order: a binary search, since MAX can hold thousands of days.
    let [low, high] = [0, values.length];
    while (low < high) {
      const middle = (low + high) >> 1;
      if (values[middle].date <= target) low = middle + 1;
      else high = middle;
    }
    const before = values[low - 1];
    return before && before.date >= addMonths(target, -1) ? before.value : null;
  };
}

/** The first or last period a Series has a value for, or null when it has none. */
async function outermostPeriod(seriesId: number, which: "first" | "last"): Promise<Date | null> {
  const rows = await visitorDatabase()
    .from("values_shown")
    .select("period")
    .eq("series_id", seriesId)
    .order("period", { ascending: which === "first" })
    .limit(1)
    .overrideTypes<{ period: string }[], { merge: false }>();
  if (rows.error) throw rows.error;
  return rows.data[0] ? toDate(rows.data[0].period) : null;
}

/**
 * The first day shown. MAX starts at the latest of the Regions' first dates, so every line covers
 * the same years; a Region with no value is ignored, and one Region alone shows its full history
 * (spec #71, stories 11 to 13). Companies are not compared from one start: MAX shows every company's full
 * history, or the latest to be listed would cut the others'.
 */
async function startOf(period: Period, series: SeriesRow[], scope: Scope, today: Date): Promise<Date> {
  if (period !== "MAX") return periodStart(today, YEARS_IN[period]);
  const firsts = (await Promise.all(series.map((s) => outermostPeriod(s.id, "first")))).filter((d): d is Date => d !== null);
  if (firsts.length === 0) return periodStart(today, YEARS_IN["10Y"]);
  const times = firsts.map((d) => d.getTime());
  return new Date(scope === "Worldwide" ? Math.min(...times) : Math.max(...times));
}

/** The database sends at most this many rows at once (`max_rows` in supabase/config.toml). */
const PAGE_SIZE = 1000;

/** One Series' values from `from` on, page by page, so ten years of daily values arrive whole. */
export async function loadValues(seriesId: number, from: Date): Promise<{ date: Date; value: number }[]> {
  const db = visitorDatabase();
  const values: { date: Date; value: number }[] = [];
  for (let page = 0; ; page++) {
    const rows = await db
      .from("values_shown")
      .select("period, value")
      .eq("series_id", seriesId)
      .gte("period", from.toISOString().slice(0, 10))
      .order("period")
      .range(page * PAGE_SIZE, (page + 1) * PAGE_SIZE - 1)
      .overrideTypes<{ period: string; value: number }[], { merge: false }>();
    if (rows.error) throw rows.error;
    values.push(...rows.data.map((v) => ({ date: toDate(v.period), value: Number(v.value) })));
    if (rows.data.length < PAGE_SIZE) return values;
  }
}

/** The hyperscaler total's code, as its migration names it: computed by Spock, once all seven companies have reported. */
const TOTAL_CODE = "hyperscaler_total";

type LineToDraw = Pick<LineFigures, "name" | "style" | "isTotal"> & { series: SeriesRow };

/** One line per Region chosen, in the order US, EU, FR. */
function regionLines(series: SeriesRow[], regionChoice: RegionChoice): LineToDraw[] {
  return REGIONS.filter((region) => regionChoice === "All regions" || region === regionChoice).flatMap((region) => {
    const own = series.find((s) => s.region_code === region);
    return own ? [{ name: region, style: REGION_STYLE[region], isTotal: false, series: own }] : [];
  });
}

/** The styles of a few companies' lines, in order, as the Regions have theirs. */
const COMPANY_STYLES: LineStyle[] = ["black", "grey", "dashed-black"];

/**
 * One line per company, in the research note's order, after their total where there is one (spec #71, story 54).
 * Next to a total, or when there are too many to tell apart by style, companies are thin and grey, each named at its end.
 */
function companyLines(series: SeriesRow[]): LineToDraw[] {
  const total = series.find((s) => s.publisher_series_code === TOTAL_CODE);
  const companies = series.filter((s) => s !== total).sort((a, b) => a.id - b.id);
  const alike = total !== undefined || companies.length > COMPANY_STYLES.length;
  return [
    ...(total ? [{ name: "Total", style: "black" as const, isTotal: true, series: total }] : []),
    ...companies.map((s, i) => ({
      name: s.name ?? "",
      style: alike ? ("thin-grey" as const) : COMPANY_STYLES[i],
      isTotal: false,
      series: s,
    })),
  ];
}

/** Companies' amounts in billions, one decimal: they file in millions, too long to read and to compare on a card. */
function inBillions(line: LineFigures): LineFigures {
  if (line.unit !== "million dollars") return line;
  const scaled = (value: number | null) => (value === null ? null : value / 1000);
  return {
    ...line,
    unit: "billion dollars",
    decimals: 1,
    points: line.points.map((p) => ({ ...p, value: scaled(p.value), yearBefore: scaled(p.yearBefore ?? null) })),
    latest: line.latest && { ...line.latest, value: line.latest.value / 1000 },
    latestOnChart: scaled(line.latestOnChart),
    yearBefore: scaled(line.yearBefore),
  };
}

/** How many hyperscalers have reported the latest quarter, or null once it has its total. */
async function loadPartialTotal(): Promise<string | null> {
  const rows = await visitorDatabase()
    .from("hyperscaler_quarters")
    .select("period, status, total")
    .order("period", { ascending: false })
    .limit(1)
    .overrideTypes<{ period: string; status: string; total: number | null }[], { merge: false }>();
  if (rows.error) throw rows.error;
  const latest = rows.data[0];
  return latest && latest.total === null ? `${formatPeriod(toDate(latest.period), "quarterly")}: ${latest.status}` : null;
}

/** What one card draws for the Region, or the companies, and the period chosen, as real values: `inMeasure` turns them into the chart's Measure. */
export async function loadIndicatorFigures(
  seriesIds: number[],
  scope: Scope,
  period: Period,
): Promise<IndicatorFigures> {
  const today = new Date();
  const series = await visitorDatabase()
    .from("series")
    .select("id, region_code, publisher_series_code, name, unit, decimals, frequency, series_checks(not_updated_since)")
    .in("id", seriesIds)
    .overrideTypes<SeriesRow[], { merge: false }>();
  if (series.error) throw series.error;

  const shown = scope === "Worldwide" ? companyLines(series.data) : regionLines(series.data, scope);
  const start = await startOf(period, shown.map((line) => line.series), scope, today);
  const [asPublished, partialTotal] = await Promise.all([
    Promise.all(shown.map((line) => lineFigures(line, start, today))),
    shown.some((line) => line.isTotal) ? loadPartialTotal() : null,
  ]);
  const lines = scope === "Worldwide" ? asPublished.map(inBillions) : asPublished;
  // Frequencies in order, from the most frequent: "Quarterly · Yearly".
  const frequencies = [...new Set(lines.map((l) => l.frequency))].sort(
    (a, b) => FREQUENCIES.indexOf(a) - FREQUENCIES.indexOf(b),
  );
  return { frequencies, start, end: today, lines, partialTotal };
}

/** Only major Breaks: minor ones are ignored on charts. */
async function loadMajorBreaks(seriesId: number, from: Date, to: Date): Promise<Break[]> {
  const rows = await visitorDatabase()
    .from("breaks")
    .select("period, explanation")
    .eq("series_id", seriesId)
    .eq("importance", "major")
    .gte("period", from.toISOString().slice(0, 10))
    .lte("period", to.toISOString().slice(0, 10))
    .order("period")
    .overrideTypes<{ period: string; explanation: string }[], { merge: false }>();
  if (rows.error) throw rows.error;
  return rows.data.map((b) => ({ period: toDate(b.period), explanation: b.explanation }));
}

/**
 * A Series' last year of values, for a Series that stopped before the period shown. A month more, so a daily or
 * weekly Series has a value on or before the day a year earlier.
 */
async function loadLastYear(seriesId: number): Promise<{ date: Date; value: number }[]> {
  const last = await outermostPeriod(seriesId, "last");
  return last ? loadValues(seriesId, addMonths(last, -13)) : [];
}

async function lineFigures({ name, style, isTotal, series: s }: LineToDraw, start: Date, end: Date): Promise<LineFigures> {
  // The year before the first value shown, so its change is known; a month more for a daily or weekly Series.
  const from = addMonths(start, -13);
  const [recent, breaks] = await Promise.all([loadValues(s.id, from), loadMajorBreaks(s.id, from, end)]);
  const inPeriod = recent.filter((v) => v.date >= start);
  // The last value may be less than a year before the period, and the one a year before it not loaded yet.
  const own = inPeriod.length > 0 ? recent : await loadLastYear(s.id);
  const latest = own.at(-1);
  const aYearBefore = valuesAYearBefore(own, s.frequency);
  const breakDates = breaks.map((b) => b.period);
  return {
    name,
    style,
    isTotal,
    unit: s.unit,
    decimals: s.decimals,
    frequency: s.frequency,
    notUpdatedSince: s.series_checks?.not_updated_since ? new Date(s.series_checks.not_updated_since) : null,
    points: withGaps(inPeriod, s.frequency).map((p) => ({ ...p, yearBefore: yearSpansBreak(p.date, breakDates) ? null : aYearBefore(p.date) })),
    latest: latest ? { period: latest.date, value: latest.value } : null,
    latestOnChart: inPeriod.at(-1)?.value ?? null,
    yearBefore: latest ? aYearBefore(latest.date) : null,
    breaks: breaks.filter((b) => b.period >= start),
  };
}
