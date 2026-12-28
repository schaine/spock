// The checks (spec #115, ADR 0007): at the end of each nightly run, judge
// each judged Series (one per Indicator and Region; ticket #118) on its level
// or its change over a year, and each Divergence's gap (tickets #124, #125) on its
// change over a year, against its own history, or by the rule the Owner set
// for a young Indicator (ticket #123), then each Pattern (ticket #126) on the
// Unusual values open at once, and record their Unusual values, Divergences,
// Patterns, Breadth and check status. The whole history is judged every night, each release
// only against the releases before it, then the result is reconciled with
// what is already recorded, so a night run twice records nothing twice.
import type { SupabaseClient } from "npm:@supabase/supabase-js@2.119.2";

/** ADR 0007: the Usual range leaves out the top and bottom 5% of the history. */
const USUAL_SHARE = 0.95;
/**
 * ADR 0007: releases in a row outside the Usual range to open, and back
 * inside to end; a single one for a yearly Series, whose sentence says so.
 */
const RELEASES_IN_A_ROW = 2;
const releasesInARow = (frequency: Frequency) => frequency === "yearly" ? 1 : RELEASES_IN_A_ROW;
/** ADR 0007: the minimum history before the 95% rule applies. */
const MINIMUM_YEARS = 5;
const MINIMUM_PAST_VALUES = 20;

interface JudgedSeries {
  id: number;
  indicator_number: number;
  /** Null for a worldwide Series, judged once for every Region. */
  region_code: string | null;
  frequency: "daily" | "weekly" | "every_two_weeks" | "monthly" | "quarterly" | "yearly";
  decimals: number;
  unit: string;
  label: string;
  indicators: { judged_on: "change" | "level"; owner_rule: OwnerRule | null };
}

/**
 * The rules the Owner set for three young Indicators until they have the
 * minimum history (ADR 0007): 22 moves by more than 5 points over a year,
 * either way; 25 is lower than the quarter before; 26 crosses zero, either
 * way.
 */
type OwnerRule = "moves_more_than_5_points_over_a_year" | "lower_than_the_quarter_before" | "crosses_zero";
/** The 5 points of the Owner's rule on firms using AI (22). */
const OWNER_RULE_POINTS = 5;

/** The frequency a Series is judged at: a Series faster than monthly is first averaged by month (ADR 0007). */
type Frequency = "monthly" | "quarterly" | "yearly";
const judgedFrequency = (frequency: JudgedSeries["frequency"]): Frequency =>
  frequency === "quarterly" || frequency === "yearly" ? frequency : "monthly";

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

/** An Unusual value or a Divergence of the 95% rule as the history shows it tonight. */
interface Run {
  direction: Direction;
  /** The release that opened it: the second in a row outside the Usual range (the first, for a yearly Series). */
  opened: Release;
  /** Its place among the releases: those before it are its past. */
  index: number;
  /** The release before it, the first outside; none for a yearly Series, opened on a single release. */
  previous: Release | null;
  /** The release that ended it: the second in a row back inside. */
  ended: Release | null;
}

/** An Unusual value, a Divergence or a Pattern as it is recorded. */
interface Found {
  /** Null for a Pattern, whose Indicators each have their own. */
  direction: Direction | null;
  basis: "usual_range" | "owner_rule" | null;
  openedPeriod: string;
  endedPeriod: string | null;
  /** The releases it was based on, as a Visitor reads them. */
  basedOn: Record<string, unknown>[];
  /** Null for a rule set by the Owner. */
  usualRange: { low: number; high: number } | null;
  sentence: string;
  /** What the sentence adds once it has ended. */
  endedSentence: string | null;
}

/** A run of the 95% rule, with its sentence and how to give the figures it was based on. */
const usualRangeFound = (
  run: Run,
  sentence: string,
  basedOn: (release: Release) => Record<string, unknown>,
  frequency: Frequency,
): Found => ({
  direction: run.direction,
  basis: "usual_range",
  openedPeriod: run.opened.period,
  endedPeriod: run.ended?.period ?? null,
  basedOn: (run.previous ? [run.previous, run.opened] : [run.opened]).map(basedOn),
  usualRange: { low: run.opened.judged!.low, high: run.opened.judged!.high },
  sentence,
  endedSentence: run.ended ? endedSentence(run.ended, frequency) : null,
});

type CheckStatus = "checked" | "too_little_history" | "missing_data";

export async function runChecks(db: SupabaseClient, now: Date): Promise<void> {
  const { data, error } = await db
    .from("series")
    .select("id, indicator_number, region_code, frequency, decimals, unit, label, indicators(judged_on, owner_rule)")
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
      compared_region_code: null,
    };
    const firstRun = await isFirstRun(db, subject);
    const frequency = judgedFrequency(series.frequency);
    const values = frequency === series.frequency
      ? await valuesOf(db, series.id)
      : averagedByMonth(await valuesOf(db, series.id));
    const judged = judgedOn(series);
    const releases = judge(values, judged, await majorBreaksOf(db, [series.id], frequency));
    const found = runsOutside(releases, values, releasesInARow(frequency)).map((run) =>
      usualRangeFound(
        run,
        sentence(run.direction, run.opened, releases.slice(0, run.index), values[0].period, series),
        basedOn,
        frequency,
      )
    );
    const ownerRule = series.indicators.owner_rule;
    const ownerReleases = ownerRule === null ? [] : judgeByOwnerRule(ownerRule, values, releases, series);
    found.push(...ownerRuleRuns(ownerReleases, releases, values, frequency));
    await record(db, subject, found, { foundOn, firstRun, seriesIds: [series.id] });
    await recordStatus(db, subject, statusOf(values, releases, ownerReleases), now);
  }

  await runDivergenceChecks(db, { now, foundOn });
  await runPatternChecks(db, { now, foundOn });
}

/**
 * An Unusual value (an Indicator in a Region), a Divergence (a Watched
 * relationship in a Region, or in a pair of Regions for W8) or a Pattern (a
 * Watched relationship in a Region).
 */
