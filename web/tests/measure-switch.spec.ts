import { expect, type Locator, type Page, test } from "@playwright/test";
import { JOB_OPENINGS_LATEST, TODAY } from "./test-database";

// The Measure switch on each Chart card (issue #134; ADR 0008): Level, 12-month
// change or Index 100. The choice belongs to one card and is never in the address.

async function openData(page: Page, address = "/data") {
  await page.clock.setFixedTime(TODAY);
  await page.goto(address);
}

const card = (page: Page, name: string) => page.getByRole("region", { name, exact: true });
const measures = (card: Locator) => card.getByRole("radiogroup", { name: "Measure" }).getByRole("radio");
const measure = (card: Locator, name: string) => card.getByRole("radio", { name, exact: true });
const values = (page: Page, date: string) => page.getByRole("status").filter({ hasText: date });

/** Puts the keyboard on the chart, at its last date, then `back` dates earlier. */
async function readChart(page: Page, card: Locator, back = 0) {
  await card.getByRole("img", { name: / to Dec 2026$/ }).focus();
  await page.keyboard.press("End");
  for (let i = 0; i < back; i++) await page.keyboard.press("ArrowLeft");
}

test("total employment with All regions opens on Index 100, and its switch has no Level", async ({ page }) => {
  await openData(page);
  const employment = card(page, "Total employment");
  await expect(measures(employment)).toHaveText(["12-month change", "Index 100"]);
  await expect(measure(employment, "Index 100")).toBeChecked();
  await expect(employment.getByText("Index, Jan 2017 = 100")).toBeVisible();
});

test("unemployment with All regions opens on Level, and its 12-month change is in points", async ({ page }) => {
  await openData(page);
  const unemployment = card(page, "Unemployment rate");
  await expect(measures(unemployment)).toHaveText(["Level", "12-month change", "Index 100"]);
  await expect(measure(unemployment, "Level")).toBeChecked();

  await measure(unemployment, "12-month change").click();
  await expect(unemployment.getByText("12-month change, points", { exact: true })).toBeVisible();
  // The change on the chart, then the real figure.
  await readChart(page, unemployment);
  await expect(values(page, "Oct 2026")).toHaveText("Oct 2026US+0.3 pts · 4.4% of labour force");
  await page.keyboard.press("ArrowLeft");
  await expect(values(page, "Sep 2026")).toContainText("FR+0.1 pts · 7.7% of labour force");
  await expect(values(page, "Sep 2026")).toContainText("EU−0.1 pts · 5.9% of labour force");
  // The first date shown is compared with the year before the period: 4.1% against 4.8% in Dec 2015.
  await page.keyboard.press("Home");
  await expect(values(page, "Dec 2016")).toContainText("US−0.7 pts · 4.1% of labour force");
  // The tiles keep the real figures.
  await expect(unemployment.getByRole("listitem").filter({ hasText: /^United States/ })).toContainText("4.4%");
});

test("job openings with All regions open on Level, as a rate in every Region (issue #214)", async ({ page }) => {
  await openData(page);
  const openings = card(page, "Job openings");
  await expect(measures(openings)).toHaveText(["Level", "12-month change", "Index 100"]);
  await expect(measure(openings, "Level")).toBeChecked();
  for (const [region, latest] of [
    [/^United States/, JOB_OPENINGS_LATEST.US],
    [/^France/, JOB_OPENINGS_LATEST.FR],
    [/^European Union/, JOB_OPENINGS_LATEST.EU],
  ] as const) {
    const tile = openings.getByRole("listitem").filter({ hasText: region });
    await expect(tile).toContainText(`${latest}%`);
    await expect(tile).toContainText("% of jobs");
  }
  await measure(openings, "12-month change").click();
  await expect(openings.getByText("12-month change, points", { exact: true })).toBeVisible();
});

test("a missing month leaves the 12-month change empty that month and a year later", async ({ page }) => {
  await openData(page);
  const unemployment = card(page, "Unemployment rate");
  await measure(unemployment, "12-month change").click();
  // From Oct 2026 back to Aug 2020, then to the two months a year after France's missing ones.
  await readChart(page, unemployment, 74);
  await expect(values(page, "Aug 2020")).toContainText("FR");
  await page.keyboard.press("ArrowLeft");
  await expect(values(page, "Jul 2020")).toContainText("EU");
  await expect(values(page, "Jul 2020")).not.toContainText("FR");
});

