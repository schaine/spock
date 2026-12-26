import { expect, type Page, test } from "@playwright/test";
import { TODAY } from "./test-database";

// The Divergence charts of the Insights dashboard (issue #156): two lines, the gap between them shaded,
// as the Owner approved on 2026-12-12 (docs/research/divergence-charts.md).

async function openInsights(page: Page, address = "/") {
  await page.clock.setFixedTime(TODAY);
  await page.goto(address);
}

const card = (page: Page, question: string) => page.getByRole("region", { name: question });

test("W4 draws youth unemployment against everyone's, as they are, both rates with their latest values", async ({ page }) => {
  await openInsights(page);
  const w4 = card(page, "Are young people hit first?");
  await expect(w4.getByRole("img", { name: /^Under 25 and Everyone, US, Dec 2016 to Dec 2026/ })).toBeVisible();
  await expect(w4.getByRole("listitem")).toHaveText(["Under 25 9.3% · Oct 2026", "Everyone 4.4% · Oct 2026"]);
  await expect(w4.getByText("Chart coming soon")).toHaveCount(0);
});

test("W1 Rebases productivity and real pay to 100 at the first quarter both have in the period, and their tags say how far each moved", async ({ page }) => {
  await openInsights(page, "/?period=30Y");
  const w1 = card(page, "Are workers getting their share of AI's gains?");
  // Productivity reaches back to 1947, real pay to 2014 only: both start at 100 in Q1 2014.
  await expect(w1.getByRole("img", { name: /^Productivity and Real pay per hour, US, Dec 1996 to Dec 2026/ })).toBeVisible();
  await expect(w1.getByText("Index, Q1 2014 = 100")).toBeVisible();
  await expect(w1.getByRole("listitem")).toHaveText([
    "Productivity +10.0% since Q1 2014",
    "Real pay per hour +12.4% since Q1 2014",
  ]);
});

test("a Divergence card keeps its place and says No data for FR when one of its two lines has none there", async ({ page }) => {
  await openInsights(page, "/?region=FR");
  const w1 = card(page, "Are workers getting their share of AI's gains?");
  await expect(w1.getByText("No data for FR")).toBeVisible();
  await expect(w1.getByRole("img", { name: /^Productivity and Real pay per hour/ })).toHaveCount(0);
});

test("W9 draws worldwide figures, with a Worldwide tag, the same chart whatever the Region", async ({ page }) => {
  for (const region of ["US", "EU"]) {
    await openInsights(page, region === "US" ? "/" : `/?region=${region}`);
    const w9 = card(page, "Is the AI boom paying for itself?");
    await expect(w9.getByText("Worldwide", { exact: true })).toBeVisible();
    await expect(w9.getByRole("img", { name: /^Hyperscaler spending and AI model revenue, worldwide, Dec 2016 to Dec 2026/ })).toBeVisible();
    // The revenue of AI model companies adds up the companies only once all of them publish: from Q1 2025.
    await expect(w9.getByText("Index, Q1 2025 = 100")).toBeVisible();
    await expect(w9.getByRole("listitem")).toHaveText([
      "Hyperscaler spending +200.0% since Q1 2025",
      "AI model revenue +500.0% since Q1 2025",
    ]);
  }
});

test("W8 draws the productivity of the three Regions, Rebased together, whatever the Region chosen", async ({ page }) => {
  for (const region of ["US", "FR", "EU"]) {
    await openInsights(page, region === "US" ? "/" : `/?region=${region}`);
    const w8 = card(page, "Is AI adoption showing up in productivity, and where first?");
    await expect(w8.getByRole("img", { name: /^Productivity: US, FR and EU, Dec 2016 to Dec 2026/ })).toBeVisible();
    // What is compared is written on the chart, since its tags only name the Regions.
    await expect(w8.getByText("Productivity index, Q1 2017 = 100", { exact: true })).toBeVisible();
    await expect(w8.getByRole("listitem")).toHaveText(["US +10.0% since Q1 2017", "FR 0.0% since Q1 2017", "EU 0.0% since Q1 2017"]);
    // Each Region keeps the line it has on the Data dashboard.
    for (const line of ["Solid black line", "Solid grey line", "Dashed black line"]) {
      await expect(w8.getByRole("img", { name: line })).toBeVisible();
    }
  }
});

test("W8's chart follows the period; MAX starts where all three Regions have figures", async ({ page }) => {
  await openInsights(page, "/?period=MAX");
  const w8 = card(page, "Is AI adoption showing up in productivity, and where first?");
  // The EU's productivity comes last, in Q1 1995.
  await expect(w8.getByRole("img", { name: /^Productivity: US, FR and EU, Jan 1995 to Dec 2026/ })).toBeVisible();
  await expect(w8.getByText("Productivity index, Q1 1995 = 100", { exact: true })).toBeVisible();
});

test("W8 keeps drawing the other Regions when one has no figures yet, and says which", async ({ page }) => {
  // The test database has figures for all three, so France's are emptied on their way to the browser.
  await page.route(/\/rest\/v1\/series\?/, async (route) => {
    const response = await route.fetch();
    const rows = await response.json();
    const france = rows.find((s: { indicator_number?: number; region_code?: string }) => s.indicator_number === 7 && s.region_code === "FR");
    if (france) await page.route(new RegExp(`/values_shown\\?.*series_id=eq\\.${france.id}(&|$)`), (values) => values.fulfill({ json: [] }));
    await route.fulfill({ response, json: rows });
  });
  await openInsights(page);
  const w8 = card(page, "Is AI adoption showing up in productivity, and where first?");
  await expect(w8.getByRole("img", { name: /^Productivity: US and EU, Dec 2016 to Dec 2026/ })).toBeVisible();
  await expect(w8.getByRole("listitem")).toHaveText(["US +10.0% since Q1 2017", "EU 0.0% since Q1 2017", "No data for FR"]);
});

test("W5 in France draws monthly unemployment at the quarterly pace of job openings, averaging only complete quarters", async ({ page }) => {
  await openInsights(page, "/?region=FR");
  const w5 = card(page, "Are employers hiring less without laying off yet?");
  await expect(w5.getByRole("img", { name: /^Job openings and Unemployed people, FR, Dec 2016 to Dec 2026/ })).toBeVisible();
  // Both count people, so they are shown as they are, in millions once a line reaches a million.
  await expect(w5.getByText("Million", { exact: true })).toBeVisible();
  // Q4 2026 has only October: the latest quarter drawn is Q3 2026, the average of July to September.
  await expect(w5.getByRole("listitem")).toHaveText([
    "Job openings 0.4 million · Q3 2026",
    "Unemployed people 2.7 million · Q3 2026",
  ]);
});
