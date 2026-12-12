// The checks (spec #115, ADR 0007): at the end of each nightly run, judge
// each judged Series against its own history and record its Unusual values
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
  region_code: string | null;
  frequency: "monthly" | "quarterly";
  decimals: number;
  label: string;
}

interface Value {
  period: string;
  value: number;
}

/** One release's change over a year, and how it was judged. */
interface Release {
  period: string;
  value: number;
  yearEarlier: number;
  change: number;
  /** Null when the release has too little history before it to be judged. */
  judged: { low: number; high: number; outside: Direction | null } | null;
}

type Direction = "up" | "down";

/** An Unusual value as the history shows it tonight. */
interface Finding {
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
    .select("id, indicator_number, region_code, frequency, decimals, label")
    .eq("judged", true)
    .order("id");
  if (error) throw error;

  // The first night the checks run on a database with no openings.
  const { count, error: countError } = await db.from("openings").select("id", { count: "exact", head: true });
  if (countError) throw countError;
  const firstRun = count === 0;
  const foundOn = parisDate(now);

  for (const series of data as unknown as JudgedSeries[]) {
    const values = await valuesOf(db, series.id);
    const releases = judge(values);
    const findings = unusualValues(releases, values, series);
    await record(db, series, findings, { foundOn, firstRun });
    await recordStatus(db, series, statusOf(values, releases), now);
  }
}

/** Every value of a Series, oldest first, read in pages (the API returns at most 1,000 rows at once). */
async function valuesOf(db: SupabaseClient, seriesId: number): Promise<Value[]> {
  const pageSize = 1000;
  const values: Value[] = [];
  for (let from = 0;; from += pageSize) {
    const { data, error } = await db.from("series_values").select("period, value").eq("series_id", seriesId)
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
 * Each release's change over a year, judged against the changes of every
 * release before it. A release whose value a year earlier is missing has no
 * change and is not a release here.
 */
function judge(values: Value[]): Release[] {
  const byPeriod = new Map(values.map((v) => [v.period, v.value]));
  const firstPeriod = values[0]?.period;
  const releases: Release[] = [];
  const past: number[] = [];
  for (const { period, value } of values) {
    const yearEarlier = byPeriod.get(yearBefore(period));
    if (yearEarlier === undefined) continue;
    const change = clean(value - yearEarlier);
    const enoughHistory = past.length >= MINIMUM_PAST_VALUES &&
      yearsBetween(firstPeriod, period) >= MINIMUM_YEARS;
    releases.push({
      period,
      value,
      yearEarlier,
      change,
      judged: enoughHistory ? judgedAgainst(change, past) : null,
    });
    past.push(change);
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
 * with k = ceil(95% of n): a change above it is bigger than at least 95% of
 * the past, one below it smaller than at least 95% of the past.
 */
function judgedAgainst(change: number, past: number[]): NonNullable<Release["judged"]> {
  const sorted = [...past].sort((a, b) => a - b);
  const k = Math.ceil(USUAL_SHARE * sorted.length);
  const low = sorted[sorted.length - k];
  const high = sorted[k - 1];
  return { low, high, outside: change > high ? "up" : change < low ? "down" : null };
}

/**
 * Opens an Unusual value at the second release in a row outside the Usual
 * range on the same side, and ends it at the second release in a row back
 * inside. A release with too little history breaks a run.
 */
function unusualValues(releases: Release[], values: Value[], series: JudgedSeries): Finding[] {
  const findings: Finding[] = [];
  let open: Finding | null = null;
  let inside = 0;
  for (let i = 1; i < releases.length; i++) {
    const release = releases[i];
    const previous = releases[i - 1];
    if (open) {
      inside = release.judged && release.judged.outside === null ? inside + 1 : 0;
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
      findings.push(open);
    }
  }
  return findings;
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

/** Rounded as the Update log rounds the Series' values. */
const formatPoints = (change: number, decimals: number) => Math.abs(change).toFixed(decimals);

/**
 * ADR 0007's fixed sentence, such as "Unemployment rate, United States: up
 * 1.6 points over the year to March 2027, for the second month in a row. A
 * bigger rise than in 95% of the past since 1948. The largest since April 2020."
 */
function sentence(
  direction: Direction,
  release: Release,
  past: Release[],
  firstPeriod: string,
  series: JudgedSeries,
): string {
  const up = direction === "up";
  const step = series.frequency === "quarterly" ? "quarter" : "month";
  // The latest earlier release that moved as far or further the same way.
  const lastAsLarge = past.findLast((r) => up ? r.change >= release.change : r.change <= release.change);
  return `${series.label}: ${up ? "up" : "down"} ${formatPoints(release.change, series.decimals)} points ` +
    `over the year to ${formatPeriod(release.period, series.frequency)}, for the second ${step} in a row. ` +
    `A bigger ${up ? "rise" : "fall"} than in 95% of the past since ${firstPeriod.slice(0, 4)}. ` +
    (lastAsLarge
      ? `The largest since ${formatPeriod(lastAsLarge.period, series.frequency)}.`
      : `The largest since ${firstPeriod.slice(0, 4)}.`);
}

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
 * Records tonight's findings that are not recorded yet, and the end of
 * recorded ones that ended. A finding is the one recorded when the kind, the
 * Indicator, the Region and the period it opened match.
 */
async function record(
  db: SupabaseClient,
  series: JudgedSeries,
  findings: Finding[],
  { foundOn, firstRun }: { foundOn: string; firstRun: boolean },
): Promise<void> {
  let query = db.from("openings").select("id, opened_period, ended_period, sentence")
    .eq("kind", "unusual_value").eq("indicator_number", series.indicator_number);
  query = series.region_code === null ? query.is("region_code", null) : query.eq("region_code", series.region_code);
  const { data, error } = await query;
  if (error) throw error;
  const recorded = new Map((data as RecordedOpening[]).map((o) => [o.opened_period, o]));

  const added = findings.filter((f) => !recorded.has(f.opened.period)).map((f) => ({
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
    based_on: [f.previous, f.opened].map(({ period, value, yearEarlier, change }) => ({
      period,
      value,
      value_a_year_earlier: yearEarlier,
      change,
    })),
    usual_range_low: f.opened.judged!.low,
    usual_range_high: f.opened.judged!.high,
    sentence: f.sentence + (f.ended ? endedSentence(f.ended, series.frequency) : ""),
  }));
  if (added.length > 0) {
    const { error: insertError } = await db.from("openings").insert(added);
    if (insertError) throw insertError;
  }

  for (const finding of findings) {
    const opening = recorded.get(finding.opened.period);
    if (!opening || opening.ended_period !== null || !finding.ended) continue;
    const { error: updateError } = await db.from("openings").update({
      ended_period: finding.ended.period,
      sentence: opening.sentence + endedSentence(finding.ended, series.frequency),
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
