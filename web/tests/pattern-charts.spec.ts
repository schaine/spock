import { expect, type Locator, type Page, test } from "@playwright/test";
import { TODAY } from "./test-database";

// The Pattern charts of the Insights dashboard (issue #185): bars that count how many of the Pattern's Indicators
// show an unusual rise or fall at once, against the number it needs. The Large view draws the same bars over a
// grid, one row per Indicator (issue #186). The Unusual values counted are in test-database.ts.

async function open(page: Page, address = "/") {
  await page.clock.setFixedTime(TODAY);
  await page.goto(address);
}

const W2 = "Is AI investment replacing the jobs it targets?";
const W6 = "Are households getting worried and cutting back?";
const W7 = "Is the financial system turning against firms and households?";
const PATTERNS = [
  { address: "w2", question: W2, first: "AI-exposed occupations", outOf: 6, needed: 3 },
  { address: "w6", question: W6, first: "Unemployment fears", outOf: 4, needed: 2 },
  { address: "w7", question: W7, first: "Lending standards", outOf: 5, needed: 3 },
];
const card = (page: Page, question: string) => page.getByRole("region", { name: question, exact: true });
const chartOf = (pattern: Locator) => pattern.getByRole("img", { name: /, (US|FR|EU), / });
const latestReleases = (pattern: Locator) => pattern.getByRole("list", { name: "Each Indicator's latest release" });

/** The bars a Visitor sees, from left to right: their colour, and their height in Indicators. */
async function barsOf(chart: Locator, outOf: number) {
  // The gridlines' numbers, 0 and the highest, say how tall one Indicator is.
  const middle = async (count: number) => {
    const box = (await chart.getByText(String(count), { exact: true }).boundingBox())!;
    return box.y + box.height / 2;
  };
  const zero = await middle(0);
  const one = (zero - (await middle(outOf))) / outOf;
  const painted = await chart.locator("rect, path").evaluateAll((shapes) =>
    shapes.map((shape) => {
      const { x, y, width, height } = shape.getBoundingClientRect();
      return { x, y, middle: x + width / 2, height, fill: getComputedStyle(shape).fill };
    }),
  );
  const names: Record<string, string> = { "rgb(18, 23, 23)": "black", "rgb(162, 168, 167)": "grey" };
  return painted
    // The grid's cells are below the zero line.
    .filter((shape) => names[shape.fill] && shape.height > 1 && shape.y < zero)
    .sort((a, b) => a.x - b.x)
    .map((shape) => ({ middle: shape.middle, words: `${Math.round(shape.height / one)} ${names[shape.fill]}` }));
}
const barWords = async (chart: Locator, outOf: number) => (await barsOf(chart, outOf)).map((bar) => bar.words);

/** An Indicator's row of the grid, column by column: its cells, and the middle of each. */
async function cellsOf(pattern: Locator, indicator: string, columns: number) {
  const chart = chartOf(pattern);
  const name = (await pattern.getByRole("link", { name: indicator, exact: true }).boundingBox())!;
  const { right, painted } = await chart.evaluate((svg) => ({
    right: svg.getBoundingClientRect().right,
    painted: [...svg.querySelectorAll("rect, path")].map((shape) => {
      const { x, y, width, height } = shape.getBoundingClientRect();
      return { x, y, width, height, fill: getComputedStyle(shape).fill };
    }),
  }));
  const kind = (fill: string) =>
    fill === "rgb(18, 23, 23)" ? "black" : fill === "rgb(230, 235, 235)" ? "grey" : fill.startsWith("url(") ? "hatched" : null;
  // The row starts beside its name on a computer, just under it on a phone; the next one starts lower.
  const inRow = painted.filter(
    (s) => kind(s.fill) && s.width > 1 && s.height > 15 && s.height < 40 && s.y > name.y - 12 && s.y < name.y + name.height + 8,
  );
  const top = Math.min(...inRow.map((s) => s.y));
  const cells = inRow.filter((s) => s.y - top < 2).map((s) => ({ middle: s.x + s.width / 2, kind: kind(s.fill)! }));
  // Columns are all but the same width, and the last ends at the chart's right edge.
  const middles = cells.map((c) => c.middle).sort((a, b) => a - b);
  const width = Math.min(...middles.slice(1).map((m, i) => m - middles[i]));
  const kinds = Array.from({ length: columns }, () => "empty");
  for (const cell of cells) kinds[columns - 1 - Math.floor((right - cell.middle) / width)] = cell.kind;
  return { cells, words: inRuns(kinds) };
}

