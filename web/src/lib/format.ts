// How figures read on screen (spec #71, stories 17 to 22).

export type Frequency = "daily" | "every_two_weeks" | "weekly" | "monthly" | "quarterly" | "yearly";

// Written out, because locales disagree on short months ("Sep", "Sept").
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
// Spock's nights are in Paris, so the day a check happened is Paris's day.
const CHECKED_DAY = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "Europe/Paris",
});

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

/** "30 November 2026", the day Spock last checked a Series. */
export function formatCheckedOn(at: Date): string {
  return CHECKED_DAY.format(at);
}

/** Rates and percentages change in points; counts, money and indexes in per cent. */
export function isRate(unit: string): boolean {
  return unit === "percent" || unit.startsWith("percent ");
}

function formatNumber(value: number, decimals: number): string {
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

/** The change over a year: "+0.3 pts (1Y)" for rates, "+1.2% (1Y)" otherwise. */
export function formatChange(latest: number, yearBefore: number, unit: string, decimals: number): string {
  const [change, suffix] = isRate(unit)
    ? [latest - yearBefore, " pts"]
    : [((latest - yearBefore) / Math.abs(yearBefore)) * 100, "%"];
  const shown = formatNumber(Math.abs(change), isRate(unit) ? decimals : 1);
  // A change that rounds to zero has no sign.
  const sign = Number(shown.replaceAll(",", "")) === 0 ? "" : change > 0 ? "+" : "−";
  return `${sign}${shown}${suffix} (1Y)`;
}
