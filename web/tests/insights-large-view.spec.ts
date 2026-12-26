import { expect, type Locator, type Page, test } from "@playwright/test";
import { TODAY, W8_US_EU_SENTENCE, W8_US_FR_SENTENCE } from "./test-database";

// The Large view of one Watched relationship (issue #184): its own page and address, opened by its card's
// Expand button, with its own Region and period, its status under the title and its chart, larger.

async function open(page: Page, address = "/") {
  await page.clock.setFixedTime(TODAY);
  await page.goto(address);
}

const W1 = "Are workers getting their share of AI's gains?";
const W4 = "Are young people hit first?";
const W6 = "Are households getting worried and cutting back?";
const W8 = "Is AI adoption showing up in productivity, and where first?";
const W9 = "Is the AI boom paying for itself?";

/** A card on the Insights dashboard, or the Large view's chart: a region named by the question. */
const card = (page: Page, question: string) => page.getByRole("region", { name: question, exact: true });
const checked = (page: Page, choice: "Region" | "Period") =>
  page.getByRole("radiogroup", { name: choice }).getByRole("radio", { checked: true });
/** A chart's height, or 0 at the moment it redraws itself to fit its place. */
const heightOf = async (chart: Locator) => (await chart.boundingBox())?.height ?? 0;
const breadcrumb = (page: Page) => page.getByRole("navigation", { name: "Breadcrumb" });

test("Expand opens a Watched relationship's page with the dashboard's Region and period; choices there leave the dashboard's alone", async ({ page }) => {
  await open(page, "/?region=FR&period=30Y");
  await card(page, W6).getByRole("link", { name: `Expand ${W6}` }).click();

  await expect(page).toHaveURL("/insights/w6?region=FR&period=30Y");
  await expect(breadcrumb(page)).toHaveText(`Insights/${W6}`);
  await expect(breadcrumb(page).getByRole("heading", { level: 1, name: W6 })).toBeVisible();
  await expect(checked(page, "Region")).toHaveText("FR");
  await expect(checked(page, "Period")).toHaveText("30Y");
  await expect(page.getByText("Nothing detected · checked 4 Dec 2026")).toBeVisible();
  await expect(card(page, W6).getByRole("img", { name: /^Unemployment fears, .+, FR, 1996 to 2026/ })).toBeVisible();

  // The chart, the status and the address follow the choices.
  await page.getByRole("radio", { name: "US" }).click();
  await page.getByRole("radio", { name: "5Y" }).click();
  await expect(page).toHaveURL("/insights/w6?period=5Y");
  await expect(page.getByText("Pattern detected · since Aug 2026")).toBeVisible();
  await expect(card(page, W6).getByRole("img", { name: /^Unemployment fears, .+, US, Dec 2021 to Dec 2026/ })).toBeVisible();

  await breadcrumb(page).getByRole("link", { name: "Insights" }).click();
  await expect(page).toHaveURL("/?region=FR&period=30Y");
  await expect(checked(page, "Region")).toHaveText("FR");
  await expect(checked(page, "Period")).toHaveText("30Y");
});

