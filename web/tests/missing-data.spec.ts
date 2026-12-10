import { expect, type Page, test } from "@playwright/test";
import { FAILING_NOT_UPDATED_SINCE, REAL_PAY_LATEST_US, TODAY } from "./test-database";

// Missing and stale data on the Data dashboard (issue #81; spec #71, stories
// 36 to 38): "No data for FR" where a Region has none, and "Not updated
// since…" in the "i" panel where a Series is failing or late.

async function openData(page: Page, address: string) {
  await page.clock.setFixedTime(TODAY);
  await page.goto(address);
}

const card = (page: Page, name: string) => page.getByRole("region", { name, exact: true });

async function openPanel(page: Page, name: string) {
  await card(page, name).getByRole("button", { name: `About ${name}` }).click();
  const panel = page.getByRole("dialog", { name });
  await expect(panel).toBeVisible();
  return panel;
}

test("with FR selected, the data-centre construction card stays and says No data for FR", async ({ page }) => {
  await openData(page, "/data?tab=ai-investment&region=FR");
  const dataCentres = card(page, "Data-centre construction spending");
  await expect(dataCentres).toContainText("No data for FR");
  await expect(dataCentres.getByRole("img", { name: /Data-centre construction spending,/ })).toHaveCount(0);
  // It keeps the height of the cards beside it.
  const beside = card(page, "Share of firms using AI");
  await expect(beside.getByRole("img", { name: /Share of firms using AI, FR/ })).toBeVisible();
  expect((await dataCentres.boundingBox())!.height).toBe((await beside.boundingBox())!.height);
});

test("with All regions, real pay per hour shows No data for FR and EU while they are coming soon", async ({ page }) => {
  await openData(page, "/data?tab=wages-and-productivity");
  const realPay = card(page, "Real compensation per hour");
  const regions = realPay.getByRole("listitem");
  await expect(regions).toHaveCount(3);
  await expect(regions.nth(1)).toHaveText("No data for EU");
  await expect(regions.nth(2)).toHaveText("No data for FR");
  await expect(regions.nth(0)).toContainText(REAL_PAY_LATEST_US);
});

test("a Series whose checks failed for 8 days shows Not updated since its last new value, in the i panel", async ({ page }) => {
  await openData(page, "/data?tab=finance-and-failures");
  const panel = await openPanel(page, "Business failures");
  await expect(panel).toContainText(`Not updated since ${FAILING_NOT_UPDATED_SINCE}.`);
  await expect(panel).toContainText("no new value for FR since that day");
  await page.keyboard.press("Escape");

  // A Series checked last night says nothing.
  await page.getByRole("tab", { name: "Jobs" }).click();
  const unemployment = await openPanel(page, "Unemployment rate");
  await expect(unemployment).toContainText("Lagging");
  await expect(unemployment).not.toContainText("Not updated");
});
