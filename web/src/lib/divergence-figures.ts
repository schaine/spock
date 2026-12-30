// What a Divergence card of the Insights dashboard draws (issue #156): its two Indicators in the Region chosen
// for the page, as two lines with the gap between them shaded (Owner, 2026-12-12; docs/research/divergence-charts.md).
// W8 draws one Indicator in the three Regions the same way (#158).
// Read as any Visitor (ADR 0002).
import { FREQUENCIES, type Frequency, formatValue } from "@/lib/format";
import { type LinePoint, loadValues, type Period, periodStart, type Region, withGaps, YEARS_IN } from "@/lib/indicator-data";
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

/** How a line is drawn: two Indicators black then grey; Regions as everywhere, US black, FR grey, EU dashed. */
export type LineStroke = "black" | "grey" | "dashed";

/** One line of a Divergence chart: its short name on the chart, and the Series it draws in a Region. */
interface LineSpec {
  indicator: number;
  /** Black for the first line and grey for the second, unless said. */
  stroke?: LineStroke;
  /** The Region it draws whatever the Region chosen (W8). */
  region?: Region;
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
/** W8's lines: one Indicator, productivity, in one Region each. */
const productivityIn = (region: Region, stroke: LineStroke): LineSpec => ({ indicator: 7, stroke, region, name: always(region), series: total });

/** The lines of each Divergence, headline Indicator first, as ADR 0007 compares them; for W8, the three Regions. */
const DIVERGENCE_LINES: Record<number, LineSpec[]> = {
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
  // Eurostat gives the EU's job openings only as a rate, so there both lines are rates; elsewhere both count people.
  5: [
    {
      indicator: 3,
      name: (region) => (region === "EU" ? "Vacancy rate" : "Job openings"),
      series: (rows, region) => (region === "EU" ? total(rows) : named("number of job openings")(rows)),
    },
    {
      indicator: 1,
      name: (region) => (region === "EU" ? "Unemployment rate" : "Unemployed people"),
      series: (rows, region) => (region === "EU" ? total(rows) : named("number of unemployed people")(rows)),
    },
  ],
  // Regions compared with each other: the same chart whatever the Region chosen (ADR 0009).
  8: [productivityIn("US", "black"), productivityIn("FR", "grey"), productivityIn("EU", "dashed")],
  // Worldwide figures: the same chart whatever the Region (ADR 0009).
  9: [
    { indicator: 20, name: always("Hyperscaler spending"), series: named("all seven companies") },
    { indicator: 25, name: always("AI model revenue"), series: (rows) => rows },
  ],
};

/** What every line measures, where the lines are named by their Region (W8), so the chart says it once. */
const MEASURED: Record<number, string> = { 8: "Productivity" };

/** How the lines share one scale. */
export type DivergenceScale =
  /** Both rates, as they are. */
  | "percent"
  /** Both counts of people or job openings, as they are, in thousands. */
  | "thousand"
  /** The same, in millions, where a line reaches a million: "25,000" thousand would be hard to read. */
  | "million"
  /** Rebased to 100 at the first date they share. */
  | "index";

export interface DivergenceLine {
  name: string;
  stroke: LineStroke;
  /** The line as the chart draws it: real values, in thousands or millions for counts, or Rebased. */
  points: LinePoint[];
  /** The latest value, real, in the unit the chart writes it (percent, thousands or millions), or Rebased. */
  latest: { period: Date; value: number } | null;
  /** Its value as a Visitor reads it, for the tooltip: the real figure, in its own unit. */
  realAt: Map<number, string>;
}

export interface DivergenceFigures {
  /** What every line measures, when the lines are named by their Region; otherwise null, each line names its own. */
  measured: string | null;
  /** The frequency the lines are drawn at: the slowest of theirs (ADR 0007). */
  frequency: Frequency;
  start: Date;
  end: Date;
  scale: DivergenceScale;
  /** The date the lines are Rebased to 100 at, when the scale is an index. */
  rebasedAt: Date | null;
  /** The Regions compared that have no data (W8). */
  missing: string[];
  /** Headline Indicator first. */
  lines: DivergenceLine[];
  /** For each pair of lines, the dates where both have a value, with both, so the gap between them can be shaded. */
  gaps: { date: Date; one: number | null; other: number | null }[][];
}

const MONTHS_IN: Partial<Record<Frequency, number>> = { monthly: 1, quarterly: 3, yearly: 12 };

/** Every value a Series has: its whole history, so MAX can start where every line does. */
const SINCE_ALWAYS = new Date(Date.UTC(1800, 0, 1));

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
 * Shown as they are when all lines are rates, or all counts of people; otherwise Rebased, since an index or
 * money only says how far it moved (Owner, 2026-12-12).
 */
function scaleOf(units: string[]): DivergenceScale {
  if (units.every((u) => u === "percent")) return "percent";
  if (units.every((u) => peoplePerUnit(u) !== null)) return "thousand";
  return "index";
}

/** The first day shown: 10Y on 12 Dec 2026 starts on 1 Dec 2016; MAX where every line has values. */
function startOf(period: Period, today: Date, firsts: Date[]): Date {
  if (period !== "MAX") return periodStart(today, YEARS_IN[period]);
  return new Date(Math.max(...firsts.map((d) => d.getTime())));
}

/** A line's points, in time order, with a null where a period is missing so it is not joined across it. */
const pointsOf = (values: Map<number, number>, frequency: Frequency) =>
  withGaps(
    [...values].sort(([a], [b]) => a - b).map(([time, value]) => ({ date: new Date(time), value })),
    frequency,
  );

const slowerOf = (a: Frequency, b: Frequency) => (FREQUENCIES.indexOf(a) >= FREQUENCIES.indexOf(b) ? a : b);

/**
 * The Divergence chart of a Watched relationship in a Region, over a period; null when one of its lines has no
 * data, so the card says "No data for FR".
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
    .or(`region_code.in.(${[...new Set(specs.map((s) => s.region ?? region))].join(",")}),region_code.is.null`)
    .order("id")
    .overrideTypes<SeriesRow[], { merge: false }>();
  if (series.error) throw series.error;
  const rowsOf = (spec: LineSpec) =>
    spec.series(
      series.data.filter(
        (s) => s.indicator_number === spec.indicator && (s.region_code === null || s.region_code === (spec.region ?? region)),
      ),
      region,
    );
  const found = specs.map((spec) => ({ spec, rows: rowsOf(spec) }));
  // Two Indicators are compared or nothing is, so one without a Series ends it here.
  if (found.some(({ spec, rows }) => !spec.region && rows.length === 0)) return null;
  // Each line's values, Series added up where it has several.
  const loaded = await Promise.all(
    found.map(async (line) => ({ ...line, values: addedUp(await Promise.all(line.rows.map((s) => loadValues(s.id, SINCE_ALWAYS)))) })),
  );
  // Of the Regions compared (W8), one without a Series or without values yet leaves the others drawn.
  const withData = loaded.filter(({ spec, values }) => !spec.region || values.size > 0);
  const missing = loaded.filter((line) => !withData.includes(line)).map(({ spec }) => spec.name(region));
  if (withData.length === 0 || withData.some(({ values }) => values.size === 0)) return null;
  const drawnSpecs = withData.map(({ spec }) => spec);
  const chosen = withData.map(({ rows }) => rows);
  const raw = withData.map(({ values }) => values);
  const frequency = chosen.map((rows) => rows[0].frequency).reduce(slowerOf);
  const units = chosen.map((rows) => rows[0].unit);
  let scale = scaleOf(units);
  const onFrequency = raw.map((values, i) => averagedTo(values, chosen[i][0].frequency, frequency));
  // A line with no complete period yet has nothing to draw.
  if (onFrequency.some((values) => values.size === 0)) return null;
  const firsts = onFrequency.map((values) => new Date(Math.min(...values.keys())));
  const start = startOf(period, today, firsts);
  const shown = onFrequency.map((values) => new Map([...values].filter(([time]) => time >= start.getTime())));
  const peopleIn = (i: number, value: number) => (value * (peoplePerUnit(units[i]) ?? 1)) / 1000;
  if (scale === "thousand" && shown.some((values, i) => [...values.values()].some((v) => peopleIn(i, v) >= 1000))) {
    scale = "million";
  }

  // Rebased at the first date the lines share in the period; counts drawn in thousands or millions.
  const shared = [...shown[0].keys()].filter((time) => shown.every((values) => values.has(time))).sort((a, b) => a - b);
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
      name: drawnSpecs[i].name(region),
      stroke: drawnSpecs[i].stroke ?? (i === 0 ? "black" : "grey"),
      points: pointsOf(new Map(times.map((time) => [time, drawn[i](values.get(time) ?? Number.NaN)])), frequency),
      latest: last === undefined ? null : { period: new Date(last), value: drawn[i](values.get(last) ?? Number.NaN) },
      realAt: new Map(times.map((time) => [time, formatValue(values.get(time) ?? Number.NaN, units[i], decimals)])),
    };
  });

  const gapBetween = (i: number, j: number) => {
    const allTimes = [...new Set([...shown[i].keys(), ...shown[j].keys()])].sort((a, b) => a - b);
    return pointsOf(new Map(allTimes.map((time) => [time, 0])), frequency).map(({ date }) => {
      const time = date.getTime();
      const both = shown[i].has(time) && shown[j].has(time);
      return {
        date,
        one: both ? drawn[i](shown[i].get(time) ?? Number.NaN) : null,
        other: both ? drawn[j](shown[j].get(time) ?? Number.NaN) : null,
      };
    });
  };
  const gaps = shown.flatMap((_, i) => shown.slice(i + 1).map((_, k) => gapBetween(i, i + 1 + k)));
  return { measured: MEASURED[relationship] ?? null, frequency, start, end: today, scale, rebasedAt, missing, lines, gaps };
}
