// What the tests need around a nightly run: a test database, saved Publisher
// answers in place of the live Publishers, and a Visitor's view of the result.
import { createClient } from "npm:@supabase/supabase-js@2.119.2";
import postgres from "npm:postgres@4.1.1";
import { runNightlyChecks } from "../_shared/checks.ts";
import { runNightlyCollection } from "../_shared/nightly_collection.ts";
import { updateProblemIssues } from "../../../problem_issues/series_problem_issues.ts";
import { updateFirstReportIssues } from "../../../problem_issues/first_report_issues.ts";
import { openOpeningIssues } from "../../../problem_issues/opening_issues.ts";
import { updateUnfinishedChecksIssue } from "../../../problem_issues/unfinished_checks_issue.ts";
import { sendWeeklySummary } from "../../../problem_issues/weekly_summary.ts";

const env = (name: string): string => {
  const value = Deno.env.get(name);
  if (!value) {
    throw new Error(`${name} is not set: start the test database first (see README.md, "Running the tests").`);
  }
  return value;
};

const url = env("SUPABASE_URL");

/** What any Visitor (no account) can read or try to write. */
export const visitor = createClient(url, env("SUPABASE_PUBLISHABLE_KEY"));

const collection = createClient(url, env("SUPABASE_SECRET_KEY"));

/** What the Owner can read with the secret key, such as the technical error text. */
export const owner = collection;

export const TEST_FRED_KEY = "testkeytestkeytestkeytestkey1234";

/** Empties what the collection writes, so each test starts from a fresh database. */
export async function resetCollectedData(): Promise<void> {
  const sql = postgres(env("SUPABASE_DB_URL"), { onnotice: () => {} });
  try {
    await sql`truncate public.series_values, public.series_checks, public.update_log, public.breadths, public.openings,
      public.check_status restart identity`;
    // Undo a switch to a company's first report made by an earlier test.
    await sql`update public.series set first_report_at = null where first_report_at is not null`;
  } finally {
    await sql.end();
  }
}

/**
 * Leaves out the lines of US Courts' bankruptcy Series and of BLS's
 * occupations. Neither Publisher can answer "no values" the way the others
 * do (each US Courts file holds one quarter; BLS always has a latest year),
 * so by default both give their real answers every night (see `runNightAt`),
 * and their Series' lines have their own tests (us_courts_test.ts, bls_test.ts).
 */
export async function withoutUsCourtsAndBlsLines<T extends { series_id: number | null }>(lines: T[]): Promise<T[]> {
  const { data, error } = await visitor.from("series").select("id").in("publisher_code", ["US_COURTS", "BLS"]);
  if (error) throw error;
  const ids = new Set(data.map((s) => s.id as number));
  return lines.filter((line) => line.series_id === null || !ids.has(line.series_id));
}

/** UNRATE's id, as a Visitor reads it. */
export async function unrateSeriesId(): Promise<number> {
  const { data, error } = await visitor
    .from("series")
    .select("id")
    .eq("publisher_code", "FRED")
    .eq("publisher_series_code", "UNRATE")
    .single();
  if (error) throw error;
  return data.id as number;
}

/** 23:30 in Paris (winter time) on the given day of 2026, as "MM-DD". */
/** Supabase Cron calls the checks ten minutes after the collection. */
const CHECKS_AFTER_MS = 10 * 60 * 1000;

export const night = (day: string) => `2026-${day}T22:30:00Z`;

export const FRED_DOWN = { fred: { UNRATE: { status: 503 } } };
export const UNRATE_TO_OCTOBER = { fred: { UNRATE: "UNRATE_through_2026-10.json" } };

/**
 * A saved answer, the same answer before the Publisher's latest release
 * (`withoutLatest`: its last period left out), a Publisher error status (with
 * the body the Publisher sends along, when a test needs it), a Publisher that cannot be reached at all, or a body written in the test
 * (`body`) for an answer of a shape the Publisher does not normally send;
 * with `redirectedTo`, the page the Publisher sent the request on to.
 */
export type SavedAnswer =
  | string
  | { withoutLatest: string }
  | { status: number; body?: string }
  | { body: string; redirectedTo?: string }
  | "unreachable";

