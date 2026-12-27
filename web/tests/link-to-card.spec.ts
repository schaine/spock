import { expect, type Page, test } from "@playwright/test";
import { TODAY } from "./test-database";

// A link that opens the Data dashboard on one Indicator's card (issue #150): its
// Core family tab, scrolled to the card, with the Region and period of the link.
// The Insights dashboard's "Linked to [X] Indicators" list leads here (#151).

async function openData(page: Page, address: string) {
  await page.clock.setFixedTime(TODAY);
  await page.goto(address);
}

const card = (page: Page, name: string) => page.getByRole("region", { name, exact: true });
const checked = (page: Page, choice: "Region" | "Period") =>
  page.getByRole("radiogroup", { name: choice }).getByRole("radio", { checked: true });

test("a link naming household loan arrears opens its tab, scrolled to its card, in FR over 5 years", async ({ page }) => {
  await openData(page, "/data?tab=finance-and-failures&region=FR&period=5Y#household-loan-arrears");

  await expect(page.getByRole("tab", { name: "Finance & failures" })).toHaveAttribute("aria-selected", "true");
  await expect(card(page, "Household loan arrears")).toBeInViewport();
  await expect(checked(page, "Region")).toHaveText("FR");
  await expect(checked(page, "Period")).toHaveText("5Y");
  // The card follows the link's Region, as when the Visitor chooses it: the test database has no French arrears.
  const arrears = card(page, "Household loan arrears");
  await expect(arrears.getByText("No data for FR", { exact: true })).toBeVisible();
  await expect(arrears.getByRole("link", { name: "Expand Household loan arrears" })).toHaveAttribute(
    "href",
    "/data/household-loan-arrears?region=FR&period=5Y",
  );
});

test("a link naming an Indicator opens its Core family tab even when the address names another tab", async ({ page }) => {
  await openData(page, "/data?tab=ai-investment&region=US#consumer-confidence-and-unemployment-fears");

  await expect(page.getByRole("tab", { name: "Households" })).toHaveAttribute("aria-selected", "true");
  await expect(card(page, "Consumer confidence and unemployment fears")).toBeInViewport();
  await expect(checked(page, "Region")).toHaveText("US");

  // Once there, the Visitor's own choices work as usual.
  await page.getByRole("tab", { name: "Jobs" }).click();
  await expect(page.getByRole("tab", { name: "Jobs" })).toHaveAttribute("aria-selected", "true");
  await expect(page).toHaveURL("/data?tab=jobs&region=US");
});

for (const fragment of ["no-such-indicator", "%E0"]) {
  test(`a link naming an unknown Indicator (#${fragment}) opens the Data dashboard as usual, with no error`, async ({ page }) => {
    const errors: Error[] = [];
    page.on("pageerror", (error) => errors.push(error));
    await openData(page, `/data?region=EU#${fragment}`);

    await expect(page.getByRole("tab", { name: "Jobs" })).toHaveAttribute("aria-selected", "true");
    await expect(checked(page, "Region")).toHaveText("EU");
    await expect(card(page, "Unemployment rate")).toBeVisible();
    await expect(page.getByText("Couldn't load the Data dashboard")).toHaveCount(0);
    expect(errors).toEqual([]);
  });
}
