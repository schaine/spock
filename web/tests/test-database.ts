// The test database the browser tests read (seam approved by the Owner in
// spec #71): Supabase's local database, started with `supabase start`,
// loaded once with a few known values before the tests run, and put back
// after them where the Publisher tests expect otherwise. Tests only read it,
// so the computer and phone tests can run side by side.
import postgres from "postgres";

const setting = (name: string): string => {
  const value = process.env[name];
  if (!value) {
    throw new Error(`${name} is not set: start the test database first (see README.md, "Running the tests").`);
  }
  return value;
};

/** The day the browser believes it is in every test. */
export const TODAY = "2026-12-05T10:00:00Z";

/** The unemployment rate's main Series in each Region, as the Publisher names it. */
const UNEMPLOYMENT_SERIES = {
  US: { publisher_series_code: "UNRATE", geo: null },
  FR: { publisher_series_code: "une_rt_m", geo: "FR" },
  EU: { publisher_series_code: "une_rt_m", geo: "EU27_2020" },
} as const;

/** A plausible monthly path, from January 2014, ending on the values the tests name. */
function monthlyValues(region: keyof typeof UNEMPLOYMENT_SERIES, last: string): Map<string, number> {
  const base = { US: 4.5, FR: 8.0, EU: 7.0 }[region];
  const values = new Map<string, number>();
  for (let month = new Date("2014-01-01T00:00:00Z"); month.toISOString() <= last; month.setUTCMonth(month.getUTCMonth() + 1)) {
    const i = values.size;
    values.set(month.toISOString().slice(0, 10), Math.round((base + 0.6 * Math.sin(i / 9)) * 10) / 10);
  }
  return values;
}

export const SAVED_VALUES = {
  // Latest October 2026; a year before, 4.1.
  US: (() => {
    const v = monthlyValues("US", "2026-10-01");
    v.set("2020-04-01", 14.8);
    v.set("2025-10-01", 4.1);
    v.set("2026-10-01", 4.4);
    return v;
  })(),
  // Latest September 2026; a year before, 7.6. Mid-2019 is missing.
  FR: (() => {
    const v = monthlyValues("FR", "2026-09-01");
    v.delete("2019-06-01");
    v.delete("2019-07-01");
    v.set("2025-09-01", 7.6);
    v.set("2026-09-01", 7.7);
    return v;
  })(),
  // Latest September 2026; a year before, 6.0.
  EU: (() => {
    const v = monthlyValues("EU", "2026-09-01");
    v.set("2025-09-01", 6.0);
    v.set("2026-09-01", 5.9);
    return v;
  })(),
};

/** When Spock last checked each Series successfully: 23:30 in Paris. */
export const LAST_CHECKED = {
  US: "2026-11-30T22:30:00Z",
  FR: "2026-11-29T22:30:00Z",
  EU: "2026-11-30T22:30:00Z",
};

/** A monthly or quarterly path ending on `last`, every value `value`. */
function flatValues(first: string, last: string, monthsApart: number, value: number): Map<string, number> {
  const values = new Map<string, number>();
  for (let period = new Date(`${first}T00:00:00Z`); period.toISOString().slice(0, 10) <= last; period.setUTCMonth(period.getUTCMonth() + monthsApart)) {
    values.set(period.toISOString().slice(0, 10), value);
  }
  return values;
}

/** The first quarter of labour productivity per hour in each Region: the EU's comes last. */
const PRODUCTIVITY_STARTS = { US: "1947-01-01", FR: "1980-01-01", EU: "1995-01-01" };

/** Labour productivity in the United States, Q3 2026: 10% above every quarter before it, as France and the EU stay flat. */
const PRODUCTIVITY_LATEST_US = 127.82;

/**
 * Other Series with saved values, found by their Publisher's code and options (ids differ between databases).
 * - The number of unemployed people in the United States: a supporting Series, never shown (spec #71, story 52).
 * - Business failures in France, both quarterly (latest Q2 2026) and monthly (latest Sep 2026): the card shows the quarterly one.
 * - Real household consumption in the United States, monthly (entered first, latest Oct 2026) and quarterly (latest Q3 2026).
 * - Labour productivity per hour, quarterly to Q3 2026, starting at a different date in each Region (PRODUCTIVITY_STARTS).
 * - Real compensation per hour in the United States, quarterly from Q1 2014 to Q3 2026 (REAL_PAY_US).
 * - Total employment, in thousand people at very different sizes: monthly in the United States (latest Oct 2026,
 *   TOTAL_EMPLOYMENT_LATEST_US), quarterly in France and the EU.
 * - Hyperscaler spending and the revenue of two AI model companies, worldwide (W9; issue #86): the seven hyperscalers
 *   add up to their total in every quarter to Q3 2026, and four of them have reported Q4 2026, so it has no total yet.
 * - France's number of unemployed people, monthly to Oct 2026 (W5).
 * - Youth unemployment in the United States, monthly to Oct 2026 (YOUTH_UNEMPLOYMENT_US).
 * - Job openings: the rate in every Region, monthly in the United States and quarterly in France and the EU
 *   (JOB_OPENINGS_LATEST), and one industry group in France (JOB_OPENINGS_FR_PUBLISHING_LATEST). The counts W5 uses,
 *   in the United States and France.
 * - Lending standards and household arrears in the United States, quarterly, and household arrears in the EU,
 *   yearly (W7's Pattern chart).
 * - Software developers, yearly, and the saving rate, monthly, in the United States (W2's and W6's Pattern charts).
 * - Income inequality, yearly to 2025, on the 0-to-100 scale in every Region (issue #132).
 * - Consumer confidence in France and the EU, below zero, and unemployment expectations in every Region, monthly
 *   to Nov 2026 (issue #132). France's confidence was −25.2 a year before.
 * - Labour share of income: quarterly to Q3 2026 in the United States; yearly in France and the EU, where it stopped
 *   in 2019 and 2021, both before a 5-year period starts (issue #147). France's was 62.9 a year before.
 * - Data-centre construction in the United States, monthly from Jun to Oct 2026, and lending standards in the EU,
 *   quarterly from Q1 to Q3 2026 and below zero at first: both too short for a change over a year (issue #134).
 * - Financial stress in the EU, daily, stopped on 28 Jun 2019, with no value exactly a year before (issue #147).
 */