/** "9 hatched, 1 black": a row's cells, from left to right, as runs of the same kind. */
function inRuns(kinds: string[]): string {
  const runs: { kind: string; count: number }[] = [];
  for (const kind of kinds) {
    const last = runs.at(-1);
    if (last?.kind === kind) last.count += 1;
    else runs.push({ kind, count: 1 });
  }
  return runs.map((r) => `${r.count} ${r.kind}`).join(", ");
}

/** Follows the bars with the keyboard, from the latest back to a column. */
async function follow(page: Page, chart: Locator, columnsBack: number) {
  await chart.focus();
  await page.keyboard.press("End");
  for (let i = 0; i < columnsBack; i++) await page.keyboard.press("ArrowLeft");
}
const tooltip = (page: Page, title: string) => page.getByRole("status").filter({ hasText: title });

test("the three cards draw bars and the number the Pattern needs, without the grid, for every Region and period", async ({ page }) => {
  for (const { period, from, note } of [
    { period: "5Y", from: "Dec 2021 to Dec 2026", note: null },
    { period: "10Y", from: "Q4 2016 to Q4 2026", note: "Each bar: the highest month of the quarter" },
    { period: "30Y", from: "1996 to 2026", note: "Each bar: the highest month of the year" },
    { period: "MAX", from: "\\d{4} to 2026", note: "Each bar: the highest month of the year" },
  ]) {
    for (const region of ["US", "FR", "EU"]) {
      await open(page, `/?region=${region}&period=${period}`);
      for (const { question, first, outOf, needed } of PATTERNS) {
        const pattern = card(page, question);
        await expect(pattern.getByRole("img", { name: new RegExp(`^${first}, .+, ${region}, ${from}$`) })).toBeVisible();
        await expect(pattern.getByText(`How many show an unusual rise or fall? · of ${outOf}`)).toBeVisible();
        await expect(pattern.getByText(new RegExp(`^Pattern needs ${needed}`))).toBeVisible();
        await expect(pattern.getByText(/^Each bar:/)).toHaveText(note ? [note] : []);
        // The grid's names and legend are on the Large view only.
        await expect(pattern.getByText(/ · (up|down|tighter)$/)).toHaveCount(0);
        await expect(pattern.getByText("Too little history to judge", { exact: true })).toHaveCount(0);
      }
    }
  }
});

test("W2's bars are black with AI-exposed occupations among the 3, grey without them", async ({ page }) => {
  await open(page);
  const chart = chartOf(card(page, W2));
  await expect(chart).toBeVisible();
  // Q1 and Q2 2024 count 1; Q3 and Q4 are on the line with AI-exposed occupations; Q1 to Q3 2025 without them.
  expect(await barWords(chart, 6)).toEqual(["1 grey", "1 grey", "3 black", "3 black", "3 grey", "3 grey", "3 grey"]);
  // Over 30 years, a year holds both: 2024 is black, 2025 is not.
  await open(page, "/?period=30Y");
  await expect(chart).toBeVisible();
  expect(await barWords(chart, 6)).toEqual(["3 black", "3 grey"]);
});

test("a quarter where two Indicators take turns counts its highest month, not both; on the line, a bar is black", async ({ page }) => {
  await open(page);
  const chart = chartOf(card(page, W6));
  await expect(chart).toBeVisible();
  // Q1 2019: the saving rate in January, consumption in February. Q3 and Q4 2026: both at once, and W6 needs 2.
  expect(await barWords(chart, 4)).toEqual(["1 grey", "2 black", "2 black"]);
});

