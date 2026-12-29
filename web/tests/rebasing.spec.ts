import { expect, type Page, test } from "@playwright/test";
import { AI_USE_LATEST_US, TODAY, TOTAL_EMPLOYMENT_LATEST_US } from "./test-database";

// Regions whose values are not on the same scale are rebased to 100 at the
// chart's first common date, with All regions only (issue #80; spec #71,
// stories 27 to 30). Latest values always stay real (story 23).

async function openData(page: Page, address = "/data") {
  await page.clock.setFixedTime(TODAY);
  await page.goto(address);
}

const card = (page: Page, name: string) => page.getByRole("region", { name, exact: true });

test("total employment with All regions is rebased, and its tiles show real figures in million people", async ({ page }) => {
  await openData(page);
  const employment = card(page, "Total employment");
  // 10Y starts in Dec 2016; France and the EU are quarterly, so the first date all three share is Jan 2017.
  await expect(employment.getByText("Index, Jan 2017 = 100")).toBeVisible();
  // The tile moves 165,300 thousand people up the scale, so the figure stays short.
  const us = employment.getByRole("listitem").filter({ hasText: /^United States/ });
  await expect(us).toContainText("165.3");
  await expect(us).toContainText("million people");
  await expect(us).not.toContainText(TOTAL_EMPLOYMENT_LATEST_US);

  // On the first common date, every Region reads 100.
  const chart = employment.getByRole("img", { name: /Total employment/ });
  await chart.focus();
  await page.keyboard.press("Home");
  await page.keyboard.press("ArrowRight");
  const values = page.getByRole("status").filter({ hasText: "Jan 2017" });
  for (const region of ["US", "EU", "FR"]) await expect(values).toContainText(`${region}100.0`);
  await expect(values).not.toContainText("thousand people");
});

test("the tooltip of a rebased chart shows each Region's index and its real figure at that date", async ({ page }) => {
  await openData(page);
  const employment = card(page, "Total employment");
  const chart = employment.getByRole("img", { name: /Total employment/ });
  await chart.focus();
  // The last date is Oct 2026, a US month; the last one all three Regions share is Jul 2026.
  await page.keyboard.press("End");
  await expect(page.getByRole("status").filter({ hasText: "Oct 2026" })).toContainText("US107.6 · 165.3 million people");
  for (let month = 0; month < 3; month++) await page.keyboard.press("ArrowLeft");
  const values = page.getByRole("status").filter({ hasText: "Jul 2026" });
  await expect(values).toContainText("US107.4 · 165.0 million people");
  await expect(values).toContainText("EU105.3 · 225.0 million people");
  await expect(values).toContainText("FR104.0 · 29.5 million people");

  // A hidden Region stays out of it.
  await employment.getByRole("button", { name: /France/ }).click();
  await chart.focus();
  await page.keyboard.press("End");
  for (let month = 0; month < 3; month++) await page.keyboard.press("ArrowLeft");
  await expect(values).toContainText("EU105.3 · 225.0 million people");
  await expect(values).not.toContainText("FR");
});

test("a real percentage in the tooltip says what it is a percentage of, as its tile does", async ({ page }) => {
  await openData(page, "/data?tab=finance-and-failures");
  const chart = card(page, "Household loan arrears").getByRole("img", { name: /Household loan arrears/ });
  await chart.focus();
  // From Q3 2026, the last US quarter, back to 2025, the last EU year.
  await page.keyboard.press("End");
  for (let quarter = 0; quarter < 6; quarter++) await page.keyboard.press("ArrowLeft");
  const values = page.getByRole("status").filter({ hasText: "Q1 2025" });
  await expect(values).toContainText("US100.0 · 3.0% of loans");
  await expect(values).toContainText("EU100.0 · 9.0% of population");
});

test("on a 375 px phone, a rebased chart's tooltip fits the screen, each Region's name on one line", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await openData(page, "/data?tab=wages-and-productivity");
  const chart = card(page, "Labour productivity per hour").getByRole("img", { name: /Labour productivity per hour/ });
  await chart.focus();
  await page.keyboard.press("End");
  const values = page.getByRole("status").filter({ hasText: "Q3 2026" });
  await expect(values).toContainText("US110.0 · 127.8 (28% above 2017)");
  const box = (await values.boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(375);
  for (const region of ["US", "EU", "FR"]) {
    // The chart draws the tooltip a second time just after the key press: a name replaced meanwhile is measured again.
    await expect(async () => {
      const name = await values.getByText(region, { exact: true }).boundingBox();
      expect(name?.height).toBeLessThan(24);
    }).toPass({ timeout: 5000 });
  }
});