/** A path from January 2014 that grows by `step` each period. */
function risingValues(last: string, monthsApart: number, first: number, step: number): Map<string, number> {
  const values = new Map<string, number>();
  for (const [period] of flatValues("2014-01-01", last, monthsApart, 0)) values.set(period, first + step * values.size);
  return values;
}

/** The United States' latest real compensation per hour, Q3 2026 (an index, 2017 = 100). */
export const REAL_PAY_LATEST_US = "112.4";

/** The United States' latest total employment, Oct 2026, in thousand people. */
export const TOTAL_EMPLOYMENT_LATEST_US = "165,300";

/**
 * Job openings at Eurostat (issues #85 and #214), quarterly to Q3 2026: the rate in France and the EU, the rate of
 * one industry group the United States does not have, "publishing, broadcasting and content", and the count W5 uses.
 */
const JOB_OPENINGS_EUROSTAT = {
  rateFrance: { geo: "FR", s_adj: "SA", indic_em: "JVR", sizeclas: "TOTAL", nace_r2_1: "B-T" },
  rateEu: { geo: "EU27_2020", s_adj: "SA", indic_em: "JVR", sizeclas: "TOTAL", nace_r2_1: "B-T" },
  publishingFrance: { geo: "FR", s_adj: "NSA", indic_em: "JVR", sizeclas: "TOTAL", nace_r2_1: "J" },
  countFrance: { geo: "FR", s_adj: "NSA", indic_em: "JOBVAC", sizeclas: "TOTAL", nace_r2_1: "B-T" },
};

/** Each Region's latest job openings, in percent of jobs. */
export const JOB_OPENINGS_LATEST = { US: 4.6, FR: 2.4, EU: 1.9 };

/** France's latest job openings in publishing, broadcasting and content, Q3 2026, in percent of jobs. */
export const JOB_OPENINGS_FR_PUBLISHING_LATEST = 1.7;

/** The same values, the last one replaced by `last`. */
function endingOn(values: Map<string, number>, last: number): Map<string, number> {
  const latest = [...values.keys()].at(-1);
  if (latest) values.set(latest, last);
  return values;
}

/** Real compensation per hour in the United States: 100 from Q1 2014, then REAL_PAY_LATEST_US in Q3 2026. */
const REAL_PAY_US = (() => {
  const values = flatValues("2014-01-01", "2026-07-01", 3, 100);
  values.set("2026-07-01", 112.4);
  return values;
})();

/** Youth unemployment in the United States (W4): monthly to Oct 2026, ending on 9.3%. */
const YOUTH_UNEMPLOYMENT_US = (() => {
  const values = flatValues("2014-01-01", "2026-10-01", 1, 8.5);
  values.set("2026-10-01", 9.3);
  return values;
})();

const PROPERTY = "PaymentsToAcquirePropertyPlantAndEquipment";
const PRODUCTIVE_ASSETS = "PaymentsToAcquireProductiveAssets";

/**
 * Each hyperscaler's spending, in million dollars: every quarter before Q3 2026 (50,000 in all), Q3 2026 (150,000 in
 * all), and Q4 2026 for the four that have reported it.
 */
const HYPERSCALERS: { code: string; cik: string; before: number; latest: number; nextQuarter?: number }[] = [
  { code: PROPERTY, cik: "789019", before: 12_000, latest: 40_000, nextQuarter: 42_000 }, // Microsoft
  { code: PROPERTY, cik: "1652044", before: 11_000, latest: 35_000 }, // Alphabet
  { code: PRODUCTIVE_ASSETS, cik: "1018724", before: 16_000, latest: 45_000 }, // Amazon
  { code: PROPERTY, cik: "1326801", before: 7_000, latest: 20_000, nextQuarter: 21_000 }, // Meta
  { code: PROPERTY, cik: "1341439", before: 2_500, latest: 6_000, nextQuarter: 6_500 }, // Oracle
  { code: PROPERTY, cik: "1769628", before: 1_000, latest: 3_000 }, // CoreWeave
  { code: PRODUCTIVE_ASSETS, cik: "1045810", before: 500, latest: 1_000, nextQuarter: 1_200 }, // Nvidia
];

