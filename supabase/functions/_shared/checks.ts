// The checks (spec #115, ADR 0007): at the end of each nightly run, judge
// each judged Series (one per Indicator and Region; ticket #118) on its level
// or its change over a year, against its own history and record its Unusual values
// and check status. The whole history is judged every night, each release
// only against the releases before it, then the result is reconciled with
// what is already recorded, so a night run twice records nothing twice.
import type { SupabaseClient } from "npm:@supabase/supabase-js@2.119.2";

/** ADR 0007: the Usual range leaves out the top and bottom 5% of the history. */
const USUAL_SHARE = 0.95;
/** ADR 0007: releases in a row outside the Usual range to open, and back inside to end. */
const RELEASES_IN_A_ROW = 2;
/** ADR 0007: the minimum history before the 95% rule applies. */
const MINIMUM_YEARS = 5;
const MINIMUM_PAST_VALUES = 20;

interface JudgedSeries {
  id: number;
  indicator_number: number;
  /** Null for a worldwide Series, judged once for every Region. */
  region_code: string | null;
  frequency: "monthly" | "quarterly";
  decimals: number;
  unit: string;
  label: string;
  indicators: { judged_on: "change" | "level" };
}

/**
 * What the checks judge of a Series (ADR 0007): its level, or its change
 * over a year, in points for a rate or a share, in per cent for the others.
 * Not the glossary's Measure, which is how a chart shows an Indicator.
 */
type JudgedOn = "level" | "change_in_points" | "change_in_per_cent";

/** A rate or a share is given in percent ("percent", "percent of firms"...). */
const judgedOn = (series: JudgedSeries): JudgedOn =>
  series.indicators.judged_on === "level"
    ? "level"
    : series.unit.startsWith("percent")
    ? "change_in_points"
    : "change_in_per_cent";

interface Value {
  period: string;
  value: number;
}

/** One release's level or change over a year, and how it was judged. */
interface Release {
  period: string;
  value: number;
  /** For a change over a year only. */
  yearEarlier?: number;
  /** What is judged: the value itself, or the change over a year in points or per cent. */
  figure: number;
  /** Null when the release has too little history before it to be judged. */
  judged: { low: number; high: number; outside: Direction | null } | null;
}

type Direction = "up" | "down";

/** An Unusual value as the history shows it tonight. */
interface UnusualValue {
  direction: Direction;
  /** The release that opened it: the second in a row outside the Usual range. */
  opened: Release;
  /** The release before it, the first outside. */
  previous: Release;
  /** The release that ended it: the second in a row back inside. */
  ended: Release | null;
  sentence: string;
}

type CheckStatus = "checked" | "too_little_history" | "missing_data";

export async function runChecks(db: SupabaseClient, now: Date): Promise<void> {
  const { data, error } = await db
    .from("series")
    .select("id, indicator_number, region_code, frequency, decimals, unit, label, indicators(judged_on)")
    .eq("judged", true)
    .order("id");
  if (error) throw error;

  const foundOn = parisDate(now);

  for (const series of data as unknown as JudgedSeries[]) {
    // The first night the checks judge this subject with values to judge, so
    // that an Indicator judged later (#118) has its past labelled too and
    // gives the Owner no issues.
    let earlier = db.from("check_status").select("kind", { count: "exact", head: true })
      .eq("kind", "unusual_value").eq("indicator_number", series.indicator_number).neq("status", "missing_data");
    earlier = series.region_code === null
      ? earlier.is("region_code", null)
      : earlier.eq("region_code", series.region_code);
    const { count, error: countError } = await earlier;
    if (countError) throw countError;
    const firstRun = count === 0;
    const values = await valuesOf(db, series.id);
    const releases = judge(values, judgedOn(series));
    const found = unusualValues(releases, values, series);
    await record(db, series, found, { foundOn, firstRun });
    await recordStatus(db, series, statusOf(values, releases), now);
  }
}

/**
 * Every value of a Series that Visitors see, oldest first: the Publisher's,
 * or else a figure entered from its document (Anthropic's prospectus), read
 * in pages (the API returns at most 1,000 rows at once).
 */
async function valuesOf(db: SupabaseClient, seriesId: number): Promise<Value[]> {
  const pageSize = 1000;
  const values: Value[] = [];
  for (let from = 0;; from += pageSize) {
    const { data, error } = await db.from("values_shown").select("period, value").eq("series_id", seriesId)
      .order("period").range(from, from + pageSize - 1);
    if (error) throw error;
    values.push(...data.map((v) => ({ period: v.period as string, value: Number(v.value) })));
    if (data.length < pageSize) return values;
  }
}

const yearBefore = (period: string) => `${Number(period.slice(0, 4)) - 1}${period.slice(4)}`;

/** Keeps the decimals a subtraction of two published values really has. */
const clean = (x: number) => Number(x.toFixed(10));

/**
 * Each release's level or change over a year, judged against those of every
 * release before it. For a change, a release whose value a year earlier is
 * missing (or, in per cent, not above zero) has no change and is not a
 * release here.
 */
