// What one Indicator card needs, read as any Visitor (ADR 0002): the Series
// it draws in each Region (chosen in core-families.ts), their values over the
// period shown, and when Spock last checked them.
import { FREQUENCIES, type Frequency } from "@/lib/format";
import { visitorDatabase } from "@/lib/supabase";

export const REGIONS = ["US", "EU", "FR"] as const;
export type Region = (typeof REGIONS)[number];

/** The Region control: every Region, or one (spec #71, story 8). */
export const REGION_CHOICES = ["All regions", ...REGIONS] as const;
export type RegionChoice = (typeof REGION_CHOICES)[number];
export const isRegion = (value: unknown): value is Region => REGIONS.some((r) => r === value);

/** The period control (spec #71, story 9). */
export const PERIODS = ["5Y", "10Y", "30Y", "MAX"] as const;
export type Period = (typeof PERIODS)[number];
export const isPeriod = (value: unknown): value is Period => PERIODS.some((p) => p === value);
const YEARS_IN: Record<Exclude<Period, "MAX">, number> = { "5Y": 5, "10Y": 10, "30Y": 30 };

/** One point of a Region's line; a null value leaves a gap (spec #71, story 39). */
export interface LinePoint {
  date: Date;
  value: number | null;
}

export interface RegionFigures {
  region: Region;
  unit: string;
  decimals: number;
  frequency: Frequency;
  /** The last successful check of the Series, if any; for "Not updated since…" (#81), no longer shown on its own. */
  checkedAt: Date | null;
  points: LinePoint[];
  latest: { period: Date; value: number } | null;
  /** The value one year before the latest one, if the Publisher gave it. */
  yearBefore: number | null;
}

export interface IndicatorFigures {
  /** The frequencies of the Series drawn, from the most frequent. */
  frequencies: Frequency[];
  /** First day of the period shown. */
  start: Date;
  /** The day the chart ends: today. */
  end: Date;
  regions: RegionFigures[];
}

interface SeriesRow {
  id: number;
  region_code: Region;
  unit: string;
  decimals: number;
  frequency: Frequency;
  series_checks: { last_success_at: string | null } | null;
}

/** The first day of this month, `years` years ago (10Y on 5 Dec 2026 starts on 1 Dec 2016). */
function periodStart(today: Date, years: number): Date {
  return new Date(Date.UTC(today.getUTCFullYear() - years, today.getUTCMonth(), 1));
}

const toDate = (period: string) => new Date(`${period}T00:00:00Z`);

function addMonths(date: Date, months: number): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + months, date.getUTCDate()));
}

const MONTHS_BETWEEN: Partial<Record<Frequency, number>> = { monthly: 1, quarterly: 3, yearly: 12 };

/** Puts a null point where a period is missing, so the line is not joined across it. */
function withGaps(values: { date: Date; value: number }[], frequency: Frequency): LinePoint[] {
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

/** The value one year before the latest: the same period a year earlier, or the last one before it for daily and weekly figures. */
function valueAYearBefore(values: { date: Date; value: number }[], frequency: Frequency): number | null {
  const latest = values.at(-1);
  if (!latest) return null;
  const target = addMonths(latest.date, -12).getTime();
  if (MONTHS_BETWEEN[frequency]) return values.find((v) => v.date.getTime() === target)?.value ?? null;
  return values.filter((v) => v.date.getTime() <= target).at(-1)?.value ?? null;
}

/** The first period a Series has a value for, or null when it has none. */
async function firstPeriod(seriesId: number): Promise<Date | null> {
  const rows = await visitorDatabase()
    .from("values_shown")
    .select("period")
    .eq("series_id", seriesId)
    .order("period")
    .limit(1)
    .overrideTypes<{ period: string }[], { merge: false }>();
  if (rows.error) throw rows.error;
  return rows.data[0] ? toDate(rows.data[0].period) : null;
}

/**
 * The first day shown. MAX starts at the latest of the Regions' first dates, so every line covers
 * the same years; a Region with no value is ignored, and one Region alone shows its full history
 * (spec #71, stories 11 to 13).
 */
async function startOf(period: Period, series: SeriesRow[], today: Date): Promise<Date> {
  if (period !== "MAX") return periodStart(today, YEARS_IN[period]);
  const firsts = (await Promise.all(series.map((s) => firstPeriod(s.id)))).filter((d): d is Date => d !== null);
  if (firsts.length === 0) return periodStart(today, YEARS_IN["10Y"]);
  return new Date(Math.max(...firsts.map((d) => d.getTime())));
}

/** The database sends at most this many rows at once (`max_rows` in supabase/config.toml). */
const PAGE_SIZE = 1000;

/** One Series' values from `from` on, page by page, so ten years of daily values arrive whole. */
async function loadValues(seriesId: number, from: Date): Promise<{ date: Date; value: number }[]> {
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

/** What one card draws for the Region and period chosen. */
export async function loadIndicatorFigures(
  seriesIds: number[],
  regionChoice: RegionChoice,
  period: Period,
): Promise<IndicatorFigures> {
  const today = new Date();
  const series = await visitorDatabase()
    .from("series")
    .select("id, region_code, unit, decimals, frequency, series_checks(last_success_at)")
    .in("id", seriesIds)
    .overrideTypes<SeriesRow[], { merge: false }>();
  if (series.error) throw series.error;

  const shown = REGIONS.filter((region) => regionChoice === "All regions" || region === regionChoice).flatMap(
    (region) => series.data.filter((row) => row.region_code === region),
  );
  const start = await startOf(period, shown, today);
  const regions = await Promise.all(
    REGIONS.flatMap((region) => {
      const s = shown.find((row) => row.region_code === region);
      return s ? [regionFigures(region, s, start)] : [];
    }),
  );
  // Frequencies in order, from the most frequent: "Quarterly · Yearly".
  const frequencies = [...new Set(regions.map((r) => r.frequency))].sort(
    (a, b) => FREQUENCIES.indexOf(a) - FREQUENCIES.indexOf(b),
  );
  return { frequencies, start, end: today, regions };
}

async function regionFigures(region: Region, s: SeriesRow, start: Date): Promise<RegionFigures> {
  // The value a year before the first one shown, so the change is known even for a short history.
  const own = await loadValues(s.id, addMonths(start, -12));
  const latest = own.at(-1);
  return {
    region,
    unit: s.unit,
    decimals: s.decimals,
    frequency: s.frequency,
    checkedAt: s.series_checks?.last_success_at ? new Date(s.series_checks.last_success_at) : null,
    points: withGaps(
      own.filter((v) => v.date >= start),
      s.frequency,
    ),
    latest: latest ? { period: latest.date, value: latest.value } : null,
    yearBefore: valueAYearBefore(own, s.frequency),
  };
}
