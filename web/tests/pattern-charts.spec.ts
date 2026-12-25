import { expect, type Locator, type Page, test } from "@playwright/test";
import { TODAY } from "./test-database";

// The Pattern charts of the Signals dashboard (issue #185): bars that count how many of the Pattern's Indicators
// show an unusual rise or fall at once, against the number it needs. The Large view draws the same bars over one
// strip per Indicator. The Unusual values counted are in test-database.ts.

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
  const one = ((await middle(0)) - (await middle(outOf))) / outOf;
  const painted = await chart.locator("rect, path").evaluateAll((shapes) =>
    shapes.map((shape) => {
      const { x, height } = shape.getBoundingClientRect();
      return { x, height, fill: getComputedStyle(shape).fill };
    }),
  );
  const names: Record<string, string> = { "rgb(18, 23, 23)": "black", "rgb(162, 168, 167)": "grey" };
  return painted
    .filter((shape) => names[shape.fill] && shape.height > 1)
    .sort((a, b) => a.x - b.x)
    .map((shape) => `${Math.round(shape.height / one)} ${names[shape.fill]}`);
}

/** Follows the bars with the keyboard, from the latest back to a column. */
async function follow(page: Page, chart: Locator, columnsBack: number) {
  await chart.focus();
  await page.keyboard.press("End");
  for (let i = 0; i < columnsBack; i++) await page.keyboard.press("ArrowLeft");
}
const tooltip = (page: Page, title: string) => page.getByRole("status").filter({ hasText: title });

test("the three cards draw bars and the number the Pattern needs, without strips, for every Region and period", async ({ page }) => {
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
        // The strips' names and legend are on the Large view only.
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
  expect(await barsOf(chart, 6)).toEqual(["1 grey", "1 grey", "3 black", "3 black", "3 grey", "3 grey", "3 grey"]);
  // Over 30 years, a year holds both: 2024 is black, 2025 is not.
  await open(page, "/?period=30Y");
  await expect(chart).toBeVisible();
  expect(await barsOf(chart, 6)).toEqual(["3 black", "3 grey"]);
});

test("a quarter where two Indicators take turns counts its highest month, not both; on the line, a bar is black", async ({ page }) => {
  await open(page);
  const chart = chartOf(card(page, W6));
  await expect(chart).toBeVisible();
  // Q1 2019: the saving rate in January, consumption in February. Q3 and Q4 2026: both at once, and W6 needs 2.
  expect(await barsOf(chart, 4)).toEqual(["1 grey", "2 black", "2 black"]);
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

test("the Large view draws the card's bars with the strips and their legend under them", async ({ page }) => {
  for (const { address, question, outOf } of PATTERNS) {
    await open(page);
    await expect(chartOf(card(page, question))).toBeVisible();
    const onCard = await barsOf(chartOf(card(page, question)), outOf);
    await open(page, `/signals/${address}`);
    const pattern = card(page, question);
    await expect(chartOf(pattern)).toBeVisible();
    expect(await barsOf(chartOf(pattern), outOf)).toEqual(onCard);
    await expect(pattern.getByText(/ · (up|down|tighter)$/)).toHaveCount(outOf);
    for (const words of ["Unusual rise or fall", "None in the direction shown", "Too little history to judge"]) {
      await expect(pattern.getByText(words, { exact: true })).toBeVisible();
    }
  }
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

test("nothing on the Signals dashboard or a Large view is called worrying", async ({ page }) => {
  for (const address of ["/", "/signals/w2", "/signals/w6", "/signals/w7"]) {
    await open(page, address);
    await expect(latestReleases(page.locator("body")).first()).toBeAttached();
    await expect(page.getByText(/worrying/i)).toHaveCount(0);
    await expect(page.getByRole("img", { name: /worrying/i })).toHaveCount(0);
    await expect(page.getByRole("img", { description: /worrying/i })).toHaveCount(0);
  }
});
