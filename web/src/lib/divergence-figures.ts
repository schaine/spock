// What a Divergence card of the Signals dashboard draws (issue #156): its two Indicators in the Region chosen
// for the page, as two lines with the gap between them shaded (Owner, 2026-12-12; docs/research/divergence-charts.md).
// Read as any Visitor (ADR 0002).
import { FREQUENCIES, type Frequency } from "@/lib/format";
import type { LinePoint, Period, Region } from "@/lib/indicator-data";
import { visitorDatabase } from "@/lib/supabase";

interface SeriesRow {
  id: number;
  indicator_number: number;
  region_code: Region | null;
  name: string | null;
  unit: string;
  decimals: number;
  frequency: Frequency;
}

/** One line of a Divergence chart: its short name on the chart, and the Series it draws in a Region. */
interface LineSpec {
  indicator: number;
  name: (region: Region) => string;
  /**
   * The Series the line draws among its Indicator's Series in the Region (or worldwide). Several are added up,
   * period by period, such as the revenue of each AI model company.
   */
  series: (rows: SeriesRow[], region: Region) => SeriesRow[];
}

const total = (rows: SeriesRow[]) => rows.filter((s) => s.name === null).slice(0, 1);
const named = (words: string) => (rows: SeriesRow[]) => rows.filter((s) => s.name?.startsWith(words)).slice(0, 1);
const always = (name: string) => () => name;

/**
 * The two lines of each Divergence, headline Indicator first, as ADR 0007 compares them. W8 compares Regions
 * with each other and has its own ticket (#158).
 */
const DIVERGENCE_LINES: Record<number, [LineSpec, LineSpec]> = {
  1: [
    { indicator: 7, name: always("Productivity"), series: total },
    { indicator: 8, name: always("Real pay per hour"), series: total },
  ],
  // The jobs of the industry whose output is drawn: information (US), information and communication (FR, EU).
  3: [
    { indicator: 24, name: always("Output"), series: total },
    { indicator: 6, name: always("Jobs"), series: named("information") },
  ],
  4: [
    { indicator: 4, name: always("Under 25"), series: total },
    { indicator: 1, name: always("Everyone"), series: total },
  ],
  // The EU counts job openings only as a rate, so there both lines are rates; elsewhere both count people.
  5: [
    {
      indicator: 3,
      name: (region) => (region === "EU" ? "Vacancy rate" : "Job openings"),
      series: (rows, region) => (region === "EU" ? rows.filter((s) => s.name === "vacancy rate") : total(rows)),
    },
    {
      indicator: 1,
      name: (region) => (region === "EU" ? "Unemployment rate" : "Unemployed people"),
      series: (rows, region) => (region === "EU" ? total(rows) : named("number of unemployed people")(rows)),
    },
  ],
  // Worldwide figures: the same chart whatever the Region (ADR 0009).
  9: [
    { indicator: 20, name: always("Hyperscaler spending"), series: named("all seven companies") },
    { indicator: 25, name: always("AI model revenue"), series: (rows) => rows },
  ],
};

/** Whether this Watched relationship's card draws a Divergence chart. */
export const drawsDivergence = (relationship: number) => relationship in DIVERGENCE_LINES;

/** How the two lines share one scale. */
export type DivergenceScale =
  /** Both rates, as they are. */
  | "percent"
  /** Both counts of people or job openings, as they are, in thousands. */
  | "thousand"
  /** The same, in millions, where a line reaches a million: "25,000" thousand would be hard to read. */
  | "million"
  /** Rebased to 100 at the first date both share. */
  | "index";

export interface DivergenceLine {
  name: string;
  /** The line as the chart draws it: real values, in thousands or millions for counts, or Rebased. */
  points: LinePoint[];
  /** The latest value, real, in the unit the chart writes it (percent, thousands or millions), or Rebased. */
  latest: { period: Date; value: number } | null;
  /** Its value as a Visitor reads it, for the tooltip: the real figure, in its own unit. */
  realAt: Map<number, string>;
}

export interface DivergenceFigures {
  /** The frequency both lines are drawn at: the slower of the two (ADR 0007). */
  frequency: Frequency;
  start: Date;
  end: Date;
  scale: DivergenceScale;
  /** The date both lines are Rebased to 100 at, when the scale is an index. */
  rebasedAt: Date | null;
  /** Headline Indicator first. */
  lines: [DivergenceLine, DivergenceLine];
  /** The dates where both lines have a value, with both, so the gap between them can be shaded. */
  gap: { date: Date; headline: number | null; second: number | null }[];
}

