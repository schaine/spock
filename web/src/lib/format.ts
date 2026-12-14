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

/** Rates and percentages change in points; counts, money and indexes in per cent. */
function isRate(unit: string): boolean {
  return unit === "percent" || unit.startsWith("percent ");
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

const SCALES = ["thousand", "million", "billion", "trillion"];

/**
 * A large count or amount moved up the scale so its figure stays short (Owner, 2026-12-14):
 * 159,209 thousand people → 159.2 million people, 17,753,430 people → 17.8 million people,
 * 1,996,720.5 million euros → 2.0 trillion euros. Values under 1,000, rates and indexes stay as they are.
 */
export function shortFigure(value: number, unit: string, decimals: number): { value: number; unit: string; decimals: number } {
  if (unit === "percent" || unit.startsWith("percent ") || unit.startsWith("index") || /\(0 to \d+\)$/.test(unit)) {
    return { value, unit, decimals };
  }
  const [first, ...rest] = unit.split(" ");
  let step = SCALES.indexOf(first);
  // A bare count ("people", "job vacancies") starts below "thousand".
  let words = step === -1 ? unit : rest.join(" ");
  let shown = value;
  let moved = false;
  while (Math.abs(shown) >= 1000 && step < SCALES.length - 1) {
    shown /= 1000;
    step += 1;
    moved = true;
  }
  // A bare count under a million stays whole: "449,213 job vacancies" reads better than "449.2 thousand".
  if (!moved || SCALES[step] === "thousand") return { value, unit, decimals };
  if (!words) words = "";
  return { value: shown, unit: `${SCALES[step]}${words ? ` ${words}` : ""}`, decimals: 1 };
}

/** The words of a unit written after a number, or nothing when "%" says it. */
export function unitWords(unit: string): string | null {
  return unit === "percent" ? null : unit;
}

/** The change over a year: "+0.3 pts (1Y)" for rates, "+1.2% (1Y)" otherwise; a Region tile leaves out "(1Y)" (design D). */
export function formatChange(
  latest: number,
  yearBefore: number,
  unit: string,
  decimals: number,
  { withPeriod = true }: { withPeriod?: boolean } = {},
): string {
  const [change, suffix] = isRate(unit)
    ? [latest - yearBefore, " pts"]
    : [((latest - yearBefore) / Math.abs(yearBefore)) * 100, "%"];
  const shown = formatNumber(Math.abs(change), isRate(unit) ? decimals : 1);
  // A change that rounds to zero has no sign.
  const sign = Number(shown.replaceAll(",", "")) === 0 ? "" : change > 0 ? "+" : "−";
  return `${sign}${shown}${suffix}${withPeriod ? " (1Y)" : ""}`;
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