test("unemployment with All regions is not rebased", async ({ page }) => {
  await openData(page);
  const unemployment = card(page, "Unemployment rate");
  await expect(unemployment.getByRole("img", { name: /Unemployment rate/ })).toBeVisible();
  await expect(unemployment.getByText(/^Index, /)).toHaveCount(0);

  await unemployment.getByRole("img", { name: /Unemployment rate/ }).focus();
  await page.keyboard.press("End");
  await expect(page.getByRole("status").filter({ hasText: "Oct 2026" })).toContainText("4.4%");
  // The last date all three Regions share: one real value each, and no index.
  await page.keyboard.press("ArrowLeft");
  const values = page.getByRole("status").filter({ hasText: "Sep 2026" });
  await expect(values).toHaveText("Sep 2026FR7.7%EU5.9%US3.9%");
});

test("the share of firms using AI, in percent of firms in every Region, is not rebased", async ({ page }) => {
  await openData(page, "/data?tab=ai-investment");
  const aiUse = card(page, "Share of firms using AI");
  const chart = aiUse.getByRole("img", { name: /Share of firms using AI, US, EU, FR/ });
  await expect(chart).toBeVisible();
  await expect(aiUse.getByText(/^Index, /)).toHaveCount(0);

  await chart.focus();
  await page.keyboard.press("End");
  await expect(page.getByRole("status").filter({ hasText: "16 Nov 2026" })).toContainText(AI_USE_LATEST_US);
});

test("income inequality, on the 0-to-100 scale in every Region, is not rebased", async ({ page }) => {
  await openData(page, "/data?tab=wages-and-productivity");
  const inequality = card(page, "Income inequality");
  const chart = inequality.getByRole("img", { name: /Income inequality, US, EU, FR/ });
  await expect(chart).toBeVisible();
  await expect(inequality.getByText(/^Index, /)).toHaveCount(0);
  await expect(inequality.getByText("Gini coefficient (0 to 100)", { exact: true })).toBeVisible();
  // FRED gives the US figure from 0 to 1 (0.490).
  await expect(inequality.getByRole("listitem").filter({ hasText: /^United States/ })).toContainText("49.0");

  await chart.focus();
  await page.keyboard.press("End");
  const values = page.getByRole("status").filter({ hasText: "2025" });
  await expect(values).toContainText("49.0 Gini coefficient (0 to 100)");
  await expect(values).toContainText("30.4 Gini coefficient (0 to 100)");
});

test("consumer confidence with All regions is not rebased, and shows negative values as they are", async ({ page }) => {
  await openData(page, "/data?tab=households");
  const confidence = card(page, "Consumer confidence and unemployment fears");
  // The United States has no confidence figure: its unemployment expectations answer another question (Owner, 2026-12-28).
  const chart = confidence.getByRole("img", { name: /Consumer confidence and unemployment fears, EU, FR/ });
  await expect(chart).toBeVisible();
  await expect(confidence.getByText("No data for US")).toBeVisible();
  await expect(confidence.getByText(/^Index, /)).toHaveCount(0);
  const france = confidence.getByRole("listitem").filter({ hasText: /^France/ });
  await expect(france).toContainText("-20.2");
  // A balance changes in points: from -25.2 a year before.
  await expect(france).toContainText("+5.0 pts");

  await chart.focus();
  await page.keyboard.press("End");
  const values = page.getByRole("status").filter({ hasText: "Nov 2026" });
  await expect(values).toContainText("-20.2 balance of answers");
  await expect(values).toContainText("-16.5 balance of answers");
});

test("consumer confidence with the United States alone keeps its unemployment expectations", async ({ page }) => {
  await openData(page, "/data?tab=households&region=US");
  const confidence = card(page, "Consumer confidence and unemployment fears");
  await expect(confidence.getByText("41.8%")).toBeVisible();
  await expect(confidence.getByText("Chance of more jobless")).toBeVisible();
});

test("unemployment expectations, a percentage next to balances, are never rebased, and the axis names both units", async ({ page }) => {
  await openData(page, "/data/consumer-confidence-and-unemployment-fears?breakdown=unemployment-expectations");
  await expect(page.getByRole("img", { name: /Consumer confidence and unemployment fears, US, EU, FR/ })).toBeVisible();
  await expect(page.getByText(/^Index, /)).toHaveCount(0);
  await expect(page.getByText("US: percent · EU, FR: balance of answers")).toBeVisible();
});

test("with one Region, nothing is rebased", async ({ page }) => {
  await openData(page, "/data?region=US");
  const employment = card(page, "Total employment");
  await expect(employment.getByRole("img", { name: /Total employment, US/ })).toBeVisible();
  await expect(employment.getByText(/^Index, /)).toHaveCount(0);

  await employment.getByRole("img", { name: /Total employment/ }).focus();
  await page.keyboard.press("End");
  await expect(page.getByRole("status").filter({ hasText: "Oct 2026" })).toContainText(`${TOTAL_EMPLOYMENT_LATEST_US} thousand people`);
});
