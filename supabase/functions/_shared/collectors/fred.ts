// FRED, the St. Louis Fed's data service. Docs:
// https://fred.stlouisfed.org/docs/api/fred/series_observations.html
import { type Collector, PublisherError } from "./collector.ts";

const OBSERVATIONS_URL = "https://api.stlouisfed.org/fred/series/observations";

interface FredAnswer {
  observations: { date: string; value: string }[];
}

export const fredCollector: Collector = {
  // https://fred.stlouisfed.org/docs/api/fred/errors.html
  requestsPerMinute: 120,
  async collect(series, { fetch, secret }) {
    const key = secret("FRED_API_KEY");
    if (!key) throw new Error("The FRED_API_KEY setting is missing in Supabase.");

    const url = new URL(OBSERVATIONS_URL);
    url.searchParams.set("series_id", series.publisherSeriesCode);
    url.searchParams.set("api_key", key);
    url.searchParams.set("file_type", "json");

    let response: Response;
    try {
      response = await fetch(url);
    } catch {
      // Network errors name the URL, which holds the key: keep them out.
      throw new PublisherError(
        { kind: "publisher_unreachable" },
        `FRED could not be reached for ${series.publisherSeriesCode}.`,
      );
    }
    if (!response.ok) {
      await response.body?.cancel();
      // The URL holds the key: keep it out of the message.
      throw new PublisherError(
        { kind: "publisher_answered", status: response.status },
        `FRED answered ${response.status} for ${series.publisherSeriesCode}.`,
      );
    }
    const answer = readAnswer(await response.text());
    if (!answer) {
      throw new PublisherError(
        { kind: "unexpected_answer" },
        `FRED's answer for ${series.publisherSeriesCode} had an unexpected shape.`,
      );
    }
    const multipliedBy = Number(series.publisherOptions.multiplied_by ?? 1);
    // FRED writes "." for a period with no value.
    return answer.observations
      .filter((o) => o.value !== ".")
      .map((o) => ({ period: o.date, value: onScale(Number(o.value), multipliedBy) }));
  },
};

/**
 * A value moved to the scale the other Regions use (0.489 → 48.9). Rounded far beyond FRED's own digits,
 * which keeps floating-point leftovers (0.57 × 100 = 56.99999999999999) from showing as Revisions.
 */
function onScale(value: number, multipliedBy: number): number {
  return multipliedBy === 1 ? value : Number((value * multipliedBy).toPrecision(12));
}

/** FRED's answer, or null when it is not the shape FRED documents. */
function readAnswer(text: string): FredAnswer | null {
  let answer: unknown;
  try {
    answer = JSON.parse(text);
  } catch {
    return null;
  }
  const observations = (answer as Partial<FredAnswer> | null)?.observations;
  if (!Array.isArray(observations)) return null;
  const wellFormed = observations.every((o) =>
    typeof o?.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(o.date) &&
    typeof o.value === "string" && (o.value === "." || (o.value.trim() !== "" && Number.isFinite(Number(o.value))))
  );
  return wellFormed ? answer as FredAnswer : null;
}
