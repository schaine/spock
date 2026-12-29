import { expect, type Locator, type Page, test } from "@playwright/test";
import { CHECKS_RAN_ON, TODAY } from "./test-database";

// The Status grid at the top of the Insights dashboard, "What's open now?" (issue #152, spec #149,
// ADR 0009), read from the known findings of the test database. The cards' own statuses are in status-panel.spec.ts.

async function openInsights(page: Page, address = "/") {
  await page.clock.setFixedTime(TODAY);
  await page.goto(address);
  // The server draws the page before it answers a tap; once its charts have loaded, it does.
  await expect(page.getByRole("region").first()).toBeVisible();
  await expect(page.getByText("Loading the chart")).toHaveCount(0);
}

const statusGrid = (page: Page) => page.getByRole("table", { name: "What's open now?" });

/** The cell of one Watched relationship, by its question, in one Region's column. */
function cell(page: Page, question: string, region: "US" | "FR" | "EU") {
  const row = statusGrid(page)
    .getByRole("row")
    .filter({ has: page.getByRole("rowheader", { name: question, exact: true }) });
  return row.getByRole("cell").nth(["US", "FR", "EU"].indexOf(region));
}

const card = (page: Page, question: string) => page.getByRole("region", { name: question, exact: true });

const W1 = "Are workers getting their share of AI's gains?";
const W4 = "Are young people hit first?";
const W5 = "Are employers hiring less without laying off yet?";
const W6 = "Are households getting worried and cutting back?";
const W7 = "Is the financial system turning against firms and households?";
const W8 = "Is AI adoption showing up in productivity, and where first?";
const W9 = "Is the AI boom paying for itself?";

/**
 * Every status the test database's findings give, cell by cell, in full words; `onPhone`, the short words on screen
 * that the full ones do not hold.
 */
const EXPECTED: { question: string; region: "US" | "FR" | "EU"; words: string; onPhone?: string }[] = [
  { question: W1, region: "US", words: "Divergence detected since Apr 2026" },
  { question: W1, region: "FR", words: "Not checked: missing data", onPhone: "n/a" },
  { question: W1, region: "EU", words: "Not checked: missing data", onPhone: "n/a" },
  { question: W4, region: "US", words: "Nothing detected" },
  { question: W4, region: "FR", words: "Divergence detected since Mar 2026" },
  { question: W4, region: "EU", words: "Too little history to check yet", onPhone: "n/a" },
  { question: W5, region: "US", words: "Not checked yet", onPhone: "n/a" },
  { question: W6, region: "US", words: "Pattern detected since Aug 2026, 2 of 4 Indicators", onPhone: "Pattern 2/4" },
  { question: W6, region: "FR", words: "Nothing detected" },
  { question: W6, region: "EU", words: "Not checked yet", onPhone: "n/a" },
  { question: W7, region: "FR", words: "Pattern detected since Jun 2026, 4 of 5 Indicators", onPhone: "Pattern 4/5" },
];

test("the Status grid sits under the title, with the day the checks last ran, its columns and its rows by section", async ({ page }) => {
  await openInsights(page);
  await expect(page.getByRole("heading", { level: 2 }).first()).toHaveText("What's open now?");
  await expect(page.getByText(`Checked ${CHECKS_RAN_ON}`, { exact: true })).toBeVisible();
  await expect(statusGrid(page).getByRole("columnheader")).toHaveText(["US", "FR", "EU"]);
  await expect(statusGrid(page).getByRole("rowheader")).toHaveText([
    W8,
    W9,
    "Is AI investment replacing the jobs it targets?",
    "Is the tech industry growing without hiring?",
    W4,
    W5,
    W1,
    W6,
    W7,
  ]);
  for (const section of ["Is AI arriving?", "Is AI replacing work?", "Who gets the gains?", "Are households and firms paying the price?"]) {
    await expect(statusGrid(page).getByText(section, { exact: true })).toBeVisible();
  }
});

test("each cell shows exactly one status, and an ended Divergence no longer shows as Open", async ({ page, isMobile }) => {
  await openInsights(page);
  for (const { question, region, words, onPhone } of EXPECTED) {
    // The name holds the words on screen too, for a Visitor who speaks to their phone (WCAG 2.5.3, Label in Name).
    const name = isMobile && onPhone ? `${words}, ${onPhone}` : words;
    await expect(cell(page, question, region).getByRole("button")).toHaveAccessibleName(name);
  }
  // On a computer, the full words are on screen.
  if (test.info().project.name === "computer") {
    await expect(cell(page, W4, "FR").getByText("Divergence detected", { exact: true })).toBeVisible();
    await expect(cell(page, W4, "FR").getByText("since Mar 2026", { exact: true })).toBeVisible();
    await expect(cell(page, W4, "US").getByText("Nothing detected", { exact: true })).toBeVisible();
  }
});

/** The one cell of W8's or W9's row, across the three columns. */
const wideCell = (page: Page, question: string) =>
  statusGrid(page)
    .getByRole("row")
    .filter({ has: page.getByRole("rowheader", { name: question, exact: true }) })
    .getByRole("cell");

