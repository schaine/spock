// Reading one Series from the Statistics API of Eurostat's dissemination
// platform, which answers in JSON-stat 2.0. Eurostat and the European
// Commission's AMECO database (on its "Redisstat" copy of that platform)
// both answer this way. Docs:
// https://ec.europa.eu/eurostat/web/user-guides/data-browser/api-data-access/api-detailed-guidelines/api-statistics
// https://economy-finance.ec.europa.eu/economic-research-and-databases/economic-databases/ameco-database/bulk-downloads-and-api-access_en
// https://json-stat.org/full/
import { type Observation, PublisherError } from "./collector.ts";

interface JsonStatAnswer {
  /** When the Publisher last updated the dataset, in its own time: "2026-11-24T11:29:51+0100". */
  updated?: string;
  id: string[];
  size: number[];
  dimension: Record<string, { category: { index: Record<string, number> } }>;
  /** By position in the table; a period with no value is left out, or null. */
  value: Record<string, number | null> | (number | null)[];
}

export interface JsonStatRequest {
  /** The Publisher's name, for its error messages: "Eurostat". */
  publisher: string;
  url: URL;
  /** The name the platform gives the time dimension: `time` at Eurostat, `TIME_PERIOD` at AMECO. */
  timeDimension: string;
}

/**
 * Where the European Commission sends every request to a service it has
 * closed for a while, with "200 OK" and a web page in place of the data
 * (AMECO, 23 December 2026 to 4 January 2027).
 */
const CLOSED_PAGE = "https://ec.europa.eu/temporaryshutdown";

export interface JsonStatSeries {
  observations: Observation[];
  /** When the Publisher says it last updated the dataset, if it does, such as "2026-11-24T11:29:51+0100". */
  updated?: string;
}

/** Every value of the one Series the request picks; throws a `PublisherError` when it cannot be read. */
export async function fetchJsonStatSeries(
  { publisher, url, timeDimension }: JsonStatRequest,
  fetch: typeof globalThis.fetch,
): Promise<JsonStatSeries> {
  const request = url.pathname.split("/").at(-1) + url.search;
  let response: Response;
  try {
    response = await fetch(url);
  } catch (error) {
    throw new PublisherError(
      { kind: "publisher_unreachable" },
      `${publisher} could not be reached for ${request}: ${error instanceof Error ? error.message : error}`,
    );
  }
  const text = await response.text();
  if (response.url.startsWith(CLOSED_PAGE)) {
    throw new PublisherError(
      { kind: "publisher_closed" },
      `${publisher} is temporarily closed: ${request} was sent on to ${response.url}.`,
    );
  }
  if (!response.ok) {
    throw new PublisherError(
      { kind: "publisher_answered", status: response.status },
      `${publisher} answered ${response.status} for ${request}: ${text.slice(0, 300)}`,
    );
  }
  const answer = readAnswer(text, timeDimension);
  if (typeof answer === "string") {
    throw new PublisherError({ kind: "unexpected_answer" }, `${publisher}'s answer for ${request} ${answer}.`);
  }
  return answer;
}

/** The Series' values, or why the answer cannot be read. */
function readAnswer(text: string, timeDimension: string): JsonStatSeries | string {
  let answer: Partial<JsonStatAnswer> | null;
  try {
    answer = JSON.parse(text);
  } catch {
    return "is not JSON";
  }
  const { id, size, dimension, value, updated } = answer ?? {};
  if (
    !Array.isArray(id) || !Array.isArray(size) || id.length !== size.length || !dimension || !value ||
    typeof value !== "object" || id.at(-1) !== timeDimension
  ) {
    return "had an unexpected shape";
  }
  // The platform answers "200 OK" with no Series at all for a code it does
  // not know, and with several when an option is missing: both mean the
  // Series' options no longer pick exactly one Series.
  const optionsNotPickingOne = id.filter((d, k) => d !== timeDimension && size[k] !== 1);
  if (optionsNotPickingOne.length > 0) {
    return `held ${optionsNotPickingOne.map((d) => `${size[id.indexOf(d)]} ${d}`).join(", ")}, not 1`;
  }

  const periods: string[] = [];
  for (const [label, position] of Object.entries(dimension[timeDimension]?.category?.index ?? {})) {
    periods[position] = label;
  }

  const observations: Observation[] = [];
  for (const [position, figure] of Object.entries(value)) {
    if (figure === null) continue;
    const period = periodStart(periods[Number(position)] ?? "");
    if (typeof figure !== "number" || !Number.isFinite(figure) || !period) return "had an unexpected shape";
    observations.push({ period, value: figure });
  }
  return { observations: observations.sort((a, b) => a.period.localeCompare(b.period)), updated };
}

/** First day of a period: "2026-10" (month), "2026-Q3" (quarter) or "2025" (year). */
function periodStart(label: string): string | null {
  let match = label.match(/^(\d{4})-(\d{2})$/);
  if (match) return `${match[1]}-${match[2]}-01`;
  match = label.match(/^(\d{4})-Q([1-4])$/);
  if (match) return `${match[1]}-${String(Number(match[2]) * 3 - 2).padStart(2, "0")}-01`;
  match = label.match(/^(\d{4})$/);
  if (match) return `${match[1]}-01-01`;
  return null;
}
