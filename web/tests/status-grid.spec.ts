import { expect, type Page, test } from "@playwright/test";
import { CHECKS_RAN_ON, TODAY } from "./test-database";

// The Status grid at the top of the Signals dashboard, "What's open now?", and the status slot of each
// Watched relationship card (issue #152, spec #149, ADR 0009), read from the known findings of the test database.

async function openSignals(page: Page, address = "/") {
  await page.clock.setFixedTime(TODAY);
  await page.goto(address);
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
const W9 = "Is the AI boom paying for itself?";

/** Every status the test database's findings give, cell by cell, in full words. */
const EXPECTED = [
  { question: W1, region: "US", words: "Divergence detected since Apr 2026" },
  { question: W1, region: "FR", words: "Not checked: missing data" },
  { question: W1, region: "EU", words: "Not checked: missing data" },
  { question: W4, region: "US", words: "Nothing detected" },
  { question: W4, region: "FR", words: "Divergence detected since Mar 2026" },
  { question: W4, region: "EU", words: "Too little history to check yet" },
  { question: W5, region: "US", words: "Not checked yet" },
  { question: W6, region: "US", words: "Pattern detected since Aug 2026" },
  { question: W6, region: "FR", words: "Nothing detected" },
  { question: W6, region: "EU", words: "Not checked yet" },
  // Worldwide figures count for every Region.
  { question: W9, region: "US", words: "Too little history to check yet" },
  { question: W9, region: "EU", words: "Too little history to check yet" },
] as const;

test("the Status grid sits under the title, with the day the checks last ran, its columns and its rows by section", async ({ page }) => {
  await openSignals(page);
  await expect(page.getByRole("heading", { level: 2 }).first()).toHaveText("What's open now?");
  await expect(page.getByText(`Checked ${CHECKS_RAN_ON}`, { exact: true })).toBeVisible();
  await expect(statusGrid(page).getByRole("columnheader")).toHaveText(["US", "FR", "EU"]);
  await expect(statusGrid(page).getByRole("rowheader")).toHaveText([
    "Is AI adoption showing up in productivity, and where first?",
    W9,
    "Is AI investment replacing the jobs it targets?",
    "Is the tech industry growing without hiring?",
    W4,
    W5,
    W1,
    W6,
    "Is the financial system turning against firms and households?",
  ]);
  for (const section of ["Is AI arriving?", "Is AI replacing work?", "Who gets the gains?", "Are households and firms paying the price?"]) {
    await expect(statusGrid(page).getByText(section, { exact: true })).toBeVisible();
  }
});

test("each cell shows exactly one status, and an ended Divergence no longer shows as Open", async ({ page }) => {
  await openSignals(page);
  for (const { question, region, words } of EXPECTED) {
    await expect(cell(page, question, region).getByRole("button")).toHaveAccessibleName(words);
  }
  // On a computer, the full words are on screen.
  if (test.info().project.name === "computer") {
    await expect(cell(page, W4, "FR").getByText("Divergence detected", { exact: true })).toBeVisible();
    await expect(cell(page, W4, "FR").getByText("since Mar 2026", { exact: true })).toBeVisible();
    await expect(cell(page, W4, "US").getByText("Nothing detected", { exact: true })).toBeVisible();
  }
});

test("each card's status slot shows the same status in words, for the Region chosen for the charts", async ({ page }) => {
  await openSignals(page);
  await expect(card(page, W1).getByText("Divergence detected", { exact: true })).toBeVisible();
  await expect(card(page, W1).getByText("· since Apr 2026", { exact: true })).toBeVisible();
  await expect(card(page, W6).getByText("Pattern detected", { exact: true })).toBeVisible();
  // A calm card says when it was checked; the ended Divergence of W4 in the United States no longer shows.
  await expect(card(page, W4).getByText(`Nothing detected · checked ${CHECKS_RAN_ON}`, { exact: true })).toBeVisible();
  await expect(card(page, W4).getByText("Divergence detected")).toHaveCount(0);
  await expect(card(page, W5).getByText("Not checked yet", { exact: true })).toBeVisible();
  await expect(card(page, W9).getByText("Too little history to check yet", { exact: true })).toBeVisible();

  await openSignals(page, "/?region=FR");
  await expect(card(page, W1).getByText("Not checked: missing data", { exact: true })).toBeVisible();
  await expect(card(page, W4).getByText("Divergence detected", { exact: true })).toBeVisible();
  await expect(card(page, W4).getByText("· since Mar 2026", { exact: true })).toBeVisible();
  await expect(card(page, W6).getByText(`Nothing detected · checked ${CHECKS_RAN_ON}`, { exact: true })).toBeVisible();

  await openSignals(page, "/?region=EU");
  await expect(card(page, W4).getByText("Too little history to check yet", { exact: true })).toBeVisible();
  await expect(card(page, W6).getByText("Not checked yet", { exact: true })).toBeVisible();
});

test("on a computer, a cell tap chooses its Region for the charts, in the address, and brings its card into view", async ({ page }) => {
  test.skip(test.info().project.name !== "computer", "a phone's tap first shows the full words");
  await openSignals(page, "/?period=30Y");
  await cell(page, W6, "EU").getByRole("button").click();
  await expect(page).toHaveURL("/?period=30Y&region=EU");
  await expect(page.getByRole("radiogroup", { name: "Region" }).getByRole("radio", { checked: true })).toHaveText("EU");
  await expect(card(page, W6).getByRole("heading", { name: W6 })).toBeInViewport();
  // Its top is not hidden under the pinned Over time row.
  const overTime = await page.getByRole("heading", { level: 2, name: "Over time" }).boundingBox();
  const question = await card(page, W6).getByRole("heading", { name: W6 }).boundingBox();
  expect(question!.y).toBeGreaterThan(overTime!.y + overTime!.height);

  // Back to the United States: the default is left out of the address.
  await page.getByRole("heading", { level: 1, name: "Signals" }).scrollIntoViewIfNeeded();
  await cell(page, W4, "US").getByRole("button").click();
  await expect(page).toHaveURL("/?period=30Y");
  await expect(card(page, W4).getByRole("heading", { name: W4 })).toBeInViewport();
});

test("on a phone, the three columns stay with short words, and a tap shows the full words, then leads to the card", async ({ page }) => {
  test.skip(test.info().project.name !== "phone", "a computer shows the full words in the cells");
  await openSignals(page);
  await expect(statusGrid(page).getByRole("columnheader")).toHaveText(["US", "FR", "EU"]);
  await expect(cell(page, W4, "US")).toHaveText("—", { useInnerText: true });
  await expect(cell(page, W4, "FR")).toHaveText("Divergence", { useInnerText: true });
  await expect(cell(page, W4, "EU")).toHaveText("n/a", { useInnerText: true });
  await expect(cell(page, W6, "US")).toHaveText("Pattern", { useInnerText: true });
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

test("no Unusual value shows anywhere on the page, though one is Open", async ({ page }) => {
  await openSignals(page);
  await expect(page.getByText(/Unusual value/)).toHaveCount(0);
  await expect(page.getByText("Divergence detected", { exact: true })).not.toHaveCount(0);
});
