// What one Indicator card needs, read as any Visitor (ADR 0002): the main
// Series of each Region, its values over the period shown, and when Spock
// last checked it.
import type { Frequency } from "@/lib/format";
import { visitorDatabase } from "@/lib/supabase";

const REGIONS = ["US", "EU", "FR"] as const;
export type Region = (typeof REGIONS)[number];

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
  frequency: Frequency;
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

export async function loadIndicatorFigures(indicatorNumber: number, years: number): Promise<IndicatorFigures> {
  const today = new Date();
  const db = visitorDatabase();
  const series = await db
    .from("series")
    .select("id, region_code, unit, decimals, frequency, series_checks(last_success_at)")
    .eq("indicator_number", indicatorNumber)
    .eq("status", "active")
    // The Indicator's main Series in each Region has no name (spec #71).
    .is("name", null)
    .not("region_code", "is", null)
    .overrideTypes<SeriesRow[], { merge: false }>();
  if (series.error) throw series.error;

  const start = periodStart(today, years);
  // The value a year before the first one shown, so the change is known even for a short history.
  const values = await db
    .from("values_shown")
    .select("series_id, period, value")
    .in("series_id", series.data.map((s) => s.id))
    .gte("period", addMonths(start, -12).toISOString().slice(0, 10))
    .order("period")
    .overrideTypes<{ series_id: number; period: string; value: number }[], { merge: false }>();
  if (values.error) throw values.error;

  const regions = REGIONS.flatMap((region): RegionFigures[] => {
    const s = series.data.find((row) => row.region_code === region);
    if (!s) return [];
    const own = values.data
      .filter((v) => v.series_id === s.id)
      .map((v) => ({ date: toDate(v.period), value: Number(v.value) }));
    const latest = own.at(-1);
    return [
      {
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
      },
    ];
  });

  return { frequency: regions[0]?.frequency ?? "monthly", start, end: today, regions };
}
