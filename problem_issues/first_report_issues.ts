// The issue that asks the Owner to compare a company's first machine-readable
// report with the document its figures were entered from (spec #15, story
// 16; ticket #26), such as Anthropic's prospectus. Run by the daily issues
// job, after the problem issues. It reads Spock's status as any Visitor can.
// One issue per document, opened the morning after the first Series switches,
// kept up to date while open, and never opened again once the Owner closes it.
import type { SupabaseClient } from "npm:@supabase/supabase-js@2.119.2";
import { type GitHub, GitHubIssues } from "./github.ts";

export interface FirstReportIssuesInput {
  /** A database client with a Visitor's rights (the publishable key). */
  status: SupabaseClient;
  github: GitHub;
}

interface SwitchedSeries {
  id: number;
  label: string;
  unit: string;
  frequency: string;
  firstReportAt: string;
  document: { code: string; title: string; link: string };
  /** Figures entered from the document, by period. */
  documentFigures: Map<string, number>;
  /** The Publisher's values for the same periods, by period. */
  reportValues: Map<string, number>;
}

export async function updateFirstReportIssues({ status, github }: FirstReportIssuesInput): Promise<void> {
  const switched = await readSwitchedSeries(status);
  if (switched.length === 0) return;
  const issues = new GitHubIssues(github);
  const existing = (await issues.listJobIssues()).flatMap((i) => {
    const document = readMarker(i.body);
    return document ? [{ ...i, document }] : [];
  });

  for (const [code, series] of Map.groupBy(switched, (s) => s.document.code)) {
    const title = `Compare the first report with ${series[0].document.title}`;
    const body = issueBody(series);
    const issue = existing.find((i) => i.document === code);
    if (!issue) {
      await issues.open(title, body);
    } else if (issue.state === "open" && (issue.body !== body || issue.title !== title)) {
      await issues.edit(issue.number, { title, body });
    }
    // Closed by the Owner: done with, never opened again.
  }
}

async function readSwitchedSeries(db: SupabaseClient): Promise<SwitchedSeries[]> {
  const { data, error } = await db
    .from("series")
    .select(
      "id, label, unit, frequency, first_report_at, documents!entered_from(code, title, link), document_figures(period, value)",
    )
    .not("first_report_at", "is", null)
    .order("id");
  if (error) throw new Error(`Reading Spock's status failed: ${error.message}`);
  // deno-lint-ignore no-explicit-any
  const rows = data as any[];
  if (rows.length === 0) return [];

  const { data: values, error: valuesError } = await db
    .from("series_values")
    .select("series_id, period, value")
    .in("series_id", rows.map((r) => r.id));
  if (valuesError) throw new Error(`Reading Spock's values failed: ${valuesError.message}`);

  return rows.map((row) => {
    const documentFigures = new Map<string, number>(
      // deno-lint-ignore no-explicit-any
      row.document_figures.map((f: any) => [f.period, Number(f.value)]),
    );
    return {
      id: row.id,
      label: row.label,
      unit: row.unit,
      frequency: row.frequency,
      firstReportAt: row.first_report_at,
      document: row.documents,
      documentFigures,
      reportValues: new Map(
        values.filter((v) => v.series_id === row.id && documentFigures.has(v.period))
          .map((v) => [v.period, Number(v.value)]),
      ),
    };
  });
}

/** A date as the Owner reads it, in Paris time: "24 November 2026". */
function parisDate(isoMoment: string): string {
  return new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Paris", dateStyle: "long" }).format(
    new Date(isoMoment),
  );
}

/** "2026 Q3" for a quarter, the period's first day otherwise. */
function periodName(period: string, frequency: string): string {
  if (frequency !== "quarterly") return period;
  return `${period.slice(0, 4)} Q${Math.floor((Number(period.slice(5, 7)) - 1) / 3) + 1}`;
}

function valueText(value: number | undefined, unit: string): string {
  if (value === undefined) return "not in the reports yet";
  return unit === "percent" ? `${value}%` : `${value} ${unit}`;
}

function issueBody(series: SwitchedSeries[]): string {
  const document = series[0].document;
  const sections = series.flatMap((s) => {
    const periods = [...s.documentFigures.keys()].sort();
    return [
      "",
      `### ${s.label}`,
      "",
      `Collected from the reports since ${parisDate(s.firstReportAt)}.`,
      "",
      ...(periods.length === 0 ? ["No figures were entered from the document for this Series."] : [
        `| Period | From the document | From the reports |`,
        `| --- | --- | --- |`,
        ...periods.map((p) =>
          `| ${periodName(p, s.frequency)} | ${valueText(s.documentFigures.get(p), s.unit)} | ${
            valueText(s.reportValues.get(p), s.unit)
          } |`
        ),
      ]),
    ];
  });

  return [
    `The company has filed its first machine-readable report to the SEC. Spock now collects these Series from ` +
    `its reports, in place of [${document.title}](${document.link}).`,
    "",
    "Where both give a figure for the same period, Spock now shows the report's. A figure from the document stays " +
    "on screen, labelled with its source, only for periods the reports do not give.",
    ...sections,
    "",
    "**What to do:** compare the two columns. If a figure differs by more than rounding, say so in a comment so " +
    "that the next agent session looks into it. Otherwise, close this issue.",
    "",
    "This issue is kept up to date every morning while it is open.",
    "",
    marker(document.code),
  ].join("\n");
}

/** A hidden line that lets the job find the issue of a document again. */
function marker(document: string): string {
  return `<!-- spock-first-report document=${document} -->`;
}

function readMarker(body: string): string | null {
  return body.match(/<!-- spock-first-report document=([a-z0-9_]+) -->/)?.[1] ?? null;
}