function judge(values: Value[], judged: JudgedOn): Release[] {
  const byPeriod = new Map(values.map((v) => [v.period, v.value]));
  const firstPeriod = values[0]?.period;
  const releases: Release[] = [];
  const past: number[] = [];
  for (const { period, value } of values) {
    const yearEarlier = byPeriod.get(yearBefore(period));
    let figure: number;
    if (judged === "level") {
      figure = value;
    } else if (yearEarlier === undefined) {
      continue;
    } else if (judged === "change_in_points") {
      figure = clean(value - yearEarlier);
    } else if (yearEarlier > 0) {
      figure = clean((value / yearEarlier - 1) * 100);
    } else {
      continue;
    }
    const enoughHistory = past.length >= MINIMUM_PAST_VALUES &&
      yearsBetween(firstPeriod, period) >= MINIMUM_YEARS;
    releases.push({
      period,
      value,
      yearEarlier: judged === "level" ? undefined : yearEarlier,
      figure,
      judged: enoughHistory ? judgedAgainst(figure, past) : null,
    });
    past.push(figure);
  }
  return releases;
}

const yearsBetween = (from: string, to: string) => {
  const months = (Number(to.slice(0, 4)) - Number(from.slice(0, 4))) * 12 +
    Number(to.slice(5, 7)) - Number(from.slice(5, 7));
  return months / 12;
};

/**
 * The Usual range of a history is [x(n+1-k), x(k)] in the sorted history,
 * with k = ceil(95% of n): a level or change above it is bigger than at
 * least 95% of the past, one below it smaller than at least 95% of the past.
 */
function judgedAgainst(figure: number, past: number[]): NonNullable<Release["judged"]> {
  const sorted = [...past].sort((a, b) => a - b);
  const k = Math.ceil(USUAL_SHARE * sorted.length);
  const low = sorted[sorted.length - k];
  const high = sorted[k - 1];
  return { low, high, outside: figure > high ? "up" : figure < low ? "down" : null };
}

/**
 * Opens an Unusual value at the second release in a row outside the Usual
 * range on the same side, and ends it at the second release in a row back
 * inside. A release with too little history breaks a run.
 */
function unusualValues(releases: Release[], values: Value[], series: JudgedSeries): UnusualValue[] {
  const found: UnusualValue[] = [];
  let open: UnusualValue | null = null;
  let inside = 0;
  for (let i = 1; i < releases.length; i++) {
    const release = releases[i];
    const previous = releases[i - 1];
    if (open) {
      const backInside = release.judged !== null && release.judged.outside === null;
      inside = backInside ? (inside > 0 && consecutive(previous, release, values) ? inside + 1 : 1) : 0;
      if (inside === RELEASES_IN_A_ROW) {
        open.ended = release;
        open = null;
      }
      continue;
    }
    const direction = release.judged?.outside;
    if (direction && previous.judged?.outside === direction && consecutive(previous, release, values)) {
      open = {
        direction,
        opened: release,
        previous,
        ended: null,
        sentence: sentence(direction, release, releases.slice(0, i), values[0].period, series),
      };
      inside = 0;
      found.push(open);
    }
  }
  return found;
}

/** Two releases are in a row when no stored value lies between them. */
function consecutive(previous: Release, release: Release, values: Value[]): boolean {
  const index = values.findIndex((v) => v.period === release.period);
  return index > 0 && values[index - 1].period === previous.period;
}

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

/** As the Update log writes periods: "October 2026", "2026 Q3". */
function formatPeriod(period: string, frequency: JudgedSeries["frequency"]): string {
  const year = period.slice(0, 4);
  const month = Number(period.slice(5, 7));
  return frequency === "quarterly" ? `${year} Q${Math.ceil(month / 3)}` : `${MONTHS[month - 1]} ${year}`;
}

/** As the Update log writes days: "12 December 2026". */
const formatDay = (day: string) =>
  `${Number(day.slice(8, 10))} ${MONTHS[Number(day.slice(5, 7)) - 1]} ${day.slice(0, 4)}`;

/**
 * A value as the Update log writes it (`format_value` in the database): its
 * Series' usual decimals, never dropping one the Publisher gave, unless it
 * has more than 10; "%" for percent, the unit after a space otherwise.
 */
function formatValue(value: number, series: JudgedSeries): string {
  const given = String(value).split(".")[1]?.length ?? 0;
  const digits = given < series.decimals || given > 10 ? value.toFixed(series.decimals) : String(value);
  return digits + (series.unit === "percent" ? "%" : ` ${series.unit}`);
}

/**
 * A change over a year, rounded as the Update log rounds the Series' values
 * for points, to one decimal for per cent: "1.6 points", "4.2%".
 */
const formatChange = (change: number, judged: JudgedOn, decimals: number) =>
  judged === "change_in_points" ? `${Math.abs(change).toFixed(decimals)} points` : `${Math.abs(change).toFixed(1)}%`;

/**
 * ADR 0007's fixed sentence, such as "Unemployment rate, United States: up
 * 1.6 points over the year to March 2027, for the second month in a row. A
 * bigger rise than in 95% of the past since 1948. The largest since April
 * 2020." A level reads "Bank lending standards, United States: 71.2% in 2020
 * Q2, for the second quarter in a row. Higher than in 95% of the past since
 * 1990. The highest since 2008 Q4." A worldwide Series adds "worldwide".
 */
