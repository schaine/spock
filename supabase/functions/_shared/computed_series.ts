// Series computed by Spock from Publisher figures (spec #15, story 7). Each
// night the run collects every input's full history with its Publisher's
// collector and computes the Series again from them, so a new or revised
// input gives a new value or a Revision, stored and logged like any Series'.
import type { Observation } from "./collectors/collector.ts";

/** One input of a computed Series, as listed in its `computed_from`. */
export interface ComputedInput {
  /** Which part of the formula this input is, such as `hours`. */
  role: string;
  publisher: string;
  code: string;
  options: Record<string, unknown>;
}

/** Each input's values, by its role. */
export type InputValues = Record<string, Observation[]>;

/** The computation of each computed Series, by its `publisher_series_code`. */
export const computations: Record<string, (inputs: InputValues) => Observation[]> = {
  /**
   * Indicator 8 for France and the European Union: compensation of
   * employees (million euros) ÷ hours worked (thousand hours) ÷ price of
   * household consumption (current prices ÷ 2020 prices), in euros an hour
   * at 2020 prices. Rounded to the cent, which keeps tiny re-estimates of
   * far digits from showing as Revisions.
   */
  real_compensation_per_hour: (inputs) =>
    combine(
      inputs,
      ["compensation", "hours", "consumption_at_current_prices", "consumption_at_2020_prices"],
      ([compensation, hours, currentPrices, constantPrices]) =>
        Math.round((compensation * 1e6) / (hours * 1e3) / (currentPrices / constantPrices) * 100) / 100,
    ),
  /**
   * Indicator 20: the seven hyperscalers' capital spending added up, in
   * million dollars. A quarter appears only once all seven have reported
   * (decision 24), so the total never seems to drop because a company is
   * late. Rounded to the dollar, which keeps the sum's floating-point
   * leftovers from showing as Revisions.
   */
  hyperscaler_total: (inputs) =>
    combine(
      inputs,
      ["microsoft", "alphabet", "amazon", "meta", "oracle", "coreweave", "nvidia"],
      (companies) => Math.round(companies.reduce((sum, value) => sum + value, 0) * 1e6) / 1e6,
    ),
  /**
   * Indicator 26: an AI model company's operating income ÷ its revenue, as a
   * percentage of revenue. Rounded to a hundredth of a percent, which keeps
   * floating-point leftovers from showing as Revisions. A quarter without
   * revenue has no margin.
   */
  operating_margin: (inputs) =>
    combine(
      inputs,
      ["operating_income", "revenue"],
      ([operatingIncome, revenue]) => Math.round((operatingIncome / revenue) * 100 * 100) / 100,
    ),
};

/**
 * Applies `formula` to each period where every role has a value. A period
 * missing any input is left out, never filled in.
 */
function combine(
  inputs: InputValues,
  roles: string[],
  formula: (values: number[]) => number,
): Observation[] {
  const byRole = roles.map((role) => {
    const values = inputs[role];
    if (!values) throw new Error(`The computed Series has no input for ${role}.`);
    return new Map(values.map((o) => [o.period, o.value]));
  });
  const observations: Observation[] = [];
  for (const period of byRole[0].keys()) {
    const values = byRole.map((m) => m.get(period));
    if (values.some((v) => v === undefined)) continue;
    const value = formula(values as number[]);
    if (Number.isFinite(value)) observations.push({ period, value });
  }
  return observations.sort((a, b) => a.period.localeCompare(b.period));
}