interface Subject {
  kind: "unusual_value" | "divergence" | "pattern";
  indicator_number: number | null;
  watched_relationship_number: number | null;
  /** Null for a worldwide Series, judged once for every Region. */
  region_code: string | null;
  /** W8 only: the Region compared with region_code. */
  compared_region_code: string | null;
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
  q = subject.region_code === null ? q.is("region_code", null) : q.eq("region_code", subject.region_code);
  return subject.compared_region_code === null
    ? q.is("compared_region_code", null)
    : q.eq("compared_region_code", subject.compared_region_code);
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

/**
 * A Series faster than monthly (financial stress, every day; firms using AI
 * in the US, every two weeks) averaged by month, each month dated by its
 * first day (ADR 0007), so it opens at most once a month. A month with no
 * value is left out, never filled in.
 */
function averagedByMonth(values: Value[]): Value[] {
  const byMonth = new Map<string, number[]>();
  for (const { period, value } of values) {
    const month = `${period.slice(0, 7)}-01`;
    byMonth.set(month, [...byMonth.get(month) ?? [], value]);
  }
  return [...byMonth].map(([period, monthValues]) => ({
    period,
    value: clean(monthValues.reduce((sum, v) => sum + v, 0) / monthValues.length),
  }));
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
 * release in a row back inside: inARow releases, a single one for a yearly Unusual value. A release
 * with too little history breaks a run.
 */
function runsOutside(releases: Release[], values: Value[], inARow: number): Run[] {
  const found: Run[] = [];
  let open: Run | null = null;
  let inside = 0;
  for (let i = 0; i < releases.length; i++) {
    const release = releases[i];
    const previous: Release | undefined = releases[i - 1];
    if (open) {
      const backInside = release.judged !== null && release.judged.outside === null;
      inside = backInside ? (inside > 0 && consecutive(previous!, release, values) ? inside + 1 : 1) : 0;
      if (inside === inARow) {
        open.ended = release;
        open = null;
      }
      continue;
    }
    const direction = release.judged?.outside;
    if (!direction) continue;
    if (inARow === 1) {
      open = { direction, opened: release, index: i, previous: null, ended: null };
      inside = 0;
      found.push(open);
    } else if (previous?.judged?.outside === direction && consecutive(previous, release, values)) {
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

/** As the Update log writes periods: "October 2026", "2026 Q3", "2025". */
function formatPeriod(period: string, frequency: Frequency): string {
  const year = period.slice(0, 4);
  const month = Number(period.slice(5, 7));
  if (frequency === "yearly") return year;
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
 * for points, to one decimal for per cent: "1.6 points", "4.2%"; two below
 * 0.1%, so that a change is never written "0.0%".
 */
const formatChange = (change: number, judged: JudgedOn, decimals: number) =>
  judged === "change_in_points"
    ? `${Math.abs(change).toFixed(decimals)} points`
    : `${Math.abs(change).toFixed(Math.abs(change) < 0.1 ? 2 : 1)}%`;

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
  const frequency = judgedFrequency(series.frequency);
  const since = lastAsFarSince(direction, release, past, firstPeriod, frequency);
  if (judged === "level") {
    // A monthly average is Spock's own figure: shown at the Series' usual decimals.
    const level = frequency === series.frequency
      ? formatValue(release.value, series)
      : formatValue(Number(release.value.toFixed(series.decimals)), series);
    return `${subject}: ${level} in ${formatPeriod(release.period, frequency)}${forTheSecond(frequency)}. ` +
      `${up ? "Higher" : "Lower"} than in 95% of the past since ${firstPeriod.slice(0, 4)}. ` +
      `The ${up ? "highest" : "lowest"} since ${since}.${singleYearlyFigure(frequency)}`;
  }
  return changeSentence(subject, direction, release, since, firstPeriod, frequency, judged, series.decimals);
}

/** The latest earlier release as far or further the same way, or else the first year of history. */
function lastAsFarSince(
  direction: Direction,
  release: Release,
  past: Release[],
  firstPeriod: string,
  frequency: Frequency,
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
  frequency: Frequency,
  judged: Exclude<JudgedOn, "level">,
  decimals: number,
): string {
  const up = direction === "up";
  return `${subject}: ${up ? "up" : "down"} ${formatChange(release.figure, judged, decimals)} ` +
    `over the year to ${formatPeriod(release.period, frequency)}${forTheSecond(frequency)}. ` +
    `A bigger ${up ? "rise" : "fall"} than in 95% of the past since ${firstPeriod.slice(0, 4)}. ` +
    `The largest since ${since}.${singleYearlyFigure(frequency)}`;
}

/** ", for the second month in a row", or nothing for a yearly Series, opened on a single release. */
const forTheSecond = (frequency: Frequency) =>
  frequency === "yearly" ? "" : `, for the second ${frequency === "quarterly" ? "quarter" : "month"} in a row`;

/** ADR 0007: what a yearly Series' sentence adds. */
const singleYearlyFigure = (frequency: Frequency) => frequency === "yearly" ? " Based on a single yearly figure." : "";

/** The figures an Unusual value was based on, as a Visitor reads them. */
const basedOn = ({ period, value, yearEarlier, figure }: Release) =>
  yearEarlier === undefined ? { period, value } : { period, value, value_a_year_earlier: yearEarlier, change: figure };

const endedSentence = (ended: Release, frequency: Frequency) =>
  ` Ended in ${formatPeriod(ended.period, frequency)}, after ` +
  `${releasesInARow(frequency) === 1 ? "a release" : "two releases"} back in its Usual range.`;

/** One release judged by the Owner's rule: whether it meets it, which way, and what a Visitor reads of it. */
interface OwnerRuleRelease {
  period: string;
  met: Direction | null;
  basedOn: Record<string, unknown>[];
  /** ADR 0007's sentence, for a release that meets the rule. */
  sentence: string | null;
}

/**
 * Each release judged by the Owner's rule of its Indicator (ADR 0007): the
 * change over a year of firms using AI (22), as the 95% rule's releases
 * give it, so never across a major Break; for revenue (25) and the margin
 * (26), each quarter against the quarter before. A release without the
 * figure it is compared with is not judged.
 */
function judgeByOwnerRule(
  rule: OwnerRule,
  values: Value[],
  releases: Release[],
  series: JudgedSeries,
): OwnerRuleRelease[] {
  const frequency = judgedFrequency(series.frequency);
  const subject = series.region_code === null ? `${series.label}, worldwide` : series.label;
  const ownerSentence = (text: string) => `${text}: rule set by the Owner.${singleYearlyFigure(frequency)}`;
  if (rule === "moves_more_than_5_points_over_a_year") {
    return releases.map((release) => {
      const met = release.figure > OWNER_RULE_POINTS ? "up" : release.figure < -OWNER_RULE_POINTS ? "down" : null;
      return {
        period: release.period,
        met,
        basedOn: [basedOn(release)],
        sentence: met && `${subject}: ${met} ${formatChange(release.figure, "change_in_points", series.decimals)} ` +
            `over the year to ${formatPeriod(release.period, frequency)}. ` +
            ownerSentence(`A move of more than ${OWNER_RULE_POINTS} points over a year, either way`),
      };
    });
  }
  const byPeriod = new Map(values.map((v) => [v.period, v.value]));
  return values.flatMap(({ period, value }) => {
    const before = periodBefore(period, frequency);
    const valueBefore = byPeriod.get(before);
    if (valueBefore === undefined) return [];
    const met: Direction | null = rule === "lower_than_the_quarter_before"
      ? (value < valueBefore ? "down" : null)
      // Zero counts with the values above it, so that one move crosses zero once.
      : valueBefore < 0 && value >= 0
      ? "up"
      : valueBefore >= 0 && value < 0
      ? "down"
      : null;
    const move = `${formatValue(value, series)} in ${formatPeriod(period, frequency)}, ` +
      `${rule === "lower_than_the_quarter_before" ? "down from" : "after"} ` +
      `${formatValue(valueBefore, series)} in ${formatPeriod(before, frequency)}`;
    return [{
      period,
      met,
      basedOn: [{ period: before, value: valueBefore }, { period, value }],
      sentence: met && `${subject}: ${move}. ` +
          ownerSentence(rule === "lower_than_the_quarter_before" ? "Lower than the quarter before" : "Crossed zero"),
    }];
  });
}

/** The period just before: the month, quarter or year before. */
function periodBefore(period: string, frequency: Frequency): string {
  const months = { monthly: 1, quarterly: 3, yearly: 12 }[frequency];
  const index = Number(period.slice(0, 4)) * 12 + Number(period.slice(5, 7)) - 1 - months;
  return `${Math.floor(index / 12)}-${String(index % 12 + 1).padStart(2, "0")}-01`;
}

/**
 * Opens an Unusual value of the Owner's rule at a release that meets it,
 * as long as the Indicator lacks the minimum history (the 95% rule judges
 * from its first release with enough history); ends it once the rule is no
 * longer met for two releases in a row (one for a yearly Series, as any
 * yearly Unusual value), judging on by the Owner's rule the one still open
 * when the 95% rule takes over.
 */
function ownerRuleRuns(
  ownerReleases: OwnerRuleRelease[],
  releases: Release[],
  values: Value[],
  frequency: Frequency,
): Found[] {
  const takeover = releases.find((r) => r.judged !== null)?.period;
  const releasesToEnd = releasesInARow(frequency);
  const inARow = (previous: OwnerRuleRelease, release: OwnerRuleRelease) => {
    const index = values.findIndex((v) => v.period === release.period);
    return index > 0 && values[index - 1].period === previous.period;
  };
  const found: Found[] = [];
  let open: Found | null = null;
  let notMet = 0;
  for (const [i, release] of ownerReleases.entries()) {
    if (open) {
      notMet = release.met === null ? (notMet > 0 && inARow(ownerReleases[i - 1], release) ? notMet + 1 : 1) : 0;
      if (notMet === releasesToEnd) {
        open.endedPeriod = release.period;
        open.endedSentence = ` Ended in ${formatPeriod(release.period, frequency)}, after ` +
          (releasesToEnd === 1 ? "a release that no longer meets" : "two releases in a row that no longer meet") +
          " the rule set by the Owner.";
        open = null;
      }
      continue;
    }
    if (release.met === null || (takeover !== undefined && release.period >= takeover)) continue;
    open = {
      direction: release.met,
      basis: "owner_rule",
      openedPeriod: release.period,
      endedPeriod: null,
      basedOn: release.basedOn,
      usualRange: null,
      sentence: release.sentence!,
      endedSentence: null,
    };
    notMet = 0;
    found.push(open);
  }
  return found;
}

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
  no_longer_met_on: string | null;
  sentence: string;
}

/**
 * Records tonight's Unusual values, Divergences or Patterns that are not recorded yet,
 * the end of recorded ones that ended, and a dated mark on recorded ones that
 * would no longer open (ADR 0007): nothing is ever deleted (ADR 0005). One is
 * the one recorded when the kind, the subject, the Region and the period it
 * opened match.
 */
async function record(
  db: SupabaseClient,
  subject: Subject,
  found: Found[],
  { foundOn, firstRun, seriesIds }: { foundOn: string; firstRun: boolean; seriesIds: number[] },
): Promise<void> {
  const { data, error } = await ofSubject(
    db.from("openings").select("id, opened_period, ended_period, no_longer_met_on, sentence"),
    subject,
  );
  if (error) throw error;
  const recorded = new Map((data as RecordedOpening[]).map((o) => [o.opened_period, o]));

  // A past period a Revision or a change to the checks now opens is recorded like any other found tonight: dated the
  // day Spock found it, not labelled as found on the first run.
  const added = found.filter((f) => !recorded.has(f.openedPeriod)).map((f) => ({
    ...subject,
    direction: f.direction,
    basis: f.basis,
    opened_period: f.openedPeriod,
    found_on: foundOn,
    found_on_first_run: firstRun,
    label: firstRun ? `Found on ${formatDay(foundOn)}, from today's figures` : null,
    ended_period: f.endedPeriod,
    no_longer_open_on: f.endedPeriod === null ? null : foundOn,
    based_on: f.basedOn,
    usual_range_low: f.usualRange?.low ?? null,
    usual_range_high: f.usualRange?.high ?? null,
    sentence: f.sentence + (f.endedSentence ?? ""),
  }));
  if (added.length > 0) {
    const { error: insertError } = await db.from("openings").insert(added);
    if (insertError) throw insertError;
  }

  for (const f of found) {
    const opening = recorded.get(f.openedPeriod);
    // One no longer met keeps the sentence it had when it was marked.
    if (!opening || opening.ended_period !== null || opening.no_longer_met_on !== null || f.endedPeriod === null) {
      continue;
    }
    const { error: updateError } = await db.from("openings").update({
      ended_period: f.endedPeriod,
      no_longer_open_on: foundOn,
      sentence: opening.sentence + f.endedSentence,
    }).eq("id", opening.id);
    if (updateError) throw updateError;
  }

  const foundPeriods = new Set(found.map((f) => f.openedPeriod));
  const noLongerMet = [...recorded.values()].filter((o) =>
    !foundPeriods.has(o.opened_period) && o.no_longer_met_on === null
  );
  if (noLongerMet.length === 0) return;
  const mark = await noLongerMetMark(db, subject, seriesIds, foundOn);
  const { error: markError } = await db.from("openings").update(mark).in("id", noLongerMet.map((o) => o.id));
  if (markError) throw markError;
  // Those still Open until tonight; one that had ended keeps the day its end was found.
  const { error: closeError } = await db.from("openings").update({ no_longer_open_on: foundOn })
    .in("id", noLongerMet.filter((o) => o.ended_period === null).map((o) => o.id));
  if (closeError) throw closeError;
}

/**
 * Why recorded ones no longer open tonight, dated (ADR 0007): a Revision of
 * the Series judged since the checks last ran, dated with the night it was
 * recorded; else a change to Spock's own checks (a rule or a Break of the
 * Series), dated tonight. The Owner's words, 2026-12-13 (#120).
 */
async function noLongerMetMark(
  db: SupabaseClient,
  subject: Subject,
  seriesIds: number[],
  foundOn: string,
): Promise<{ no_longer_met_on: string; no_longer_met_mark: string }> {
  // Read before tonight's check status is written: the last night the checks judged this subject.
  const { data: status, error: statusError } = await ofSubject(
    db.from("check_status").select("checked_at"),
    subject,
  ).maybeSingle();
  if (statusError) throw statusError;
  // `series_ids`, not `series_id`: a daily Series' Revisions share one line per night with no single Series.
  let revisions = db.from("update_log").select("logged_at").eq("kind", "revision").overlaps("series_ids", seriesIds);
  if (status) revisions = revisions.gt("logged_at", status.checked_at);
  const { data: latest, error: revisionError } = await revisions.order("logged_at", { ascending: false }).limit(1);
  if (revisionError) throw revisionError;
  if (latest.length > 0) {
    const night = parisDate(new Date(latest[0].logged_at));
    return { no_longer_met_on: night, no_longer_met_mark: `No longer met after the Revision of ${formatDay(night)}` };
  }
  return {
    no_longer_met_on: foundOn,
    no_longer_met_mark: `No longer met after a change to the checks of ${formatDay(foundOn)}`,
  };
}

/**
 * The check status a Visitor reads for the Series' latest release: checked
 * when the 95% rule or the Owner's rule judges it.
 */
function statusOf(values: Value[], releases: Release[], ownerReleases: OwnerRuleRelease[] = []): CheckStatus {
  if (values.length === 0) return "missing_data";
  const latest = values.at(-1)!.period;
  if (releases.at(-1)?.judged || ownerReleases.at(-1)?.period === latest) return "checked";
  return "too_little_history";
}

async function recordStatus(db: SupabaseClient, subject: Subject, status: CheckStatus, now: Date): Promise<void> {
  const { error } = await db.from("check_status").upsert({
    ...subject,
    status,
    checked_at: now.toISOString(),
  }, {
    onConflict: "kind,indicator_number,watched_relationship_number,region_code,compared_region_code",
  });
  if (error) throw error;
}

/** How a Divergence's gap is measured between its two sides (ADR 0007). */
type Gap = "difference_in_points" | "ratio" | "ratio_of_indexes";

interface DivergenceToJudge {
  number: number;
  gap: Gap;
  gap_name: string;
  /** The Indicators its sentence names when they have an open Unusual value, in order. */
  watched_relationship_indicators: { indicator_number: number; position: number; indicators: { name: string } }[];
}

interface ComparedSeries {
  id: number;
  indicator_number: number;
  region_code: string | null;
  frequency: JudgedSeries["frequency"];
  decimals: number;
  unit: string;
}

interface DivergenceSeriesRow {
  watched_relationship_number: number;
  region_code: string | null;
  compared_region_code: string | null;
  side: 1 | 2;
  series: ComparedSeries;
}

/** One side of a Divergence, at the frequency it is judged at. */
interface Side {
  /** Its Indicator, or for W8 its Region: how a Visitor finds its values in what the Divergence was based on. */
  key: string;
  values: Value[];
  frequency: Frequency;
  /** One Series' figures in one unit: "thousand people" counts a thousand people. */
  scale: number;
}

/**
 * Judges each Divergence in each subject the reference data names (a
 * Region, a pair of Regions for W8, or worldwide for W9; ADR 0007): the gap
 * between its two sides, for each period both have, judged on its change
 * over a year like an Unusual value. Two sides of different frequencies are
 * compared at the slower one, the faster averaged over each period. A change
 * over a year that spans a major Break of any Series compared is never
 * judged.
 */
async function runDivergenceChecks(db: SupabaseClient, { now, foundOn }: { now: Date; foundOn: string }) {
  const { data, error } = await db.from("watched_relationships")
    .select("number, gap, gap_name, watched_relationship_indicators(indicator_number, position, indicators(name))")
    .eq("kind", "divergence").not("gap", "is", null)
    .eq("watched_relationship_indicators.role", "supporting")
    .order("number");
  if (error) throw error;
  const { data: rows, error: rowsError } = await db.from("divergence_series")
    .select(
      "watched_relationship_number, region_code, compared_region_code, side, " +
        "series(id, indicator_number, region_code, frequency, decimals, unit)",
    )
    .order("series_id");
  if (rowsError) throw rowsError;
  const { data: regions, error: regionsError } = await db.from("regions").select("code, name");
  if (regionsError) throw regionsError;
  const regionName = new Map((regions as { code: string; name: string }[]).map((r) => [r.code, r.name]));
  const compared = rows as unknown as DivergenceSeriesRow[];

  for (const divergence of data as unknown as DivergenceToJudge[]) {
    const ofDivergence = compared.filter((r) => r.watched_relationship_number === divergence.number);
    const subjects = new Map(ofDivergence.map((r) => [`${r.region_code}-${r.compared_region_code}`, r]));
    for (const { region_code, compared_region_code } of subjects.values()) {
      const subject: Subject = {
        kind: "divergence",
        indicator_number: null,
        watched_relationship_number: divergence.number,
        region_code,
        compared_region_code,
      };
      const ofSubjectRows = ofDivergence.filter((r) =>
        r.region_code === region_code && r.compared_region_code === compared_region_code
      );
      const sides = [
        await sideOf(db, ofSubjectRows.filter((r) => r.side === 1).map((r) => r.series), compared_region_code !== null),
        await sideOf(db, ofSubjectRows.filter((r) => r.side === 2).map((r) => r.series), compared_region_code !== null),
      ];
      if (sides[0] === null || sides[1] === null) {
        await recordStatus(db, subject, "missing_data", now);
        continue;
      }
      const [first, second] = sides as [Side, Side];
      const frequency = slower(first.frequency, second.frequency);
      const [valuesA, valuesB] = [averagedOver(first, frequency), averagedOver(second, frequency)];
      const byPeriodA = new Map(valuesA.map((v) => [v.period, v.value]));
      const byPeriodB = new Map(valuesB.map((v) => [v.period, v.value]));
      const gaps = gapsBetween(divergence.gap, valuesA, byPeriodB, first.scale / second.scale);
      const judged: JudgedOn = divergence.gap === "difference_in_points" ? "change_in_points" : "change_in_per_cent";
      const seriesIds = ofSubjectRows.map((r) => r.series.id);
      const breaks = await majorBreaksOf(db, seriesIds, frequency);
      const releases = judge(gaps, judged, breaks);
      const where = region_code === null
        ? "worldwide"
        : compared_region_code === null
        ? regionName.get(region_code)!
        : `${regionName.get(region_code)} against ${regionName.get(compared_region_code)}`;
      const decimals = Math.max(...ofSubjectRows.map((r) => r.series.decimals));
      const supporting = await supportingUnusualValues(db, divergence, [region_code, compared_region_code]);
      // ADR 0007 gives the single yearly release to Unusual values only: a Divergence always needs two.
      const found = runsOutside(releases, gaps, RELEASES_IN_A_ROW).map((run) =>
        usualRangeFound(
          run,
          changeSentence(
            `${divergence.gap_name}, ${where}`,
            run.direction,
            run.opened,
            lastAsFarSince(run.direction, run.opened, releases.slice(0, run.index), gaps[0].period, frequency),
            gaps[0].period,
            frequency,
            judged,
            decimals,
          ) + openAtTheSameTime(supporting, run.opened.period, compared_region_code !== null, regionName),
          ({ period, value, yearEarlier, figure }: Release) => ({
            period,
            values: { [first.key]: byPeriodA.get(period), [second.key]: byPeriodB.get(period) },
            gap: value,
            gap_a_year_earlier: yearEarlier,
            change: figure,
          }),
          frequency,
        )
      );
      await record(db, subject, found, { foundOn, firstRun: await isFirstRun(db, subject), seriesIds });
      await recordStatus(db, subject, statusOf(gaps, releases), now);
    }
  }
}

/**
 * One side of a Divergence: its Series' values, several added up period by
 * period on the periods every one has; a Series with no values yet is left
 * out. Null when no Series has values: the Divergence has missing data.
 */
async function sideOf(
  db: SupabaseClient,
  series: ComparedSeries[],
  /** True for W8, whose two sides are one Indicator in two Regions. */
  keyedByRegion: boolean,
): Promise<Side | null> {
  const withValues: { series: ComparedSeries; values: Value[] }[] = [];
  for (const s of series) {
    const values = await valuesOf(db, s.id);
    if (values.length > 0) withValues.push({ series: s, values });
  }
  if (withValues.length === 0) return null;
  const { series: one } = withValues[0];
  const frequency = judgedFrequency(one.frequency);
  const lists = withValues.map(({ values }) => frequency === one.frequency ? values : averagedByMonth(values));
  const byPeriod = lists.map((values) => new Map(values.map((v) => [v.period, v.value])));
  const values = lists[0].filter((v) => byPeriod.every((m) => m.has(v.period)))
    .map((v) => ({ period: v.period, value: clean(byPeriod.reduce((sum, m) => sum + m.get(v.period)!, 0)) }));
  if (values.length === 0) return null;
  return {
    key: keyedByRegion ? one.region_code! : String(one.indicator_number),
    values,
    frequency,
    scale: scaleOf(one.unit),
  };
}

/** "thousand people" counts a thousand people, "million dollars" a million dollars. */
const scaleOf = (unit: string) =>
  unit.startsWith("thousand ") ? 1e3 : unit.startsWith("million ") ? 1e6 : unit.startsWith("billion ") ? 1e9 : 1;

const MONTHS_IN: Record<Frequency, number> = { monthly: 1, quarterly: 3, yearly: 12 };

const slower = (a: Frequency, b: Frequency): Frequency => MONTHS_IN[a] >= MONTHS_IN[b] ? a : b;

/** The first day of the month, quarter or year a day falls in. */
function periodStart(day: string, frequency: Frequency): string {
  const month = Number(day.slice(5, 7));
  const first = frequency === "yearly" ? 1 : frequency === "quarterly" ? Math.floor((month - 1) / 3) * 3 + 1 : month;
  return `${day.slice(0, 4)}-${String(first).padStart(2, "0")}-01`;
}

/**
 * A side averaged over each period of a slower frequency (ADR 0007), only
 * the periods it has in full: a quarter with two of its three months is left
 * out, never filled in.
 */
function averagedOver(side: Side, frequency: Frequency): Value[] {
  if (side.frequency === frequency) return side.values;
  const needed = MONTHS_IN[frequency] / MONTHS_IN[side.frequency];
  const byPeriod = new Map<string, number[]>();
  for (const { period, value } of side.values) {
    const start = periodStart(period, frequency);
    byPeriod.set(start, [...byPeriod.get(start) ?? [], value]);
  }
  return [...byPeriod].filter(([, values]) => values.length === needed)
    .map(([period, values]) => ({ period, value: clean(values.reduce((sum, v) => sum + v, 0) / values.length) }));
}

/**
 * The gap for each period both sides have: the first minus the second, in
 * points; the first divided by the second, each in its own unit ("job
 * openings per unemployed person"); or, for a ratio of indexes, each side as
 * an index, 100 at the first period both have, the first divided by the
 * second, times 100. A ratio leaves out a period where either side is not
 * above zero: it would have no meaning, and is never filled in.
 */
function gapsBetween(gap: Gap, valuesA: Value[], byPeriodB: Map<string, number>, scale: number): Value[] {
  const both = valuesA.filter((v) => byPeriodB.has(v.period) && (gap === "difference_in_points" || v.value > 0));
  if (gap === "difference_in_points") {
    return both.map((v) => ({ period: v.period, value: clean(v.value - byPeriodB.get(v.period)!) }));
  }
  const withB = both.filter((v) => byPeriodB.get(v.period)! > 0);
  if (withB.length === 0) return [];
  const base = gap === "ratio_of_indexes" ? withB[0].value / byPeriodB.get(withB[0].period)! : 1 / scale;
  return withB.map((v) => ({
    period: v.period,
    value: clean((v.value / byPeriodB.get(v.period)!) / base * (gap === "ratio_of_indexes" ? 100 : 1)),
  }));
}

interface SupportingUnusualValue {
  indicator_number: number;
  region_code: string | null;
  direction: Direction;
  opened_period: string;
  ended_period: string | null;
}

/**
 * The Unusual values tonight's checks have recorded for the Indicators a
 * Divergence's sentence names (ADR 0007: labour share and inequality for W1,
 * firms using AI and IT investment for W8, the margin for W9), in its
 * Regions or worldwide, leaving out those no longer met.
 */
async function supportingUnusualValues(
  db: SupabaseClient,
  divergence: DivergenceToJudge,
  regions: (string | null)[],
): Promise<(SupportingUnusualValue & { name: string; position: number })[]> {
  const supporting = divergence.watched_relationship_indicators;
  if (supporting.length === 0) return [];
  const { data, error } = await db.from("openings")
    .select("indicator_number, region_code, direction, opened_period, ended_period")
    .eq("kind", "unusual_value").is("no_longer_met_on", null)
    .in("indicator_number", supporting.map((s) => s.indicator_number));
  if (error) throw error;
  return (data as SupportingUnusualValue[])
    .filter((o) => o.region_code === null || regions.includes(o.region_code))
    .map((o) => {
      const s = supporting.find((s) => s.indicator_number === o.indicator_number)!;
      return { ...o, name: s.indicators.name, position: s.position };
    });
}

/**
 * What the sentence adds when Indicators it names have an Unusual value open
 * in the period the Divergence opened: "Unusual values open at the same
 * time: labour share of income, down; income inequality, up." For a pair of
 * Regions, each names its Region: "share of firms using AI, France, up".
 */
function openAtTheSameTime(
  supporting: (SupportingUnusualValue & { name: string; position: number })[],
  period: string,
  pair: boolean,
  regionName: Map<string, string>,
): string {
  const open = supporting
    .filter((o) => isOpenIn(o, period))
    .sort((a, b) => a.position - b.position || (a.region_code ?? "").localeCompare(b.region_code ?? ""));
  if (open.length === 0) return "";
  const named = open.map((o) =>
    `${lowerFirst(o.name)}${pair && o.region_code !== null ? `, ${regionName.get(o.region_code)}` : ""}, ${o.direction}`
  );
  return ` Unusual value${open.length > 1 ? "s" : ""} open at the same time: ${named.join("; ")}.`;
}

/** An Unusual value is open from the period it opened until the period it ended. */
const isOpenIn = (o: SupportingUnusualValue, period: string) =>
  o.opened_period <= period && (o.ended_period === null || o.ended_period > period);

/** "Labour share of income" as it reads inside a sentence. */
const lowerFirst = (name: string) => name.charAt(0).toLowerCase() + name.slice(1);

/**
 * The first periods measured the new way, of every major Break of these
 * Series; for a Series averaged over a month or a quarter, the period of
 * the Break, the first measured the new way.
 */
async function majorBreaksOf(db: SupabaseClient, seriesIds: number[], frequency?: Frequency): Promise<string[]> {
  const { data, error } = await db.from("breaks").select("period").in("series_id", seriesIds)
    .eq("importance", "major");
  if (error) throw error;
  const periods = data.map((b) => b.period as string);
  return frequency === undefined ? periods : periods.map((p) => periodStart(p, frequency));
}

interface PatternToJudge {
  number: number;
  pattern_count: number;
  pattern_name: string;
  watched_relationship_indicators: PatternIndicator[];
}

interface PatternIndicator {
  indicator_number: number;
  position: number;
  worrying_direction: Direction;
  /** How the sentence says the worrying direction, when not "up" or "down": "tighter". */
  worrying_words: string | null;
  /** Must point the worrying way, outside the count: employment in AI-exposed occupations (5) for W2. */
  required: boolean;
  indicators: { name: string };
}

/** One of a Pattern's Indicators in a Region: the Series judged for it, there or worldwide, if it can be judged. */
interface PatternMember extends PatternIndicator {
  series: { id: number; region_code: string | null; frequency: Frequency } | null;
  /** Its check status tonight is "checked": missing ones and those with too little history count as missing. */
  judged: boolean;
}

/** An Unusual value of one of a Pattern's Indicators in its worrying direction, at its Series' frequency. */
interface WorryingUnusualValue extends SupportingUnusualValue {
  frequency: Frequency;
}

/** A Pattern's Breadth on the period it changed. */
interface Breadth {
  period: string;
  pointing: number;
  /** The Pattern's Indicators the Region can judge. */
  outOf: number;
}

/** A Pattern as it is recorded, with its Breadth each time it changed while open. */
interface FoundPattern {
  found: Found;
  breadths: Breadth[];
}

/**
 * Judges each Pattern in each Region (ADR 0007): an Indicator points the
 * worrying way while it has an Unusual value open in the Pattern's worrying
 * direction (one no longer met does not count). The Pattern opens on the
 * period enough of them point that way at once, and ends on the period they
 * no longer do; its Breadth, how many point that way out of those the Region
 * can judge, is recorded when it opens and each time it changes while open.
 * A worldwide Series counts for every Region. A Region that can never reach
 * the count has missing data, and the Patterns it had are no longer met.
 */
async function runPatternChecks(db: SupabaseClient, { now, foundOn }: { now: Date; foundOn: string }) {
  const { data: patterns, error } = await db.from("watched_relationships")
    .select(
      "number, pattern_count, pattern_name, watched_relationship_indicators(indicator_number, position, " +
        "worrying_direction, worrying_words, required, indicators(name))",
    )
    .eq("kind", "pattern").not("pattern_count", "is", null)
    .order("number");
  if (error) throw error;
  const { data: regions, error: regionsError } = await db.from("regions").select("code, name").order("code");
  if (regionsError) throw regionsError;
  const { data: judgedSeries, error: seriesError } = await db.from("series")
    .select("id, indicator_number, region_code, frequency").eq("judged", true);
  if (seriesError) throw seriesError;
  const { data: statuses, error: statusError } = await db.from("check_status")
    .select("indicator_number, region_code, status").eq("kind", "unusual_value");
  if (statusError) throw statusError;
  const { data: openings, error: openingsError } = await db.from("openings")
    .select("indicator_number, region_code, direction, opened_period, ended_period")
    .eq("kind", "unusual_value").is("no_longer_met_on", null);
  if (openingsError) throw openingsError;

  for (const pattern of patterns as unknown as PatternToJudge[]) {
    for (const region of regions as { code: string; name: string }[]) {
      const subject: Subject = {
        kind: "pattern",
        indicator_number: null,
        watched_relationship_number: pattern.number,
        region_code: region.code,
        compared_region_code: null,
      };
      const members: PatternMember[] = [...pattern.watched_relationship_indicators]
        .sort((a, b) => a.position - b.position)
        .map((indicator) => {
          const series = judgedSeries.find((candidate) =>
            candidate.indicator_number === indicator.indicator_number &&
            (candidate.region_code === region.code || candidate.region_code === null)
          );
          const judged = series !== undefined &&
            statuses.some((status) =>
              status.indicator_number === indicator.indicator_number && status.region_code === series.region_code &&
              status.status === "checked"
            );
          return {
            ...indicator,
            series: series
              ? { id: series.id, region_code: series.region_code, frequency: judgedFrequency(series.frequency) }
              : null,
            judged,
          };
        });
      const judgedMembers = members.filter((m) => m.judged);
      const canReach = members.every((m) => !m.required || m.judged) &&
        judgedMembers.filter((m) => !m.required).length >= pattern.pattern_count;
      const worrying: WorryingUnusualValue[] = judgedMembers.flatMap((m) =>
        (openings as SupportingUnusualValue[])
          .filter((o) =>
            o.indicator_number === m.indicator_number && o.region_code === m.series!.region_code &&
            o.direction === m.worrying_direction
          )
          .map((o) => ({ ...o, frequency: m.series!.frequency }))
      );
      const found = canReach ? patternsOver(pattern, members, worrying, region.name) : [];
      await record(db, subject, found.map((f) => f.found), {
        foundOn,
        firstRun: await isFirstRun(db, subject),
        seriesIds: members.flatMap((m) => m.series ? [m.series.id] : []),
      });
      await recordBreadths(db, subject, found, foundOn);
      await recordStatus(db, subject, canReach ? "checked" : "missing_data", now);
    }
  }
}

/** Each Pattern the Unusual values open at once give, oldest first, with its Breadth over time. */
function patternsOver(
  pattern: PatternToJudge,
  members: PatternMember[],
  worrying: WorryingUnusualValue[],
  regionName: string,
): FoundPattern[] {
  const outOf = members.filter((m) => m.judged).length;
  const periods = [
    ...new Set(worrying.flatMap((o) => o.ended_period ? [o.opened_period, o.ended_period] : [o.opened_period])),
  ]
    .sort();
  // A period is written at the slowest frequency of the Unusual values that opened or ended in it: a quarter
  // that starts in October holds the month of October.
  const formatted = (period: string) => {
    const frequencies = worrying.filter((o) => o.opened_period === period || o.ended_period === period)
      .map((o) => o.frequency);
    return formatPeriod(period, frequencies.reduce(slower, "monthly"));
  };

  const found: FoundPattern[] = [];
  let open: FoundPattern | null = null;
  for (const period of periods) {
    const openNow = worrying.filter((o) => isOpenIn(o, period));
    const pointing = members.filter((m) => openNow.some((o) => o.indicator_number === m.indicator_number));
    const requiredMissing = members.find((m) => m.required && !pointing.includes(m));
    const met = requiredMissing === undefined && pointing.filter((m) => !m.required).length >= pattern.pattern_count;
    if (open) {
      if (!met) {
        open.found.endedPeriod = period;
        open.found.endedSentence = ` Ended in ${formatted(period)}, when ` +
          (requiredMissing
            ? `${lowerFirst(requiredMissing.indicators.name)} no longer pointed ${worryingWay(requiredMissing)}.`
            : `fewer than ${pattern.pattern_count} of its Indicators still pointed the same way.`);
        open = null;
      } else if (pointing.length !== open.breadths.at(-1)!.pointing) {
        open.breadths.push({ period, pointing: pointing.length, outOf });
      }
      continue;
    }
    if (!met) continue;
    open = {
      found: {
        direction: null,
        basis: null,
        openedPeriod: period,
        endedPeriod: null,
        basedOn: openNow.map(({ indicator_number, region_code, direction, opened_period }) => ({
          indicator_number,
          region_code,
          direction,
          opened_period,
        })).sort((a, b) => positionOf(members, a.indicator_number) - positionOf(members, b.indicator_number)),
        usualRange: null,
        sentence: patternSentence(pattern, regionName, members, pointing, formatted(period)),
        endedSentence: null,
      },
      breadths: [{ period, pointing: pointing.length, outOf }],
    };
    found.push(open);
  }
  return found;
}

const positionOf = (members: PatternMember[], indicatorNumber: number) =>
  members.find((m) => m.indicator_number === indicatorNumber)!.position;

/** "up", "down", or the words the reference data gives: lending standards are "tighter". */
const worryingWay = (m: PatternIndicator) => m.worrying_words ?? m.worrying_direction;

/**
 * ADR 0007's sentence for a Pattern, listing the Indicators pointing the
 * same way, those not, and those missing: "Credit, financial stress,
 * failures, creations and arrears, United States: 3 of 5 Indicators pointing
 * the same way in October 2008. Pointing the same way: bank lending
 * standards, tighter; ... Not pointing that way: business failures; ..."
 */
function patternSentence(
  pattern: PatternToJudge,
  regionName: string,
  members: PatternMember[],
  pointing: PatternMember[],
  period: string,
): string {
  const named = (m: PatternMember) =>
    `${lowerFirst(m.indicators.name)}${m.series?.region_code === null ? ", worldwide" : ""}`;
  const notPointing = members.filter((m) => m.judged && !pointing.includes(m));
  const missing = members.filter((m) => !m.judged);
  return `${pattern.pattern_name}, ${regionName}: ${pointing.length} of ${members.length - missing.length} ` +
    `Indicators pointing the same way in ${period}. Pointing the same way: ` +
    pointing.map((m) => `${named(m)}, ${worryingWay(m)}`).join("; ") + "." +
    (notPointing.length > 0 ? ` Not pointing that way: ${notPointing.map(named).join("; ")}.` : "") +
    (missing.length > 0 ? ` Missing data: ${missing.map(named).join("; ")}.` : "");
}

/**
 * Records the Breadth of tonight's Patterns that is not recorded yet, by the
 * period it changed; one recorded before stays (ADR 0005). When the latest
 * recorded for an open Pattern is not tonight's, after a Revision or once an
 * Indicator starts or stops being judged, tonight's is added for the same
 * period, so that the one found last for the latest period is always right.
 * None for a Pattern no longer met.
 */
async function recordBreadths(
  db: SupabaseClient,
  subject: Subject,
  found: FoundPattern[],
  foundOn: string,
): Promise<void> {
  if (found.length === 0) return;
  const { data, error } = await ofSubject(
    db.from("openings").select("id, opened_period, breadths(period, pointing, out_of, found_on)"),
    subject,
  ).is("no_longer_met_on", null);
  if (error) throw error;
  type RecordedBreadth = { period: string; pointing: number; out_of: number; found_on: string };
  const recorded = data as { id: number; opened_period: string; breadths: RecordedBreadth[] }[];
  const added = found.flatMap((pattern) => {
    const opening = recorded.find((o) => o.opened_period === pattern.found.openedPeriod);
    if (!opening) return [];
    const missing = pattern.breadths.filter((b) => !opening.breadths.some((r) => r.period === b.period))
      .map((b) => ({ period: b.period, pointing: b.pointing, out_of: b.outOf, found_on: foundOn }));
    const latest = [...opening.breadths, ...missing]
      .sort((a, b) => a.period.localeCompare(b.period) || a.found_on.localeCompare(b.found_on)).at(-1)!;
    const now = pattern.breadths.at(-1)!;
    const outOfDate = pattern.found.endedPeriod === null &&
      (latest.pointing !== now.pointing || latest.out_of !== now.outOf);
    const corrected = outOfDate
      ? [{ period: latest.period, pointing: now.pointing, out_of: now.outOf, found_on: foundOn }]
      : [];
    return [...missing, ...corrected].map((b) => ({ opening_id: opening.id, ...b }));
  });
  if (added.length === 0) return;
  // A second run the same day replaces the first's: one Breadth a day for a period.
  const { error: addError } = await db.from("breadths").upsert(added, { onConflict: "opening_id,period,found_on" });
  if (addError) throw addError;
}
