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

test("with one Region, nothing is rebased", async ({ page }) => {
  await openData(page, "/data?region=US");
  const employment = card(page, "Total employment");
  await expect(employment.getByRole("img", { name: /Total employment, US/ })).toBeVisible();
  await expect(employment.getByText(/^Index, /)).toHaveCount(0);

  await employment.getByRole("img", { name: /Total employment/ }).focus();
  await page.keyboard.press("End");
  await expect(page.getByRole("status").filter({ hasText: "Oct 2026" })).toContainText(`${TOTAL_EMPLOYMENT_LATEST_US} thousand people`);
});
