import { expect, type Locator, type Page, test } from "@playwright/test";
import { TODAY } from "./test-database";

// The Region and period choices at the top of the Data dashboard (issue #79),
// which every card in every tab follows.

const TABS = ["Jobs", "Wages & productivity", "Households", "Finance & failures", "AI investment"];

async function openData(page: Page, address = "/data") {
  await page.clock.setFixedTime(TODAY);
  await page.goto(address);
}

const cards = (page: Page) => page.getByRole("tabpanel").getByRole("region");

/** Waits until a card has loaded, or has said it has nothing to show. */
async function loaded(card: Locator) {
  await expect(card.getByRole("img", { name: /, (US|EU|FR)/ }).or(card.getByText(/^No data for /))).toBeVisible();
}

test("the page opens on All regions and 10Y", async ({ page }) => {
  await openData(page);
  await expect(page.getByRole("radiogroup", { name: "Region" }).getByRole("radio", { checked: true })).toHaveText("All regions");
  await expect(page.getByRole("radiogroup", { name: "Period" }).getByRole("radio", { checked: true })).toHaveText("10Y");
});

test("choosing FR shows only France on every card in every tab, and the address keeps it", async ({ page }) => {
  await openData(page);
  await page.getByRole("radio", { name: "FR" }).click();
  await expect(page).toHaveURL("/data?region=FR");

  for (const tab of TABS) {
    await page.getByRole("tab", { name: tab }).click();
    await expect(page).toHaveURL(/region=FR/);
    for (const card of await cards(page).all()) {
      await loaded(card);
      // Either France's latest value and line, or the reason there is none.
      const shown = await card.getByRole("listitem").allInnerTexts();
      expect(shown.length).toBeLessThanOrEqual(1);
      for (const text of shown) expect(text).toMatch(/^FR/);
      if (shown.length === 0) await expect(card).toContainText("No data for FR");
      else await expect(card.getByRole("img", { name: /, FR, / })).toBeVisible();
    }
  }

  // A shared link opens France again.
  await page.getByRole("tab", { name: "Jobs" }).click();
  await page.reload();
  await expect(page.getByRole("radio", { name: "FR" })).toBeChecked();
  const unemployment = page.getByRole("region", { name: "Unemployment rate", exact: true });
  await expect(unemployment.getByRole("listitem")).toHaveCount(1);
  await expect(unemployment.getByRole("listitem")).toContainText("7.7%");
});

test("MAX with All regions starts every productivity line at the EU's first date", async ({ page }) => {
  await openData(page, "/data?tab=wages-and-productivity");
  await page.getByRole("radio", { name: "MAX" }).click();
  await expect(page).toHaveURL("/data?tab=wages-and-productivity&period=MAX");

  const chart = page.getByRole("region", { name: "Labour productivity per hour" }).getByRole("img", { name: /Labour productivity/ });
  // The United States start in 1947 and France in 1980, but the EU only in 1995.
  await expect(chart).toHaveAccessibleName(/, US, EU, FR, Jan 1995 to /);
  // The first date on the chart has a value for every Region.
  await chart.focus();
  await page.keyboard.press("Home");
  const values = page.getByRole("status").filter({ hasText: "Q1 1995" });
  for (const region of ["US", "EU", "FR"]) await expect(values).toContainText(region);
});

test("MAX with one Region shows its full history", async ({ page }) => {
  await openData(page, "/data?tab=wages-and-productivity&region=US&period=MAX");
  const chart = page.getByRole("region", { name: "Labour productivity per hour" }).getByRole("img", { name: /Labour productivity/ });
  await expect(chart).toHaveAccessibleName(/, US, Jan 1947 to /);
});

test("30Y reaches back past 1995, so the Internet wave is shown", async ({ page }) => {
  await openData(page);
  await page.getByRole("radio", { name: "30Y" }).click();
  await expect(page).toHaveURL("/data?period=30Y");
  const chart = page.getByRole("region", { name: "Unemployment rate", exact: true }).getByRole("img", { name: /Unemployment rate/ });
  await expect(chart).toHaveAccessibleName(/Dec 1996 to Dec 2026/);
  // Narrow charts shorten the band's name.
  await expect(chart.getByText(/^Internet( wave)?$/)).toBeVisible();
});

test("a card has the same height with All regions and with one Region", async ({ page }) => {
  await openData(page);
  const card = page.getByRole("region", { name: "Unemployment rate", exact: true });
  await expect(card.getByRole("listitem")).toHaveCount(3);
  const allRegions = (await card.boundingBox())!.height;

  await page.getByRole("radio", { name: "EU" }).click();
  await expect(card.getByRole("listitem")).toHaveCount(1);
  await expect(card.getByRole("listitem")).toContainText("5.9%");
  expect((await card.boundingBox())!.height).toBe(allRegions);
});
