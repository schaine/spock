// How figures read on screen (spec #71, stories 17 to 22).

/** From the most frequent to the least. */
export const FREQUENCIES = ["daily", "weekly", "every_two_weeks", "monthly", "quarterly", "yearly"] as const;
export type Frequency = (typeof FREQUENCIES)[number];

// Written out, because locales disagree on short months ("Sep", "Sept").
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** A period in the words of its frequency: "Oct 2026", "Q3 2026", "2025", "30 Nov 2026". */
export function formatPeriod(period: Date, frequency: Frequency): string {
  switch (frequency) {
    case "monthly":
      return `${MONTHS[period.getUTCMonth()]} ${period.getUTCFullYear()}`;
    case "quarterly":
      return `Q${Math.floor(period.getUTCMonth() / 3) + 1} ${period.getUTCFullYear()}`;
    case "yearly":
      return String(period.getUTCFullYear());
    default:
      return `${period.getUTCDate()} ${MONTHS[period.getUTCMonth()]} ${period.getUTCFullYear()}`;
  }
}

/**
 * The unit of a survey balance: positive answers minus negative ones. It can be negative or zero, so it is
 * never divided by an earlier value: neither Rebased nor given a change in per cent (ADR 0008).
 */
export const BALANCE = "balance of answers";

/** Rates, percentages and survey balances change in points; counts, money and indexes in per cent. */
export function changesInPoints(unit: string): boolean {
  return unit === "percent" || unit.startsWith("percent ") || unit === BALANCE;
}

