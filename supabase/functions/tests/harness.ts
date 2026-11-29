// What the tests need around a nightly run: a test database, saved Publisher
// answers in place of the live Publishers, and a Visitor's view of the result.
import { createClient } from "npm:@supabase/supabase-js@2.119.2";
import postgres from "npm:postgres@4.1.1";
import { runNightlyCollection } from "../_shared/nightly_collection.ts";
import { updateProblemIssues } from "../../../problem_issues/series_problem_issues.ts";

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
    await sql`truncate public.series_values, public.series_checks, public.update_log restart identity`;
  } finally {
    await sql.end();
  }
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
export const night = (day: string) => `2026-${day}T22:30:00Z`;

export const FRED_DOWN = { fred: { UNRATE: { status: 503 } } };
export const UNRATE_TO_OCTOBER = { fred: { UNRATE: "UNRATE_through_2026-10.json" } };

/**
 * A saved answer, the same answer before the Publisher's latest release
 * (`withoutLatest`: its last period left out), a Publisher error status, a
 * Publisher that cannot be reached at all, or a body written in the test
 * (`body`) for an answer of a shape FRED does not normally send.
 */
export type SavedAnswer =
  | string
  | { withoutLatest: string }
  | { status: number }
  | { body: string }
  | "unreachable";

/** Every FRED Series' full history, as FRED gave it (see `saved_answers/fred/README.md`). */
export const FRED_FULL_HISTORIES: Record<string, string> = Object.fromEntries(
  [
    "LNU04032237",
    "UNEMPLOY",
    "PAYEMS",
    "JTSJOL",
    "JTU5100JOL",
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

/** FRED's answer for a Series a test is not about: no values, so the Series stays quiet. */
const NO_VALUES = '{"observations":[]}';

/** One request a Publisher received, and when, in milliseconds since the run started. */
export interface PublisherRequest {
  url: URL;
  at: number;
}

async function readAnswer(file: string): Promise<string> {
  return await Deno.readTextFile(new URL(`./saved_answers/fred/${file}`, import.meta.url));
}

/**
 * Runs the nightly collection exactly as in production, at the given moment,
 * except that Publishers answer from the saved files in `saved_answers/`,
 * and waiting takes no real time: a stand-in clock moves forward instead.
 * `fred` maps a FRED series code to the saved answer FRED gives tonight; a
 * FRED Series it leaves out gets an answer with no values.
 */
export async function runNightAt(
  isoMoment: string,
  saved: { fred: Record<string, SavedAnswer> },
  /** `withoutFredKey`: the FRED_API_KEY setting is missing in Supabase. */
  { withoutFredKey = false }: { withoutFredKey?: boolean } = {},
): Promise<{ requests: PublisherRequest[] }> {
  const requests: PublisherRequest[] = [];
  let clock = 0;
  const fakeFetch = async (input: string | URL | Request): Promise<Response> => {
    const requestUrl = new URL(input instanceof Request ? input.url : input);
    if (requestUrl.hostname !== "api.stlouisfed.org") throw new Error(`Unexpected request to ${requestUrl.hostname}`);
    requests.push({ url: requestUrl, at: clock });
    if (requestUrl.searchParams.get("api_key") !== TEST_FRED_KEY) {
      return new Response('{"error_code":400}', { status: 400 });
    }
    const answer = saved.fred[requestUrl.searchParams.get("series_id") ?? ""];
    if (answer === undefined) return new Response(NO_VALUES, { status: 200 });
    // Like Deno's own network errors, the message names the address asked for.
    if (answer === "unreachable") throw new TypeError(`error sending request for url (${requestUrl})`);
    let body: string;
    if (typeof answer === "string") {
      body = await readAnswer(answer);
    } else if ("withoutLatest" in answer) {
      const full = JSON.parse(await readAnswer(answer.withoutLatest));
      full.observations.pop();
      full.count -= 1;
      body = JSON.stringify(full);
    } else if ("body" in answer) {
      return new Response(answer.body, { status: 200 });
    } else {
      return new Response("{}", { status: answer.status });
    }
    return new Response(body, { status: 200, headers: { "content-type": "application/json" } });
  };
  await runNightlyCollection({
    db: collection,
    now: new Date(isoMoment),
    fetch: fakeFetch as typeof fetch,
    secret: (name) => (name === "FRED_API_KEY" && !withoutFredKey ? TEST_FRED_KEY : undefined),
    clock: () => clock,
    wait: (ms) => {
      clock += ms;
      return Promise.resolve();
    },
  });
  return { requests };
}

/** The requests that asked FRED for one Series. */
export const requestsFor = (code: string, requests: PublisherRequest[]) =>
  requests.filter((r) => r.url.searchParams.get("series_id") === code);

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
 * status as a Visitor, against the stand-in GitHub.
 */
export async function runProblemIssuesJob(github: ReturnType<typeof fakeGitHub>): Promise<void> {
  await updateProblemIssues({
    status: visitor,
    github: { repository: REPO, token: TEST_GITHUB_TOKEN, fetch: github.fetch },
  });
}
