import { expect, test } from "@playwright/test";

const FRED_SENTENCE =
  "This product uses the FRED® API but is not endorsed or certified by the Federal Reserve Bank of St. Louis.";

test("the Sources page shows the FRED sentence", async ({ page }) => {
  await page.goto("/sources");
  await expect(page.getByText(FRED_SENTENCE)).toBeVisible();
});

test("the Sources page links to FRED's terms of use and to Spock's Terms page", async ({ page }) => {
  await page.goto("/sources");
  await expect(page.getByRole("link", { name: "FRED® API Terms of Use" })).toHaveAttribute(
    "href",
    "https://fred.stlouisfed.org/docs/api/terms_of_use.html",
  );
  await page.getByRole("link", { name: "Spock's terms" }).click();
  await expect(page).toHaveURL("/terms");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Terms");
});
