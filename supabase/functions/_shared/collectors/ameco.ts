// The European Commission's AMECO database, published on "Redisstat", the
// Commission's copy of Eurostat's dissemination platform: same Statistics
// API, answering in JSON-stat 2.0. Docs:
// https://economy-finance.ec.europa.eu/economic-research-and-databases/economic-databases/ameco-database/bulk-downloads-and-api-access_en
import type { Collector } from "./collector.ts";
import { fetchJsonStatSeries } from "./json_stat.ts";

const DATA_URL = "https://webgate.ec.europa.eu/ecfin/redisstat/api/dissemination/statistics/1.0/data/";

export const amecoCollector: Collector = {
  // AMECO publishes no limit, and needs no key.
  async collect(series, { fetch, now }) {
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

    const observations = await fetchJsonStatSeries({ publisher: "AMECO", url, timeDimension: "TIME_PERIOD" }, fetch);
    // AMECO's latest years are the Commission's forecasts, not figures:
    // Spock keeps only years before the current one, in Paris time
    // (decision 20 of docs/research/starter-indicators.md).
    const currentYear = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Paris", year: "numeric" }).format(now);
    return observations.filter((o) => o.period < `${currentYear}-01-01`);
  },
};