test("a 12-month change across a major method change is left empty: the two figures are not measured the same way", async ({ page }) => {
  await openData(page);
  const unemployment = card(page, "Unemployment rate");
  await measure(unemployment, "12-month change").click();
  // France's method changed in Jan 2021, so its changes start again in Jan 2022.
  await readChart(page, unemployment, 57);
  await expect(values(page, "Jan 2022")).toContainText("FR");
  await page.keyboard.press("ArrowLeft");
  await expect(values(page, "Dec 2021")).toContainText("EU");
  await expect(values(page, "Dec 2021")).not.toContainText("FR");
});

test("a card's choice goes back to its default when the Region changes, touches no other card, and stays out of the address", async ({ page }) => {
  await openData(page);
  const unemployment = card(page, "Unemployment rate");
  const employment = card(page, "Total employment");
  await measure(unemployment, "12-month change").click();
  await expect(unemployment.getByText("12-month change, points", { exact: true })).toBeVisible();
  await expect(measure(employment, "Index 100")).toBeChecked();
  await expect(page).toHaveURL("/data");

  // Another period keeps the choice.
  await page.getByRole("radio", { name: "5Y" }).click();
  await expect(page).toHaveURL("/data?period=5Y");
  await expect(measure(unemployment, "12-month change")).toBeChecked();

  const region = page.getByRole("radiogroup", { name: "Region" });
  await region.getByRole("radio", { name: "US" }).click();
  await expect(unemployment.getByRole("img", { name: /Unemployment rate, US, Dec/ })).toBeVisible();
  await expect(measure(unemployment, "Level")).toBeChecked();
  await expect(page).toHaveURL("/data?period=5Y&region=US");
  // Coming back does not bring the choice back.
  await region.getByRole("radio", { name: "All regions" }).click();
  await expect(unemployment.getByRole("img", { name: /Unemployment rate, US, EU, FR/ })).toBeVisible();
  await expect(measure(unemployment, "Level")).toBeChecked();
});

test("with the United States alone, total employment opens on Level and offers all three", async ({ page }) => {
  await openData(page, "/data?region=US");
  const employment = card(page, "Total employment");
  await expect(measures(employment)).toHaveText(["Level", "12-month change", "Index 100"]);
  await expect(measure(employment, "Level")).toBeChecked();
  await expect(employment.getByText("thousand people", { exact: true })).toBeVisible();

  await measure(employment, "12-month change").click();
  await expect(employment.getByText("12-month change, %", { exact: true })).toBeVisible();
  await readChart(page, employment);
  await expect(values(page, "Oct 2026")).toHaveText("Oct 2026US+0.7% · 165.3 million people");

  await measure(employment, "Index 100").click();
  // Dec 2016, the first date shown: 153,500 thousand people.
  await expect(employment.getByText("Index, Dec 2016 = 100")).toBeVisible();
  await readChart(page, employment);
  await expect(values(page, "Oct 2026")).toHaveText("Oct 2026US107.7 · 165.3 million people");
});

test("Regions not on the Same scale change in per cent, even a percentage; that Region alone changes in points", async ({ page }) => {
  await openData(page, "/data?tab=wages-and-productivity");
  const share = card(page, "Labour share of income");
  await measure(share, "12-month change").click();
  await expect(share.getByText("12-month change, %", { exact: true })).toBeVisible();
  // From Q3 2026 back to 2019, France's last year: 63.4% of GDP after 62.9%.
  await readChart(page, share, 30);
  await expect(values(page, "Q1 2019")).toContainText("FR+0.8% · 63.4% of GDP");

  await page.getByRole("radiogroup", { name: "Region" }).getByRole("radio", { name: "FR" }).click();
  await expect(measure(share, "Level")).toBeChecked();
  await measure(share, "12-month change").click();
  await expect(share.getByText("12-month change, points", { exact: true })).toBeVisible();
  await readChart(page, share);
  await expect(values(page, "2019")).toContainText("FR+0.5 pts · 63.4% of GDP");
});

