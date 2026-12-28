import { expect, type Page, test } from "@playwright/test";
import { TODAY } from "./test-database";

// The company Indicators (issue #86; spec #71, stories 53 to 55): figures of
// companies, tied to no Region. In the test database, four of the seven
// hyperscalers have reported Q4 2026.

const COMPANIES = ["Microsoft", "Alphabet", "Amazon", "Meta", "Oracle", "CoreWeave", "Nvidia"];

async function open(page: Page, address: string) {
  await page.clock.setFixedTime(TODAY);
  await page.goto(address);
}

const card = (page: Page, name: string) => page.getByRole("region", { name, exact: true });

for (const region of ["All regions", "FR"]) {
  test(`with ${region} selected, the hyperscaler card shows every company and the total, and never says No data`, async ({ page }) => {
    await open(page, `/data?tab=ai-investment${region === "FR" ? "&region=FR" : ""}`);
    const hyperscalers = card(page, "Hyperscaler capital spending");
    await expect(
      hyperscalers.getByRole("img", { name: `Hyperscaler capital spending, Total, ${COMPANIES.join(", ")}, Dec 2016 to Dec 2026` }),
    ).toBeVisible();
    for (const company of COMPANIES) await expect(hyperscalers.getByRole("button", { name: company })).toBeVisible();
    await expect(hyperscalers).not.toContainText("No data");
  });
}

test("with 4 of 7 companies reported for the latest quarter, the total says so and keeps the last full quarter's figure", async ({ page }) => {
  await open(page, "/data?tab=ai-investment");
  const total = card(page, "Hyperscaler capital spending").getByRole("listitem").filter({ hasText: "Total" });
  await expect(total).toContainText("Q4 2026: 4 of 7 reported");
  // 150,000 million dollars in Q3 2026, against 50,000 a year before.
  await expect(total).toContainText("150.0");
  await expect(total).toContainText("+200.0%");
  await expect(total).toContainText("billion dollars · Q3 2026");
});

test("a company that has reported the quarter still without a total says which quarter its figure is for", async ({ page }) => {
  await open(page, "/data?tab=ai-investment");
  const hyperscalers = card(page, "Hyperscaler capital spending");
  await expect(hyperscalers.getByRole("button", { name: "Microsoft" })).toHaveText("Microsoft42.0 · Q4");
  await expect(hyperscalers.getByRole("button", { name: "Amazon" })).toHaveText("Amazon45.0");
});

test("the hyperscaler chart gives each company's figure at a date, and no total for a quarter not fully reported", async ({ page }) => {
  await open(page, "/data?tab=ai-investment");
  await card(page, "Hyperscaler capital spending").getByRole("img", { name: /^Hyperscaler capital spending/ }).focus();
  await page.keyboard.press("End");
  const latest = page.getByRole("status").filter({ hasText: "Q4 2026" });
  await expect(latest).toContainText("42.0 billion dollars");
  await expect(latest).not.toContainText("Total");
  await page.keyboard.press("ArrowLeft");
  await expect(page.getByRole("status").filter({ hasText: "Q3 2026" })).toContainText("150.0 billion dollars");
});

test("pressing a company hides its line, and pressing it again brings it back", async ({ page }) => {
  await open(page, "/data?tab=ai-investment");
  const hyperscalers = card(page, "Hyperscaler capital spending");
  const amazon = hyperscalers.getByRole("button", { name: "Amazon" });
  await amazon.click();
  await expect(amazon).toHaveAttribute("aria-pressed", "false");
  await expect(hyperscalers.getByRole("img", { name: /Alphabet, Meta/ })).toBeVisible();
  await amazon.click();
  await expect(hyperscalers.getByRole("img", { name: /Alphabet, Amazon, Meta/ })).toBeVisible();
});

test("with FR selected, the revenue of AI model companies shows each company's latest figure", async ({ page }) => {
  await open(page, "/data?tab=ai-investment&region=FR");
  const revenue = card(page, "Revenue of AI model companies");
  const tiles = revenue.getByRole("listitem");
  await expect(tiles).toHaveCount(2);
  await expect(tiles.filter({ hasText: "Anthropic" })).toContainText("9.0");
  await expect(tiles.filter({ hasText: "CoreWeave" })).toContainText("3.0");
  await expect(tiles.first()).toContainText("billion dollars");
  await expect(revenue).not.toContainText("No data");
});

test("with MAX, the revenue chart starts with the first company to report", async ({ page }) => {
  await open(page, "/data?tab=ai-investment&period=MAX");
  // CoreWeave from Q1 2024, Anthropic from Q1 2025 only.
  await expect(
    card(page, "Revenue of AI model companies").getByRole("img", { name: "Revenue of AI model companies, Anthropic, CoreWeave, Jan 2024 to Dec 2026" }),
  ).toBeVisible();
});

test("a company Indicator whose Series are all coming soon has no card", async ({ page }) => {
  await open(page, "/data?tab=ai-investment");
  await expect(card(page, "Revenue of AI model companies")).toBeVisible();
  await expect(page.getByRole("tabpanel").getByRole("heading", { name: "Profitability of AI model companies" })).toHaveCount(0);
});

test("the large view of a company Indicator shows every company, with a period choice and no Region choice", async ({ page }) => {
  await open(page, "/data?tab=ai-investment&region=FR&period=5Y");
  await card(page, "Hyperscaler capital spending").getByRole("link", { name: "Expand Hyperscaler capital spending" }).click();
  await expect(page).toHaveURL("/data/hyperscaler-capital-spending?period=5Y");
  await expect(page.getByRole("img", { name: /^Hyperscaler capital spending, Total, Microsoft, .*Nvidia, Dec 2021 to/ })).toBeVisible();
  await expect(page.getByText("Q4 2026: 4 of 7 reported")).toBeVisible();
  await expect(page.getByRole("radiogroup", { name: "Period" })).toBeVisible();
  await expect(page.getByRole("radiogroup", { name: "Region" })).toHaveCount(0);
  await expect(page.getByRole("combobox", { name: "Breakdown" })).toHaveCount(0);
  // Back to the Data dashboard as it was left, its Region included.
  await page.getByRole("link", { name: "AI investment" }).click();
  await expect(page).toHaveURL("/data?tab=ai-investment&region=FR&period=5Y");
});
