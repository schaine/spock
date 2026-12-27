import { expect, type Page, test } from "@playwright/test";
import { TODAY } from "./test-database";

// The Insights dashboard, Spock's home page (issue #151, spec #149): its title,
// the "Over time" Region and period choices, and its four sections of
// Watched relationship cards. The Divergence charts (divergence-charts.spec.ts), the Status grid
// (status-grid.spec.ts) and the cards' statuses (status-panel.spec.ts) have their own tests.

async function openInsights(page: Page, address = "/") {
  await page.clock.setFixedTime(TODAY);
  await page.goto(address);
}

const checked = (page: Page, choice: "Region" | "Period") =>
  page.getByRole("radiogroup", { name: choice }).getByRole("radio", { checked: true });

test("Spock opens on the Insights dashboard, the dock's Insights entry being current", async ({ page }) => {
  await openInsights(page);
  await expect(page).toHaveURL("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Insights");
  await expect(page).toHaveTitle("Insights · Spock");
  const nav = page.getByRole("navigation", { name: "Main" });
  await expect(nav.getByRole("link", { name: "Insights" })).toHaveAttribute("aria-current", "page");
  await expect(nav.getByRole("link", { name: "Data" })).not.toHaveAttribute("aria-current");
});

test("the Over time choices open on US and 10Y, with no All regions, and the address keeps FR and 30Y", async ({ page }) => {
  await openInsights(page);
  const overTime = page.getByRole("heading", { level: 2, name: "Over time" });
  await expect(overTime).toBeVisible();
  await expect(checked(page, "Region")).toHaveText("US");
  await expect(checked(page, "Period")).toHaveText("10Y");
  await expect(page.getByRole("radiogroup", { name: "Region" }).getByRole("radio")).toHaveText(["US", "FR", "EU"]);
  await expect(page.getByRole("radio", { name: "All regions" })).toHaveCount(0);

  await page.getByRole("radio", { name: "FR" }).click();
  await page.getByRole("radio", { name: "30Y" }).click();
  await expect(page).toHaveURL("/?region=FR&period=30Y");

  // The address reopens them; the defaults are left out of it.
  await page.reload();
  await expect(checked(page, "Region")).toHaveText("FR");
  await expect(checked(page, "Period")).toHaveText("30Y");
  await page.getByRole("radio", { name: "US" }).click();
  await page.getByRole("radio", { name: "10Y" }).click();
  await expect(page).toHaveURL("/");
});

test("an address naming All regions opens the Insights dashboard on US", async ({ page }) => {
  await openInsights(page, "/?region=All%20regions&period=5Y");
  await expect(checked(page, "Region")).toHaveText("US");
  await expect(checked(page, "Period")).toHaveText("5Y");
});

/** The four sections in order, each with its number, question, fixed summary and Watched relationships (spec #149). */
const SECTIONS = [
  {
    number: "01",
    question: "Is AI arriving?",
    summary:
      "Two checks: AI adoption and investment against productivity, across Regions; AI spending against the revenue of AI model companies.",
    cards: ["Is AI adoption showing up in productivity, and where first?", "Is the AI boom paying for itself?"],
  },
  {
    number: "02",
    question: "Is AI replacing work?",
    summary:
      "Four checks: AI investment against jobs in AI-exposed occupations; the tech industry's output against its hiring; young people against everyone; job openings against unemployment.",
    cards: [
      "Is AI investment replacing the jobs it targets?",
      "Is the tech industry growing without hiring?",
      "Are young people hit first?",
      "Are employers hiring less without laying off yet?",
    ],
  },
  {
    number: "03",
    question: "Who gets the gains?",
    summary: "One check: productivity against real pay per hour, with the labour share and inequality alongside.",
    cards: ["Are workers getting their share of AI's gains?"],
  },
  {
    number: "04",
    question: "Are households and firms paying the price?",
    summary:
      "Two checks: households' fears, saving, spending and income; credit, financial stress, failures, creations and arrears.",
    cards: [
      "Are households getting worried and cutting back?",
      "Is the financial system turning against firms and households?",
    ],
  },
];

const ALL_CARDS = SECTIONS.flatMap((s) => s.cards);
const card = (page: Page, question: string) => page.getByRole("region", { name: question, exact: true });