test("a bar's tooltip gives its period, its count and the Indicators that count, by the keyboard", async ({ page }) => {
  await open(page);
  await follow(page, chartOf(card(page, W6)), 0);
  const latest = tooltip(page, "Q4 2026 · 2 of 4 show an unusual rise or fall");
  await expect(latest).toContainText("Saving rate0.0 points over a year · Oct 2026");
  await expect(latest).toContainText("Real consumption0.0% over a year · Oct 2026");
  await expect(latest).not.toContainText("Unemployment fears");

  // Arrears counted from Q2 2020 to Q1 2021; Q2 2020 is 26 quarters back.
  await follow(page, chartOf(card(page, W7)), 26);
  await expect(tooltip(page, "Q2 2020 · 1 of 5 shows an unusual rise or fall")).toContainText("Household arrears0.0 points over a year · Q2 2020");
  // A quarter with no bar still says so.
  await page.keyboard.press("ArrowLeft");
  await expect(tooltip(page, "Q1 2020 · 0 of 5 show an unusual rise or fall")).toBeVisible();
});

test("a bar's tooltip opens by pointer; on a phone a tap pins it, and a tap elsewhere closes it", async ({ page, isMobile }) => {
  await open(page);
  const w7 = card(page, W7);
  const chart = chartOf(w7);
  await chart.scrollIntoViewIfNeeded();
  const box = (await chart.boundingBox())!;
  const latest = { x: box.width - 4, y: box.height / 2 };
  if (isMobile) await chart.tap({ position: latest });
  else await chart.hover({ position: latest });
  // Once pinned, it is announced as a small dialog rather than a status.
  const shown = page.getByRole(isMobile ? "dialog" : "status").filter({ hasText: "Q4 2026 · 1 of 5 shows an unusual rise or fall" });
  // Lending standards are judged on their level.
  await expect(shown).toContainText("Lending standards40.0% · Q3 2026");
  if (isMobile) await w7.getByText("How many show an unusual rise or fall?").tap();
  else await page.mouse.move(0, 0);
  await expect(shown).toHaveCount(0);
});

test("on a 375 px phone, a bar's tooltip fits the screen, each Indicator's name on one line", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await open(page);
  await follow(page, chartOf(card(page, W6)), 0);
  const latest = tooltip(page, "Q4 2026 · 2 of 4 show an unusual rise or fall");
  await expect(latest).toBeVisible();
  const box = (await latest.boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(375);
  const name = (await latest.getByText("Real consumption", { exact: true }).boundingBox())!;
  expect(name.height).toBeLessThan(24);
});

test("the Large view draws the card's bars over a grid, with its caption and legend", async ({ page }) => {
  for (const { address, question, outOf } of PATTERNS) {
    await open(page);
    await expect(chartOf(card(page, question))).toBeVisible();
    const onCard = await barWords(chartOf(card(page, question)), outOf);
    await open(page, `/insights/${address}`);
    const pattern = card(page, question);
    await expect(chartOf(pattern)).toBeVisible();
    expect(await barWords(chartOf(pattern), outOf)).toEqual(onCard);
    await expect(pattern.getByText(/ · (up|down|tighter)$/)).toHaveCount(outOf);
    for (const words of [
      "Only the direction shown beside each Indicator counts.",
      "Unusual rise or fall",
      "None in the direction shown",
      "Too little history to judge",
    ]) {
      await expect(pattern.getByText(words, { exact: true })).toBeVisible();
    }
    // The names in the grid lead to the Indicators, so there is no list of them.
    await expect(page.getByRole("button", { name: /^Linked to/ })).toHaveCount(0);
  }
});

