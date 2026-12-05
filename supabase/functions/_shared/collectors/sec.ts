// The SEC's EDGAR API, which republishes the figures companies tag in their
// filings (XBRL). Docs: https://www.sec.gov/os/accessing-edgar-data
//
// One figure of one company over time (`companyconcept`), not all its
// figures (`companyfacts`): a few dozen kilobytes instead of several
// megabytes, so seven companies read well within the Edge Function's CPU limit.
import { type Collector, type Observation, PublisherError } from "./collector.ts";

const CONCEPT_URL = "https://data.sec.gov/api/xbrl/companyconcept/";

/** One figure as filed: the period it covers, and when it was filed. */
interface Fact {
  start: string;
  end: string;
  /** In dollars. */
  val: number;
  filed: string;
}

export const secCollector: Collector = {
  // The SEC allows at most 10 requests a second.
  requestsPerMinute: 600,
  async collect(series, { fetch, secret }) {
    // The SEC asks every program to say who sends it, with a contact email
    // (decision 3: the Owner's, kept out of this repository).
    const contact = secret("SEC_CONTACT_EMAIL");
    if (!contact) throw new Error("The SEC_CONTACT_EMAIL setting is missing in Supabase.");
    const tag = series.publisherSeriesCode;
    const cik = series.publisherOptions.cik;
    if (typeof cik !== "string" || !/^\d{1,10}$/.test(cik)) {
      throw new Error(`The SEC Series ${tag} has no CIK in its options.`);
    }
    const cikLabel = `CIK ${cik}`;
    const url = `${CONCEPT_URL}CIK${cik.padStart(10, "0")}/us-gaap/${encodeURIComponent(tag)}.json`;

    let response: Response;
    try {
      response = await fetch(url, { headers: { "User-Agent": `Spock ${contact}` } });
    } catch (error) {
      throw new PublisherError(
        { kind: "publisher_unreachable" },
        `The SEC could not be reached for ${tag} of ${cikLabel}: ${error instanceof Error ? error.message : error}`,
      );
    }
    const text = await response.text();
    // Until a company's first report, the SEC has no such figure for it.
    if (response.status === 404 && series.awaitingFirstReport) return [];
    if (!response.ok) {
      // The SEC answers 404 for a figure the company never tagged, and 403 to
      // a program that does not say who it is.
      throw new PublisherError(
        { kind: "publisher_answered", status: response.status },
        `The SEC answered ${response.status} for ${tag} of ${cikLabel}: ${text.slice(0, 300)}`,
      );
    }
    const observations = readAnswer(text);
    if (typeof observations === "string") {
      throw new PublisherError(
        { kind: "unexpected_answer" },
        `The SEC's answer for ${tag} of ${cikLabel} ${observations}.`,
      );
    }
    return observations;
  },
};

/** Each quarter's value in million dollars, or why the answer cannot be read. */
function readAnswer(text: string): Observation[] | string {
  let answer: { units?: { USD?: unknown } } | null;
  try {
    answer = JSON.parse(text);
  } catch {
    return "is not JSON";
  }
  const facts = answer?.units?.USD;
  if (!Array.isArray(facts)) return "had no figures in dollars";
  const wellFormed = facts.every((f) =>
    isDate(f?.start) && isDate(f.end) && isDate(f.filed) && typeof f.val === "number" && Number.isFinite(f.val)
  );
  if (!wellFormed) return "had an unexpected shape";
  return quarters(facts as Fact[]);
}

const isDate = (value: unknown) => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value);

const daysBetween = (from: string, to: string) => (Date.parse(to) - Date.parse(from)) / 86_400_000;

/** About three months: 13 or 14 weeks, or three calendar months. */
const isAQuarter = (days: number) => days >= 80 && days <= 100;

/**
 * Each quarter alone, in million dollars, by the calendar quarter in which
 * it ends (decision 24). Filings give the quarter alone, the year so far, or
 * both; a quarter given only within the year so far is the difference
 * between two consecutive year-so-far figures (Q4: the year minus the first
 * nine months). A quarter that can be neither read nor worked out is left out.
 */
function quarters(facts: Fact[]): Observation[] | string {
  // Every filing repeats earlier periods, sometimes revised: the latest
  // filed is the company's latest figure.
  const latest = new Map<string, Fact>();
  for (const fact of facts) {
    const key = `${fact.start}/${fact.end}`;
    const earlier = latest.get(key);
    if (!earlier || fact.filed >= earlier.filed) latest.set(key, fact);
  }

  /** Quarter alone in dollars, by the day it ends. */
  const byEnd = new Map<string, number>();
  const byStart = Map.groupBy(latest.values(), (f) => f.start);
  for (const sameStart of byStart.values()) {
    sameStart.sort((a, b) => a.end.localeCompare(b.end));
    for (let k = 1; k < sameStart.length; k++) {
      const [before, after] = [sameStart[k - 1], sameStart[k]];
      if (isAQuarter(daysBetween(before.end, after.end))) byEnd.set(after.end, after.val - before.val);
    }
  }
  // A quarter the company files alone wins over one worked out.
  for (const fact of latest.values()) {
    if (isAQuarter(daysBetween(fact.start, fact.end))) byEnd.set(fact.end, fact.val);
  }

  const observations = new Map<string, Observation>();
  for (const [end, dollars] of byEnd) {
    const period = `${end.slice(0, 4)}-${
      String(Math.floor((Number(end.slice(5, 7)) - 1) / 3) * 3 + 1).padStart(2, "0")
    }-01`;
    // Two quarters ending in one calendar quarter cannot both count in it.
    if (observations.has(period)) return `gave two quarters ending in the calendar quarter starting ${period}`;
    observations.set(period, { period, value: dollars / 1e6 });
  }
  return [...observations.values()].sort((a, b) => a.period.localeCompare(b.period));
}