export function formatNumber(value: number, decimals: number): string {
  return new Intl.NumberFormat("en-GB", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(value);
}

/** A value in its real unit: "4.4%", "158,800 thousand people". */
export function formatValue(value: number, unit: string, decimals: number): string {
  if (unit === "percent") return `${formatNumber(value, decimals)}%`;
  return `${formatNumber(value, decimals)} ${unit}`;
}

/** A value as a number, with "%" for percentages and no other unit: "4.4%", "159,209". */
export function formatNumberIn(value: number, unit: string, decimals: number): string {
  return unit === "percent" ? `${formatNumber(value, decimals)}%` : formatNumber(value, decimals);
}

const SCALES = ["", "thousand", "million", "billion", "trillion"];

/** Short words for a unit, so a Region tile's description holds on one line (Owner, 2026-12-14). */
const SHORT_UNIT: Record<string, string> = {
  "chained 2017 dollars, annual rate": "2017 $/year",
  "dollars, annual rate": "$/year",
  "euros at 2020 prices": "€, 2020 prices",
  "euros per hour at 2020 prices": "€/hour, 2020 prices",
  "business bankruptcy filings": "filings",
  "business applications": "applications",
  "job vacancies": "vacancies",
  "Gini coefficient (0 to 100)": "Gini, 0 to 100",
  "index (0 to 1)": "scale, 0 to 1",
};

/** An index's unit, with its base year: "index (2017 = 100)", "index (2010 = 100), per person". */
const INDEX_UNIT = /^index \((\d{4}) = 100\)(?:, per person)?$/;

/** A Region tile's figure and the one line under it that says what the figure is. */
export interface TileFigure {
  figure: string;
  description: string;
}

/**
 * How a Region tile writes a latest value (option C, Owner 2026-12-14), so every tile has the same
 * shape: a short figure, then one line of plain words.
 * - One decimal, except on a scale from 0 to 1.
 * - Percentages say what they are a percentage of: "4.0%", "% of labour force".
 * - Indexes say how far they are from their base year: "122.3", "22% above 2017".
 * - Large counts and amounts move up the scale, one decimal: "159.2", "million people";
 *   people are always in millions, so the three Regions of a card read alike.
 */
export function tileFigure(value: number, unit: string, decimals: number, percentOf?: string): TileFigure {
  if (unit === "percent" || unit.startsWith("percent of ")) {
    const of = unit === "percent" ? undefined : `% of ${unit.slice("percent of ".length).replace(/^the /, "").replace(/ at factor cost$/, "")}`;
    return { figure: `${formatNumber(value, Math.min(decimals, 1))}%`, description: of ?? percentOf ?? "%" };
  }
  const index = unit.match(INDEX_UNIT);
  if (index) {
    const distance = Math.round(value - 100);
    const words = distance === 0 ? `Same as ${index[1]}` : `${Math.abs(distance)}% ${distance > 0 ? "above" : "below"} ${index[1]}`;
    // "Per head" does not fit on the line; the unit's full words show on hover.
    return { figure: formatNumber(value, 1), description: words };
  }
  const [first, ...rest] = unit.split(" ");
  const from = Math.max(SCALES.indexOf(first), 0);
  const base = from === 0 ? unit : rest.join(" ");
  let step = from;
  let shown = value;
  while ((Math.abs(shown) >= 1000 || (base === "people" && step < 2)) && step < SCALES.length - 1) {
    shown /= 1000;
    step += 1;
  }
  const words = SHORT_UNIT[base] ?? base;
  return {
    // One decimal, as on every tile; a scale from 0 to 1 keeps its own, or its figures would all read "0.0".
    figure: formatNumber(shown, step !== from ? 1 : /\(0 to 1\)$/.test(unit) ? decimals : Math.min(decimals, 1)),
    description: step === 0 ? words : `${SCALES[step]} ${words}`,
  };
}

/**
 * A real figure in a Rebased chart's tooltip, in one phrase, with the figure and words of a Region tile:
 * "159.2 million people", "62.1% of GDP", "122.3 (22% above 2017)".
 */
export function tileFigureInOneLine(value: number, unit: string, decimals: number, percentOf?: string): string {
  const { figure, description } = tileFigure(value, unit, decimals, percentOf);
  // The figure already ends with the "%" that starts the tile's description.
  if (description.startsWith("%")) return `${figure}${description.slice(1)}`;
  // The words are a second figure, so they would run into the first.
  return INDEX_UNIT.test(unit) ? `${figure} (${description})` : `${figure} ${description}`;
}

/** The words of a unit written after a number, or nothing when "%" says it. */
export function unitWords(unit: string): string | null {
  return unit === "percent" ? null : unit;
}

/** The change from a year before: in points, or in per cent; null in per cent of zero, which means nothing. */
export function changeOverAYear(value: number, yearBefore: number, inPoints: boolean): number | null {
  if (inPoints) return value - yearBefore;
  return yearBefore === 0 ? null : ((value - yearBefore) / Math.abs(yearBefore)) * 100;
}

/** A change as it reads: "+0.3 pts", "−1.2%"; one that rounds to zero has no sign. */
export function formatSigned(change: number, inPoints: boolean, decimals: number): string {
  const shown = formatNumber(Math.abs(change), inPoints ? decimals : 1);
  const sign = Number(shown.replaceAll(",", "")) === 0 ? "" : change > 0 ? "+" : "−";
  return `${sign}${shown}${inPoints ? " pts" : "%"}`;
}

/** The change over a year: "+0.3 pts (1Y)" for rates and survey balances, "+1.2% (1Y)" otherwise; a Region tile leaves out "(1Y)" (design D). */
export function formatChange(
  latest: number,
  yearBefore: number,
  unit: string,
  decimals: number,
  { withPeriod = true }: { withPeriod?: boolean } = {},
): string | null {
  const inPoints = changesInPoints(unit);
  const change = changeOverAYear(latest, yearBefore, inPoints);
  return change === null ? null : `${formatSigned(change, inPoints, decimals)}${withPeriod ? " (1Y)" : ""}`;
}

/** A moment as the day it was in Paris, where Spock's nightly checks run: "22 Nov 2026". */
export function formatDay(moment: Date): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Paris",
    year: "numeric",
    month: "numeric",
    day: "numeric",
  }).formatToParts(moment);
  const part = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  return `${part("day")} ${MONTHS[part("month") - 1]} ${part("year")}`;
}