test("a cell is black where its Indicator counts, grey where it does not, hatched with too little history, empty with no release", async ({ page }) => {
  // From Q4 2016 to Q4 2026, 41 quarters.
  await open(page, "/insights/w6");
  const w6 = card(page, W6);
  await expect(chartOf(w6)).toBeVisible();
  // The saving rate starts in January 2014, so it is judged from 2019; it counts in January 2019, and since August 2026.
  expect((await cellsOf(w6, "Saving rate", 41)).words).toBe("9 hatched, 1 black, 29 grey, 2 black");
  // Unemployment fears start in January 2014 too, and never count.
  expect((await cellsOf(w6, "Unemployment fears", 41)).words).toBe("9 hatched, 32 grey");
  await expect(w6.getByText("No data for US", { exact: true })).toHaveCount(1);

  await open(page, "/insights/w7");
  const w7 = card(page, W7);
  await expect(chartOf(w7)).toBeVisible();
  // Lending standards still count in Q4 2026, before that quarter's release, as in the bar above.
  expect((await cellsOf(w7, "Lending standards", 41)).words).toBe("39 grey, 2 black");
  expect((await cellsOf(w7, "Household arrears", 41)).words).toBe("14 grey, 3 black, 23 grey, 1 empty");
  await expect(w7.getByText("No data for US", { exact: true })).toHaveCount(3);

  // Software developers are counted once a year: each release fills its four quarters.
  await open(page, "/insights/w2");
  const w2 = card(page, W2);
  await expect(chartOf(w2)).toBeVisible();
  expect((await cellsOf(w2, "AI-exposed occupations", 41)).words).toBe("29 hatched, 4 black, 4 hatched, 4 empty");

  // Its first year has too little history too, and nothing comes before it.
  await open(page, "/insights/w6?period=30Y");
  await expect(chartOf(w6)).toBeVisible();
  expect((await cellsOf(w6, "Saving rate", 31)).words).toBe("18 empty, 5 hatched, 1 black, 6 grey, 1 black");
});

test("the grid's columns stand under the bars, for every period", async ({ page }) => {
  for (const { period, columns } of [
    { period: "5Y", columns: 61 },
    { period: "10Y", columns: 41 },
    { period: "30Y", columns: 31 },
    // From the first change over a year, in 2015.
    { period: "MAX", columns: 12 },
  ]) {
    await open(page, `/insights/w6?period=${period}`);
    const w6 = card(page, W6);
    await expect(chartOf(w6)).toBeVisible();
    const bars = (await barsOf(chartOf(w6), 4)).map((bar) => bar.middle);
    const black = [];
    for (const indicator of ["Saving rate", "Real consumption"]) {
      black.push(...(await cellsOf(w6, indicator, columns)).cells.filter((c) => c.kind === "black").map((c) => c.middle));
    }
    expect(bars.length).toBeGreaterThan(0);
    // Each bar has a black cell right under it, and each black cell a bar right above.
    for (const bar of bars) expect(Math.min(...black.map((cell) => Math.abs(cell - bar)))).toBeLessThan(1);
    for (const cell of black) expect(Math.min(...bars.map((bar) => Math.abs(cell - bar)))).toBeLessThan(1);
  }
});

