// The ECB's data API, which answers in CSV. Docs:
// https://data.ecb.europa.eu/help/api/data
import { type Collector, type Observation, PublisherError } from "./collector.ts";

const DATA_URL = "https://data-api.ecb.europa.eu/service/data/";

export const ecbCollector: Collector = {
  // The ECB publishes no limit, and needs no key.
  async collect(series, { fetch }) {
    // The ECB calls the publisher code a "dataflow" (BLS, CISS); the key picks one Series in it.
    const dataflow = series.publisherSeriesCode;
    const key = series.publisherOptions.key;
    if (typeof key !== "string" || key === "") throw new Error(`The ECB Series ${dataflow} has no key in its options.`);
    const url = new URL(DATA_URL + encodeURIComponent(dataflow) + "/" + encodeURIComponent(key));
    url.searchParams.set("format", "csvdata");
    // Values only, without the ECB's notes on each one: about a third of the
    // size, so a daily Series' 12,000 values read well within the Edge
    // Function's CPU limit.
    url.searchParams.set("detail", "dataonly");

    let response: Response;
    try {
      response = await fetch(url);
    } catch (error) {
      throw new PublisherError(
        { kind: "publisher_unreachable" },
        `The ECB could not be reached for ${dataflow} ${key}: ${error instanceof Error ? error.message : error}`,
      );
    }
    const text = await response.text();
    if (!response.ok) {
      // The ECB answers 404 for a key it does not know.
      throw new PublisherError(
        { kind: "publisher_answered", status: response.status },
        `The ECB answered ${response.status} for ${dataflow} ${key}: ${text.slice(0, 300)}`,
      );
    }
    const observations = readAnswer(text, `${dataflow}.${key}`);
    if (typeof observations === "string") {
      throw new PublisherError(
        { kind: "unexpected_answer" },
        `The ECB's answer for ${dataflow} ${key} ${observations}.`,
      );
    }
    return observations;
  },
};

/** The Series' values, or why the answer cannot be read. */
function readAnswer(text: string, seriesKey: string): Observation[] | string {
  const [header, ...rows] = text.trimEnd().split(/\r?\n/);
  const columns = (header ?? "").split(",");
  const keyColumn = columns.indexOf("KEY");
  const periodColumn = columns.indexOf("TIME_PERIOD");
  const valueColumn = columns.indexOf("OBS_VALUE");
  if (keyColumn < 0 || periodColumn < 0 || valueColumn < 0) return "had an unexpected shape";

  const observations: Observation[] = [];
  for (const row of rows) {
    // With `detail=dataonly`, no cell holds a comma or quotes.
    const cells = row.split(",");
    if (cells.length !== columns.length) return "had an unexpected shape";
    // A key that picks several Series (a wildcard) would mix their values.
    if (cells[keyColumn] !== seriesKey) return `held the Series ${cells[keyColumn]}, not only ${seriesKey}`;
    const cell = cells[valueColumn];
    if (cell === "") continue;
    const value = Number(cell);
    const period = periodStart(cells[periodColumn]);
    if (!Number.isFinite(value) || !period) return "had an unexpected shape";
    observations.push({ period, value });
  }
  return observations.sort((a, b) => a.period.localeCompare(b.period));
}

/** First day of an ECB period: "2026-11-25" (day), "2026-10" (month) or "2026-Q3" (quarter). */
function periodStart(label: string): string | null {
  if (/^\d{4}-\d{2}-\d{2}$/.test(label)) return label;
  let match = label.match(/^(\d{4})-(\d{2})$/);
  if (match) return `${match[1]}-${match[2]}-01`;
  match = label.match(/^(\d{4})-Q([1-4])$/);
  if (match) return `${match[1]}-${String(Number(match[2]) * 3 - 2).padStart(2, "0")}-01`;
  return null;
}
