// The European Commission's AMECO database, published on "Redisstat", the
// Commission's copy of Eurostat's dissemination platform: same Statistics
// API, answering in JSON-stat 2.0. Docs:
// https://economy-finance.ec.europa.eu/economic-research-and-databases/economic-databases/ameco-database/bulk-downloads-and-api-access_en
import { type Collector, PublisherError } from "./collector.ts";
import { fetchJsonStatSeries } from "./json_stat.ts";

const DATA_URL = "https://webgate.ec.europa.eu/ecfin/redisstat/api/dissemination/statistics/1.0/data/";

export const amecoCollector: Collector = {
  // AMECO publishes no limit, and needs no key.
  async collect(series, { fetch }) {
    // The publisher code is AMECO's variable (ALCD2); `dataset` is the
    // chapter holding it, and every other option picks one value of a
    // dimension, so the answer holds one Series.
    const { dataset, ...options } = series.publisherOptions;
    if (typeof dataset !== "string" || dataset === "") {
      throw new Error(`The AMECO Series ${series.publisherSeriesCode} has no dataset in its options.`);
    }
    const url = new URL(DATA_URL + encodeURIComponent(dataset));
    url.searchParams.set("format", "JSON");
    url.searchParams.set("lang", "EN");
    url.searchParams.set("item", series.publisherSeriesCode);
    for (const [option, value] of Object.entries(options)) url.searchParams.set(option, String(value));

    const { observations, updated } = await fetchJsonStatSeries(
      { publisher: "AMECO", url, timeDimension: "TIME_PERIOD" },
      fetch,
    );
    // AMECO's latest years are the Commission's forecasts, not figures:
    // Spock keeps only years that were over at AMECO's last update
    // (decision 20 of docs/research/starter-indicators.md).
    const firstForecast = firstForecastYear(updated);
    if (firstForecast === null) {
      throw new PublisherError(
        { kind: "unexpected_answer" },
        `AMECO's answer for ${series.publisherSeriesCode} does not say when it was updated (updated: ${updated}), ` +
          "so its forecasts cannot be told apart.",
      );
    }
    return observations.filter((o) => o.period < `${firstForecast}-01-01`);
  },
};

/**
 * The first year AMECO's answer only forecasts, from the date of its last
 * update; null when it gives no date. AMECO is updated with the Commission's
 * spring and autumn forecasts only, so a date before April is not a new
 * release but the autumn's figures put back online: they still forecast the
 * year that has just ended.
 */
function firstForecastYear(updated: string | undefined): number | null {
  const [, year, month] = String(updated).match(/^(\d{4})-(\d{2})-/) ?? [];
  if (!year) return null;
  return Number(month) >= 4 ? Number(year) : Number(year) - 1;
}