test("by the arrow keys, each cell says its Indicator, its period, what it shows, for how many months and its value", async ({ page }) => {
  await open(page, "/insights/w6");
  await follow(page, chartOf(card(page, W6)), 0);
  await expect(tooltip(page, "Q4 2026 · 2 of 4 show an unusual rise or fall")).toBeVisible();
  // Down goes from the bar to the cells under it, row by row.
  await page.keyboard.press("ArrowDown");
  await expect(tooltip(page, "Unemployment fears")).toHaveText("Unemployment fears · Q4 2026: not unusually high. 41.8%");
  await page.keyboard.press("ArrowDown");
  await expect(tooltip(page, "Saving rate")).toHaveText("Saving rate · Q4 2026: unusual rise, 3 of 3 months. 0.0 points over a year");
  await page.keyboard.press("ArrowDown");
  await expect(tooltip(page, "Real consumption")).toHaveText("Real consumption · Q4 2026: unusual fall, 3 of 3 months. 0.0% over a year");
  await page.keyboard.press("ArrowUp");
  // Left and right follow the row.
  await page.keyboard.press("ArrowLeft");
  await expect(tooltip(page, "Saving rate")).toHaveText("Saving rate · Q3 2026: unusual rise, 2 of 3 months. 0.0 points over a year");
  await page.keyboard.press("ArrowLeft");
  await expect(tooltip(page, "Saving rate")).toHaveText("Saving rate · Q2 2026: no unusual rise. 0.0 points over a year");
  await page.keyboard.press("Home");
  await expect(tooltip(page, "Saving rate")).toHaveText("Saving rate · Q4 2016: too little history to judge");
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("ArrowUp");
  await expect(tooltip(page, "Q4 2016 · 0 of 4 show an unusual rise or fall")).toBeVisible();
  await page.keyboard.press("Escape");

  // Judged on its level, and still counting before the quarter's release: the value says its own period.
  await open(page, "/insights/w7");
  await follow(page, chartOf(card(page, W7)), 0);
  await page.keyboard.press("ArrowDown");
  await expect(tooltip(page, "Lending standards")).toHaveText("Lending standards · Q4 2026: unusually tight, 3 of 3 months. 40.0% · Q3 2026");
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("ArrowLeft");
  await expect(tooltip(page, "Lending standards")).toHaveText("Lending standards · Q2 2026: not unusually tight. 5.0%");
  // The Indicators with no data between the two are passed over.
  await page.keyboard.press("ArrowDown");
  await expect(tooltip(page, "Household arrears")).toContainText("Household arrears · Q2 2026");

  // A yearly figure, in one of its quarters.
  await open(page, "/insights/w2");
  await follow(page, chartOf(card(page, W2)), 10);
  await page.keyboard.press("ArrowDown");
  await expect(tooltip(page, "AI-exposed occupations")).toHaveText(
    "AI-exposed occupations · Q2 2024: unusual fall, 3 of 3 months. 0.0% over a year · 2024",
  );

  // One column per month.
  await open(page, "/insights/w6?period=5Y");
  await follow(page, chartOf(card(page, W6)), 2);
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  await expect(tooltip(page, "Saving rate")).toHaveText("Saving rate · Oct 2026: unusual rise, 1 of 1 month. 0.0 points over a year");
});

test("a cell's tooltip opens by pointer; on a phone a tap pins it, and a tap elsewhere closes it", async ({ page, isMobile }) => {
  await open(page, "/insights/w7");
  const w7 = card(page, W7);
  const chart = chartOf(w7);
  await expect(chart).toBeVisible();
  const { cells } = await cellsOf(w7, "Lending standards", 41);
  const latest = cells.reduce((a, b) => (b.middle > a.middle ? b : a));
  const point = async (y: number) => {
    await chart.scrollIntoViewIfNeeded();
    const box = (await chart.boundingBox())!;
    const position = { x: latest.middle - box.x, y: y - box.y };
    if (isMobile) await chart.tap({ position });
    else await chart.hover({ position });
  };
  const middleOf = async (indicator: string) => {
    const name = (await w7.getByRole("link", { name: indicator, exact: true }).boundingBox())!;
    return isMobile ? name.y + name.height + 14 : name.y + name.height / 2;
  };
  const shown = page.getByRole(isMobile ? "dialog" : "status");
  await chart.scrollIntoViewIfNeeded();
  await point(await middleOf("Lending standards"));
  await expect(shown.filter({ hasText: "Lending standards" })).toHaveText(
    "Lending standards · Q4 2026: unusually tight, 3 of 3 months. 40.0% · Q3 2026",
  );
  if (isMobile) await w7.getByText("How many show an unusual rise or fall?").tap();
  else await page.mouse.move(0, 0);
  await expect(shown.filter({ hasText: "Q4 2026" })).toHaveCount(0);
  // The names and the numbers have nothing to say, left of the first column.
  if (!isMobile) {
    const name = (await w7.getByRole("link", { name: "Lending standards", exact: true }).boundingBox())!;
    await page.mouse.move(name.x + name.width + 70, name.y - 60);
    await page.mouse.move(name.x + name.width + 72, name.y - 60);
    await expect(shown.filter({ hasText: "Q4 2016" })).toHaveCount(0);
  }
  // A row with no data has nothing to say, not its neighbour's words.
  await chart.scrollIntoViewIfNeeded();
  await point(await middleOf("Financial stress"));
  await expect(shown.filter({ hasText: "Q4 2026" })).toHaveCount(0);
});