const YEARS_IN: Record<Exclude<Period, "MAX">, number> = { "5Y": 5, "10Y": 10, "30Y": 30 };
const MONTHS_IN: Partial<Record<Frequency, number>> = { monthly: 1, quarterly: 3, yearly: 12 };
const toDate = (period: string) => new Date(`${period}T00:00:00Z`);
const monthsLater = (date: Date, months: number) =>
  new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + months, 1));

/** The database sends at most this many rows at once (`max_rows` in supabase/config.toml). */
const PAGE_SIZE = 1000;

async function loadValues(seriesId: number, from: Date | null): Promise<{ date: Date; value: number }[]> {
  const db = visitorDatabase();
  const values: { date: Date; value: number }[] = [];
  for (let page = 0; ; page++) {
    let query = db.from("values_shown").select("period, value").eq("series_id", seriesId);
    if (from) query = query.gte("period", from.toISOString().slice(0, 10));
    const rows = await query
      .order("period")
      .range(page * PAGE_SIZE, (page + 1) * PAGE_SIZE - 1)
      .overrideTypes<{ period: string; value: number }[], { merge: false }>();
    if (rows.error) throw rows.error;
    values.push(...rows.data.map((v) => ({ date: toDate(v.period), value: Number(v.value) })));
    if (rows.data.length < PAGE_SIZE) return values;
  }
}

/** Several Series added up, only on the periods where every one has a value, so the total never jumps. */
function addedUp(all: { date: Date; value: number }[][]): Map<number, number> {
  const maps = all.map((values) => new Map(values.map((v) => [v.date.getTime(), v.value])));
  const sums = new Map<number, number>();
  for (const time of maps[0]?.keys() ?? []) {
    if (maps.every((m) => m.has(time))) sums.set(time, maps.reduce((sum, m) => sum + (m.get(time) ?? 0), 0));
  }
  return sums;
}

/**
 * A faster Series averaged over each period of the slower one (ADR 0007). Only complete periods count, so a
 * quarter with one month published yet never stands for the whole quarter.
 */
function averagedTo(values: Map<number, number>, from: Frequency, to: Frequency): Map<number, number> {
  const step = MONTHS_IN[to];
  const each = MONTHS_IN[from];
  if (!step || !each || step === each) return values;
  const groups = new Map<number, number[]>();
  for (const [time, value] of values) {
    const date = new Date(time);
    const month = Math.floor(date.getUTCMonth() / step) * step;
    const period = Date.UTC(date.getUTCFullYear(), month, 1);
    groups.set(period, [...(groups.get(period) ?? []), value]);
  }
  return new Map(
    [...groups]
      .filter(([, all]) => all.length === step / each)
      .map(([period, all]) => [period, all.reduce((a, b) => a + b, 0) / all.length]),
  );
}

/** Counts of people or job openings, and how many each unit holds: "thousand people" is 1,000. */
function peoplePerUnit(unit: string): number | null {
  if (unit === "job vacancies") return 1;
  if (unit === "thousand people" || unit === "thousand job openings") return 1000;
  return null;
}

/**
 * Shown as they are when both lines are rates, or both counts of people; otherwise Rebased, since an index or
 * money only says how far it moved (Owner, 2026-12-12).
 */
function scaleOf(units: [string, string]): DivergenceScale {
  if (units.every((u) => u === "percent")) return "percent";
  if (units.every((u) => peoplePerUnit(u) !== null)) return "thousand";
  return "index";
}

/** The first day shown: 10Y on 12 Dec 2026 starts on 1 Dec 2016; MAX where both lines have values. */
function startOf(period: Period, today: Date, firsts: (Date | null)[]): Date {
  if (period !== "MAX") return new Date(Date.UTC(today.getUTCFullYear() - YEARS_IN[period], today.getUTCMonth(), 1));
  const known = firsts.filter((d): d is Date => d !== null);
  return new Date(Math.max(...known.map((d) => d.getTime())));
}

/** Puts a null point where a period is missing, so the line is not joined across it. */
function withGaps(times: number[], valueAt: (time: number) => number, frequency: Frequency): LinePoint[] {
  const step = MONTHS_IN[frequency];
  const points: LinePoint[] = [];
  for (const time of times) {
    const previous = points.at(-1);
    if (step && previous && time > monthsLater(previous.date, step).getTime()) {
      points.push({ date: monthsLater(previous.date, step), value: null });
    }
    points.push({ date: new Date(time), value: valueAt(time) });
  }
  return points;
}

