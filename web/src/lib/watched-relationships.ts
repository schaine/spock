// The Watched relationships the Insights dashboard shows (spec #149, issue #151),
// read as any Visitor (ADR 0002) from the reference data the checks share
// (supabase/migrations/20261212120000_watched_relationships.sql).
import { slugOf } from "@/lib/breakdowns";
import { REGIONS, type Region } from "@/lib/indicator-data";
import { visitorDatabase } from "@/lib/supabase";

/** The Regions as the Insights dashboard lists them: no All regions (ADR 0009). The Detection banner names them in the same order (#199). */
export const REGIONS_IN_INSIGHTS_ORDER: readonly Region[] = ["US", "FR", "EU"];

/**
 * The four sections, in the order of an AI shock, from early signs to late consequences. Their questions
 * and fixed summaries live here, written once; each Watched relationship names its section in the database.
 */
export const SECTIONS = [
  {
    number: 1,
    question: "Is AI arriving?",
    summary:
      "Two checks: AI adoption and investment against productivity, across Regions; AI spending against the revenue of AI model companies.",
  },
  {
    number: 2,
    question: "Is AI replacing work?",
    summary:
      "Four checks: AI investment against jobs in AI-exposed occupations; the tech industry's output against its hiring; young people against everyone; job openings against unemployment.",
  },
  {
    number: 3,
    question: "Who gets the gains?",
    summary: "One check: productivity against real pay per hour, with the labour share and inequality alongside.",
  },
  {
    number: 4,
    question: "Are households and firms paying the price?",
    summary:
      "Two checks: households' fears, saving, spending and income; credit, financial stress, failures, creations and arrears.",
  },
] as const;

export type WatchedRelationshipKind = "divergence" | "pattern";

/** One Indicator a Watched relationship compares, as its "Linked to [X] Indicators" list names it. */
export interface LinkedIndicator {
  number: number;
  name: string;
  /** Its name in the Data dashboard's address: "job-openings". */
  slug: string;
}

export interface WatchedRelationship {
  /** 1 for W1. */
  number: number;
  question: string;
  kind: WatchedRelationshipKind;
  /** The number of its section, 1 to 4. */
  section: number;
  indicators: LinkedIndicator[];
  /** The Regions with data for it, so a card can say "No data for FR" (spec #149, story 9 of the card). */
  regionsWithData: Region[];
}

/** Its short name in an address, "w6": its Large view's, and its card's place on the Insights dashboard. */
export const relationshipSlug = (relationship: number) => `w${relationship}`;

/** W9 uses worldwide figures only, so its status and its chart are the same whatever the Region (ADR 0009). */
export const isWorldwide = ({ number }: Pick<WatchedRelationship, "number">) => number === 9;

/** W8 compares the three Regions with each other, so its status and its chart cover all three whatever the Region (ADR 0009). */
const comparesRegions = ({ number }: Pick<WatchedRelationship, "number">) => number === 8;

/** Whether its status and its chart are the same whatever the Region chosen. */
export const sameInEveryRegion = (relationship: Pick<WatchedRelationship, "number">) =>
  isWorldwide(relationship) || comparesRegions(relationship);

interface RelationshipRow {
  number: number;
  question: string;
  kind: WatchedRelationshipKind;
  section: number;
  watched_relationship_indicators: {
    indicator_number: number;
    role: "headline" | "supporting" | "yardstick" | null;
    position: number;
    indicators: { name: string };
  }[];
}

interface SeriesRow {
  indicator_number: number;
  region_code: Region | null;
}

/**
 * Whether a Region has data for a Watched relationship. A Divergence needs both Indicators it compares;
 * a Pattern needs at least one of its Indicators, since its Breadth counts out of those the Region has
 * (spec #115). An Indicator has data in a Region when one of its Series is collected there, or worldwide;
 * a Series "coming soon" counts as no data, as on the Data dashboard.
 */
function hasData(relationship: RelationshipRow, region: Region, series: SeriesRow[]): boolean {
  const collected = (indicator: number, inRegion: Region = region) =>
    series.some((s) => s.indicator_number === indicator && (s.region_code === inRegion || s.region_code === null));
  const indicators = relationship.watched_relationship_indicators;
  if (relationship.kind === "divergence") {
    const headline = indicators.filter((i) => i.role === "headline");
    // A Divergence with one headline Indicator compares Regions with each other (W8): its chart always shows
    // the three Regions (ADR 0009), so it has data wherever any Region has.
    if (headline.length === 1) return REGIONS.some((r) => collected(headline[0].indicator_number, r));
    return headline.every((i) => collected(i.indicator_number, region));
  }
  return indicators.some((i) => collected(i.indicator_number));
}

/** The nine Watched relationships, W1 to W9, with their Indicators in order and the Regions with data for each. */
export async function loadWatchedRelationships(): Promise<WatchedRelationship[]> {
  const db = visitorDatabase();
  const [relationships, series] = await Promise.all([
    db
      .from("watched_relationships")
      .select("number, question, kind, section, watched_relationship_indicators(indicator_number, role, position, indicators(name))")
      .order("number")
      .overrideTypes<RelationshipRow[], { merge: false }>(),
    db
      .from("series")
      .select("indicator_number, region_code")
      .eq("status", "active")
      .overrideTypes<SeriesRow[], { merge: false }>(),
  ]);
  if (relationships.error) throw relationships.error;
  if (series.error) throw series.error;
  return relationships.data.map((r) => ({
    number: r.number,
    question: r.question,
    kind: r.kind,
    section: r.section,
    indicators: [...r.watched_relationship_indicators]
      .sort((a, b) => a.position - b.position)
      .map((i) => ({ number: i.indicator_number, name: i.indicators.name, slug: slugOf(i.indicators.name) })),
    regionsWithData: REGIONS.filter((region) => hasData(r, region, series.data)),
  }));
}