const OTHER_SERIES: { code: string; options: Record<string, string | number>; values: Map<string, number> }[] = [
  { code: "UNEMPLOY", options: {}, values: flatValues("2014-01-01", "2026-10-01", 1, 6912) },
  {
    code: "sts_rb_q",
    options: { geo: "FR", unit: "I21", s_adj: "SCA", nace_r2: "B-S_X_O_S94", indic_bt: "BKRT" },
    values: flatValues("2015-01-01", "2026-04-01", 3, 131.4),
  },
  {
    code: "sts_rb_m",
    options: { geo: "FR", unit: "I21", s_adj: "SCA", nace_r2: "B-S_X_O_S94", indic_bt: "BKRT" },
    values: flatValues("2015-01-01", "2026-09-01", 1, 128.9),
  },
  { code: "PCEC96", options: {}, values: flatValues("2014-01-01", "2026-10-01", 1, 16_990.1) },
  { code: "PCECC96", options: {}, values: flatValues("2014-01-01", "2026-07-01", 3, 16_960.654) },
  { code: "OPHNFB", options: {}, values: endingOn(flatValues(PRODUCTIVITY_STARTS.US, "2026-07-01", 3, 116.2), PRODUCTIVITY_LATEST_US) },
  {
    code: "namq_10_lp_ulc",
    options: { geo: "FR", unit: "I20", s_adj: "SCA", na_item: "RLPR_HW" },
    values: flatValues(PRODUCTIVITY_STARTS.FR, "2026-07-01", 3, 101.3),
  },
  {
    code: "namq_10_lp_ulc",
    options: { geo: "EU27_2020", unit: "I20", s_adj: "SCA", na_item: "RLPR_HW" },
    values: flatValues(PRODUCTIVITY_STARTS.EU, "2026-07-01", 3, 103.8),
  },
  { code: "COMPRNFB", options: {}, values: REAL_PAY_US },
  { code: "PAYEMS", options: {}, values: risingValues("2026-10-01", 1, 150_000, 100) },
  {
    code: "namq_10_pe",
    options: { unit: "THS_PER", s_adj: "SA", na_item: "EMP_DC", geo: "FR" },
    values: risingValues("2026-07-01", 3, 28_000, 30),
  },
  {
    code: "namq_10_pe",
    options: { unit: "THS_PER", s_adj: "SCA", na_item: "EMP_DC", geo: "EU27_2020" },
    values: risingValues("2026-07-01", 3, 210_000, 300),
  },
  { code: "JTSJOL", options: {}, values: flatValues("2014-01-01", "2026-10-01", 1, 7_200) },
  { code: "LNS14024887", options: {}, values: YOUTH_UNEMPLOYMENT_US },
  // France's unemployed people, monthly to Oct 2026: Q3 2026 averages 2,700 thousand, and Q4 2026 has one month only.
  {
    code: "une_rt_m",
    options: { age: "TOTAL", geo: "FR", sex: "T", unit: "THS_PER", s_adj: "SA" },
    values: (() => {
      const values = flatValues("2014-01-01", "2026-10-01", 1, 2_250);
      values.set("2026-07-01", 2_600);
      values.set("2026-08-01", 2_700);
      values.set("2026-09-01", 2_800);
      return values;
    })(),
  },
  // W9's worldwide figures: hyperscaler spending from Q1 2024, and revenue of AI model companies, Anthropic's
  // from Q1 2025 only, so their total starts in Q1 2025. All quarterly to Q3 2026.
  { code: "hyperscaler_total", options: {}, values: endingOn(flatValues("2024-01-01", "2026-07-01", 3, 50_000), 150_000) },
  ...HYPERSCALERS.map(({ code, cik, before, latest, nextQuarter }) => ({
    code,
    options: { cik },
    values: new Map([
      ...endingOn(flatValues("2024-01-01", "2026-07-01", 3, before), latest),
      ...(nextQuarter ? ([["2026-10-01", nextQuarter]] as const) : []),
    ]),
  })),
  {
    code: "RevenueFromContractWithCustomerExcludingAssessedTax",
    options: { cik: "2130357" },
    values: endingOn(flatValues("2025-01-01", "2026-07-01", 3, 1_000), 9_000),
  },
  {
    code: "RevenueFromContractWithCustomerExcludingAssessedTax",
    options: { cik: "1769628" },
    values: endingOn(flatValues("2024-01-01", "2026-07-01", 3, 1_000), 3_000),
  },
  // W7 in the United States (issue #157): lending standards flat at 5% from 2000, then 40% in Q3 2026, outside
  // their Usual range the tighter way; household arrears flat, on the usual side.
  { code: "DRTSCILM", options: {}, values: endingOn(flatValues("2000-01-01", "2026-07-01", 3, 5), 40) },
  { code: "DRCCLACBS", options: {}, values: flatValues("2000-01-01", "2026-07-01", 3, 3) },
  // Household arrears in the EU, yearly to 2025: each cell spans a whole year (issue #157). France has none,
  // so its Data dashboard card says No data for FR.
  {
    code: "ilc_mdes08",
    options: { geo: "EU27_2020", unit: "PC", hhcomp: "TOTAL", rskpovth: "TOTAL" },
    values: flatValues("2005-01-01", "2025-01-01", 12, 9),
  },
  // W2 and W6 in the United States (issue #185): software developers, yearly to 2025, and the saving rate, monthly.
  { code: "OEWS", options: { soc: "15-1252" }, values: flatValues("2012-01-01", "2025-01-01", 12, 1_600_000) },
  { code: "PSAVERT", options: {}, values: flatValues("2014-01-01", "2026-10-01", 1, 4.5) },
  { code: "GINIALLRH", options: { multiplied_by: 100 }, values: endingOn(flatValues("1967-01-01", "2025-01-01", 12, 48.5), 49) },
  { code: "ilc_di12", options: { age: "TOTAL", geo: "FR", statinfo: "GINI_HND" }, values: flatValues("2004-01-01", "2025-01-01", 12, 30.4) },
  {
    code: "ilc_di12",
    options: { age: "TOTAL", geo: "EU27_2020", statinfo: "GINI_HND" },
    values: flatValues("2010-01-01", "2025-01-01", 12, 29.2),
  },
  {
    code: "ei_bsco_m",
    options: { geo: "FR", unit: "BAL", indic: "BS-CSMCI", s_adj: "SA" },
    values: endingOn(flatValues("2014-01-01", "2026-11-01", 1, -25.2), -20.2),
  },
  {
    code: "ei_bsco_m",
    options: { geo: "EU27_2020", unit: "BAL", indic: "BS-CSMCI", s_adj: "SA" },
    values: endingOn(flatValues("2014-01-01", "2026-11-01", 1, -10.4), -16.5),
  },
  {
    code: "ei_bsco_m",
    options: { geo: "FR", unit: "BAL", indic: "BS-UE-NY", s_adj: "SA" },
    values: endingOn(flatValues("2014-01-01", "2026-11-01", 1, 30), 35.4),
  },
  {
    code: "ei_bsco_m",
    options: { geo: "EU27_2020", unit: "BAL", indic: "BS-UE-NY", s_adj: "SA" },
    values: endingOn(flatValues("2014-01-01", "2026-11-01", 1, 20), 25.8),
  },
  {
    code: "SCE",
    options: {
      file: "frbny-sce-data.xlsx",
      sheet: "Unemployment Expectations",
      column: "Mean probability that the U.S. unemployment rate will be higher one year from now",
    },
    values: endingOn(flatValues("2014-01-01", "2026-11-01", 1, 38), 41.843),
  },
  { code: "CISS", options: { key: "D.U2.Z0Z.4F.EC.SS_CIN.IDX" }, values: new Map([["2018-06-27", 0.1], ["2018-06-29", 0.3], ["2019-06-28", 0.2]]) },
  {
    code: "privsatime.xlsx",
    options: {
      unit: "Millions of dollars",
      title: "Value of Private Construction Put in Place - Seasonally Adjusted Annual Rate",
      column: "Data center",
    },
    values: flatValues("2026-06-01", "2026-10-01", 1, 41_000),
  },
  {
    code: "BLS",
    options: { key: "Q.U2.ALL.O.E.Z.B3.ST.S.WFNET" },
    values: new Map([["2026-01-01", -2], ["2026-04-01", 3], ["2026-07-01", 4]]),
  },
  { code: "PRS85006173", options: {}, values: flatValues("2005-01-01", "2026-07-01", 3, 98.2) },
  {
    code: "ALCD2",
    options: { freq: "A", unit: "0", dataset: "AMECO_CHAPTER07-06", ref_area: "FRA", reference: "0", agg_method: "0", transformation: "1" },
    values: endingOn(flatValues("2005-01-01", "2019-01-01", 12, 62.9), 63.4),
  },
  {
    code: "ALCD2",
    options: { freq: "A", unit: "0", dataset: "AMECO_CHAPTER07-06", ref_area: "EU27", reference: "0", agg_method: "0", transformation: "1" },
    values: flatValues("2005-01-01", "2021-01-01", 12, 61.7),
  },
  { code: "JTSJOR", options: {}, values: endingOn(flatValues("2014-01-01", "2026-10-01", 1, 4.4), JOB_OPENINGS_LATEST.US) },
  {
    code: "jvs_q_r21",
    options: JOB_OPENINGS_EUROSTAT.rateFrance,
    values: endingOn(flatValues("2014-01-01", "2026-07-01", 3, 2.3), JOB_OPENINGS_LATEST.FR),
  },
  {
    code: "jvs_q_r21",
    options: JOB_OPENINGS_EUROSTAT.rateEu,
    values: endingOn(flatValues("2014-01-01", "2026-07-01", 3, 2), JOB_OPENINGS_LATEST.EU),
  },
  { code: "jvs_q_r21", options: JOB_OPENINGS_EUROSTAT.countFrance, values: flatValues("2014-01-01", "2026-07-01", 3, 350_000) },
  {
    code: "jvs_q_r21",
    options: JOB_OPENINGS_EUROSTAT.publishingFrance,
    values: flatValues("2014-01-01", "2026-07-01", 3, JOB_OPENINGS_FR_PUBLISHING_LATEST),
  },
];