const slowerOf = (a: Frequency, b: Frequency) => (FREQUENCIES.indexOf(a) >= FREQUENCIES.indexOf(b) ? a : b);

function formatReal(value: number, unit: string, decimals: number) {
  const number = new Intl.NumberFormat("en-GB", { minimumFractionDigits: decimals, maximumFractionDigits: decimals }).format(value);
  return unit === "percent" ? `${number}%` : `${number} ${unit}`;
}

/**
 * The Divergence chart of a Watched relationship in a Region, over a period; null when the Region lacks one of
 * its two lines, so the card says "No data for FR".
 */
export async function loadDivergenceFigures(relationship: number, region: Region, period: Period): Promise<DivergenceFigures | null> {
  const specs = DIVERGENCE_LINES[relationship];
  if (!specs) return null;
  const today = new Date();
  const series = await visitorDatabase()
    .from("series")
    .select("id, indicator_number, region_code, name, unit, decimals, frequency")
    .in("indicator_number", specs.map((s) => s.indicator))
    .eq("status", "active")
    .or(`region_code.eq.${region},region_code.is.null`)
    .order("id")
    .overrideTypes<SeriesRow[], { merge: false }>();
  if (series.error) throw series.error;
  const chosen = specs.map((spec) =>
    spec.series(
      series.data.filter((s) => s.indicator_number === spec.indicator),
      region,
    ),
  );
  if (chosen.some((rows) => rows.length === 0)) return null;

  // Each line's values, Series added up where it has several.
  const raw = await Promise.all(chosen.map(async (rows) => addedUp(await Promise.all(rows.map((s) => loadValues(s.id, null))))));
  if (raw.some((values) => values.size === 0)) return null;
  const frequency = slowerOf(chosen[0][0].frequency, chosen[1][0].frequency);
  const units: [string, string] = [chosen[0][0].unit, chosen[1][0].unit];
  let scale = scaleOf(units);
  const onFrequency = raw.map((values, i) => averagedTo(values, chosen[i][0].frequency, frequency));
  const firsts = onFrequency.map((values) => (values.size ? new Date(Math.min(...values.keys())) : null));
  const start = startOf(period, today, firsts);
  const shown = onFrequency.map((values) => new Map([...values].filter(([time]) => time >= start.getTime())));
  const peopleIn = (i: number, value: number) => (value * (peoplePerUnit(units[i]) ?? 1)) / 1000;
  if (scale === "thousand" && shown.some((values, i) => [...values.values()].some((v) => peopleIn(i, v) >= 1000))) {
    scale = "million";
  }

  // Rebased at the first date both lines share in the period; counts drawn in thousands.
  const shared = [...shown[0].keys()].filter((time) => shown[1].has(time)).sort((a, b) => a - b);
  const rebasedAt = scale === "index" && shared.length > 0 ? new Date(shared[0]) : null;
  const drawn = shown.map((values, i) => {
    const base = rebasedAt ? values.get(rebasedAt.getTime()) : undefined;
    const factor = scale === "thousand" ? (peoplePerUnit(units[i]) ?? 1) / 1000 : scale === "million" ? (peoplePerUnit(units[i]) ?? 1) / 1e6 : 1;
    return (value: number) => (scale === "index" ? (base ? (value / base) * 100 : Number.NaN) : value * factor);
  });

  const lines = shown.map((values, i): DivergenceLine => {
    const times = [...values.keys()].sort((a, b) => a - b);
    const last = times.at(-1);
    const decimals = frequency === chosen[i][0].frequency ? chosen[i][0].decimals : chosen[i][0].decimals + 1;
    return {
      name: specs[i].name(region),
      points: withGaps(times, (time) => drawn[i](values.get(time) ?? Number.NaN), frequency),
      latest: last === undefined ? null : { period: new Date(last), value: drawn[i](values.get(last) ?? Number.NaN) },
      realAt: new Map(times.map((time) => [time, formatReal(values.get(time) ?? Number.NaN, units[i], decimals)])),
    };
  }) as [DivergenceLine, DivergenceLine];

  const allTimes = [...new Set([...shown[0].keys(), ...shown[1].keys()])].sort((a, b) => a - b);
  const gap = withGaps(allTimes, () => 0, frequency).map(({ date }) => {
    const time = date.getTime();
    const both = shown[0].has(time) && shown[1].has(time);
    return {
      date,
      headline: both ? drawn[0](shown[0].get(time) ?? Number.NaN) : null,
      second: both ? drawn[1](shown[1].get(time) ?? Number.NaN) : null,
    };
  });
  return { frequency, start, end: today, scale, rebasedAt, lines, gap };
}
