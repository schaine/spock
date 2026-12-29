// The two lines of each Indicator's "i" panel (spec #71, story 40; issue #83):
// what it measures, and why it matters for AI's economic effects. Rewritten in
// plain English from docs/research/starter-indicators.md. They are
// definitions, never interpretations (ADR 0001).

export interface IndicatorNote {
  /** What the Indicator measures, in one line. */
  measures: string;
  /** Why it matters for AI's economic effects, in one line. */
  whyItMatters: string;
}

/** Keyed by the Indicator's number, as in the research note. */
export const INDICATOR_NOTES: Record<number, IndicatorNote> = {
  1: {
    measures: "Share of people who want a job and are looking for one, but have none.",
    whyItMatters: "It shows whether jobs lost to AI outpace the jobs it creates.",
  },
  2: {
    measures: "Number of people in work.",
    whyItMatters: "Next to output and productivity, it shows whether the economy grows while employing fewer people.",
  },
  3: {
    measures: "Share of all jobs, filled or not, that employers are trying to fill.",
    whyItMatters: "If AI lets firms do more with the same staff, openings may fall before unemployment rises.",
  },
  4: {
    measures: "Share of people under 25 who want a job and are looking for one, but have none.",
    whyItMatters: "AI may first take over the junior, routine tasks young people are hired for, so they may be hit before everyone else.",
  },
  5: {
    measures: "Number of people in administrative work, customer support, translation and software development.",
    whyItMatters: "It is the most direct measure of whether AI is replacing work.",
  },
  6: {
    measures: "Number of people working in publishing, telecoms, IT services, consulting, legal and accounting.",
    whyItMatters: "These industries use AI most; their figures come monthly or quarterly, faster than those by occupation.",
  },
  7: {
    measures: "Output produced per hour worked.",
    whyItMatters: "If AI makes workers more productive, this is the first place the gain should appear.",
  },
  8: {
    measures: "Pay per hour worked, employer contributions included, corrected for price rises.",
    whyItMatters: "It shows whether workers share in the productivity gains of AI.",
  },
  9: {
    measures: "Share of the value produced that goes to workers as pay; the rest goes to profits and capital.",
    whyItMatters: "If AI replaces work with machines and software, this share falls.",
  },
  10: {
    measures: "How unequally income is shared, as one number: the higher, the more unequal.",
    whyItMatters: "It shows whether the gains of AI go to a few.",
  },
  11: {
    measures: "Income households have left after taxes and benefits, corrected for price rises.",
    whyItMatters: "If AI reduces jobs or pay, this is where households feel it.",
  },
  12: {
    measures: "What households spend, corrected for price rises.",
    whyItMatters: "It shows whether AI's effects on jobs and income have reached spending.",
  },
  13: {
    measures: "Share of their income after taxes that households save rather than spend.",
    whyItMatters: "Households who fear for their jobs may save more, before they spend less.",
  },
  14: {
    measures: "Monthly surveys of how households see their finances and whether they expect unemployment to rise.",
    whyItMatters: "Fear of losing a job to AI would show here before it shows in spending.",
  },
  15: {
    measures: "Number of firms going bankrupt.",
    whyItMatters: "It shows firms whose business AI makes obsolete, and the overall strain on firms.",
  },
  16: {
    measures: "Number of new firms started.",
    whyItMatters: "AI may help people start one-person businesses, or push laid-off workers into self-employment.",
  },
  17: {
    measures: "Surveys asking banks whether they are making loans harder to get.",
    whyItMatters: "Banks that see firms or households threatened by AI may tighten their lending first.",
  },
  18: {
    measures: "One daily number that sums up stress in stock, bond, money and currency markets.",
    whyItMatters: "If an AI investment boom turned to bust, it would show here first.",
  },
  19: {
    measures: "Share of household loans, such as credit cards and consumer loans, that are paid late.",
    whyItMatters: "If AI causes job losses, households may fall behind on their payments.",
  },
  20: {
    measures: "Money the largest cloud and AI companies spend on data centres, servers and chips.",
    whyItMatters: "It is the clearest measure of how much is being bet on AI.",
  },
  21: {
    measures: "What firms spend on computers, communication equipment and software, corrected for price changes.",
    whyItMatters: "It measures investment in AI across the whole economy, not only a few companies.",
  },
  22: {
    measures: "Share of businesses that say they use AI.",
    whyItMatters: "It shows how far the use of AI has spread beyond the tech industry.",
  },
  23: {
    measures: "Money spent each month building data centres.",
    whyItMatters: "It shows investment in AI turning into buildings, construction jobs and electricity demand.",
  },
  24: {
    measures: "Value produced by publishing, telecoms, IT and software firms, corrected for price changes.",
    whyItMatters: "Next to the jobs in these industries, it shows whether they grow without hiring.",
  },
  25: {
    measures: "Revenue of the companies that build and sell AI models.",
    whyItMatters: "It measures how much firms and people actually pay to use AI.",
  },
  26: {
    measures: "Operating profit of the same companies as a share of their revenue.",
    whyItMatters: "It shows whether selling AI makes money: revenue can grow while each sale loses money.",
  },
};

/**
 * What a Visitor should know before comparing Regions on the Same scale, on the Sources page, where Publishers
 * do not measure quite the same thing (issue #214). Keyed by the Indicator's number.
 */
export const COMPARISON_NOTES: Record<number, string> = {
  3:
    "Regions count job openings differently, so compare their moves rather than their sizes. The United States counts " +
    "only jobs that can start within 30 days, and includes government jobs. France leaves out public administration.",
  9:
    "The European Commission counts each self-employed person as earning an average employee's pay. How far apart " +
    "Regions are depends on that choice.",
};

/** What Leading and Lagging mean, in a few words (GLOSSARY.md). */
export const TIMING_MEANING = {
  leading: { label: "Leading", meaning: "It tends to move before the economic consequences appear." },
  lagging: { label: "Lagging", meaning: "It tends to move after the economic consequences have happened." },
} as const;

export type Timing = keyof typeof TIMING_MEANING;

/** The id of an Indicator's section on the Sources page, from its name: "Unemployment rate" → "unemployment-rate". */
export const sourcesAnchor = (indicatorName: string) =>
  indicatorName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

/**
 * What a plain "percent" is a percentage of, for the Region tiles' one-line description
 * ("% of labour force"; Owner, 2026-12-14). "%" rather than "Percentage", so it fits on one line.
 * Keyed by the Indicator's number. A unit that already says it ("percent of firms") needs no entry.
 */
export const PERCENT_OF: Record<number, string> = {
  1: "% of labour force",
  3: "% of jobs",
  4: "% of young labour force",
  13: "% of income",
  14: "Chance of more jobless",
  17: "% of banks, net",
  19: "% of loans",
  26: "% of revenue",
};