/**
 * The share of firms using AI, in percent of firms in every Region (issue #80): every two weeks in the
 * United States, from the Census Bureau (latest 16 Nov 2026, AI_USE_LATEST_US), yearly in France and the EU.
 */
const AI_USE_VALUES: Record<"US" | "FR" | "EU", Map<string, number>> = {
  US: (() => {
    const values = new Map<string, number>();
    for (let day = new Date("2023-09-11T00:00:00Z"); day.toISOString() <= "2026-11-16"; day.setUTCDate(day.getUTCDate() + 14)) {
      values.set(day.toISOString().slice(0, 10), Math.round((4 + 0.25 * values.size) * 10) / 10);
    }
    values.set("2026-11-16", 24.6);
    return values;
  })(),
  FR: new Map([["2021-01-01", 6.0], ["2023-01-01", 6.0], ["2024-01-01", 9.9], ["2025-01-01", 13.0]]),
  EU: new Map([["2021-01-01", 7.6], ["2023-01-01", 8.0], ["2024-01-01", 13.5], ["2025-01-01", 18.0]]),
};

/** The United States' latest share of firms using AI, as a Visitor reads it. */
export const AI_USE_LATEST_US = "24.6 percent of firms";

/**
 * Indicators whose Series are all "coming soon" while the tests run: output of the information and communication
 * industry, and a company Indicator, the profitability of AI model companies (issue #86).
 */
const COMING_SOON_INDICATORS = [24, 26];

/** Real compensation per hour: its French and EU Series are "coming soon" while the tests run (issue #81). */
const REAL_PAY_PER_HOUR = 8;