test("Index 100 is not offered for a survey balance or for companies, which are never Rebased", async ({ page }) => {
  await openData(page, "/data?tab=households");
  const confidence = card(page, "Consumer confidence and unemployment fears");
  await expect(measures(confidence)).toHaveText(["Level", "12-month change"]);
  await measure(confidence, "12-month change").click();
  await expect(confidence.getByText("12-month change, points", { exact: true })).toBeVisible();
  await readChart(page, confidence);
  await expect(values(page, "Nov 2026")).toContainText("FR+5.0 pts · -20.2 balance of answers");

  await page.getByRole("tab", { name: "AI investment" }).click();
  const spending = card(page, "Hyperscaler capital spending");
  await expect(measures(spending)).toHaveText(["Level", "12-month change"]);
  await measure(spending, "12-month change").click();
  await expect(spending.getByText("12-month change, %", { exact: true })).toBeVisible();
  // Q3 2026: 150 billion dollars after 50 a year before.
  await readChart(page, spending, 1);
  await expect(values(page, "Q3 2026")).toContainText("Total+200.0% · 150.0 billion dollars");
});

test("Index 100 is not offered while a figure is below zero, and a Region without a year of history keeps its tile on 12-month change", async ({ page }) => {
  await openData(page, "/data?tab=finance-and-failures");
  const standards = card(page, "Bank lending standards");
  // The EU's was -2% in Q1 2026: divided by it, a rise would read as a fall.
  await expect(measures(standards)).toHaveText(["Level", "12-month change"]);
  await measure(standards, "12-month change").click();
  await expect(standards.getByText("12-month change, points", { exact: true })).toBeVisible();
  // Its latest value is in the period shown, so its tile names no period and still toggles.
  const eu = standards.getByRole("button", { name: /European Union/ });
  await expect(eu).toContainText("4.0%");
  await expect(eu).not.toContainText("Q3 2026");
});

test("12-month change is not offered when no figure has one a year before", async ({ page }) => {
  await openData(page, "/data?tab=ai-investment");
  const construction = card(page, "Data-centre construction spending");
  await expect(measures(construction)).toHaveText(["Level", "Index 100"]);
});

test("the i panel explains the Measure shown", async ({ page }) => {
  await openData(page);
  const unemployment = card(page, "Unemployment rate");
  const panel = page.getByRole("dialog", { name: "Unemployment rate" });
  const about = unemployment.getByRole("button", { name: "About Unemployment rate" });

  await measure(unemployment, "12-month change").click();
  await about.click();
  await expect(panel).toContainText("12-month change. Each point is the change from the same period a year before, in points");
  await expect(panel).not.toContainText("Rebased");
  await page.keyboard.press("Escape");

  await measure(unemployment, "Index 100").click();
  await about.click();
  await expect(panel).toContainText("Rebased. Each line is set to 100 in Dec 2016");
  // Unemployment can be compared as it is: only the Visitor's choice rebases it.
  await expect(panel).not.toContainText("cannot be compared");
});

test("the large view has the same switch", async ({ page }) => {
  await openData(page, "/data/total-employment");
  const view = card(page, "Total employment");
  await expect(measures(view)).toHaveText(["12-month change", "Index 100"]);
  await measure(view, "12-month change").click();
  await expect(view.getByText("12-month change, %", { exact: true })).toBeVisible();
  await expect(page).toHaveURL("/data/total-employment");
});

test("on a 375 px phone, the three options fit in the card and the chart keeps its room", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await openData(page);
  const unemployment = card(page, "Unemployment rate");
  const inside = (await unemployment.boundingBox())!;
  for (const name of ["Level", "12-month change", "Index 100"]) {
    const option = (await measure(unemployment, name).boundingBox())!;
    expect(option.x).toBeGreaterThanOrEqual(inside.x);
    expect(option.x + option.width).toBeLessThanOrEqual(inside.x + inside.width - 20);
  }
  const chart = (await unemployment.getByRole("img", { name: / to Dec 2026$/ }).boundingBox())!;
  expect(chart.y + chart.height).toBeLessThanOrEqual(inside.y + inside.height);
});
