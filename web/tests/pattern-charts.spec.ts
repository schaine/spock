import { expect, type Locator, type Page, test } from "@playwright/test";
import { TODAY } from "./test-database";

// The Pattern charts of the Signals dashboard (issue #157): a heatmap, one row per Indicator, each cell
// shaded by where its figure sits in the Indicator's own history, seen from the worrying side, as the Owner
// approved on 2026-12-15 (docs/research/pattern-charts.md).

async function openSignals(page: Page, address = "/") {
  await page.clock.setFixedTime(TODAY);
  await page.goto(address);
}

const card = (page: Page, question: string) => page.getByRole("region", { name: question });
const W7 = "Is the financial system turning against firms and households?";
const latestReleases = (pattern: Locator) => pattern.getByRole("list", { name: "Each row's latest release" });

test("W7 draws a heatmap of its five Indicators in place of Chart coming soon, with its legend", async ({ page }) => {
  await openSignals(page);
  const w7 = card(page, W7);
  await expect(
    w7.getByRole("img", {
      name: /^Lending standards, Financial stress, Business failures, New businesses and Household arrears, US, Dec 2016 to Dec 2026/,
    }),
  ).toBeVisible();
  await expect(w7.getByText("Chart coming soon")).toHaveCount(0);
  await expect(w7.getByText("Outside its Usual range, the worrying way", { exact: true })).toBeVisible();
  await expect(w7.getByText("Too little history to judge", { exact: true })).toBeVisible();
});

test("each row says where its latest release sits in its own history, seen from the worrying side", async ({ page }) => {
  await openSignals(page);
  const w7 = card(page, W7);
  // Lending standards stayed at 5% from 2000, then reached 40% in Q3 2026: tighter than ever before.
  await expect(latestReleases(w7).getByRole("listitem")).toHaveText([
    "Lending standards, worrying tighter: Q3 2026, outside its Usual range, the worrying way.",
    "Financial stress: no data for US.",
    "Business failures: no data for US.",
    "New businesses: no data for US.",
    "Household arrears, worrying up: Q3 2026, on the usual side.",
  ]);
});

test("a yearly row draws one release a year, and a young one has too little history to judge", async ({ page }) => {
  await openSignals(page, "/?region=EU");
  // Household arrears in the EU: yearly from 2005, so 2025 has only 19 past changes, one short of the 20 needed.
  await expect(latestReleases(card(page, W7))).toContainText("Household arrears, worrying up: 2025, too little history to judge.");
});

test("a Pattern card draws the rows its Region has and says No data for the others", async ({ page }) => {
  await openSignals(page, "/?region=FR");
  const w2 = card(page, "Is AI investment replacing the jobs it targets?");
  // France has no data-centre building figures; firms using AI are yearly there, with too little history.
  const chart = w2.getByRole("img", { name: /^AI-exposed occupations, Hyperscaler spending, IT investment, Firms using AI, Data-centre building and AI model revenue, FR, Dec 2016 to Dec 2026/ });
  await expect(chart).toBeVisible();
  await expect(latestReleases(w2)).toContainText("Data-centre building: no data for FR.");
  await expect(latestReleases(w2)).toContainText("Firms using AI, worrying up: 2025, too little history to judge.");
  await expect(w2.getByText("Chart coming soon")).toHaveCount(0);
});

test("following the heatmap shows the date and each row's figure as the checks judge it", async ({ page }) => {
  await openSignals(page);
  const chart = card(page, W7).getByRole("img", { name: /^Lending standards/ });
  // The keyboard reaches the same cells as the pointer: End is the latest release.
  await chart.focus();
  await page.keyboard.press("End");
  const values = page.getByRole("status").filter({ hasText: "Q3 2026" });
  // Lending standards are judged on their level, household arrears on their change over a year.
  await expect(values).toContainText("Lending standards40.0% · Q3 2026");
  await expect(values).toContainText("Household arrears0.0 points over a year · Q3 2026");
  await expect(values).toContainText("Financial stress—");
});

test("W6 draws its four Indicators over the period chosen for the page", async ({ page }) => {
  await openSignals(page, "/?period=30Y");
  const w6 = card(page, "Are households getting worried and cutting back?");
  await expect(
    w6.getByRole("img", { name: /^Unemployment fears, Saving rate, Real consumption and Disposable income, US, Dec 1996 to Dec 2026/ }),
  ).toBeVisible();
});