/**
 * France's business failures (the quarterly Series the card draws): its checks have failed every night since
 * 26 Nov 2026, 8 days before its last check, and its last new value came on 15 Oct 2026 (issue #81).
 */
const FAILING_SERIES = {
  code: "sts_rb_q",
  options: { geo: "FR", unit: "I21", s_adj: "SCA", nace_r2: "B-S_X_O_S94", indic_bt: "BKRT" },
  lastNewValueAt: "2026-10-15T21:30:00Z",
  failingSince: "2026-11-26T22:30:00Z",
  lastCheckedAt: "2026-12-04T22:30:00Z",
};

/** The day France's business failures last brought a new value, as a Visitor reads it. */
export const FAILING_NOT_UPDATED_SINCE = "15 Oct 2026";

/**
 * Breaks on the unemployment rate (issue #82), each in the 10 years shown by default: in France a major one,
 * which charts show, and a minor one, which they never show; in the EU a minor one only.
 */
export const BREAKS = {
  major: {
    region: "FR",
    period: "2021-01-01",
    explanation: "The survey follows new EU rules from this month, which changed how people are counted as unemployed",
  },
  minor: { region: "FR", period: "2023-01-01", explanation: "Eurostat marks a break in the series here" },
  minorOnly: { region: "EU", period: "2021-01-01", explanation: "Eurostat marks a break in the series here" },
} as const;

/** The major Break's date, as a Visitor reads it. */
export const MAJOR_BREAK_DATE = "Jan 2021";

/** When the checks last ran: 23:30 in Paris on 4 Dec 2026, the night before TODAY. */
export const CHECKS_RAN_AT = "2026-12-04T22:30:00Z";

/** The day the checks last ran, as a Visitor reads it. */
export const CHECKS_RAN_ON = "4 Dec 2026";

/**
 * Known findings of the checks (issue #152), by Watched relationship and Region; a null Region is worldwide.
 * Each subject has a check status, except those meant to read "Not checked yet".
 */
const CHECK_STATUSES: {
  kind: "divergence" | "pattern";
  number: number;
  region: string | null;
  /** W8 only: the Region compared with `region`. */
  comparedRegion?: string;
  status: string;
}[] = [
  { kind: "divergence", number: 1, region: "US", status: "checked" },
  { kind: "divergence", number: 1, region: "FR", status: "missing_data" },
  { kind: "divergence", number: 1, region: "EU", status: "missing_data" },
  { kind: "divergence", number: 4, region: "US", status: "checked" },
  { kind: "divergence", number: 4, region: "FR", status: "checked" },
  { kind: "divergence", number: 4, region: "EU", status: "too_little_history" },
  { kind: "pattern", number: 6, region: "US", status: "checked" },
  { kind: "pattern", number: 6, region: "FR", status: "checked" },
  // W8 compares each pair of Regions.
  { kind: "divergence", number: 8, region: "US", comparedRegion: "FR", status: "checked" },
  { kind: "divergence", number: 8, region: "US", comparedRegion: "EU", status: "checked" },
  { kind: "divergence", number: 8, region: "FR", comparedRegion: "EU", status: "checked" },
  // W9 uses worldwide figures only.
  { kind: "divergence", number: 9, region: null, status: "too_little_history" },
];

/** The factual sentences of the Open Divergences and Pattern below, worded as the checks word theirs (ADR 0007). */
export const W1_US_SENTENCE =
  "Productivity against real pay per hour, United States: up 3.1% over the year to 2026 Q2, for the second quarter in a row. A bigger rise than in 95% of the past since 1947. The largest since 2021 Q1.";
export const W4_FR_SENTENCE =
  "Youth unemployment rate minus unemployment rate, France: up 2.7 points over the year to March 2026, for the second month in a row. A bigger rise than in 95% of the past since 1983. The largest since September 2024.";
export const W6_US_SENTENCE =
  "Households' fears, saving, spending and income, United States: 2 of 4 Indicators pointing the same way in August 2026. Pointing the same way: household saving rate, up; real household consumption, down. Not pointing that way: consumer confidence and unemployment fears; real household disposable income.";

/** The sentences of the ended Divergences and Pattern below, each ending with why it ended, as the checks word it (ADR 0007). */
export const W4_US_ENDED_2025_SENTENCE =
  "Youth unemployment rate minus unemployment rate, United States: up 2.4 points over the year to January 2025, for the second month in a row. A bigger rise than in 95% of the past since 1948. The largest since April 2021. Ended in June 2025, after two releases back in its Usual range.";
export const W4_US_ENDED_2020_SENTENCE =
  "Youth unemployment rate minus unemployment rate, United States: up 6.1 points over the year to May 2020, for the second month in a row. A bigger rise than in 95% of the past since 1948. The largest since 1948. Ended in December 2020, after two releases back in its Usual range.";

export const W8_US_FR_SENTENCE =
  "Productivity, United States against France: up 3.6% over the year to 2026 Q2, for the second quarter in a row. A bigger rise than in 95% of the past since 1980. The largest since 2020 Q3.";
export const W8_US_EU_SENTENCE =
  "Productivity, United States against European Union: up 4.1% over the year to 2026 Q1, for the second quarter in a row. A bigger rise than in 95% of the past since 1995. The largest since 2020 Q3.";
export const W8_US_FR_ENDED_SENTENCE =
  "Productivity, United States against France: up 3.4% over the year to 2020 Q3, for the second quarter in a row. A bigger rise than in 95% of the past since 1980. The largest since 1980. Ended in 2021 Q2, after two releases back in its Usual range.";
