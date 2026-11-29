// Eurostat's dissemination API, which answers in JSON-stat 2.0. Docs:
// https://ec.europa.eu/eurostat/web/user-guides/data-browser/api-data-access/api-detailed-guidelines/api-statistics
// https://json-stat.org/full/
import { type Collector, type Observation, PublisherError } from "./collector.ts";

const DATA_URL = "https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/";

interface JsonStatAnswer {
  id: string[];
  size: number[];
  dimension: Record<string, { category: { index: Record<string, number> } }>;
  /** By position in the table; a period with no value is left out, or null. */
  value: Record<string, number | null> | (number | null)[];
}

export const eurostatCollector: Collector = {
  // Eurostat publishes no limit, and needs no key.
  async collect(series, { fetch }) {
    const code = series.publisherSeriesCode;
    const url = new URL(DATA_URL + encodeURIComponent(code));
    url.searchParams.set("format", "JSON");
    url.searchParams.set("lang", "EN");
    // One value for every option, so each answer holds one Series: small
    // enough to read well within the Edge Function's CPU limit, however
    // large the dataset.
    for (const [option, value] of Object.entries(series.publisherOptions)) url.searchParams.set(option, String(value));

    let response: Response;
    try {
      response = await fetch(url);
    } catch (error) {
      throw new PublisherError(
        { kind: "publisher_unreachable" },
        `Eurostat could not be reached for ${code}: ${error instanceof Error ? error.message : error}`,
      );
    }
    const text = await response.text();
    if (!response.ok) {
      throw new PublisherError(
        { kind: "publisher_answered", status: response.status },
        `Eurostat answered ${response.status} for ${url.search}: ${text.slice(0, 300)}`,
      );
    }
    const observations = readAnswer(text);
    if (typeof observations === "string") {
      throw new PublisherError({ kind: "unexpected_answer" }, `Eurostat's answer for ${url.search} ${observations}.`);
    }
    return observations;
  },
};

/** The Series' values, or why the answer cannot be read. */
function readAnswer(text: string): Observation[] | string {
  let answer: Partial<JsonStatAnswer> | null;
  try {
    answer = JSON.parse(text);
  } catch {
    return "is not JSON";
  }
  const { id, size, dimension, value } = answer ?? {};
  if (
    !Array.isArray(id) || !Array.isArray(size) || id.length !== size.length || !dimension || !value ||
    typeof value !== "object" || id.at(-1) !== "time"
  ) {
    return "had an unexpected shape";
  }
  // Eurostat answers "200 OK" with no Series at all for a code it does not
  // know, and with several when an option is missing: both mean the
  // Series' options no longer pick exactly one Series.
  const optionsNotPickingOne = id.filter((d, k) => d !== "time" && size[k] !== 1);
  if (optionsNotPickingOne.length > 0) {
    return `held ${optionsNotPickingOne.map((d) => `${size[id.indexOf(d)]} ${d}`).join(", ")}, not 1`;
  }

  const periods: string[] = [];
  for (const [label, position] of Object.entries(dimension.time?.category?.index ?? {})) periods[position] = label;

  const observations: Observation[] = [];
  for (const [position, figure] of Object.entries(value)) {
    if (figure === null) continue;
    const period = periodStart(periods[Number(position)] ?? "");
    if (typeof figure !== "number" || !Number.isFinite(figure) || !period) return "had an unexpected shape";
    observations.push({ period, value: figure });
  }
  return observations.sort((a, b) => a.period.localeCompare(b.period));
}

/** First day of a Eurostat period: "2026-10" (month), "2026-Q3" (quarter) or "2025" (year). */
function periodStart(label: string): string | null {
  let match = label.match(/^(\d{4})-(\d{2})$/);
  if (match) return `${match[1]}-${match[2]}-01`;
  match = label.match(/^(\d{4})-Q([1-4])$/);
  if (match) return `${match[1]}-${String(Number(match[2]) * 3 - 2).padStart(2, "0")}-01`;
  match = label.match(/^(\d{4})$/);
  if (match) return `${match[1]}-01-01`;
  return null;
}