/** Every FRED Series' full history, as FRED gave it (see `saved_answers/fred/README.md`). */
export const FRED_FULL_HISTORIES: Record<string, string> = Object.fromEntries(
  [
    "LNU04032237",
    "UNEMPLOY",
    "PAYEMS",
    "JTSJOL",
    "JTSJOR",
    "JTU5100JOR",
    "LNS14024887",
    "USINFO",
    "CES6054000001",
    "CES6054150001",
    "OPHNFB",
    "COMPRNFB",
    "PRS85006173",
    "GINIALLRH",
    "DSPIC96",
    "PCEC96",
    "PCECC96",
    "PSAVERT",
    "BABATOTALSAUS",
    "BABANAICS51SAUS",
    "DRTSCILM",
    "DRCCLACBS",
    "Y034RA3Q086SBEA",
    "B985RA3Q086SBEA",
    "RVAI",
  ].map((code) => [code, `${code}_2026-11-29.json`]).concat([["UNRATE", "UNRATE_through_2026-10.json"]]),
);

/**
 * Every Eurostat Series' full history, as Eurostat gave it (see
 * `saved_answers/eurostat/README.md`), by the name of its saved answer:
 * the dataset, then each option in alphabetical order.
 */
export const EUROSTAT_FULL_HISTORIES: Record<string, string> = Object.fromEntries(
  [...Deno.readDirSync(new URL("./saved_answers/eurostat/", import.meta.url))]
    .filter((f) => f.name.endsWith(".json"))
    .map((f) => [f.name.slice(0, -".json".length), f.name]),
);

/** A Eurostat request's options: every query parameter but the answer's format and language. */
export const requestOptions = (url: URL): [string, string][] =>
  [...url.searchParams].filter(([k]) => k !== "format" && k !== "lang");

/** The name of a Eurostat Series' saved answer: `une_rt_m.age=TOTAL.geo=FR...`, options in alphabetical order. */
export function eurostatAnswerName(code: string, options: Record<string, string>): string {
  const sorted = Object.entries(options).sort(([a], [b]) => a.localeCompare(b));
  return [code, ...sorted.map(([k, v]) => `${k}=${v}`)].join(".");
}

const answerNameOf = (url: URL) =>
  eurostatAnswerName(url.pathname.split("/").at(-1)!, Object.fromEntries(requestOptions(url)));

/** FRED's answer for a Series a test is not about: no values, so the Series stays quiet. */
const NO_VALUES = '{"observations":[]}';

/**
 * Eurostat's (or AMECO's) answer for a Series a test is not about: the one Series the
 * request asks for, with no values, as Eurostat answers for a period range
 * that has none.
 */
function noJsonStatValues(url: URL, timeDimension = "time"): string {
  const options = requestOptions(url);
  const dimension = Object.fromEntries(
    options.map(([k, v]) => [k, { category: { index: { [v]: 0 }, label: { [v]: v } } }]),
  );
  return JSON.stringify({
    version: "2.0",
    class: "dataset",
    updated: "2026-11-24T11:29:51+0100",
    value: {},
    id: [...options.map(([k]) => k), timeDimension],
    size: [...options.map(() => 1), 0],
    dimension: { ...dimension, [timeDimension]: { category: { index: {}, label: {} } } },
  });
}

/**
 * Every ECB Series' full history, as the ECB gave it (see
 * `saved_answers/ecb/README.md`), by the name of its saved answer: the
 * dataset, then the series key, such as `CISS.D.US.Z0Z.4F.EC.SS_CIN.IDX`.
 */
export const ECB_FULL_HISTORIES: Record<string, string> = Object.fromEntries(
  [...Deno.readDirSync(new URL("./saved_answers/ecb/", import.meta.url))]
    .filter((f) => f.name.endsWith(".csv"))
    .map((f) => [f.name.slice(0, -".csv".length), f.name]),
);

/**
 * Every AMECO Series' full history, as AMECO gave it (see
 * `saved_answers/ameco/README.md`), by the name of its saved answer, named
 * as Eurostat's: the dataset, then each option in alphabetical order.
 */