/** What W6 in France said when it opened: one no longer met keeps its sentence, with a mark beside it. */
export const W6_FR_SENTENCE =
  "Households' fears, saving, spending and income, France: 2 of 4 Indicators pointing the same way in July 2026. Pointing the same way: household saving rate, up; real household consumption, down. Not pointing that way: consumer confidence and unemployment fears; real household disposable income.";
export const W6_US_ENDED_SENTENCE =
  "Households' fears, saving, spending and income, United States: 2 of 4 Indicators pointing the same way in February 2022. Pointing the same way: household saving rate, up; real household disposable income, down. Not pointing that way: consumer confidence and unemployment fears; real household consumption. Ended in January 2023, when fewer than 2 of its Indicators still pointed the same way.";
export const NO_LONGER_MET = "No longer met after the Revision of 5 December 2026";

/** The label of what the first run of the checks found, as the checks write it. */
export const FOUND_ON_FIRST_RUN = "Found on 4 December 2026, from today's figures";

/**
 * Divergences and Patterns, open or ended: W1 open in the United States since Apr 2026, W4 open in France
 * since Mar 2026 and ended in the United States in Dec 2020 and Jun 2025, W6 open in the United States since Aug 2026, and ended there in Jan 2023. W6 in
 * France opened in Jul 2026 but is no longer met after a Revision: it stays on record and is not open (ADR 0007).
 * W4 in France and its first one in the United States were found on the first run of the checks, so they carry
 * that label. W8's are between pairs of Regions: open between the United States and France since Apr 2026 and the
 * United States and the EU since Jan 2026, and one ended between the United States and France.
 */
const OPENINGS: {
  kind: "unusual_value" | "divergence" | "pattern";
  number: number;
  region: string;
  /** W8 only: the Region compared with `region`. */
  comparedRegion?: string;
  opened: string;
  ended: string | null;
  noLongerMetOn?: string;
  sentence?: string;
  foundOnFirstRun?: boolean;
}[] = [
  { kind: "divergence", number: 1, region: "US", opened: "2026-04-01", ended: null, sentence: W1_US_SENTENCE },
  { kind: "divergence", number: 4, region: "FR", opened: "2026-03-01", ended: null, sentence: W4_FR_SENTENCE, foundOnFirstRun: true },
  { kind: "divergence", number: 4, region: "US", opened: "2020-05-01", ended: "2020-12-01", sentence: W4_US_ENDED_2020_SENTENCE, foundOnFirstRun: true },
  { kind: "divergence", number: 4, region: "US", opened: "2025-01-01", ended: "2025-06-01", sentence: W4_US_ENDED_2025_SENTENCE },
  { kind: "pattern", number: 6, region: "US", opened: "2026-08-01", ended: null, sentence: W6_US_SENTENCE },
  { kind: "pattern", number: 6, region: "US", opened: "2022-02-01", ended: "2023-01-01", sentence: W6_US_ENDED_SENTENCE },
  { kind: "pattern", number: 6, region: "FR", opened: "2026-07-01", ended: null, sentence: W6_FR_SENTENCE, noLongerMetOn: "2026-12-05" },
  { kind: "pattern", number: 7, region: "FR", opened: "2026-06-01", ended: null },
  { kind: "divergence", number: 8, region: "US", comparedRegion: "FR", opened: "2026-04-01", ended: null, sentence: W8_US_FR_SENTENCE },
  { kind: "divergence", number: 8, region: "US", comparedRegion: "EU", opened: "2026-01-01", ended: null, sentence: W8_US_EU_SENTENCE },
  { kind: "divergence", number: 8, region: "US", comparedRegion: "FR", opened: "2020-07-01", ended: "2021-04-01", sentence: W8_US_FR_ENDED_SENTENCE },
];

/**
 * The Breadth of the Open Patterns, on each period it changed (#155): W6 in the United States has had one only; W7 in
 * France rose, and its latest was corrected after a Revision. The latest is not written last, since the order of the
 * rows says nothing of their dates.
 */
const BREADTHS = [
  { number: 6, region: "US", period: "2026-08-01", pointing: 2, outOf: 4, foundOn: "2026-12-04" },
  { number: 7, region: "FR", period: "2026-09-01", pointing: 4, outOf: 5, foundOn: "2026-12-04" },
  { number: 7, region: "FR", period: "2026-09-01", pointing: 5, outOf: 5, foundOn: "2026-12-03" },
  { number: 7, region: "FR", period: "2026-06-01", pointing: 3, outOf: 5, foundOn: "2026-12-04" },
];

/** The factual sentences of the Open Unusual values below, worded as the checks word theirs (ADR 0007). */
export const UNEMPLOYMENT_SENTENCE = {
  US: "Unemployment rate, United States: up 1.6 points over the year to September 2026, for the second month in a row. A bigger rise than in 95% of the past since 1948. The largest since April 2020.",
  FR: "Unemployment rate, France: up 1.1 points over the year to June 2026, for the second month in a row. A bigger rise than in 95% of the past since 1983. The largest since May 2021.",
  EU: "Unemployment rate, European Union: down 0.9 points over the year to August 2026, for the second month in a row. A bigger fall than in 95% of the past since 2000. The largest since March 2022.",
};
export const AI_USE_EU_SENTENCE =
  "Share of firms using AI, European Union: up 5.42 points over the year to 2024. A move of more than 5 points over a year, either way: rule set by the Owner. Based on a single yearly figure.";

/**
 * Open Unusual values with their full words, which the Data dashboard's banners show (issue #199) and the Insights
 * dashboard never does (ADR 0009): the unemployment rate in the three Regions, France's found on the first run of the
 * checks, and the share of firms using AI in the EU, a yearly figure. Written in no useful order, as a Region's place
 * in the banner is not the order of the rows.
 */