test("the four sections show their number, question and summary in order, with their cards", async ({ page }) => {
  await openInsights(page);
  await expect(page.getByRole("heading", { level: 2 })).toHaveText([
    "What's open now?",
    "Over time",
    ...SECTIONS.map((s) => s.question),
  ]);
  for (const { number, question, summary, cards } of SECTIONS) {
    const section = page.getByRole("region", { name: question, exact: true });
    await expect(section.getByText(number, { exact: true })).toBeVisible();
    await expect(section.getByText(summary, { exact: true })).toBeVisible();
    await expect(section.getByRole("heading", { level: 3 })).toHaveText(cards);
  }
});

/** The Divergence cards (issues #156 and #158). */
const DIVERGENCE_CHARTS = [
  "Are workers getting their share of AI's gains?",
  "Is the tech industry growing without hiring?",
  "Are young people hit first?",
  "Are employers hiring less without laying off yet?",
  "Is the AI boom paying for itself?",
  "Is AI adoption showing up in productivity, and where first?",
];

const PATTERN_CHARTS = [
  "Is AI investment replacing the jobs it targets?",
  "Are households getting worried and cutting back?",
  "Is the financial system turning against firms and households?",
];

test("every card shows its chart, or No data for US", async ({ page }) => {
  await openInsights(page);
  for (const question of ALL_CARDS) {
    const relationship = card(page, question);
    if (DIVERGENCE_CHARTS.includes(question)) {
      // The test database has no output of the information industry, so W3 has no data.
      const chart = relationship.getByRole("img", { name: /^.+ and .+, (US|worldwide), |^Productivity: US, FR and EU, / });
      await expect(relationship.getByText(/^No data for US$/).or(chart)).toHaveCount(1);
    } else {
      expect(PATTERN_CHARTS).toContain(question);
      // A Pattern draws its bars as soon as the Region has one of its Indicators (issue #185).
      await expect(relationship.getByRole("img", { name: /, US, / })).toHaveCount(1);
    }
  }
  // W1 spans the full width; the others share a row with their neighbour.
  const w1 = await card(page, "Are workers getting their share of AI's gains?").boundingBox();
  const w4 = await card(page, "Are young people hit first?").boundingBox();
  if (test.info().project.name === "computer") expect(w4!.width).toBeLessThan(w1!.width / 2 + 1);
  else expect(w4!.width).toBeCloseTo(w1!.width, 0);
});