export const AMECO_FULL_HISTORIES: Record<string, string> = Object.fromEntries(
  [...Deno.readDirSync(new URL("./saved_answers/ameco/", import.meta.url))]
    .filter((f) => f.name.endsWith(".json"))
    .map((f) => [f.name.slice(0, -".json".length), f.name]),
);

/** The name of an ECB answer: `CISS.D.US.Z0Z.4F.EC.SS_CIN.IDX`, from `/service/data/CISS/D.US...`. */
const ecbAnswerNameOf = (url: URL) => url.pathname.split("/").slice(-2).join(".");

/**
 * The ECB's answer for a Series a test is not about: the column names only,
 * no values, so the Series stays quiet.
 */
const NO_ECB_VALUES = "KEY,FREQ,TIME_PERIOD,OBS_VALUE\n";

/**
 * Every SEC Series' full history, as the SEC gave it (see
 * `saved_answers/sec/README.md`), by the name of its saved answer: the
 * company's CIK, then the tag, such as `789019.PaymentsToAcquirePropertyPlantAndEquipment`.
 */
export const SEC_FULL_HISTORIES: Record<string, string> = Object.fromEntries(
  [...Deno.readDirSync(new URL("./saved_answers/sec/", import.meta.url))]
    .filter((f) => f.name.endsWith(".json"))
    .map((f) => [f.name.slice(0, -".json".length), f.name]),
);

/** The name of an SEC answer: `789019.PaymentsToAcquirePropertyPlantAndEquipment`, from `/CIK0000789019/us-gaap/....json`. */
const secAnswerNameOf = (url: URL) => {
  const [cik, _taxonomy, file] = url.pathname.split("/").slice(-3);
  return `${Number(cik.replace(/^CIK/, ""))}.${file.replace(/\.json$/, "")}`;
};

/** The SEC's answer for a Series a test is not about: no figures, so the Series stays quiet. */
const NO_SEC_VALUES = '{"units":{"USD":[]}}';

/** The contact email the tests store as the SEC_CONTACT_EMAIL setting. */
export const TEST_SEC_CONTACT = "owner.contact@example.org";

/**
 * BLS's answer of 9 December 2026 for each OEWS Series (see
 * `saved_answers/bls/README.md`), by BLS's Series id: May 2025 only.
 */
export const BLS_LATEST_YEAR: Record<string, string> = Object.fromEntries(
  [...Deno.readDirSync(new URL("./saved_answers/bls/", import.meta.url))]
    .filter((f) => f.name.startsWith("OEUN"))
    .map((f) => [f.name.split("_")[0], f.name]),
);

/** The key the tests store as the BLS_API_KEY setting. */
export const TEST_BLS_KEY = "testblskeytestblskeytestblskey12";

/** BLS's answer when the request carries no valid key and the keyless daily allowance is used up. */
export const BLS_REFUSED = "refused_2026-12-09.json";

/** One request a Publisher received, its headers, and when, in milliseconds since the run started. */
export interface PublisherRequest {
  url: URL;
  at: number;
  headers: Headers;
}

type PublisherName = "fred" | "eurostat" | "ecb" | "sec" | "ameco" | "census" | "us_courts" | "bls" | "ny_fed";

async function readAnswer(publisher: PublisherName, file: string): Promise<string> {
  return await Deno.readTextFile(new URL(`./saved_answers/${publisher}/${file}`, import.meta.url));
}

/**
 * The Census Bureau's files for the Series a test is not about, by file
 * name: their layout with no month or survey cycle, so the Series stay quiet.
 */
const CENSUS_NO_VALUES: Record<string, string> = {
  "privsatime.xlsx": "other/privsatime_no_months.xlsx",
  "National.xlsx": "other/National_no_cycles.xlsx",
  "AI Core Questions.xlsx": "other/ai_core_questions_no_cycles.xlsx",
};

/**
 * The New York Fed's file for a test not about its Series, by file name: its
 * layout with no month, so the Series stays quiet.
 */
const NY_FED_NO_VALUES: Record<string, string> = {
  "frbny-sce-data.xlsx": "other/frbny-sce-data_no_months.xlsx",
};