const OPEN_UNUSUAL_VALUES = [
  { indicator: 1, region: "EU", direction: "down", opened: "2026-08-01", sentence: UNEMPLOYMENT_SENTENCE.EU, foundOnFirstRun: false },
  { indicator: 1, region: "US", direction: "up", opened: "2026-09-01", sentence: UNEMPLOYMENT_SENTENCE.US, foundOnFirstRun: false },
  { indicator: 1, region: "FR", direction: "up", opened: "2026-06-01", sentence: UNEMPLOYMENT_SENTENCE.FR, foundOnFirstRun: true },
  { indicator: 22, region: "EU", direction: "up", opened: "2024-01-01", sentence: AI_USE_EU_SENTENCE, foundOnFirstRun: true },
];

/**
 * Unusual values in the direction their Pattern watches, which its chart counts (issues #157 and #185).
 * - W7 in the United States: lending standards tighter since Q3 2026, still open; household arrears up from Q2 2020
 *   to Q1 2021, ended; and up again from Q1 2026, but no longer met after a Revision, so not counted (ADR 0007).
 * - W2 in the United States, which needs 3 with AI-exposed occupations among them: 3 with them in Q3 and Q4 2024,
 *   then 3 without them from Q1 to Q3 2025.
 * - W6 in the United States, which needs 2: the saving rate in January 2019 and consumption in February 2019 take
 *   turns; both are open since Aug 2026, when its Pattern opened.
 */
const PATTERN_UNUSUAL_VALUES: {
  indicator: number;
  /** Null for worldwide figures. */
  region: "US" | null;
  direction: "up" | "down";
  opened: string;
  ended: string | null;
  noLongerMetOn?: string;
}[] = [
  { indicator: 17, region: "US", direction: "up", opened: "2026-07-01", ended: null },
  { indicator: 19, region: "US", direction: "up", opened: "2020-04-01", ended: "2021-01-01" },
  { indicator: 19, region: "US", direction: "up", opened: "2026-01-01", ended: null, noLongerMetOn: "2026-12-05" },
  { indicator: 5, region: "US", direction: "down", opened: "2024-01-01", ended: "2025-01-01" },
  { indicator: 20, region: null, direction: "up", opened: "2024-07-01", ended: "2025-10-01" },
  { indicator: 22, region: "US", direction: "up", opened: "2024-07-01", ended: "2025-10-01" },
  { indicator: 25, region: null, direction: "up", opened: "2025-01-01", ended: "2025-10-01" },
  { indicator: 13, region: "US", direction: "up", opened: "2019-01-01", ended: "2019-02-01" },
  { indicator: 12, region: "US", direction: "down", opened: "2019-02-01", ended: "2019-03-01" },
  { indicator: 13, region: "US", direction: "up", opened: "2026-08-01", ended: null },
  { indicator: 12, region: "US", direction: "down", opened: "2026-08-01", ended: null },
];