test("a card's Linked to Indicators list names its Indicators, each opening its Data dashboard card with the same Region and period", async ({ page }) => {
  await openInsights(page, "/?region=FR&period=30Y");
  const youth = card(page, "Are young people hit first?");
  await youth.getByRole("button", { name: "Linked to 2 Indicators" }).click();
  const list = page.getByRole("menu");
  await expect(list.getByRole("menuitem")).toHaveText(["Youth unemployment rate", "Unemployment rate"]);
  const unemployment = list.getByRole("menuitem", { name: "Unemployment rate", exact: true });
  await expect(unemployment).toHaveAttribute("href", "/data?region=FR&period=30Y#unemployment-rate");
  await unemployment.click();

  await expect(page).toHaveURL("/data?region=FR&period=30Y#unemployment-rate");
  await expect(page.getByRole("tab", { name: "Jobs" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("region", { name: "Unemployment rate", exact: true })).toBeInViewport();
  await expect(checked(page, "Region")).toHaveText("FR");
  await expect(checked(page, "Period")).toHaveText("30Y");
});

test("on US and 10Y, a linked Indicator opens the Data dashboard on US, its tab chosen from the Indicator", async ({ page }) => {
  await openInsights(page);
  const counts = {
    "Are workers getting their share of AI's gains?": 4,
    "Is AI investment replacing the jobs it targets?": 6,
    "Is the tech industry growing without hiring?": 3,
    "Are households getting worried and cutting back?": 4,
    "Is the financial system turning against firms and households?": 5,
    "Is AI adoption showing up in productivity, and where first?": 3,
    "Is the AI boom paying for itself?": 3,
  };
  for (const [question, count] of Object.entries(counts)) {
    await expect(card(page, question).getByRole("button", { name: `Linked to ${count} Indicators` })).toBeVisible();
  }

  await card(page, "Are households getting worried and cutting back?").getByRole("button", { name: /^Linked to/ }).click();
  await expect(page.getByRole("menuitem")).toHaveText([
    "Consumer confidence and unemployment fears",
    "Household saving rate",
    "Real household consumption",
    "Real household disposable income",
  ]);
  const saving = page.getByRole("menuitem", { name: "Household saving rate" });
  await expect(saving).toHaveAttribute("href", "/data?region=US#household-saving-rate");
  await saving.click();
  // The Data dashboard then names the tab it opened (issue #150).
  await expect(page).toHaveURL("/data?region=US&tab=households#household-saving-rate");
  await expect(page.getByRole("tab", { name: "Households" })).toHaveAttribute("aria-selected", "true");
  await expect(checked(page, "Region")).toHaveText("US");
  await expect(checked(page, "Period")).toHaveText("10Y");
});

test("a card whose Region has no data says so, keeping its place and height", async ({ page }) => {
  // The test database has real pay per hour in the United States only, so W1 has no data for France.
  await openInsights(page);
  const w1 = card(page, "Are workers getting their share of AI's gains?");
  const chart = w1.getByRole("img", { name: /^Productivity and Real pay per hour/ });
  await expect(chart).toBeVisible();
  const before = await w1.boundingBox();

  await page.getByRole("radio", { name: "FR" }).click();
  await expect(w1.getByText("No data for FR", { exact: true })).toBeVisible();
  await expect(chart).toHaveCount(0);
  const after = await w1.boundingBox();
  expect(after!.height).toBe(before!.height);
  // W1 keeps its place, still the only card of its section.
  await expect(page.getByRole("region", { name: "Who gets the gains?" }).getByRole("heading", { level: 3 })).toHaveText([
    "Are workers getting their share of AI's gains?",
  ]);
});

test("every card keeps one height while loading, failed and loaded, and Reload data loads it", async ({ page }) => {
  // The database does not answer, then cannot be reached, until the Visitor clicks Reload data.
  let answers = () => {};
  const answered = new Promise<void>((resolve) => (answers = resolve));
  let reachable = false;
  await page.route("**/rest/v1/**", async (route) => {
    await answered;
    await (reachable ? route.continue() : route.abort());
  });
  await openInsights(page);
  const cards = page.getByRole("region").filter({ has: page.getByRole("button", { name: /^About / }) });
  // Sections are regions too, and hold their cards.
  const heights = () =>
    cards.evaluateAll((all) => all.filter((e) => e.tagName !== "SECTION").map((e) => Math.round(e.getBoundingClientRect().height)));
  await expect(page.getByText("Loading the chart")).toHaveCount(9);
  const loading = await heights();
  expect(loading).toHaveLength(9);

  answers();
  const reload = page.getByRole("button", { name: "Reload data" });
  await expect(reload).toHaveCount(9, { timeout: 15_000 });
  expect(await heights()).toEqual(loading);

  reachable = true;
  for (let left = 8; left >= 0; left--) {
    await reload.first().click();
    await expect(reload).toHaveCount(left);
  }
  await expect(page.getByText("Loading the chart")).toHaveCount(0);
  expect(await heights()).toEqual(loading);
});

test("the Over time row stays at the top of the screen while the sections scroll", async ({ page }) => {
  await openInsights(page);
  await card(page, "Is the financial system turning against firms and households?").scrollIntoViewIfNeeded();
  await expect(page.getByRole("heading", { level: 2, name: "Over time" })).toBeInViewport();
  await expect(page.getByRole("radiogroup", { name: "Region" })).toBeInViewport();
  await expect(page.getByRole("radiogroup", { name: "Period" })).toBeInViewport();
  await expect(page.getByRole("heading", { level: 1, name: "Insights" })).not.toBeInViewport();
});

test("on a 375 px phone, nothing on the page is wider than the screen", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await openInsights(page);
  await expect(card(page, "Are young people hit first?")).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  await card(page, "Is AI investment replacing the jobs it targets?").getByRole("button", { name: /^Linked to/ }).click();
  for (const item of await page.getByRole("menuitem").all()) await expect(item).toBeInViewport();
});
