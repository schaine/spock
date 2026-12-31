import { expect, type Page, test } from "@playwright/test";
import { TODAY } from "./test-database";

// Every Core family tab and Indicator card of the Data dashboard (issue #78),
// read from the test database, where the output of the information and
// communication industry and the profitability of AI model companies are still
// "coming soon".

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
    cards: [
      "Hyperscaler capital spending",
      "Business investment in IT equipment and software",
      "Share of firms using AI",
      "Data-centre construction spending",
      "Revenue of AI model companies",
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
  await expect(cardTitles(page)).toHaveCount(5);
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
  // Its unit in short words, on one line; the full words on hover.
  await expect(us).toContainText("trillion 2017 $/year");
  await page.getByRole("region", { name: "Real household consumption" }).getByRole("img", { name: /Real household consumption/ }).focus();
  await page.keyboard.press("End");
  await expect(page.getByRole("status").filter({ hasText: "Q3 2026" })).toBeVisible();
});

test("a chart in a unit other than percent names its unit once, at the top of its scale", async ({ page }) => {
  await openData(page, "/data?tab=finance-and-failures");
  const card = page.getByRole("region", { name: "Business failures" });
  // Once above the scale; the ticks are numbers only. France's tile says what its index means instead.
  await expect(card.getByText("index (2021 = 100)", { exact: true })).toHaveCount(1);
  await expect(card.getByRole("listitem").filter({ hasText: /^France/ })).toContainText("31% above 2021");
  // A rate needs no words on its scale: "%" is on every tick. Its tiles say what it is a percentage of.
  await openData(page);
  const unemployment = page.getByRole("region", { name: "Unemployment rate", exact: true });
  await expect(unemployment.getByText("percent", { exact: true })).toHaveCount(0);
  await expect(unemployment.getByText("% of labour force", { exact: true })).toHaveCount(3);
});

test("on a phone the tab row scrolls sideways, so every Core family stays one tap away", async ({ page, isMobile }) => {
  test.skip(!isMobile, "On a computer the five tabs fit on one row.");
  await openData(page);
  const tabs = page.getByRole("tablist");
  expect(await tabs.evaluate((row) => row.scrollWidth > row.clientWidth)).toBe(true);
  await page.getByRole("tab", { name: "AI investment" }).tap();
  await expect(page).toHaveURL("/data?tab=ai-investment");
});

test("on a computer every Region tile has the same height, so tiles line up from one card to the next", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "On a phone each card takes the whole width, so its tiles stack.");
  await openData(page);
  // A Region's tile, or the dashed tile of a Region with no data in its place.
  const tiles = page.getByRole("region").getByRole("listitem").filter({ hasText: /^(United States|European Union|France|No data for)/ });
  // The Jobs tab's six cards, three tiles each, once every card has loaded.
  await expect(tiles).toHaveCount(18);
  const heights = await tiles.evaluateAll((all) => all.map((tile) => Math.round(tile.getBoundingClientRect().height)));
  expect(new Set(heights).size, JSON.stringify(heights)).toBe(1);
});

test("a tile's description cut short shows in full on hover; one that fits shows no tooltip", async ({ page, isMobile }) => {
  test.skip(isMobile, "On a phone the tiles take the whole width, and there is no hover.");
  await openData(page);
  // With the browser's text set larger, 18 px in place of 16, "% of young labour force" does not fit on its line.
  await page.addStyleTag({ content: "html { font-size: 18px }" });
  const youth = page.getByRole("region", { name: "Youth unemployment rate" }).getByText("% of young labour force", { exact: true });
  await youth.hover();
  await expect(page.getByRole("tooltip", { name: "% of young labour force" })).toBeVisible();
  const unemployment = page.getByRole("region", { name: "Unemployment rate", exact: true });
  await unemployment.getByText("% of labour force", { exact: true }).first().hover();
  await expect(page.getByRole("tooltip")).toHaveCount(0);
});
