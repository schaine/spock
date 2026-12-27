import { expect, type Page, test } from "@playwright/test";
import { AI_USE_EU_SENTENCE, FOUND_ON_FIRST_RUN, TODAY, UNEMPLOYMENT_SENTENCE } from "./test-database";

// The Detection banner of an Indicator whose Unusual value is Open, on the Data dashboard and on the Indicator's
// Large view (issue #199, ADR 0007, design-system/components/FlagBanner). The Unusual values are in test-database.ts.

async function open(page: Page, address: string) {
  await page.clock.setFixedTime(TODAY);
  await page.goto(address);
}

/** A card, or the Large view's chart: a region named after the Indicator, there once its data has loaded. */
const card = (page: Page, name: string) => page.getByRole("region", { name, exact: true });
const banner = (page: Page, indicator: string) => card(page, indicator).getByRole("button", { name: /^Unusual value detected/ });
const details = (page: Page) => page.getByRole("dialog", { name: "Unusual value detected", exact: true });

test("with All regions, one banner names the Regions, and opens one sentence per Region with its own dates", async ({ page }) => {
  await open(page, "/data");
  await expect(banner(page, "Unemployment rate")).toHaveText("Unusual value detected · US, FR, EU");
  await banner(page, "Unemployment rate").click();
  const items = details(page).getByRole("listitem");
  await expect(items).toHaveText([
    `US · since Sep 2026${UNEMPLOYMENT_SENTENCE.US}`,
    `FR · since Jun 2026${UNEMPLOYMENT_SENTENCE.FR}${FOUND_ON_FIRST_RUN}`,
    `EU · since Aug 2026${UNEMPLOYMENT_SENTENCE.EU}`,
  ]);
});

test("the banner follows the Region chosen, and leaves with it", async ({ page }) => {
  await open(page, "/data?region=FR");
  await expect(banner(page, "Unemployment rate")).toHaveText("Unusual value detected");
  await banner(page, "Unemployment rate").click();
  await expect(details(page).getByRole("listitem")).toHaveText([`FR · since Jun 2026${UNEMPLOYMENT_SENTENCE.FR}${FOUND_ON_FIRST_RUN}`]);
  await page.keyboard.press("Escape");

  // The share of firms using AI has one Open in the EU only, on a yearly figure; the United States' has ended.
  await page.getByRole("tab", { name: "AI investment" }).click();
  const aiUse = "Share of firms using AI";
  await expect(card(page, aiUse)).toBeVisible();
  await expect(banner(page, aiUse)).toHaveCount(0);
  await page.getByRole("radio", { name: "US" }).click();
  await expect(card(page, aiUse).getByText("United States")).toBeVisible();
  await expect(banner(page, aiUse)).toHaveCount(0);
  await page.getByRole("radio", { name: "All regions" }).click();
  await expect(banner(page, aiUse)).toHaveText("Unusual value detected · EU");
  await banner(page, aiUse).click();
  await expect(details(page).getByRole("listitem")).toHaveText([`EU · since 2024${AI_USE_EU_SENTENCE}${FOUND_ON_FIRST_RUN}`]);
});

test("an Indicator with no Unusual value, or only ones ended or no longer met, has no banner", async ({ page }) => {
  // Household loan arrears in the United States: one ended in Jan 2021, one no longer met after a Revision.
  await open(page, "/data?tab=finance-and-failures");
  await expect(card(page, "Household loan arrears")).toBeVisible();
  await expect(banner(page, "Household loan arrears")).toHaveCount(0);
  // Total employment has never had one.
  await open(page, "/data");
  await expect(card(page, "Total employment")).toBeVisible();
  await expect(banner(page, "Total employment")).toHaveCount(0);
});

test("the banner opens by keyboard and closes with Escape, and the card keeps its height", async ({ page }) => {
  await open(page, "/data");
  const height = async (name: string) => (await card(page, name).boundingBox())!.height;
  await expect(banner(page, "Unemployment rate")).toBeVisible();
  await expect(card(page, "Total employment")).toBeVisible();
  const closed = await height("Unemployment rate");
  // As tall as a card without a banner.
  expect(closed).toBe(await height("Total employment"));

  await banner(page, "Unemployment rate").focus();
  await page.keyboard.press("Enter");
  await expect(details(page)).toBeVisible();
  // Behind a phone's sheet the card is hidden from roles, so it is measured by its place on the page.
  expect((await page.getByText("Unusual value detected · US, FR, EU").locator("xpath=ancestor::*[@role='region']").boundingBox())!.height).toBe(closed);
  await page.keyboard.press("Escape");
  await expect(details(page)).toHaveCount(0);
  await expect(banner(page, "Unemployment rate")).toBeFocused();
});

test("the banner opens a pop-over on a computer and a sheet at the bottom of the screen on a phone", async ({ page, isMobile }) => {
  await open(page, "/data");
  await banner(page, "Unemployment rate").click();
  const screen = page.viewportSize()!;
  if (isMobile) {
    await expect.poll(async () => {
      const box = (await details(page).boundingBox())!;
      return [box.width, Math.round(box.y + box.height)];
    }).toEqual([screen.width, screen.height]);
  } else {
    expect((await details(page).boundingBox())!.width).toBeLessThan(screen.width / 2);
  }
});

test("the Large view shows the same banner, and its chart stays inside the card", async ({ page }) => {
  await open(page, "/data/unemployment-rate");
  await expect(banner(page, "Unemployment rate")).toHaveText("Unusual value detected · US, FR, EU");
  const view = (await card(page, "Unemployment rate").boundingBox())!;
  const chart = (await card(page, "Unemployment rate").getByRole("img", { name: /^Unemployment rate, / }).boundingBox())!;
  expect(chart.y + chart.height).toBeLessThanOrEqual(view.y + view.height);

  await banner(page, "Unemployment rate").click();
  await expect(details(page)).toContainText(UNEMPLOYMENT_SENTENCE.US);
  await page.keyboard.press("Escape");
  await page.getByRole("radio", { name: "EU" }).click();
  await expect(banner(page, "Unemployment rate")).toHaveText("Unusual value detected");
});

test("the Insights dashboard shows no Unusual value", async ({ page }) => {
  await open(page, "/");
  await expect(page.getByText("Divergence detected").or(page.getByText("Divergence", { exact: true })).first()).toBeVisible();
  await expect(page.getByText("Unusual value")).toHaveCount(0);
});
