// The Historical episodes Spock compares today against (GLOSSARY.md), shaded
// on every chart that reaches them (spec #71, story 25).
export interface HistoricalEpisode {
  name: string;
  /** Shown when the band is too narrow for the name (design system, Historical episode band). */
  shortName: string;
  start: Date;
  /** The day after the episode's last day. */
  end: Date;
}

export const HISTORICAL_EPISODES: readonly HistoricalEpisode[] = [
  { name: "Internet wave", shortName: "Internet", start: new Date("1995-01-01T00:00:00Z"), end: new Date("2006-01-01T00:00:00Z") },
  { name: "Global financial crisis", shortName: "GFC", start: new Date("2008-01-01T00:00:00Z"), end: new Date("2011-01-01T00:00:00Z") },
  { name: "Covid shock", shortName: "Covid", start: new Date("2020-01-01T00:00:00Z"), end: new Date("2022-01-01T00:00:00Z") },
];

/** The episodes inside the period shown, cut to it. */
export function episodesBetween(start: Date, end: Date): HistoricalEpisode[] {
  return HISTORICAL_EPISODES.filter((e) => e.end > start && e.start < end).map((e) => ({
    ...e,
    start: e.start < start ? start : e.start,
    end: e.end > end ? end : e.end,
  }));
}
