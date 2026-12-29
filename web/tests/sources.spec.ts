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

test("the real pay per hour section says which Series Spock computes, and how", async ({ page }) => {
  await page.goto("/sources");
  const section = page.getByRole("region", { name: "Real compensation per hour" });
  // France and the European Union: computed from Eurostat's figures (spec #71, story 58).
  await expect(section.getByText("Computed by Spock")).toHaveCount(2);
  await expect(
    section.getByText(
      "Eurostat's compensation of employees, divided by the hours worked, then by the price of household consumption " +
        "(consumption at current prices divided by consumption at 2020 prices). Eurostat is not responsible for this figure.",
    ),
  ).toHaveCount(2);
  // The United States' Series comes ready-made from FRED.
  await expect(section.getByRole("link", { name: "COMPRNFB" })).toHaveAttribute(
    "href",
    "https://fred.stlouisfed.org/series/COMPRNFB",
  );
});

test("the income inequality section says the US figure was multiplied by 100", async ({ page }) => {
  await page.goto("/sources");
  const section = page.getByRole("region", { name: "Income inequality" });
  await expect(section.getByText("Yearly · Gini coefficient (0 to 100) · Not seasonally adjusted · From 1967")).toBeVisible();
  // The United States only: Eurostat's figures come on that scale.
  await expect(section.getByText("The Publisher's figure is multiplied by 100, to be on the same scale as the other Regions'.")).toHaveCount(1);
});

test("the job openings and labour share sections say what to know before comparing Regions (issue #214)", async ({ page }) => {
  await page.goto("/sources");
  const openings = page.getByRole("region", { name: "Job openings" });
  await expect(openings.getByText("Comparing Regions")).toBeVisible();
  await expect(openings.getByText(/^Regions count job openings differently.*France leaves out public administration\.$/)).toBeVisible();
  // Rates only: neither the counts W5 uses nor the Series Spock no longer follows.
  await expect(openings.getByRole("link", { name: "JTSJOR" })).toBeVisible();
  await expect(openings.getByText(/· percent ·/)).toHaveCount(10);
  await expect(openings.getByText(/vacancies ·|thousand job openings/)).toHaveCount(0);

  const share = page.getByRole("region", { name: "Labour share of income" });
  await expect(share.getByText(/counts each self-employed person as earning an average employee's pay/)).toBeVisible();
});

test("the financial stress section says its EU figures cover only the euro members, and credits the ECB", async ({ page }) => {
  await page.goto("/sources");
  const section = page.getByRole("region", { name: "Financial stress index" });
  // Spec #71, stories 60 and 64: the ECB's reuse policy asks for "Source: ECB statistics".
  await expect(section.getByText("EU · Covers only the member states using the euro, not all 27 member states")).toBeVisible();
  await expect(section.getByText(/^Source: ECB statistics, /)).toHaveCount(3);
  await expect(section.getByRole("link", { name: "CISS.D.U2.Z0Z.4F.EC.SS_CIN.IDX" })).toBeVisible();
});

test("a section lists its Indicator's major Breaks, never its minor ones", async ({ page }) => {
  await page.goto("/sources");
  const section = page.getByRole("region", { name: "Unemployment rate", exact: true });
  await expect(section.getByText("FR · Jan 2021")).toBeVisible();
  await expect(
    section.getByText("The survey follows new EU rules from this month, which changed how people are counted as unemployed."),
  ).toBeVisible();
  await expect(section.getByText("Eurostat marks a break in the series here.")).toHaveCount(0);
});

test("a section names the Regions no Publisher gives its figure for, and where each Series starts", async ({ page }) => {
  await page.goto("/sources");
  const construction = page.getByRole("region", { name: "Data-centre construction spending" });
  await expect(construction.getByText("EU · No Publisher gives this figure for the European Union")).toBeVisible();
  await expect(construction.getByText("FR · No Publisher gives this figure for France")).toBeVisible();
  // France's business failures start in 2015 (spec #71, story 63).
  const failures = page.getByRole("region", { name: "Business failures" });
  await expect(failures.getByText("Quarterly · index (2021 = 100) · Seasonally adjusted · From Q1 2015").first()).toBeVisible();
});

test("the Sources link of an Indicator's address lands on its section", async ({ page }) => {
  await page.goto("/sources#household-saving-rate");
  await expect(page.getByRole("region", { name: "Household saving rate" })).toBeInViewport();
});
