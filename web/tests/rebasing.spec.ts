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

test("unemployment with All regions is not rebased", async ({ page }) => {
  await openData(page);
  const unemployment = card(page, "Unemployment rate");
  await expect(unemployment.getByRole("img", { name: /Unemployment rate/ })).toBeVisible();
  await expect(unemployment.getByText(/^Index, /)).toHaveCount(0);

  await unemployment.getByRole("img", { name: /Unemployment rate/ }).focus();
  await page.keyboard.press("End");
  await expect(page.getByRole("status").filter({ hasText: "Oct 2026" })).toContainText("4.4%");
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
