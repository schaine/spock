// How a chart's lines are drawn, shared by the chart, the tiles' line samples and
// the Break ticks (design-system/data-visualisation.md, Series).

export type LineStyle = "black" | "dashed-black" | "grey" | "thin-grey";

export const LINE_STYLES: Record<LineStyle, { stroke: string; width: number; dash?: string; words: string }> = {
  black: { stroke: "var(--color-series-us)", width: 2, words: "Solid black line" },
  // The EU's: black and dashed, since its silver token is too faint for a line.
  "dashed-black": { stroke: "var(--color-black)", width: 1.5, dash: "5 4", words: "Dashed black line" },
  grey: { stroke: "var(--color-series-fr)", width: 2, words: "Solid grey line" },
  // A company's, next to its total.
  "thin-grey": { stroke: "var(--color-series-fr)", width: 1.5, words: "Thin grey line" },
};