test("W8's row is one cell across the columns, naming each pair of Regions with an Open Divergence", async ({ page }) => {
  await openInsights(page);
  await expect(wideCell(page, W8)).toHaveCount(1);
  await expect(wideCell(page, W8)).toHaveAttribute("aria-colspan", "3");
  // The full words on a phone too, since the cell has room for them.
  const first = wideCell(page, W8).getByText("Divergence detected · US against FR · since Apr 2026", { exact: true });
  const second = wideCell(page, W8).getByText("Divergence detected · US against EU · since Jan 2026", { exact: true });
  await expect(first).toBeVisible();
  await expect(second).toBeVisible();
  const [above, below] = [(await first.boundingBox())!, (await second.boundingBox())!];
  expect(below.y).toBeGreaterThanOrEqual(above.y + above.height);
  await expect(wideCell(page, W8).getByRole("button")).toHaveAccessibleName(
    "Divergence detected · US against FR · since Apr 2026 Divergence detected · US against EU · since Jan 2026",
  );
});

test("W9's row is one cell across the columns, labelled Worldwide, with one status", async ({ page }) => {
  await openInsights(page);
  await expect(wideCell(page, W9)).toHaveCount(1);
  await expect(wideCell(page, W9)).toHaveAttribute("aria-colspan", "3");
  await expect(wideCell(page, W9).getByText("Worldwide · Too little history to check yet", { exact: true })).toBeVisible();
  await expect(wideCell(page, W9).getByRole("button")).toHaveAccessibleName("Worldwide · Too little history to check yet");
});

test("tapping a wide cell brings its card into view and leaves the Region alone", async ({ page }) => {
  for (const question of [W8, W9]) {
    await openInsights(page, "/?region=FR");
    await wideCell(page, question).getByRole("button").click();
    await expect(card(page, question).getByRole("heading", { name: question })).toBeInViewport();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(page).toHaveURL("/?region=FR");
    await expect(page.getByRole("radiogroup", { name: "Region" }).getByRole("radio", { checked: true })).toHaveText("FR");
  }
});