test("a shared address opens the same Region, period, status and chart; its link back opens the dashboard on US and 10Y", async ({ page }) => {
  await open(page, "/insights/w6?region=FR&period=30Y");
  await expect(checked(page, "Region")).toHaveText("FR");
  await expect(checked(page, "Period")).toHaveText("30Y");
  await expect(page.getByText("Nothing detected · checked 4 Dec 2026")).toBeVisible();
  await expect(card(page, W6).getByRole("img", { name: /^Unemployment fears, .+, FR, 1996 to 2026/ })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Insights" })).toHaveAttribute("aria-current", "page");

  await breadcrumb(page).getByRole("link", { name: "Insights" }).click();
  await expect(page).toHaveURL("/");
});

test("an address from when the dashboard was called Signals leads for good to the same page under Insights", async ({ page, request }) => {
  await open(page, "/signals/w6?region=FR&period=30Y");
  await expect(page).toHaveURL("/insights/w6?region=FR&period=30Y");
  await expect(breadcrumb(page).getByRole("heading", { level: 1, name: W6 })).toBeVisible();
  await expect(checked(page, "Region")).toHaveText("FR");
  await expect(checked(page, "Period")).toHaveText("30Y");

  // Permanent, so browsers and search engines keep the new address.
  const answer = await request.get("/signals/w6?region=FR&period=30Y", { maxRedirects: 0 });
  expect(answer.status()).toBe(308);
  expect(answer.headers().location).toMatch(/\/insights\/w6\?region=FR&period=30Y$/);
});

test("every card has an Expand button", async ({ page }) => {
  await open(page);
  await expect(card(page, W8)).toBeVisible();
  await expect(page.getByRole("link", { name: /^Expand / })).toHaveCount(9);
});

test("W8's Expand button opens its Large view: every pair Open, and a larger chart that does not follow the Region", async ({ page }) => {
  await open(page);
  const chart = card(page, W8).getByRole("img", { name: /^Productivity: US, FR and EU, Dec 2016 to Dec 2026/ });
  await expect(chart).toBeVisible();
  let onCard = 0;
  await expect.poll(async () => (onCard = await heightOf(chart))).toBeGreaterThan(0);
  await card(page, W8).getByRole("link", { name: `Expand ${W8}` }).click();

  await expect(page).toHaveURL("/insights/w8");
  await expect(chart).toBeVisible();
  await expect.poll(() => heightOf(chart)).toBeGreaterThan(onCard + 80);
  await page.getByRole("radio", { name: "EU" }).click();
  await expect(page).toHaveURL("/insights/w8?region=EU");
  await expect(chart).toBeVisible();
  // Its status is about pairs of Regions, so it does not follow the Region either.
  await expect(page.getByText("Divergence detected · US against FR · since Apr 2026", { exact: true })).toBeVisible();
  await expect(page.getByText(W8_US_FR_SENTENCE, { exact: true })).toBeVisible();
  await expect(page.getByText("Divergence detected · US against EU · since Jan 2026", { exact: true })).toBeVisible();
  await expect(page.getByText(W8_US_EU_SENTENCE, { exact: true })).toBeVisible();
});

test("a Pattern opens with the keyboard, its status in words and its chart larger than on its card", async ({ page }) => {
  await open(page);
  const chart = card(page, W6).getByRole("img", { name: /^Unemployment fears, .+, US, Q4 2016 to Q4 2026/ });
  await expect(chart).toBeVisible();
  let onCard = 0;
  await expect.poll(async () => (onCard = await heightOf(chart))).toBeGreaterThan(0);
  await card(page, W6).getByRole("link", { name: `Expand ${W6}` }).focus();
  await page.keyboard.press("Enter");

  await expect(page).toHaveURL("/insights/w6");
  await expect(page.getByText("Pattern detected · since Aug 2026")).toBeVisible();
  await expect(chart).toBeVisible();
  await expect.poll(() => heightOf(chart)).toBeGreaterThan(onCard + 100);

  // The Region is changed with the arrow keys, as on the dashboard.
  await page.getByRole("radio", { name: "US" }).focus();
  await page.keyboard.press("ArrowRight");
  // The focus moves just after the key press: Space pressed sooner would choose US again.
  await expect(page.getByRole("radio", { name: "FR" })).toBeFocused();
  await page.keyboard.press("Space");
  await expect(page).toHaveURL("/insights/w6?region=FR");
  await expect(page.getByText("Nothing detected · checked 4 Dec 2026")).toBeVisible();
});

test("a Divergence's chart is larger than on its card", async ({ page }) => {
  await open(page);
  const chart = card(page, W4).getByRole("img", { name: /^Under 25 and Everyone, US/ });
  await expect(chart).toBeVisible();
  let onCard = 0;
  await expect.poll(async () => (onCard = await heightOf(chart))).toBeGreaterThan(0);
  await open(page, "/insights/w4");
  await expect(chart).toBeVisible();
  await expect.poll(() => heightOf(chart)).toBeGreaterThan(onCard + 80);
});

test("the Linked to Indicators list keeps the Large view's own Region and period", async ({ page }) => {
  await open(page, "/insights/w4?region=FR&period=30Y");
  await page.getByRole("button", { name: "Linked to 2 Indicators" }).click();
  await expect(page.getByRole("menuitem", { name: "Unemployment rate", exact: true })).toHaveAttribute(
    "href",
    "/data?region=FR&period=30Y#unemployment-rate",
  );
});

test("W9 keeps its Worldwide chip and the same chart whatever the Region", async ({ page }) => {
  await open(page, "/insights/w9?region=EU");
  await expect(card(page, W9).getByText("Worldwide", { exact: true })).toBeVisible();
  await expect(card(page, W9).getByRole("img", { name: /, worldwide, Dec 2016 to Dec 2026/ })).toBeVisible();
});

test("a Region with no data says so, in a page of the same height", async ({ page }) => {
  await open(page, "/insights/w1");
  await expect(card(page, W1).getByRole("img", { name: /^Productivity and Real pay per hour, US/ })).toBeVisible();
  const before = (await card(page, W1).boundingBox())!;
  await page.getByRole("radio", { name: "FR" }).click();
  await expect(card(page, W1).getByText("No data for FR", { exact: true })).toBeVisible();
  await expect(page.getByText("Not checked: missing data")).toBeVisible();
  expect((await card(page, W1).boundingBox())!.height).toBe(before.height);
});

test("an unknown address is not found, as an unknown Indicator's is", async ({ page }) => {
  await page.clock.setFixedTime(TODAY);
  const unknownIndicator = await page.goto("/data/no-such-indicator");
  const words = await page.getByRole("paragraph").first().innerText();
  for (const address of ["/insights/w99", "/insights/w06", "/signals/w99"]) {
    const response = await page.goto(address);
    expect(response!.status()).toBe(unknownIndicator!.status());
    await expect(page.getByRole("paragraph").first()).toHaveText(words);
    await expect(breadcrumb(page)).toHaveCount(0);
  }
});

test("on a 375 px phone, a Large view is no wider than the screen, its status right under its title", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  for (const address of ["w1", "w2", "w4", "w7", "w8", "w9"]) {
    await open(page, `/insights/${address}`);
    await expect(page.getByRole("region").getByRole("img", { name: /, (US|worldwide), |^Productivity: US, FR and EU, / })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  }
  await open(page, "/insights/w4");
  const status = (await page.getByText(/^Nothing detected/).boundingBox())!;
  const title = (await page.getByRole("heading", { level: 1 }).boundingBox())!;
  const region = (await page.getByRole("radiogroup", { name: "Region" }).boundingBox())!;
  expect(status.y).toBeGreaterThanOrEqual(title.y + title.height);
  expect(status.y).toBeLessThan(region.y);
});