/** US Courts' real file at this path, saved under `saved_answers/us_courts/files/`; any other path is not found. */
function usCourtsDefault(path: string): SavedAnswer {
  const prefix = "sites/default/files/";
  if (!path.startsWith(prefix)) return { status: 404, body: "<html>Page Not Found</html>" };
  const saved = `files/${path.slice(prefix.length)}`;
  try {
    Deno.statSync(new URL(`./saved_answers/us_courts/${saved}`, import.meta.url));
    return saved;
  } catch {
    return { status: 404, body: "<html>Page Not Found</html>" };
  }
}

/** A saved Eurostat answer without its latest period, as Eurostat gave it before its latest release. */
function withoutLatestEurostatPeriod(text: string): string {
  const answer = JSON.parse(text);
  const latest = Math.max(...Object.keys(answer.value).map(Number));
  delete answer.value[latest];
  if (answer.status) delete answer.status[latest];
  return JSON.stringify(answer);
}

/** A saved SEC answer as the SEC gave it before the company's latest filing: that filing's figures left out. */
function withoutLatestSecFiling(text: string): string {
  const answer = JSON.parse(text);
  const facts: { filed: string; accn: string }[] = answer.units.USD;
  const latest = facts.reduce((a, b) => (b.filed > a.filed ? b : a)).accn;
  answer.units.USD = facts.filter((f) => f.accn !== latest);
  return JSON.stringify(answer);
}

/** A saved ECB answer without its latest period: its last line left out. */
function withoutLatestEcbPeriod(text: string): string {
  const lines = text.trimEnd().split("\n");
  return lines.slice(0, -1).join("\n") + "\n";
}

async function answerFor(
  publisher: PublisherName,
  answer: SavedAnswer,
  url: URL,
): Promise<Response> {
  // Like Deno's own network errors, the message names the address asked for.
  if (answer === "unreachable") throw new TypeError(`error sending request for url (${url})`);
  if (typeof answer === "object" && "status" in answer) {
    return new Response(answer.body ?? "{}", { status: answer.status });
  }
  if ((publisher === "census" || publisher === "us_courts" || publisher === "ny_fed") && typeof answer === "string") {
    // An Excel file (or a US Courts web page): bytes, not text.
    const file = await Deno.readFile(new URL(`./saved_answers/${publisher}/${answer}`, import.meta.url));
    const type = answer.endsWith(".html") ? "text/html" : "application/octet-stream";
    return new Response(file, { status: 200, headers: { "content-type": type } });
  }
  let body: string;
  if (typeof answer === "string") {
    body = await readAnswer(publisher, answer);
  } else if ("withoutLatest" in answer) {
    const text = await readAnswer(publisher, answer.withoutLatest);
    if (publisher === "eurostat") {
      body = withoutLatestEurostatPeriod(text);
    } else if (publisher === "ecb") {
      body = withoutLatestEcbPeriod(text);
    } else if (publisher === "sec") {
      body = withoutLatestSecFiling(text);
    } else if (publisher === "census" || publisher === "us_courts" || publisher === "ny_fed") {
      throw new Error("Give the file as the Publisher gave it before its latest release by name, in other/.");
    } else {
      const full = JSON.parse(text);
      full.observations.pop();
      full.count -= 1;
      body = JSON.stringify(full);
    }
  } else {
    const response = new Response(answer.body, { status: 200 });
    // As after a real redirect: `fetch` gives the last page's address, which `new Response` cannot set.
    if (answer.redirectedTo) Object.defineProperty(response, "url", { value: answer.redirectedTo });
    return response;
  }
  const type = publisher === "ecb" ? "text/csv" : "application/json";
  return new Response(body, { status: 200, headers: { "content-type": type } });
}

