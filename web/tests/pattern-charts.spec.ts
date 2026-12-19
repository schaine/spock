import { expect, type Locator, type Page, test } from "@playwright/test";
import { TODAY } from "./test-database";

// The Pattern charts of the Signals dashboard (issue #157): how many of the Pattern's Indicators point the
// worrying way at once, against the count it needs, over one strip per Indicator marked while it has an Unusual
// value open the worrying way, named "pointing the worrying way" since the page never names Unusual values (ADR 0009), as the Owner approved on 2026-12-19 (docs/research/pattern-charts.md).

async function openSignals(page: Page, address = "/") {
  await page.clock.setFixedTime(TODAY);
  await page.goto(address);
}

const card = (page: Page, question: string) => page.getByRole("region", { name: question });
const W7 = "Is the financial system turning against firms and households?";
const latestReleases = (pattern: Locator) => pattern.getByRole("list", { name: "Each row's latest release" });

test("W7 draws its count and five strips in place of Chart coming soon, with its legend", async ({ page }) => {
  await openSignals(page);
  const w7 = card(page, W7);
  await expect(
    w7.getByRole("img", {
      name: /^Lending standards, Financial stress, Business failures, New businesses and Household arrears, US, Dec 2016 to Dec 2026/,
    }),
  ).toBeVisible();
  await expect(w7.getByText("Chart coming soon")).toHaveCount(0);
  await expect(w7.getByText("How many point the worrying way")).toBeVisible();
  await expect(w7.getByText("Pointing the worrying way", { exact: true })).toBeVisible();
  await expect(w7.getByText("Not pointing that way", { exact: true })).toBeVisible();
  await expect(w7.getByText("Too little history to judge", { exact: true })).toBeVisible();
});

test("the chart says how many point the worrying way now, and where each row's latest release stands", async ({ page }) => {
  await openSignals(page);
  // Lending standards have an Unusual value open, tighter, since Q3 2026. Household arrears had one in 2020,
  // ended; the one from Q1 2026 is no longer met after a Revision, so it does not count (ADR 0007).
  await expect(latestReleases(card(page, W7)).getByRole("listitem")).toHaveText([
    "Pointing the worrying way now: 1 of 5; the Pattern needs 3.",
    "Lending standards, worrying tighter: Q3 2026, pointing the worrying way.",
    "Financial stress: no data for US.",
    "Business failures: no data for US.",
    "New businesses: no data for US.",
    "Household arrears, worrying up: Q3 2026, not pointing the worrying way.",
  ]);
});

test("a yearly row with too little history says so", async ({ page }) => {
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
  await expect(latestReleases(w2)).toContainText("Pointing the worrying way now: 0 of 6; the Pattern needs 3.");
  await expect(latestReleases(w2)).toContainText("Data-centre building: no data for FR.");
  await expect(latestReleases(w2)).toContainText("Firms using AI, worrying up: 2025, too little history to judge.");
  await expect(w2.getByText("Chart coming soon")).toHaveCount(0);
});

test("following the count shows the month, how many point the worrying way, and each row's figure", async ({ page }) => {
  await openSignals(page);
  const chart = card(page, W7).getByRole("img", { name: /^Lending standards/ });
  // The keyboard reaches the same months as the pointer: End is the latest.
  await chart.focus();
  await page.keyboard.press("End");
  const values = page.getByRole("status").filter({ hasText: "Dec 2026" });
  await expect(values).toContainText("Pointing the worrying way1 of 5");
  // Lending standards are judged on their level, household arrears on their change over a year.
  await expect(values).toContainText("Lending standardsPointing, 40.0% · Q3 2026");
  await expect(values).toContainText("Household arrears0.0 points over a year · Q3 2026");
  await expect(values).toContainText("Financial stress—");
});

test("the count follows the Unusual values that opened and ended", async ({ page }) => {
  await openSignals(page);
  const chart = card(page, W7).getByRole("img", { name: /^Lending standards/ });
  await chart.focus();
  await page.keyboard.press("Home");
  // From Dec 2016, month by month, to Jun 2020: household arrears had an Unusual value open from Q2 2020 to Q1 2021.
  for (let month = 0; month < 42; month++) await page.keyboard.press("ArrowRight");
  const values = page.getByRole("status").filter({ hasText: "Jun 2020" });
  await expect(values).toContainText("Pointing the worrying way1 of 5");
  await expect(values).toContainText("Household arrearsPointing");
});

test("W6 draws its four Indicators over the period chosen for the page", async ({ page }) => {
  await openSignals(page, "/?period=30Y");
  const w6 = card(page, "Are households getting worried and cutting back?");
  await expect(
    w6.getByRole("img", { name: /^Unemployment fears, Saving rate, Real consumption and Disposable income, US, Dec 1996 to Dec 2026/ }),
  ).toBeVisible();
  await expect(latestReleases(w6)).toContainText("the Pattern needs 2.");
});
