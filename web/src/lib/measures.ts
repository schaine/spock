// The Measure switch (ADR 0008): how a chart shows an Indicator's values, as they are (Level), as the
// change over 12 months, or Rebased (Index 100). Which Measures a chart offers, and its lines in each.
import { BALANCE, changesInPoints, changeOverAYear } from "@/lib/format";
import { drawsLine, type IndicatorFigures, type LineFigures, type LinePoint, type Scope } from "@/lib/indicator-data";

/** In the switch's order. */
export const MEASURES = ["Level", "12-month change", "Index 100"] as const;
export type Measure = (typeof MEASURES)[number];
export const isMeasure = (value: unknown): value is Measure => MEASURES.some((m) => m === value);

/** An Indicator's figures as its chart draws them in one Measure. Latest values stay real. */
export interface MeasuredFigures extends IndicatorFigures {
  measure: Measure;
  /** On Index 100, the date every line is set to 100; null otherwise. */
  rebasedAt: Date | null;
  /** On 12-month change, whether every line changes in points rather than in per cent. */
  inPoints: boolean;
  /** Whether Regions are compared that are not on the Same scale, so that Level is withheld. */
  notOnSameScale: boolean;
}

/**
 * Whether Regions in these units are shown as they are: on the Same scale, so one unit for every Region,
 * and that unit a percentage or an index on a fixed range such as "index (0 to 1)" (spec #71, stories 27
 * and 28); or with a survey balance among them, even next to a percentage, since a balance cannot be
 * Rebased (ADR 0008). Decided from the Series' units, never from their values.
 */
function shownAsTheyAre(units: string[]): boolean {
  if (units.includes(BALANCE)) return true;
  const unit = units[0];
  if (unit === undefined || units.some((u) => u !== unit)) return false;
  return unit === "percent" || unit.startsWith("percent ") || /\(0 to \d+\)$/.test(unit);
}

/**
 * Whether several Regions are compared that are not on the Same scale. With one Region, or one line drawn,
 * nothing is compared. The scale is decided from every Region's unit, including one with no value in the period shown.
 */
function comparesDifferentScales({ lines }: IndicatorFigures, scope: Scope): boolean {
  return scope === "All regions" && lines.filter(drawsLine).length > 1 && !shownAsTheyAre(lines.map((l) => l.unit));
}

/**
 * Whether the lines can be set to 100: never a survey balance (ADR 0008), nor a figure that reaches zero or
 * below in the period, such as lending standards, whose index would turn upside down. Companies are never Rebased.
 */
function canBeRebased({ lines }: IndicatorFigures, scope: Scope): boolean {
  return (
    scope !== "Worldwide" &&
    lines.every((l) => l.unit !== BALANCE && l.points.every((p) => p.value === null || p.value > 0))
  );
}

/** Whether any point has a value a year before: without one, a 12-month change would be an empty chart. */
const hasChanges = ({ lines }: IndicatorFigures) =>
  lines.some((l) => l.points.some((p) => p.value !== null && p.yearBefore != null));

/** The Measures a chart offers, in the switch's order, and the one it opens on; none when it draws no line. */
export function measuresFor(figures: IndicatorFigures, scope: Scope): { offered: Measure[]; opensOn: Measure } {
  if (!figures.lines.some(drawsLine)) return { offered: [], opensOn: "Level" };
  const differentScales = comparesDifferentScales(figures, scope);
  const offers: Record<Measure, boolean> = {
    Level: !differentScales,
    "12-month change": hasChanges(figures),
    // Regions not on the Same scale have no other way to be compared.
    "Index 100": differentScales || canBeRebased(figures, scope),
  };
  return { offered: MEASURES.filter((m) => offers[m]), opensOn: differentScales ? "Index 100" : "Level" };
}

/** The figures as the chart draws them in this Measure. */
export function inMeasure(figures: IndicatorFigures, measure: Measure, scope: Scope): MeasuredFigures {
  const notOnSameScale = comparesDifferentScales(figures, scope);
  const asTheyAre: MeasuredFigures = { ...figures, measure, rebasedAt: null, inPoints: false, notOnSameScale };
  if (measure === "Index 100") {
    const rebasing = rebased(figures.lines);
    return rebasing ? { ...asTheyAre, lines: rebasing.lines, rebasedAt: rebasing.at } : asTheyAre;
  }
  if (measure === "12-month change") {
    // One axis serves every line, so Regions not on the Same scale all change in per cent.
    const inPoints = !notOnSameScale && figures.lines.every((l) => changesInPoints(l.unit));
    return { ...asTheyAre, inPoints, lines: figures.lines.map((l) => changed(l, inPoints)) };
  }
  return asTheyAre;
}

/** Draws each point as its change from a year before; one with no value a year before is left empty. */
function changed(line: LineFigures, inPoints: boolean): LineFigures {
  const change = ({ value, yearBefore }: LinePoint) =>
    value === null || yearBefore == null ? null : changeOverAYear(value, yearBefore, inPoints);
  const points = line.points.map((p) => ({ date: p.date, value: change(p), real: p.value }));
  return { ...line, points, latestOnChart: points.at(-1)?.value ?? null };
}

/**
 * The chart's first common date: the first date every Region with values has one for. Where
 * frequencies never meet, the latest of the Regions' first dates.
 */
function firstCommonDate(regions: LineFigures[]): Date | null {
  const datesWithValues = regions
    .map((r) => r.points.filter((p) => p.value !== null).map((p) => p.date.getTime()))
    .filter((dates) => dates.length > 0);
  if (datesWithValues.length === 0) return null;
  const latestFirst = Math.max(...datesWithValues.map((dates) => dates[0]));
  const dateSets = datesWithValues.map((dates) => new Set(dates));
  const shared = datesWithValues
    .flat()
    .filter((d) => d >= latestFirst)
    .sort((a, b) => a - b)
    .find((d) => dateSets.every((dates) => dates.has(d)));
  return new Date(shared ?? latestFirst);
}

/**
 * Rebases each Region to 100 at the chart's first common date: each Region is divided by its own
 * value there, times 100 (spec #71, story 28).
 */
function rebased(regions: LineFigures[]): { lines: LineFigures[]; at: Date } | null {
  const at = firstCommonDate(regions);
  if (!at) return null;
  return {
    at,
    lines: regions.map((r) => {
      const base = r.points.find((p) => p.value !== null && p.date >= at)?.value;
      // A Region with no value from that date on, or a zero, cannot be rebased: its line is left empty.
      const onBase = (value: number | null) => (value === null || !base ? null : (value / base) * 100);
      return {
        ...r,
        points: r.points.map((p) => ({ date: p.date, value: onBase(p.value), real: p.value })),
        latestOnChart: onBase(r.latestOnChart),
      };
    }),
  };
}