test("an Indicator's name in the grid opens its card on the Data dashboard, with the same Region and period", async ({ page }) => {
  await open(page, "/insights/w7?region=FR&period=5Y");
  await card(page, W7).getByRole("link", { name: "Household arrears", exact: true }).click();
  await expect(card(page, "Household loan arrears")).toBeInViewport();
  for (const [group, choice] of [["Region", "FR"], ["Period", "5Y"]]) {
    await expect(page.getByRole("radiogroup", { name: group }).getByRole("radio", { checked: true })).toHaveText(choice);
  }
  // The Region is named even when it is the Insights dashboard's default; 10Y is both dashboards' default.
  await open(page, "/insights/w2");
  await expect(card(page, W2).getByRole("link", { name: "Hyperscaler spending (worldwide)" })).toHaveAttribute("href", /^\/data\?region=US#/);
});

test("a row the Region lacks says so", async ({ page }) => {
  await open(page, "/insights/w7?region=FR");
  const w7 = card(page, W7);
  await expect(chartOf(w7)).toBeVisible();
  // The test database has French figures for business failures only.
  await expect(w7.getByText("No data for FR", { exact: true })).toHaveCount(4);
  await expect(latestReleases(w7)).toContainText("Household arrears: no data for FR.");
});

test("on a 375 px phone, each name is above its row and a cell's tooltip fits the screen", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  for (const address of ["w2", "w6", "w7"]) {
    await open(page, `/insights/${address}?period=5Y`);
    const pattern = page.getByRole("region");
    await expect(chartOf(pattern)).toBeVisible();
    for (const name of await pattern.getByRole("list", { name: "Indicators" }).getByRole("listitem").all()) {
      const box = (await name.boundingBox())!;
      expect(box.x + box.width).toBeLessThanOrEqual(375);
      expect(box.height).toBeGreaterThanOrEqual(24);
    }
  }
  await open(page, "/insights/w6");
  await follow(page, chartOf(card(page, W6)), 0);
  await page.keyboard.press("ArrowDown");
  const latest = tooltip(page, "Unemployment fears");
  await expect(latest).toBeVisible();
  const box = (await latest.boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(375);
});

test("a screen reader gets the count now and each Indicator's latest release, in the same words", async ({ page }) => {
  await open(page);
  // The arrears' Unusual value of Q1 2026 is no longer met after a Revision, so it does not count (ADR 0007).
  await expect(latestReleases(card(page, W7)).getByRole("listitem")).toHaveText([
    "Now: 1 of 5 shows an unusual rise or fall; the Pattern needs 3.",
    "Lending standards: Q3 2026, unusually tight.",
    "Financial stress: no data for US.",
    "Business failures: no data for US.",
    "New businesses: no data for US.",
    "Household arrears: Q3 2026, no unusual rise.",
  ]);
  await expect(latestReleases(card(page, W6))).toContainText("Real consumption: Oct 2026, unusual fall.");
  await open(page, "/?region=EU");
  // Household arrears in the EU: yearly from 2005, so 2025 has only 19 past changes, one short of the 20 needed.
  await expect(latestReleases(card(page, W7))).toContainText("Household arrears: 2025, too little history to judge.");
  await expect(latestReleases(card(page, W2))).toContainText("Data-centre building: no data for EU.");
});

test("nothing on the Insights dashboard or a Large view is called worrying", async ({ page }) => {
  for (const address of ["/", "/insights/w2", "/insights/w6", "/insights/w7"]) {
    await open(page, address);
    await expect(latestReleases(page.locator("body")).first()).toBeAttached();
    await expect(page.getByText(/worrying/i)).toHaveCount(0);
    await expect(page.getByRole("img", { name: /worrying/i })).toHaveCount(0);
    await expect(page.getByRole("img", { description: /worrying/i })).toHaveCount(0);
  }
});
