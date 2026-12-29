// What the Sources page says about each Indicator (spec #71, stories 57 to 65;
// issue #84): for every Series its Publisher, with a link to the Publisher's
// page for it, its unit, frequency and seasonal adjustment, where it starts,
// how Spock computes it, the documents it is entered from, and the major
// Breaks; read as any Visitor (ADR 0002).
import { formatDay, formatPeriod, type Frequency } from "@/lib/format";
import { REGIONS, type Region } from "@/lib/indicator-data";
import { NY_FED_SCE_URL } from "@/lib/ny-fed";
import { visitorDatabase } from "@/lib/supabase";

interface SourceDocument {
  label: string;
  title: string;
  link: string;
}

interface SeriesRow {
  id: number;
  indicator_number: number;
  region_code: Region | null;
  publisher_code: string;
  publisher_series_code: string;
  publisher_options: Record<string, unknown>;
  name: string | null;
  frequency: Frequency;
  unit: string;
  seasonally_adjusted: boolean;
  status: "active" | "coming_soon";
  computed_from: { publisher: string; code: string }[] | null;
  coverage: string | null;
  for_watched_relationships_only: boolean;
  series_checks: { last_success_at: string | null } | null;
  entered_from_document: SourceDocument | null;
  past_years_document: SourceDocument | null;
}

/** A link to the Publisher's own page for a Series. */
export interface PublisherLink {
  text: string;
  href: string;
}

export interface SeriesSource {
  id: number;
  /** Null for a Series tied to no Region (a company). */
  region: Region | null;
  /** The Series' name within its Indicator and Region ("information industry", "Microsoft"); null for the main one. */
  name: string | null;
  /** "monthly · percent · Seasonally adjusted · From Jan 1948". */
  details: string;
  /** The Publisher as a credit names it ("Eurostat", "ECB statistics"); the page writes "Source: <credit>, <links>". */
  credit: string;
  links: PublisherLink[];
  /** The day Spock last read it successfully: Eurostat's citation rule asks for an access date. */
  accessed: string | null;
  /** How Spock computes it, in plain words (empty if not written yet); null when the Publisher gives it ready-made. */
  computedBy: string | null;
  /** What the collection multiplies the Publisher's figure by, to put it on the other Regions' scale; null when nothing. */
  multipliedBy: number | null;
  /** Whether Spock does not collect it yet ("coming soon"). */
  notCollectedYet: boolean;
  /** The part of the Region it covers, when not all of it ("member states using the euro"). */
  coverage: string | null;
  /** The document some of its figures are entered from, by hand ("from the prospectus"). */
  enteredFrom: SourceDocument | null;
  /** The document its past years come from ("from BLS's yearly files"). */
  pastYearsFrom: SourceDocument | null;
}

/** A major Break, which Visitors read as a "Method change" (spec #71, story 33). */
export interface MajorBreak {
  region: Region | null;
  seriesName: string | null;
  /** "Jan 2021". */
  date: string;
  explanation: string;
}

export interface IndicatorSources {
  number: number;
  name: string;
  coreFamily: string;
  series: SeriesSource[];
  /** Regions no Publisher gives this Indicator for, for an Indicator tied to Regions. */
  regionsWithoutSeries: Region[];
  /** Major Breaks only: minor ones live in the Update log (spec #71, story 62). */
  majorBreaks: MajorBreak[];
}

const FREQUENCY_WORDS: Record<Frequency, string> = {
  daily: "Daily",
  weekly: "Weekly",
  every_two_weeks: "Every two weeks",
  monthly: "Monthly",
  quarterly: "Quarterly",
  yearly: "Yearly",
};

/** How Spock computes each of its Series, by the code it is stored under (spec #71, story 58). */
const COMPUTED_BY: Record<string, string> = {
  real_compensation_per_hour:
    "Eurostat's compensation of employees, divided by the hours worked, then by the price of household consumption " +
    "(consumption at current prices divided by consumption at 2020 prices). Eurostat is not responsible for this " +
    "figure.",
  hyperscaler_total:
    "The seven companies' spending added up for each calendar quarter, once all seven have reported it.",
  operating_margin: "The company's operating income divided by its revenue, both from its filings to the SEC.",
};

/** How a Visitor reads the name of each Publisher in a credit. The ECB asks for "Source: ECB statistics". */
const CREDITED_AS: Record<string, string> = {
  FRED: "FRED",
  EUROSTAT: "Eurostat",
  ECB: "ECB statistics",
  AMECO: "European Commission, AMECO",
  SEC: "SEC",
  CENSUS: "US Census Bureau",
  US_COURTS: "US Courts",
  BLS: "BLS",
  NY_FED: "New York Fed",
};

const eurostatLink = (code: string): PublisherLink => ({
  text: code,
  href: `https://ec.europa.eu/eurostat/databrowser/view/${code}/default/table?lang=en`,
});