/**
 * Runs the nightly collection, then the checks ten minutes later, exactly as in production, at the given moment,
 * except that Publishers answer from the saved files in `saved_answers/`,
 * and waiting takes no real time: a stand-in clock moves forward instead.
 * `fred` maps a FRED series code to the saved answer FRED gives tonight;
 * `eurostat` maps the name of a Eurostat saved answer (see
 * `eurostatAnswerName`) to the answer Eurostat gives tonight; `ecb` maps the
 * name of an ECB saved answer (dataset, then key) to the answer the ECB gives
 * tonight; `sec` maps the name of an SEC saved answer (CIK, then tag) to the
 * answer the SEC gives tonight; `ameco` maps the name of an AMECO saved
 * answer (named as Eurostat's) to the answer AMECO gives tonight; `census`
 * maps the name of a Census Bureau file (`privsatime.xlsx`, `National.xlsx`) to the saved file
 * it gives tonight (see `saved_answers/census/README.md`); `usCourts` maps
 * a path at US Courts (`sites/default/files/...` for a file,
 * `data-news/data-tables/...` for a quarter's page) to the saved answer it
 * gives tonight; `bls` maps BLS's Series id to the answer BLS gives tonight;
 * `nyFed` maps the name of a New York Fed file (`frbny-sce-data.xlsx`) to
 * the saved file it gives tonight (see `saved_answers/ny_fed/README.md`).
 * A Series they leave out gets an answer with no values, except US Courts'
 * bankruptcy Series: each of its files holds one quarter, so by default US
 * Courts gives its real files (see `saved_answers/us_courts/README.md`) and
 * no page of a later quarter; and BLS's occupations: BLS always has a latest
 * year, so by default it gives its answers of 9 December 2026 (see
 * `saved_answers/bls/README.md`).
 */
