import { expect, type Page, test } from "@playwright/test";
import { FAILING_NOT_UPDATED_SINCE, REAL_PAY_LATEST_US, TODAY } from "./test-database";

// Missing and stale data on the Data dashboard (issues #81 and #147; spec #71,
// stories 23 and 36 to 38): "No data for FR" where a Region has none, the latest
// value with its period where it is older than the period shown, and "Not updated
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

test("with 5Y, a Region whose last value is older shows that value and its period, and no line", async ({ page }) => {
  await openData(page, "/data?tab=wages-and-productivity&period=5Y");
  const labourShare = card(page, "Labour share of income");
  const tile = (name: string) => labourShare.getByRole("listitem").filter({ hasText: name });
  await expect(tile("France")).toContainText("63.4%");
  await expect(tile("France")).toContainText("+0.5 pts");
  await expect(tile("France")).toContainText("2019");
  // Less than a year before the period starts.
  await expect(tile("European Union")).toContainText("61.7%");
  await expect(tile("European Union")).toContainText("2021");
  await expect(tile("United States")).not.toContainText("2026");
  await expect(labourShare).not.toContainText("No data");
  // Only the United States has a line, so only its tile hides one.
  await expect(labourShare.getByRole("img", { name: /^Labour share of income, US, Dec 2021 to/ })).toBeVisible();
  await expect(labourShare.getByRole("listitem").getByRole("button")).toHaveCount(1);
});

test("with 5Y, a daily Series that stopped keeps its change over a year", async ({ page }) => {
  await openData(page, "/data?tab=finance-and-failures&period=5Y");
  const eu = card(page, "Financial stress index").getByRole("listitem").filter({ hasText: "European Union" });
  await expect(eu).toContainText("28 Jun 2019");
  // Against 27 Jun 2018, the last value a year or more before.
  await expect(eu).toContainText("+100.0%");
});

test("with 10Y, the same Regions have lines, and their tiles no period", async ({ page }) => {
  await openData(page, "/data?tab=wages-and-productivity");
  const labourShare = card(page, "Labour share of income");
  await expect(labourShare.getByRole("img", { name: /^Labour share of income, US, EU, FR, / })).toBeVisible();
  await expect(labourShare.getByRole("listitem").filter({ hasText: "France" })).not.toContainText("2019");
});

test("with 5Y and that Region alone, the card shows its latest value and an empty chart", async ({ page }) => {
  await openData(page, "/data?tab=wages-and-productivity&period=5Y&region=FR");
  const labourShare = card(page, "Labour share of income");
  await expect(labourShare.getByRole("listitem")).toContainText("63.4%");
  await expect(labourShare.getByRole("listitem")).toContainText("2019");
  await expect(labourShare).not.toContainText("No data");
  const chart = labourShare.getByRole("img", { name: /^Labour share of income, no values, Dec 2021 to/ });
  await expect(chart).toBeVisible();
  // Its value axis would measure nothing.
  await expect(chart.getByText(/%$/)).toHaveCount(0);
});

test("with 5Y, a Region whose Series is coming soon still says No data", async ({ page }) => {
  await openData(page, "/data?tab=wages-and-productivity&period=5Y");
  const regions = card(page, "Real compensation per hour").getByRole("listitem");
  await expect(regions.nth(1)).toHaveText("No data for EU");
  await expect(regions.nth(2)).toHaveText("No data for FR");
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