/** The Publisher's own page for a Series, from its code there: where a Visitor can check every figure. */
function publisherLinks(s: SeriesRow): PublisherLink[] {
  const options = s.publisher_options;
  // Spock's own figure has no page at the Publisher: a Visitor checks it against its inputs instead.
  if (s.computed_from) {
    if (s.publisher_code === "EUROSTAT") return [...new Set(s.computed_from.map((i) => i.code))].map(eurostatLink);
    if (s.publisher_code === "SEC" && typeof options.cik === "string") return [secFilings(options.cik)];
    return [];
  }
  switch (s.publisher_code) {
    case "FRED":
      return [{ text: s.publisher_series_code, href: `https://fred.stlouisfed.org/series/${s.publisher_series_code}` }];
    case "EUROSTAT":
      return [eurostatLink(s.publisher_series_code)];
    case "ECB": {
      const key = `${s.publisher_series_code}.${String(options.key)}`;
      return [{ text: key, href: `https://data.ecb.europa.eu/data/datasets/${s.publisher_series_code}/${key}` }];
    }
    case "AMECO":
      return [
        {
          text: `AMECO, ${s.publisher_series_code}`,
          href: "https://economy-finance.ec.europa.eu/economic-research-and-databases/economic-databases/ameco-database_en",
        },
      ];
    case "SEC":
      return typeof options.cik === "string" ? [secFilings(options.cik)] : [];
    case "CENSUS":
      return s.publisher_series_code === "BTOS"
        ? [{ text: "Business Trends and Outlook Survey", href: "https://www.census.gov/hfp/btos" }]
        : [{ text: "Construction Spending", href: "https://www.census.gov/construction/c30/c30index.html" }];
    case "US_COURTS":
      return [
        {
          text: "Table F-2, business filings",
          href: "https://www.uscourts.gov/data-news/reports/statistical-reports/bankruptcy-filings-statistics",
        },
      ];
    case "BLS":
      return [{ text: "Occupational Employment and Wage Statistics", href: "https://www.bls.gov/oes/" }];
    case "NY_FED":
      return [{ text: "Survey of Consumer Expectations", href: NY_FED_SCE_URL }];
    default:
      return [];
  }
}

function secFilings(cik: string): PublisherLink {
  return { text: "filings", href: `https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany&CIK=${cik}` };
}

const toDate = (period: string) => new Date(`${period}T00:00:00Z`);

/** Where each Series starts. Without it the page still shows everything else. */
async function loadFirstPeriods(): Promise<Map<number, Date>> {
  const rows = await visitorDatabase()
    .from("series_first_periods")
    .select("series_id, first_period")
    .overrideTypes<{ series_id: number; first_period: string }[], { merge: false }>();
  if (rows.error) {
    console.error("Couldn't load where each Series starts:", rows.error);
    return new Map();
  }
  return new Map(rows.data.map((r) => [r.series_id, toDate(r.first_period)]));
}

export async function loadSources(): Promise<IndicatorSources[]> {
  const db = visitorDatabase();
  const [indicators, series, breaks, firstPeriods] = await Promise.all([
    db
      .from("indicators")
      .select("number, name, core_family")
      .order("number")
      .overrideTypes<{ number: number; name: string; core_family: string }[], { merge: false }>(),
    db
      .from("series")
      .select(
        "id, indicator_number, region_code, publisher_code, publisher_series_code, publisher_options, name, frequency, " +
          "unit, seasonally_adjusted, status, computed_from, coverage, for_watched_relationships_only, " +
          "series_checks(last_success_at), entered_from_document:documents!entered_from(label, title, link), " +
          "past_years_document:documents!past_years_from(label, title, link)",
      )
      // One Spock no longer follows is on no screen.
      .neq("status", "retired")
      // In the order Series were entered: the research note's.
      .order("id")
      .overrideTypes<SeriesRow[], { merge: false }>(),
    db
      .from("breaks")
      .select("series_id, period, explanation")
      .eq("importance", "major")
      .order("period")
      .overrideTypes<{ series_id: number; period: string; explanation: string }[], { merge: false }>(),
    loadFirstPeriods(),
  ]);
  if (indicators.error) throw indicators.error;
  if (series.error) throw series.error;
  if (breaks.error) throw breaks.error;

  // A Series that only feeds Watched relationships is never shown, so it has no source to give (spec #71, story 52).
  const shown = series.data.filter((s) => !s.for_watched_relationships_only);
  const regionOrder = (s: SeriesRow) => (s.region_code ? REGIONS.indexOf(s.region_code) : REGIONS.length);

  return indicators.data.map((indicator) => {
    const own = shown
      .filter((s) => s.indicator_number === indicator.number)
      .sort((a, b) => regionOrder(a) - regionOrder(b) || a.id - b.id);
    const tiedToRegions = own.some((s) => s.region_code !== null);
    return {
      number: indicator.number,
      name: indicator.name,
      coreFamily: indicator.core_family,
      series: own.map((s) => seriesSource(s, firstPeriods.get(s.id))),
      regionsWithoutSeries: tiedToRegions ? REGIONS.filter((r) => !own.some((s) => s.region_code === r)) : [],
      majorBreaks: breaks.data.flatMap((b) => {
        const s = own.find((row) => row.id === b.series_id);
        return s
          ? [{ region: s.region_code, seriesName: s.name, date: formatPeriod(toDate(b.period), s.frequency), explanation: b.explanation }]
          : [];
      }),
    };
  });
}

function seriesSource(s: SeriesRow, firstPeriod: Date | undefined): SeriesSource {
  const details = [
    FREQUENCY_WORDS[s.frequency],
    s.unit,
    s.seasonally_adjusted ? "Seasonally adjusted" : "Not seasonally adjusted",
    ...(firstPeriod ? [`From ${formatPeriod(firstPeriod, s.frequency)}`] : []),
  ].join(" · ");
  const accessed = s.series_checks?.last_success_at ? formatDay(new Date(s.series_checks.last_success_at)) : null;
  return {
    id: s.id,
    region: s.region_code,
    name: s.name,
    details,
    credit: CREDITED_AS[s.publisher_code] ?? s.publisher_code,
    links: publisherLinks(s),
    accessed,
    computedBy: s.computed_from ? (COMPUTED_BY[s.publisher_series_code] ?? "") : null,
    multipliedBy: typeof s.publisher_options.multiplied_by === "number" ? s.publisher_options.multiplied_by : null,
    notCollectedYet: s.status === "coming_soon",
    coverage: s.coverage,
    enteredFrom: s.entered_from_document,
    pastYearsFrom: s.past_years_document,
  };
}