export async function runNightAt(
  isoMoment: string,
  saved: {
    fred: Record<string, SavedAnswer>;
    eurostat?: Record<string, SavedAnswer>;
    ecb?: Record<string, SavedAnswer>;
    sec?: Record<string, SavedAnswer>;
    ameco?: Record<string, SavedAnswer>;
    census?: Record<string, SavedAnswer>;
    usCourts?: Record<string, SavedAnswer>;
    bls?: Record<string, SavedAnswer>;
    nyFed?: Record<string, SavedAnswer>;
  },
  /**
   * `withoutFredKey`: the FRED_API_KEY setting is missing in Supabase;
   * `withoutSecContact`: the SEC_CONTACT_EMAIL setting is;
   * `withoutBlsKey`: the BLS_API_KEY setting is;
   * `withoutChecks`: the checks' own call never comes, or is cut off before it records anything.
   */
  { withoutFredKey = false, withoutSecContact = false, withoutBlsKey = false, withoutChecks = false }: {
    withoutFredKey?: boolean;
    withoutSecContact?: boolean;
    withoutBlsKey?: boolean;
    withoutChecks?: boolean;
  } = {},
): Promise<{ requests: PublisherRequest[]; checksDatabaseRequests: number }> {
  const requests: PublisherRequest[] = [];
  let clock = 0;
  const fakeFetch = async (input: string | URL | Request, init?: RequestInit): Promise<Response> => {
    const request = new Request(input, init);
    const requestUrl = new URL(request.url);
    const record = () => requests.push({ url: requestUrl, at: clock, headers: request.headers });
    if (requestUrl.hostname === "data.sec.gov") {
      record();
      // The SEC refuses requests that do not say who sends them.
      if (!request.headers.get("user-agent")?.includes("@")) {
        return new Response("Undeclared Automated Tool", { status: 403 });
      }
      const answer = saved.sec?.[secAnswerNameOf(requestUrl)];
      if (answer === undefined) return new Response(NO_SEC_VALUES, { status: 200 });
      return await answerFor("sec", answer, requestUrl);
    }
    if (requestUrl.hostname === "ec.europa.eu") {
      record();
      const answer = saved.eurostat?.[answerNameOf(requestUrl)];
      if (answer === undefined) return new Response(noJsonStatValues(requestUrl), { status: 200 });
      return await answerFor("eurostat", answer, requestUrl);
    }
    if (requestUrl.hostname === "webgate.ec.europa.eu") {
      record();
      const answer = saved.ameco?.[answerNameOf(requestUrl)];
      if (answer === undefined) return new Response(noJsonStatValues(requestUrl, "TIME_PERIOD"), { status: 200 });
      return await answerFor("ameco", answer, requestUrl);
    }
    if (requestUrl.hostname === "www.census.gov") {
      record();
      const file = decodeURIComponent(requestUrl.pathname.split("/").at(-1)!);
      const answer = saved.census?.[file] ?? CENSUS_NO_VALUES[file];
      if (answer === undefined) throw new Error(`No saved Census Bureau file for ${file}`);
      return await answerFor("census", answer, requestUrl);
    }
    if (requestUrl.hostname === "www.uscourts.gov") {
      record();
      const path = decodeURIComponent(requestUrl.pathname.slice(1));
      const answer = saved.usCourts?.[path] ?? usCourtsDefault(path);
      return await answerFor("us_courts", answer, requestUrl);
    }
    if (requestUrl.hostname === "www.newyorkfed.org") {
      record();
      const file = decodeURIComponent(requestUrl.pathname.split("/").at(-1)!);
      const answer = saved.nyFed?.[file] ?? NY_FED_NO_VALUES[file];
      if (answer === undefined) throw new Error(`No saved New York Fed file for ${file}`);
      return await answerFor("ny_fed", answer, requestUrl);
    }
    if (requestUrl.hostname === "api.bls.gov") {
      record();
      const asked = await request.json();
      if (asked.registrationkey !== TEST_BLS_KEY) return await answerFor("bls", BLS_REFUSED, requestUrl);
      const [seriesId] = asked.seriesid;
      // BLS always has a latest year, so by default it gives its real answer.
      const answer = saved.bls?.[seriesId] ?? BLS_LATEST_YEAR[seriesId];
      if (answer === undefined) throw new Error(`No saved BLS answer for ${seriesId}`);
      return await answerFor("bls", answer, requestUrl);
    }
    if (requestUrl.hostname === "data-api.ecb.europa.eu") {
      record();
      const answer = saved.ecb?.[ecbAnswerNameOf(requestUrl)];
      if (answer === undefined) return new Response(NO_ECB_VALUES, { status: 200 });
      return await answerFor("ecb", answer, requestUrl);
    }
    if (requestUrl.hostname !== "api.stlouisfed.org") throw new Error(`Unexpected request to ${requestUrl.hostname}`);
    record();
    if (requestUrl.searchParams.get("api_key") !== TEST_FRED_KEY) {
      return new Response('{"error_code":400}', { status: 400 });
    }
    const answer = saved.fred[requestUrl.searchParams.get("series_id") ?? ""];
    if (answer === undefined) return new Response(NO_VALUES, { status: 200 });
    return await answerFor("fred", answer, requestUrl);
  };
  await runNightlyCollection({
    db: collection,
    now: new Date(isoMoment),
    fetch: fakeFetch as typeof fetch,
    secret: (name) =>
      name === "FRED_API_KEY" && !withoutFredKey
        ? TEST_FRED_KEY
        : name === "SEC_CONTACT_EMAIL" && !withoutSecContact
        ? TEST_SEC_CONTACT
        : name === "BLS_API_KEY" && !withoutBlsKey
        ? TEST_BLS_KEY
        : undefined,
    clock: () => clock,
    wait: (ms) => {
      clock += ms;
      return Promise.resolve();
    },
  });
  let checksDatabaseRequests = 0;
  if (!withoutChecks) {
    const db = createClient(url, env("SUPABASE_SECRET_KEY"), {
      auth: { persistSession: false, autoRefreshToken: false },
      global: {
        fetch: (input, init) => {
          checksDatabaseRequests++;
          return fetch(input, init);
        },
      },
    });
    await runNightlyChecks({ db, now: new Date(Date.parse(isoMoment) + CHECKS_AFTER_MS) });
  }
  return { requests, checksDatabaseRequests };
}

/** The requests that asked FRED for one Series. */
export const requestsFor = (code: string, requests: PublisherRequest[]) =>
  requests.filter((r) => r.url.hostname === "api.stlouisfed.org" && r.url.searchParams.get("series_id") === code);

/** An issue as the stand-in GitHub keeps it. */
export interface FakeIssue {
  number: number;
  title: string;
  body: string;
  state: "open" | "closed";
  stateReason: string | null;
  assignees: string[];
  author: string;
  comments: string[];
}

export const TEST_GITHUB_TOKEN = "ghs_testtokentesttokentesttoken";
const REPO = "schaine/spock";

/**
 * A stand-in for GitHub's issues API, so tests see the issues the problem issues job
 * opens, edits, comments on and closes, without creating real ones.
 * `issues` holds what the Owner would see on GitHub.
 */
