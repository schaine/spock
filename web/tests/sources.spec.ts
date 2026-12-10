import { expect, test } from "@playwright/test";

const NY_FED_SENTENCE =
  "Source: Survey of Consumer Expectations, © 2013-2026 Federal Reserve Bank of New York (FRBNY). The SCE data are " +
  "available without charge at http://www.newyorkfed.org/microeconomics/sce and may be used subject to license " +
  "terms posted there. FRBNY disclaims any responsibility for this analysis and interpretation of Survey of " +
  "Consumer Expectations data.";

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

test("the consumer confidence section credits the New York Fed's survey word for word and links to its terms", async ({ page }) => {
  await page.goto("/sources");
  const section = page.getByRole("region", { name: "Consumer confidence and unemployment fears" });
  await expect(section.getByText(NY_FED_SENTENCE)).toBeVisible();
  await expect(section.getByRole("link", { name: "New York Fed Terms of Use" })).toHaveAttribute(
    "href",
    "https://www.newyorkfed.org/privacy/termsofuse",
  );
  // Only that section carries it.
  await expect(page.getByText(NY_FED_SENTENCE)).toHaveCount(1);
});
