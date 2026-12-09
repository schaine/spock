// BLS's data service (Public Data API, version 2), for the yearly OEWS
// survey's employment in AI-exposed occupations (ticket #32). Docs, read on
// 2026-12-09: https://www.bls.gov/developers/api_signature_v2.htm and
// https://www.bls.gov/developers/api_faqs.htm
//
// The service gives only the survey's latest year; the past years come from
// BLS's yearly files, read once (`bls_oews_history.ts`). A Series' values are
// both together, the service's winning for a year in both.
import { OEWS_HISTORY } from "./bls_oews_history.ts";
import { type Collector, type Observation, PublisherError } from "./collector.ts";

const DATA_URL = "https://api.bls.gov/publicAPI/v2/timeseries/data/";

/**
 * BLS's Series id for national, all-industry employment in an occupation:
 * survey `OE`, not seasonally adjusted `U`, nation `N`, area `0000000`,
 * all industries `000000`, the occupation code without its dash, data type
 * `01` (employment).
 */
const seriesIdOf = (soc: string) => `OEUN0000000000000${soc.replace("-", "")}01`;

/** One figure in BLS's answer. */
interface BlsFigure {
  year: string;
  period: string;
  value: string;
}

interface BlsAnswer {
  status: string;
  Results: { series: { seriesID: string; data: BlsFigure[] }[] };
}

export const blsCollector: Collector = {
  // https://www.bls.gov/developers/api_faqs.htm: 50 requests per 10 seconds.
  requestsPerMinute: 300,
  async collect(series, { fetch, secret, now }) {
    const key = secret("BLS_API_KEY");
    if (!key) throw new Error("The BLS_API_KEY setting is missing in Supabase.");
    const soc = String(series.publisherOptions.soc);
    const history = OEWS_HISTORY[soc];
    if (!history) throw new Error(`No OEWS history for the occupation ${soc}.`);
    const seriesId = seriesIdOf(soc);

    // The survey's estimates come out about a year after May: three years
    // always hold the latest one.
    const year = now.getUTCFullYear();
    let response: Response;
    try {
      response = await fetch(DATA_URL, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          seriesid: [seriesId],
          startyear: String(year - 2),
          endyear: String(year),
          registrationkey: key,
        }),
      });
    } catch {
      throw new PublisherError({ kind: "publisher_unreachable" }, `BLS could not be reached for ${seriesId}.`);
    }
    if (!response.ok) {
      await response.body?.cancel();
      throw new PublisherError(
        { kind: "publisher_answered", status: response.status },
        `BLS answered ${response.status} for ${seriesId}.`,
      );
    }
    const text = await response.text();
    const answer = readAnswer(text, seriesId);
    if (!answer) {
      // BLS says why it refused (such as its daily limit) in `message`; it never repeats the key.
      throw new PublisherError(
        { kind: "unexpected_answer" },
        `BLS's answer for ${seriesId} had an unexpected shape: ${text.slice(0, 300)}`,
      );
    }

    // `A01` is the survey's one figure of the year.
    const latest: Observation[] = answer
      .filter((d) => d.period === "A01")
      .map((d) => ({ period: `${d.year}-01-01`, value: Number(d.value) }));
    // BLS always has a latest year: none means the Series is no longer BLS's,
    // and the past years are never shown without it.
    if (latest.length === 0) {
      throw new PublisherError(
        { kind: "unexpected_answer" },
        `BLS gave no yearly value for ${seriesId} from ${year - 2} to ${year}.`,
      );
    }
    const byPeriod = new Map<string, number>(
      Object.entries(history).map(([y, value]) => [`${y}-01-01`, value]),
    );
    for (const o of latest) byPeriod.set(o.period, o.value);
    return [...byPeriod].sort(([a], [b]) => a.localeCompare(b)).map(([period, value]) => ({ period, value }));
  },
};

/** The Series' yearly figures in BLS's answer, or null when it is not the shape BLS documents. */
function readAnswer(text: string, seriesId: string): BlsFigure[] | null {
  let answer: Partial<BlsAnswer> | null;
  try {
    answer = JSON.parse(text);
  } catch {
    return null;
  }
  if (answer?.status !== "REQUEST_SUCCEEDED") return null;
  // BLS's docs show `Results` both as an object and as a list of objects.
  const results = Array.isArray(answer.Results) ? answer.Results : [answer.Results];
  const found = results.flatMap((r) => r?.series ?? []).find((s) => s?.seriesID === seriesId);
  if (!found || !Array.isArray(found.data)) return null;
  const wellFormed = found.data.every((d: BlsFigure) =>
    /^\d{4}$/.test(d?.year) && typeof d.period === "string" &&
    typeof d.value === "string" && d.value.trim() !== "" && Number.isFinite(Number(d.value))
  );
  return wellFormed ? found.data : null;
}