export function fakeGitHub() {
  const issues: FakeIssue[] = [];
  const add = (title: string, body: string, author: string, assignees: string[] = []) => {
    const issue: FakeIssue = {
      number: issues.length + 1,
      title,
      body,
      state: "open",
      stateReason: null,
      assignees,
      author,
      comments: [],
    };
    issues.push(issue);
    return issue;
  };
  const json = (body: unknown, status = 200) => Response.json(body, { status });
  const asGitHub = (i: FakeIssue) => ({
    number: i.number,
    title: i.title,
    body: i.body,
    state: i.state,
    // GitHub's account types: a workflow's built-in token writes as a "Bot".
    user: { login: i.author, type: i.author.endsWith("[bot]") ? "Bot" : "User" },
    assignees: i.assignees.map((login) => ({ login })),
  });

  const fetch = async (input: string | URL | Request, init?: RequestInit): Promise<Response> => {
    const request = new Request(input, init);
    const url = new URL(request.url);
    if (url.hostname !== "api.github.com") throw new Error(`Unexpected request to ${url.hostname}`);
    if (request.headers.get("authorization") !== `Bearer ${TEST_GITHUB_TOKEN}`) return json({}, 401);
    const prefix = `/repos/${REPO}/issues`;
    if (!url.pathname.startsWith(prefix)) return json({ message: "Not Found" }, 404);
    const rest = url.pathname.slice(prefix.length);
    const body = request.method === "GET" ? {} : await request.json();

    if (rest === "" && request.method === "GET") {
      const state = url.searchParams.get("state") ?? "open";
      const perPage = Number(url.searchParams.get("per_page") ?? 30);
      const page = Number(url.searchParams.get("page") ?? 1);
      const listed = issues.filter((i) => state === "all" || i.state === state)
        .sort((a, b) => b.number - a.number);
      return json(listed.slice((page - 1) * perPage, page * perPage).map(asGitHub));
    }
    if (rest === "" && request.method === "POST") {
      return json(asGitHub(add(body.title, body.body ?? "", "github-actions[bot]", body.assignees)), 201);
    }
    const match = rest.match(/^\/(\d+)(\/comments)?$/);
    const issue = match && issues.find((i) => i.number === Number(match[1]));
    if (!issue) return json({ message: "Not Found" }, 404);
    if (match[2] && request.method === "POST") {
      issue.comments.push(body.body);
      return json({ body: body.body }, 201);
    }
    if (!match[2] && request.method === "PATCH") {
      if (body.title !== undefined) issue.title = body.title;
      if (body.body !== undefined) issue.body = body.body;
      if (body.state !== undefined) issue.state = body.state;
      if (body.state_reason !== undefined) issue.stateReason = body.state_reason;
      return json(asGitHub(issue));
    }
    return json({ message: "Not Found" }, 404);
  };

  /** An issue someone other than the job opened. */
  const openByHand = (title: string, body: string, author = "schaine") => add(title, body, author);

  return { fetch: fetch as typeof globalThis.fetch, issues, openByHand };
}

/**
 * Runs the daily problem issues job exactly as GitHub Actions does, reading Spock's
 * status as a Visitor, against the stand-in GitHub. By default on a Tuesday
 * morning, a day without a weekly summary.
 */
export async function runProblemIssuesJob(
  github: ReturnType<typeof fakeGitHub>,
  isoMoment = "2026-11-24T05:17:00Z",
): Promise<void> {
  const job = { status: visitor, github: { repository: REPO, token: TEST_GITHUB_TOKEN, fetch: github.fetch } };
  await updateProblemIssues(job);
  await updateFirstReportIssues(job);
  await openOpeningIssues(job);
  await sendWeeklySummary({ ...job, now: new Date(isoMoment) });
}

/**
 * Runs the part of the morning issues job that tells the Owner the checks
 * did not finish. Apart from `runProblemIssuesJob`, whose tests let weeks
 * pass between two nights.
 */
export async function runUnfinishedChecksJob(
  github: ReturnType<typeof fakeGitHub>,
  isoMoment: string,
): Promise<void> {
  await updateUnfinishedChecksIssue({
    status: visitor,
    github: { repository: REPO, token: TEST_GITHUB_TOKEN, fetch: github.fetch },
    now: new Date(isoMoment),
  });
}
