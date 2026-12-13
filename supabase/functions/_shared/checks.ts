// The checks (spec #115, ADR 0007): at the end of each nightly run, judge
// each judged Series (one per Indicator and Region; ticket #118) on its level
// or its change over a year, and each Divergence's gap (ticket #124) on its
// change over a year, against its own history, and record their Unusual
// values, Divergences and check status. The whole history is judged every night, each release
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

/** An Unusual value or a Divergence as the history shows it tonight. */
interface Run {
  direction: Direction;
  /** The release that opened it: the second in a row outside the Usual range. */
  opened: Release;
  /** Its place among the releases: those before it are its past. */
  index: number;
  /** The release before it, the first outside. */
  previous: Release;
  /** The release that ended it: the second in a row back inside. */
  ended: Release | null;
}

/** A run with what is recorded of it: its sentence and the figures it was based on. */
interface Found extends Run {
  sentence: string;
  basedOn: (release: Release) => Record<string, unknown>;
}

const withWording = (run: Run, wording: Pick<Found, "sentence" | "basedOn">): Found => ({ ...run, ...wording });

type CheckStatus = "checked" | "too_little_history" | "missing_data";

export async function runChecks(db: SupabaseClient, now: Date): Promise<void> {
  const { data, error } = await db
    .from("series")
    .select("id, indicator_number, region_code, frequency, decimals, unit, label, indicators(judged_on)")
    .eq("judged", true)
    .order("id");
  if (error) throw error;

  const foundOn = parisDate(now);
  const judgedSeries = data as unknown as JudgedSeries[];

  for (const series of judgedSeries) {
    const subject: Subject = {
      kind: "unusual_value",
      indicator_number: series.indicator_number,
      watched_relationship_number: null,
      region_code: series.region_code,
    };
    const firstRun = await isFirstRun(db, subject);
    const values = await valuesOf(db, series.id);
    const judged = judgedOn(series);
    // Major Breaks of Unusual values come with #119.
    const releases = judge(values, judged, []);
    const found = runsOutside(releases, values).map((run) =>
      withWording(run, {
        sentence: sentence(run.direction, run.opened, releases.slice(0, run.index), values[0].period, series),
        basedOn,
      })
    );
    await record(db, subject, series.frequency, found, { foundOn, firstRun });
    await recordStatus(db, subject, statusOf(values, releases), now);
  }

  await runDivergenceChecks(db, judgedSeries, { now, foundOn });
}

/** An Unusual value (an Indicator in a Region) or a Divergence (a Watched relationship in a Region). */
interface Subject {
  kind: "unusual_value" | "divergence";
  indicator_number: number | null;
  watched_relationship_number: number | null;
  /** Null for a worldwide Series, judged once for every Region. */
  region_code: string | null;
}

/** Narrows a query on openings or check status to one subject. */
// deno-lint-ignore no-explicit-any
function ofSubject<Q extends { eq: any; is: any }>(query: Q, subject: Subject): Q {
  let q = query.eq("kind", subject.kind);
  q = subject.indicator_number === null
    ? q.is("indicator_number", null)
    : q.eq("indicator_number", subject.indicator_number);
  q = subject.watched_relationship_number === null
    ? q.is("watched_relationship_number", null)
    : q.eq("watched_relationship_number", subject.watched_relationship_number);
  return subject.region_code === null ? q.is("region_code", null) : q.eq("region_code", subject.region_code);
}

/**
 * The first night the checks judge this subject with values to judge, so
 * that a subject judged later (#118, #124) has its past labelled too and
 * gives the Owner no issues.
 */