function sentence(
  direction: Direction,
  release: Release,
  past: Release[],
  firstPeriod: string,
  series: JudgedSeries,
): string {
  const up = direction === "up";
  const judged = judgedOn(series);
  const step = series.frequency === "quarterly" ? "quarter" : "month";
  const subject = series.region_code === null ? `${series.label}, worldwide` : series.label;
  const period = formatPeriod(release.period, series.frequency);
  // The latest earlier release as far or further the same way.
  const lastAsFar = past.findLast((r) => up ? r.figure >= release.figure : r.figure <= release.figure);
  const since = lastAsFar ? formatPeriod(lastAsFar.period, series.frequency) : firstPeriod.slice(0, 4);
  if (judged === "level") {
    return `${subject}: ${formatValue(release.value, series)} in ${period}, for the second ${step} in a row. ` +
      `${up ? "Higher" : "Lower"} than in 95% of the past since ${firstPeriod.slice(0, 4)}. ` +
      `The ${up ? "highest" : "lowest"} since ${since}.`;
  }
  return `${subject}: ${up ? "up" : "down"} ${formatChange(release.figure, judged, series.decimals)} ` +
    `over the year to ${period}, for the second ${step} in a row. ` +
    `A bigger ${up ? "rise" : "fall"} than in 95% of the past since ${firstPeriod.slice(0, 4)}. ` +
    `The largest since ${since}.`;
}

/** The figures an Unusual value was based on, as a Visitor reads them. */
const basedOn = ({ period, value, yearEarlier, figure }: Release) =>
  yearEarlier === undefined ? { period, value } : { period, value, value_a_year_earlier: yearEarlier, change: figure };

const endedSentence = (ended: Release, frequency: JudgedSeries["frequency"]) =>
  ` Ended in ${formatPeriod(ended.period, frequency)}, after two releases back in its Usual range.`;

/** The day in Paris, where the nightly run's day is counted. */
function parisDate(now: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Paris",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  })
    .format(now);
}

interface RecordedOpening {
  id: number;
  opened_period: string;
  ended_period: string | null;
  sentence: string;
}

/**
 * Records tonight's Unusual values that are not recorded yet, and the end of
 * recorded ones that ended. One is the one recorded when the kind, the
 * Indicator, the Region and the period it opened match.
 */
async function record(
  db: SupabaseClient,
  series: JudgedSeries,
  found: UnusualValue[],
  { foundOn, firstRun }: { foundOn: string; firstRun: boolean },
): Promise<void> {
  let query = db.from("openings").select("id, opened_period, ended_period, sentence")
    .eq("kind", "unusual_value").eq("indicator_number", series.indicator_number);
  query = series.region_code === null ? query.is("region_code", null) : query.eq("region_code", series.region_code);
  const { data, error } = await query;
  if (error) throw error;
  const recorded = new Map((data as RecordedOpening[]).map((o) => [o.opened_period, o]));

  const added = found.filter((f) => !recorded.has(f.opened.period)).map((f) => ({
    kind: "unusual_value",
    indicator_number: series.indicator_number,
    region_code: series.region_code,
    direction: f.direction,
    basis: "usual_range",
    opened_period: f.opened.period,
    found_on: foundOn,
    found_on_first_run: firstRun,
    label: firstRun ? `Found on ${formatDay(foundOn)}, from today's figures` : null,
    ended_period: f.ended?.period ?? null,
    based_on: [f.previous, f.opened].map(basedOn),
    usual_range_low: f.opened.judged!.low,
    usual_range_high: f.opened.judged!.high,
    sentence: f.sentence + (f.ended ? endedSentence(f.ended, series.frequency) : ""),
  }));
  if (added.length > 0) {
    const { error: insertError } = await db.from("openings").insert(added);
    if (insertError) throw insertError;
  }

  for (const unusualValue of found) {
    const opening = recorded.get(unusualValue.opened.period);
    if (!opening || opening.ended_period !== null || !unusualValue.ended) continue;
    const { error: updateError } = await db.from("openings").update({
      ended_period: unusualValue.ended.period,
      sentence: opening.sentence + endedSentence(unusualValue.ended, series.frequency),
    }).eq("id", opening.id);
    if (updateError) throw updateError;
  }
}

/** The check status a Visitor reads for the Series' latest release. */
function statusOf(values: Value[], releases: Release[]): CheckStatus {
  if (values.length === 0) return "missing_data";
  return releases.at(-1)?.judged ? "checked" : "too_little_history";
}

async function recordStatus(db: SupabaseClient, series: JudgedSeries, status: CheckStatus, now: Date): Promise<void> {
  const { error } = await db.from("check_status").upsert({
    kind: "unusual_value",
    indicator_number: series.indicator_number,
    region_code: series.region_code,
    status,
    checked_at: now.toISOString(),
  }, { onConflict: "kind,indicator_number,watched_relationship_number,region_code" });
  if (error) throw error;
}
