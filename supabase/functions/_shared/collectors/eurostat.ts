// Eurostat's dissemination API, which answers in JSON-stat 2.0. Docs:
// https://ec.europa.eu/eurostat/web/user-guides/data-browser/api-data-access/api-detailed-guidelines/api-statistics
import type { Collector } from "./collector.ts";
import { fetchJsonStatSeries } from "./json_stat.ts";

const DATA_URL = "https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/";

export const eurostatCollector: Collector = {
  // Eurostat publishes no limit, and needs no key.
  async collect(series, { fetch }) {
    const url = new URL(DATA_URL + encodeURIComponent(series.publisherSeriesCode));
    url.searchParams.set("format", "JSON");
    url.searchParams.set("lang", "EN");
    // One value for every option, so each answer holds one Series: small
    // enough to read well within the Edge Function's CPU limit, however
    // large the dataset.
    for (const [option, value] of Object.entries(series.publisherOptions)) url.searchParams.set(option, String(value));
    const { observations } = await fetchJsonStatSeries({ publisher: "Eurostat", url, timeDimension: "time" }, fetch);
    return observations;
  },
};