async function isFirstRun(db: SupabaseClient, subject: Subject): Promise<boolean> {
  const { count, error } = await ofSubject(
    db.from("check_status").select("kind", { count: "exact", head: true }),
    subject,
  ).neq("status", "missing_data");
  if (error) throw error;
  return count === 0;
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
 * release here; nor is one whose year spans a major Break (the first period
 * measured the new way): a change of method is never taken for a real move,
 * nor counted in the history later releases are judged against.
 */
function judge(values: Value[], judged: JudgedOn, majorBreaks: string[]): Release[] {
  const byPeriod = new Map(values.map((v) => [v.period, v.value]));
  const firstPeriod = values[0]?.period;
  const releases: Release[] = [];
  const past: number[] = [];
  for (const { period, value } of values) {
    const yearEarlier = byPeriod.get(yearBefore(period));
    let figure: number;
    if (judged === "level") {
      figure = value;
    } else if (yearEarlier === undefined || majorBreaks.some((b) => yearBefore(period) < b && b <= period)) {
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
 * Opens an Unusual value or a Divergence at the second release in a row
 * outside the Usual range on the same side, and ends it at the second
 * release in a row back inside. A release with too little history breaks a
 * run.
 */
function runsOutside(releases: Release[], values: Value[]): Run[] {
  const found: Run[] = [];
  let open: Run | null = null;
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
      open = { direction, opened: release, index: i, previous, ended: null };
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
  const subject = series.region_code === null ? `${series.label}, worldwide` : series.label;
  const since = lastAsFarSince(direction, release, past, firstPeriod, series.frequency);
  if (judged === "level") {
    const step = series.frequency === "quarterly" ? "quarter" : "month";
    const period = formatPeriod(release.period, series.frequency);
    return `${subject}: ${formatValue(release.value, series)} in ${period}, for the second ${step} in a row. ` +
      `${up ? "Higher" : "Lower"} than in 95% of the past since ${firstPeriod.slice(0, 4)}. ` +
      `The ${up ? "highest" : "lowest"} since ${since}.`;
  }
  return changeSentence(subject, direction, release, since, firstPeriod, series.frequency, judged, series.decimals);
}

/** The latest earlier release as far or further the same way, or else the first year of history. */
function lastAsFarSince(
  direction: Direction,
  release: Release,
  past: Release[],
  firstPeriod: string,
  frequency: JudgedSeries["frequency"],
): string {
  const lastAsFar = past.findLast((r) => direction === "up" ? r.figure >= release.figure : r.figure <= release.figure);
  return lastAsFar ? formatPeriod(lastAsFar.period, frequency) : firstPeriod.slice(0, 4);
}

/** ADR 0007's sentence for a change over a year, of an Indicator or of a Divergence's gap. */
function changeSentence(
  subject: string,
  direction: Direction,
  release: Release,
  since: string,
  firstPeriod: string,
  frequency: JudgedSeries["frequency"],
  judged: Exclude<JudgedOn, "level">,
  decimals: number,
): string {
  const up = direction === "up";
  const step = frequency === "quarterly" ? "quarter" : "month";
  return `${subject}: ${up ? "up" : "down"} ${formatChange(release.figure, judged, decimals)} ` +
    `over the year to ${formatPeriod(release.period, frequency)}, for the second ${step} in a row. ` +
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
 * Records tonight's Unusual values or Divergences that are not recorded yet,
 * and the end of recorded ones that ended. One is the one recorded when the
 * kind, the subject, the Region and the period it opened match.
 */
async function record(
  db: SupabaseClient,
  subject: Subject,
  frequency: JudgedSeries["frequency"],
  found: Found[],
  { foundOn, firstRun }: { foundOn: string; firstRun: boolean },
): Promise<void> {
  const { data, error } = await ofSubject(
    db.from("openings").select("id, opened_period, ended_period, sentence"),
    subject,
  );
  if (error) throw error;
  const recorded = new Map((data as RecordedOpening[]).map((o) => [o.opened_period, o]));

  const added = found.filter((f) => !recorded.has(f.opened.period)).map((f) => ({
    ...subject,
    direction: f.direction,
    basis: "usual_range",
    opened_period: f.opened.period,
    found_on: foundOn,
    found_on_first_run: firstRun,
    label: firstRun ? `Found on ${formatDay(foundOn)}, from today's figures` : null,
    ended_period: f.ended?.period ?? null,
    based_on: [f.previous, f.opened].map(f.basedOn),
    usual_range_low: f.opened.judged!.low,
    usual_range_high: f.opened.judged!.high,
    sentence: f.sentence + (f.ended ? endedSentence(f.ended, frequency) : ""),
  }));
  if (added.length > 0) {
    const { error: insertError } = await db.from("openings").insert(added);
    if (insertError) throw insertError;
  }

  for (const f of found) {
    const opening = recorded.get(f.opened.period);
    if (!opening || opening.ended_period !== null || !f.ended) continue;
    const { error: updateError } = await db.from("openings").update({
      ended_period: f.ended.period,
      sentence: opening.sentence + endedSentence(f.ended, frequency),
    }).eq("id", opening.id);
    if (updateError) throw updateError;
  }
}

/** The check status a Visitor reads for the Series' latest release. */
function statusOf(values: Value[], releases: Release[]): CheckStatus {
  if (values.length === 0) return "missing_data";
  return releases.at(-1)?.judged ? "checked" : "too_little_history";
}

async function recordStatus(db: SupabaseClient, subject: Subject, status: CheckStatus, now: Date): Promise<void> {
  const { error } = await db.from("check_status").upsert({
    ...subject,
    status,
    checked_at: now.toISOString(),
  }, { onConflict: "kind,indicator_number,watched_relationship_number,region_code" });
  if (error) throw error;
}

interface DivergenceToJudge {
  number: number;
  /** Its two headline Indicators, in order: the gap is the first against the second. */
  watched_relationship_indicators: { indicator_number: number; position: number; indicators: { name: string } }[];
}

/**
 * Judges each Divergence whose gap is set (only W4's difference in points
 * so far; #125 adds the others), in each Region (ADR 0007): the
 * gap between the Series judged of its two headline Indicators, for each
 * period both have, judged on its change over a year like an Unusual value.
 * A change over a year that spans a major Break of either Series is never
 * judged.
 */
async function runDivergenceChecks(
  db: SupabaseClient,
  judgedSeries: JudgedSeries[],
  { now, foundOn }: { now: Date; foundOn: string },
): Promise<void> {
  const { data, error } = await db.from("watched_relationships")
    .select("number, watched_relationship_indicators(indicator_number, position, indicators(name))")
    .eq("kind", "divergence").not("gap", "is", null)
    .eq("watched_relationship_indicators.role", "headline")
    .order("number");
  if (error) throw error;
  const { data: regions, error: regionsError } = await db.from("regions").select("code, name").order("code");
  if (regionsError) throw regionsError;

  for (const divergence of data as unknown as DivergenceToJudge[]) {
    const [first, second] = [...divergence.watched_relationship_indicators].sort((a, b) => a.position - b.position);
    for (const region of regions as { code: string; name: string }[]) {
      const subject: Subject = {
        kind: "divergence",
        indicator_number: null,
        watched_relationship_number: divergence.number,
        region_code: region.code,
      };
      const seriesOf = (indicator: number) =>
        judgedSeries.find((s) => s.indicator_number === indicator && s.region_code === region.code);
      const pair = [seriesOf(first.indicator_number), seriesOf(second.indicator_number)];
      if (pair[0] === undefined || pair[1] === undefined) {
        await recordStatus(db, subject, "missing_data", now);
        continue;
      }
      const [a, b] = pair as [JudgedSeries, JudgedSeries];
      const firstRun = await isFirstRun(db, subject);
      const [valuesA, valuesB] = [await valuesOf(db, a.id), await valuesOf(db, b.id)];
      const byPeriodB = new Map(valuesB.map((v) => [v.period, v.value]));
      const byPeriodA = new Map(valuesA.map((v) => [v.period, v.value]));
      const gaps = valuesA.filter((v) => byPeriodB.has(v.period))
        .map((v) => ({ period: v.period, value: clean(v.value - byPeriodB.get(v.period)!) }));
      const releases = judge(gaps, "change_in_points", await majorBreaksOf(db, [a.id, b.id]));
      // Both W4 Series are monthly; comparing Indicators of different frequencies comes with #125.
      const frequency = a.frequency;
      const decimals = Math.max(a.decimals, b.decimals);
      const name = `${first.indicators.name} minus ${lowerFirst(second.indicators.name)}, ${region.name}`;
      const found = runsOutside(releases, gaps).map((run) =>
        withWording(run, {
          sentence: changeSentence(
            name,
            run.direction,
            run.opened,
            lastAsFarSince(run.direction, run.opened, releases.slice(0, run.index), gaps[0].period, frequency),
            gaps[0].period,
            frequency,
            "change_in_points",
            decimals,
          ),
          basedOn: ({ period, value, yearEarlier, figure }: Release) => ({
            period,
            values: {
              [first.indicator_number]: byPeriodA.get(period),
              [second.indicator_number]: byPeriodB.get(period),
            },
            gap: value,
            gap_a_year_earlier: yearEarlier,
            change: figure,
          }),
        })
      );
      await record(db, subject, frequency, found, { foundOn, firstRun });
      await recordStatus(db, subject, statusOf(gaps, releases), now);
    }
  }
}

/** "Unemployment rate" as it reads after "minus". */
const lowerFirst = (name: string) => name.charAt(0).toLowerCase() + name.slice(1);

/** The first periods measured the new way, of every major Break of these Series. */
async function majorBreaksOf(db: SupabaseClient, seriesIds: number[]): Promise<string[]> {
  const { data, error } = await db.from("breaks").select("period").in("series_id", seriesIds)
    .eq("importance", "major");
  if (error) throw error;
  return data.map((b) => b.period as string);
}