test("on a 375 px phone, the wide cells fill the row and stay inside it", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await openInsights(page);
  const left = (await cell(page, W4, "US").boundingBox())!;
  const right = (await cell(page, W4, "EU").boundingBox())!;
  for (const question of [W8, W9]) {
    const wide = (await wideCell(page, question).boundingBox())!;
    expect(wide.x).toBeCloseTo(left.x, 0);
    expect(wide.x + wide.width).toBeCloseTo(right.x + right.width, 0);
    const button = wideCell(page, question).getByRole("button");
    expect(await button.evaluate((e) => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(0);
  }
});

test("on a computer, a cell tap chooses its Region for the charts, in the address, and brings its card into view", async ({ page }) => {
  test.skip(test.info().project.name !== "computer", "a phone's tap first shows the full words");
  await openInsights(page, "/?period=30Y");
  await cell(page, W6, "EU").getByRole("button").click();
  await expect(page).toHaveURL("/?period=30Y&region=EU");
  await expect(page.getByRole("radiogroup", { name: "Region" }).getByRole("radio", { checked: true })).toHaveText("EU");
  await expect(card(page, W6).getByRole("heading", { name: W6 })).toBeInViewport();
  // Its top is not hidden under the pinned Over time row.
  const overTime = await page.getByRole("heading", { level: 2, name: "Over time" }).boundingBox();
  const question = await card(page, W6).getByRole("heading", { name: W6 }).boundingBox();
  expect(question!.y).toBeGreaterThan(overTime!.y + overTime!.height);

  // Back to the United States: the default is left out of the address.
  await page.getByRole("heading", { level: 1, name: "Insights" }).scrollIntoViewIfNeeded();
  await cell(page, W4, "US").getByRole("button").click();
  await expect(page).toHaveURL("/?period=30Y");
  await expect(card(page, W4).getByRole("heading", { name: W4 })).toBeInViewport();
});

test("on a phone, the three columns stay with short words, and a tap shows the full words, then leads to the card", async ({ page }) => {
  test.skip(test.info().project.name !== "phone", "a computer shows the full words in the cells");
  await openInsights(page);
  await expect(statusGrid(page).getByRole("columnheader")).toHaveText(["US", "FR", "EU"]);
  await expect(cell(page, W4, "US")).toHaveText("—", { useInnerText: true });
  await expect(cell(page, W4, "FR")).toHaveText("Divergence", { useInnerText: true });
  await expect(cell(page, W4, "EU")).toHaveText("n/a", { useInnerText: true });
  await expect(cell(page, W6, "US")).toHaveText("Pattern 2/4", { useInnerText: true });
  await expect(cell(page, W7, "FR")).toHaveText("Pattern 4/5", { useInnerText: true });
  await expect(cell(page, W1, "FR")).toHaveText("n/a", { useInnerText: true });
  // The three cells of a row sit side by side.
  const us = await cell(page, W4, "US").boundingBox();
  const eu = await cell(page, W4, "EU").boundingBox();
  expect(eu!.y).toBeCloseTo(us!.y, 0);
  expect(eu!.x).toBeGreaterThan(us!.x);

  await cell(page, W4, "FR").getByRole("button").click();
  const sheet = page.getByRole("dialog", { name: W4 });
  await expect(sheet.getByText("Divergence detected", { exact: true })).toBeVisible();
  await expect(sheet.getByText("since Mar 2026", { exact: true })).toBeVisible();
  await expect(page).toHaveURL("/");
  await sheet.getByRole("button", { name: "Go to its chart for FR" }).click();
  await expect(sheet).toHaveCount(0);
  await expect(page).toHaveURL("/?region=FR");
  await expect(card(page, W4).getByRole("heading", { name: W4 })).toBeInViewport();
});

/** Each part of a Breadth level, in order: whether it is filled in, or only outlined. */
const filledParts = (level: Locator) =>
  level.evaluate((e) => [...e.children].map((part) => getComputedStyle(part).backgroundColor !== "rgba(0, 0, 0, 0)"));

test("on a computer, an Open Pattern shows its latest Breadth as a level, filled parts against outlined ones", async ({ page }) => {
  test.skip(test.info().project.name !== "computer", "a phone's cell says it in short");
  await openInsights(page);
  const households = cell(page, W6, "US").getByRole("img", { name: "2 of 4 Indicators", exact: true });
  await expect(households).toBeVisible();
  expect(await filledParts(households)).toEqual([true, true, false, false]);
  // It was 3 of 5 when the Pattern opened, then found at 5 of 5 before a Revision.
  const financial = cell(page, W7, "FR").getByRole("img", { name: "4 of 5 Indicators", exact: true });
  await expect(financial).toBeVisible();
  expect(await filledParts(financial)).toEqual([true, true, true, true, false]);
  // Only a Pattern has one, never as a sentence.
  await expect(statusGrid(page).getByRole("img")).toHaveCount(2);
  await expect(page.getByText(/\d of \d Indicators/)).toHaveCount(0);
});

test("on a phone, a tap on an Open Pattern's short Breadth shows its level", async ({ page }) => {
  test.skip(test.info().project.name !== "phone", "a computer shows the level in the cell");
  await openInsights(page);
  await cell(page, W7, "FR").getByRole("button").click();
  const level = page.getByRole("dialog", { name: W7 }).getByRole("img", { name: "4 of 5 Indicators", exact: true });
  await expect(level).toBeVisible();
  expect(await filledParts(level)).toEqual([true, true, true, true, false]);
});

test("a Pattern's Breadth shows only in the Status grid, not behind its card's i", async ({ page }) => {
  await openInsights(page);
  await card(page, W6).getByRole("button", { name: `About ${W6}` }).click();
  const panel = page.getByRole("dialog");
  await expect(panel.getByText("Pattern detected · since Aug 2026", { exact: true })).toBeVisible();
  await expect(panel.getByRole("img")).toHaveCount(0);
});

/** The small filled marks drawn in a cell, by colour and corner rounding; the words have no fill, and a Breadth level is no marker. */
const marks = (page: Page, question: string, region: "US" | "FR" | "EU") =>
  cell(page, question, region)
    .getByRole("button")
    .evaluate((button) =>
      [...button.querySelectorAll("*")]
        .filter((e) => e.getClientRects().length > 0 && !e.closest("[role=img]"))
        .map((e) => ({ colour: getComputedStyle(e).backgroundColor, rounding: getComputedStyle(e).borderRadius }))
        .filter(({ colour }) => colour !== "rgba(0, 0, 0, 0)"),
    );

test("an Open cell carries its kind's marker before words that still name the kind; a calm cell has none", async ({ page }) => {
  await openInsights(page);
  await expect(cell(page, W1, "US").getByRole("button")).toHaveAccessibleName(/^Divergence detected/);
  await expect(cell(page, W6, "US").getByRole("button")).toHaveAccessibleName(/^Pattern detected/);
  const divergence = await marks(page, W1, "US");
  const pattern = await marks(page, W6, "US");
  expect(divergence).toHaveLength(1);
  expect(pattern).toHaveLength(1);
  expect(pattern[0].colour).not.toBe(divergence[0].colour);
  expect(await marks(page, W4, "FR")).toEqual(divergence);
  for (const region of ["US", "EU"] as const) expect(await marks(page, W4, region)).toEqual([]);

  // Told apart without colour too, for a colour-blind Visitor: the two marks are not the same shape.
  expect(pattern[0].rounding).not.toBe(divergence[0].rounding);
});

test("on a 375 px phone, a marker and its word stay on one line", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await openInsights(page);
  const calm = (await cell(page, W4, "US").getByRole("button").boundingBox())!;
  for (const openCell of [cell(page, W4, "FR"), cell(page, W6, "US"), cell(page, W7, "FR")]) {
    const open = openCell.getByRole("button");
    expect((await open.boundingBox())!.height).toBe(calm.height);
    expect(await open.evaluate((e) => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(0);
  }
});

test("no Unusual value shows anywhere on the page, though one is Open", async ({ page }) => {
  await openInsights(page);
  await expect(page.getByText(/Unusual value/)).toHaveCount(0);
  await expect(page.getByText("Divergence detected", { exact: true })).not.toHaveCount(0);
});
