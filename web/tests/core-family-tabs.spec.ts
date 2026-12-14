import { expect, type Page, test } from "@playwright/test";
import { TODAY } from "./test-database";

// Every Core family tab and Indicator card of the Data dashboard (issue #78),
// read from the test database, where the output of the information and
// communication industry is still "coming soon".

const TABS = [
  {
    tab: "Jobs",
    title: "Jobs and labour markets",
    address: "jobs",
    cards: [
      "Unemployment rate",
      "Total employment",
      "Job openings",
      "Youth unemployment rate",
      "Employment in AI-exposed occupations",
      "Employment in the information and professional-services industries",
    ],
  },
  {
    tab: "Wages & productivity",
    title: "Productivity, wages and income distribution",
    address: "wages-and-productivity",
    cards: ["Labour productivity per hour", "Real compensation per hour", "Labour share of income", "Income inequality"],
  },
  {
    tab: "Households",
    title: "Household income and consumption",
    address: "households",
    cards: [
      "Real household disposable income",
      "Real household consumption",
      "Household saving rate",
      "Consumer confidence and unemployment fears",
    ],
  },
  {
    tab: "Finance & failures",
    title: "Financial conditions and business failures",
    address: "finance-and-failures",
    cards: [
      "Business failures",
      "New business creations",
      "Bank lending standards",
      "Financial stress index",
      "Household loan arrears",
    ],
  },
  {
    tab: "AI investment",
    title: "AI investment and technological adoption",
    address: "ai-investment",
    // Company Indicators (hyperscalers, AI model companies) come with their own ticket (#86).
    cards: [
      "Business investment in IT equipment and software",
      "Share of firms using AI",
      "Data-centre construction spending",
    ],
  },
];

async function openData(page: Page, address = "/data") {
  await page.clock.setFixedTime(TODAY);
  await page.goto(address);
}

const cardTitles = (page: Page) => page.getByRole("tabpanel").getByRole("heading", { level: 3 });

test("the Data dashboard has one tab per Core family, in priority order, and opens on Jobs", async ({ page }) => {
  await openData(page);
  await expect(page.getByRole("tab")).toHaveText(TABS.map((t) => t.tab));
  await expect(page.getByRole("tab", { name: "Jobs" })).toHaveAttribute("aria-selected", "true");
});

for (const { tab, title, address, cards } of TABS) {
  test(`the ${tab} tab shows its full name and its Indicators in order, and the address keeps it`, async ({ page }) => {
    // Start from another tab, so the click changes it.
    await openData(page, address === "jobs" ? "/data?tab=households" : "/data");
    await page.getByRole("tab", { name: tab }).click();

    await expect(page).toHaveURL(`/data?tab=${address}`);
    await expect(page.getByRole("tabpanel").getByRole("heading", { level: 2 })).toHaveText(title);
    await expect(cardTitles(page)).toHaveText(cards);

    // A shared link opens the same tab.
    await page.reload();
    await expect(page.getByRole("tab", { name: tab })).toHaveAttribute("aria-selected", "true");
    await expect(cardTitles(page)).toHaveText(cards);
  });
}

test("an Indicator whose Series are all coming soon has no card", async ({ page }) => {
  await openData(page, "/data?tab=ai-investment");
  await expect(cardTitles(page)).toHaveCount(3);
  await expect(page.getByRole("region", { name: "Output of the information and communication industry" })).toHaveCount(0);
});

test("the number of unemployed people is not shown, only the unemployment rate", async ({ page }) => {
  await openData(page);
  const card = page.getByRole("region", { name: "Unemployment rate", exact: true });
  await expect(card.getByRole("listitem").filter({ hasText: "United States" })).toContainText("4.4%");
  await expect(card).not.toContainText("thousand people");
  await expect(page.getByRole("tabpanel").getByText(/6,912/)).toHaveCount(0);
});

test("business failures show the quarterly Series, not the monthly one", async ({ page }) => {
  await openData(page, "/data?tab=finance-and-failures");
  const card = page.getByRole("region", { name: "Business failures" });
  const fr = card.getByRole("listitem").filter({ hasText: "France" });
  await expect(fr).toContainText("131.4");
  // The chart's last date reads as a quarter: the card no longer writes periods.
  await card.getByRole("img", { name: /Business failures/ }).focus();
  await page.keyboard.press("End");
  await expect(page.getByRole("status").filter({ hasText: "Q2 2026" })).toBeVisible();
});

test("real household consumption shows the quarterly US Series, though the monthly one was entered first", async ({ page }) => {
  await openData(page, "/data?tab=households");
  const us = page.getByRole("region", { name: "Real household consumption" }).getByRole("listitem").filter({ hasText: "United States" });
  // 16,960.654 billion chained 2017 dollars, moved up the scale.
  await expect(us).toContainText("17.0");
  await expect(us).toContainText("trillion chained 2017 dollars, annual rate");
  await page.getByRole("region", { name: "Real household consumption" }).getByRole("img", { name: /Real household consumption/ }).focus();
  await page.keyboard.press("End");
  await expect(page.getByRole("status").filter({ hasText: "Q3 2026" })).toBeVisible();
});

test("a chart in a unit other than percent names its unit once, at the top of its scale", async ({ page }) => {
  await openData(page, "/data?tab=finance-and-failures");
  const card = page.getByRole("region", { name: "Business failures" });
  // Once under France's latest value, once above the scale; the ticks are numbers only.
  await expect(card.getByText("index (2021 = 100)", { exact: true })).toHaveCount(2);
  // A rate needs no words: "%" is on every tick.
  await openData(page);
  await expect(page.getByRole("region", { name: "Unemployment rate", exact: true }).getByText("percent")).toHaveCount(0);
});

test("on a phone the tab row scrolls sideways, so every Core family stays one tap away", async ({ page, isMobile }) => {
  test.skip(!isMobile, "On a computer the five tabs fit on one row.");
  await openData(page);
  const tabs = page.getByRole("tablist");
  expect(await tabs.evaluate((row) => row.scrollWidth > row.clientWidth)).toBe(true);
  await page.getByRole("tab", { name: "AI investment" }).tap();
  await expect(page).toHaveURL("/data?tab=ai-investment");
});