/** Loads the test database, and returns what puts it back as the Publisher tests expect it. */
export default async function loadTestDatabase(): Promise<() => Promise<void>> {
  let restoreStatuses: { id: number; status: string }[] = [];
  let addedBreaks: number[] = [];
  const sql = postgres(setting("SUPABASE_DB_URL"), { onnotice: () => {} });
  try {
    for (const { code, options, values } of OTHER_SERIES) {
      const [{ id }] = await sql<{ id: number }[]>`
        select id from public.series where publisher_series_code = ${code} and publisher_options = ${sql.json(options)}`;
      await sql`delete from public.series_values where series_id = ${id}`;
      await sql`insert into public.series_values ${sql(
        [...values].map(([period, value]) => ({ series_id: id, period, value, is_new: false })),
      )}`;
    }
    // Kept to be put back after the tests, whatever each Series' status is in this database.
    const statuses = await sql<{ id: number; status: string }[]>`
      select id, status from public.series
      where indicator_number in ${sql(COMING_SOON_INDICATORS)}
        or (indicator_number = ${REAL_PAY_PER_HOUR} and region_code in ('FR', 'EU'))`;
    await sql`update public.series set status = 'coming_soon' where id in ${sql(statuses.map((s) => s.id))}`;
    restoreStatuses = statuses;

    const [failing] = await sql<{ id: number }[]>`
      select id from public.series
      where publisher_series_code = ${FAILING_SERIES.code} and publisher_options = ${sql.json(FAILING_SERIES.options)}`;
    await sql`delete from public.series_checks where series_id = ${failing.id}`;
    // As the collection leaves it after more than a week of failed nights (spec #15).
    await sql`insert into public.series_checks
      (series_id, last_checked_at, last_success_at, last_new_value_at, consecutive_failed_nights, failing_since,
       problem, problem_since, not_updated_since)
      values (${failing.id}, ${FAILING_SERIES.lastCheckedAt}, ${FAILING_SERIES.lastNewValueAt}, ${FAILING_SERIES.lastNewValueAt},
        8, ${FAILING_SERIES.failingSince}, 'failing', ${FAILING_SERIES.failingSince}, ${FAILING_SERIES.lastNewValueAt})`;

    for (const [region, values] of Object.entries(AI_USE_VALUES)) {
      const [{ id }] = await sql<{ id: number }[]>`
        select id from public.series where indicator_number = 22 and region_code = ${region} and name is null`;
      await sql`delete from public.series_values where series_id = ${id}`;
      await sql`insert into public.series_values ${sql(
        [...values].map(([period, value]) => ({ series_id: id, period, value, is_new: false })),
      )}`;
    }

    for (const [region, { publisher_series_code, geo }] of Object.entries(UNEMPLOYMENT_SERIES)) {
      const [{ id }] = await sql<{ id: number }[]>`
        select id from public.series
        where indicator_number = 1 and region_code = ${region} and name is null
          and publisher_series_code = ${publisher_series_code}
          and (${geo}::text is null or publisher_options ->> 'geo' = ${geo})`;
      await sql`delete from public.series_values where series_id = ${id}`;
      await sql`delete from public.series_checks where series_id = ${id}`;
      const values = SAVED_VALUES[region as keyof typeof SAVED_VALUES];
      await sql`insert into public.series_values ${sql(
        [...values].map(([period, value]) => ({ series_id: id, period, value, is_new: false })),
      )}`;
      const checked = LAST_CHECKED[region as keyof typeof LAST_CHECKED];
      await sql`insert into public.series_checks (series_id, last_checked_at, last_success_at, last_new_value_at)
        values (${id}, ${checked}, ${checked}, ${checked})`;
    }

    for (const [kind, { region, period, explanation }] of Object.entries(BREAKS)) {
      const importance = kind === "major" ? "major" : "minor";
      const { publisher_series_code, geo } = UNEMPLOYMENT_SERIES[region];
      const [{ id }] = await sql<{ id: number }[]>`
        insert into public.breaks (series_id, period, importance, explanation)
        select id, ${period}, ${importance}, ${explanation} from public.series
        where indicator_number = 1 and region_code = ${region} and name is null
          and publisher_series_code = ${publisher_series_code} and publisher_options ->> 'geo' = ${geo}
        returning id`;
      addedBreaks.push(id);
    }

    // The Publisher tests empty these tables before each of theirs, so nothing needs putting back.
    await sql`truncate public.breadths, public.openings, public.check_status restart identity`;
    await sql`insert into public.check_status ${sql([
      ...CHECK_STATUSES.map(({ kind, number, region, comparedRegion, status }) => ({
        kind,
        indicator_number: null,
        watched_relationship_number: number,
        region_code: region,
        compared_region_code: comparedRegion ?? null,
        status,
        checked_at: CHECKS_RAN_AT,
      })),
      ...OPEN_UNUSUAL_VALUES.map(({ indicator, region }) => ({
        kind: "unusual_value",
        indicator_number: indicator,
        watched_relationship_number: null,
        region_code: region,
        compared_region_code: null,
        status: "checked",
        checked_at: CHECKS_RAN_AT,
      })),
    ])}`;
    const opening = (kind: string, region: string | null, opened: string, ended: string | null) => ({
      kind,
      region_code: region,
      // A Pattern has no direction or Usual range of its own: each of its Indicators has its own (#126).
      direction: kind === "pattern" ? null : "up",
      basis: kind === "pattern" ? null : "usual_range",
      opened_period: opened,
      found_on: "2026-12-04",
      found_on_first_run: false,
      label: null as string | null,
      ended_period: ended,
      based_on: sql.json([]),
      sentence: "A factual sentence.",
      no_longer_met_on: null as string | null,
      no_longer_met_mark: null as string | null,
    });
    await sql`insert into public.openings ${sql(
      OPENINGS.map(({ kind, number, region, comparedRegion, opened, ended, noLongerMetOn, sentence, foundOnFirstRun }) => ({
        ...opening(kind, region, opened, ended),
        compared_region_code: comparedRegion ?? null,
        ...(sentence && { sentence }),
        ...(foundOnFirstRun && { found_on_first_run: true, label: FOUND_ON_FIRST_RUN }),
        ...(noLongerMetOn && {
          no_longer_met_on: noLongerMetOn,
          no_longer_met_mark: NO_LONGER_MET,
        }),
        indicator_number: null,
        watched_relationship_number: number,
      })),
    )}`;
    for (const { number, region, period, pointing, outOf, foundOn } of BREADTHS) {
      await sql`insert into public.breadths (opening_id, period, pointing, out_of, found_on)
        select id, ${period}, ${pointing}, ${outOf}, ${foundOn} from public.openings
        where kind = 'pattern' and watched_relationship_number = ${number} and region_code = ${region}
          and ended_period is null and no_longer_met_on is null`;
    }
    await sql`insert into public.openings ${sql(
      OPEN_UNUSUAL_VALUES.map(({ indicator, region, direction, opened, sentence, foundOnFirstRun }) => ({
        ...opening("unusual_value", region, opened, null),
        direction,
        sentence,
        ...(foundOnFirstRun && { found_on_first_run: true, label: FOUND_ON_FIRST_RUN }),
        indicator_number: indicator,
        watched_relationship_number: null,
      })),
    )}`;
    await sql`insert into public.openings ${sql(
      PATTERN_UNUSUAL_VALUES.map(({ indicator, region, direction, opened, ended, noLongerMetOn }) => ({
        ...opening("unusual_value", region, opened, ended),
        direction,
        ...(noLongerMetOn && {
          no_longer_met_on: noLongerMetOn,
          no_longer_met_mark: NO_LONGER_MET,
        }),
        indicator_number: indicator,
        watched_relationship_number: null,
      })),
    )}`;
  } finally {
    await sql.end();
  }
  return async () => {
    const restore = postgres(setting("SUPABASE_DB_URL"), { onnotice: () => {} });
    try {
      for (const { id, status } of restoreStatuses) await restore`update public.series set status = ${status} where id = ${id}`;
      if (addedBreaks.length > 0) await restore`delete from public.breaks where id in ${restore(addedBreaks)}`;
    } finally {
      await restore.end();
    }
  };
}
