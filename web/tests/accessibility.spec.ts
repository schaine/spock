import { AxeBuilder } from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";
import { TODAY } from "./test-database";

// Every public page, and what opens on it, passes axe: an automatic check for what stops a Visitor with a
// disability from reading or using a page (contrast, names for screen readers, keyboard use). A new page, or a new
// kind of panel, menu or list, gets a line here. axe cannot judge everything: see docs/agents/coding-standards.md.

async function open(page: Page, address: string) {
  await page.clock.setFixedTime(TODAY);
  // Panels and sheets are checked where they stop, not halfway through their fade.
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(address);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByText(/^Loading /)).toHaveCount(0);
}

/**
 * The problems axe finds on the page as it is now, each with the rule, its page of explanation and the element.
 * `inside` limits the check to what just opened: the page behind it is hidden from screen readers, so there is no
 * whole page to judge.
 */
async function problems(page: Page, inside?: "dialog" | "menu" | "listbox"): Promise<string[]> {
  const axe = new AxeBuilder({ page });
  if (inside) axe.include(`[role=${inside}]`);
  const { violations } = await axe.analyze();
  return violations.flatMap(({ id, help, helpUrl, nodes }) =>
    nodes.map((node) => `${id}: ${help} (${helpUrl})\n  ${node.html}\n  ${node.failureSummary}`),
  );
}

for (const address of [
  "/",
  "/?region=FR",
  "/insights/w5",
  "/insights/w6",
  "/insights/w8",
  "/data",
  "/data?region=US",
  "/data?tab=wages-and-productivity",
  "/data?tab=households",
  "/data?tab=finance-and-failures",
  "/data?tab=ai-investment",
  "/data/unemployment-rate",
  "/data/job-openings",
  "/sources",
  "/terms",
]) {
  test(`${address} has no accessibility problem axe can find`, async ({ page }) => {
    await open(page, address);
    expect(await problems(page)).toEqual([]);
  });
}

test("a card's i panel has no accessibility problem axe can find", async ({ page }) => {
  await open(page, "/data");
  await page.getByRole("button", { name: "About Unemployment rate" }).click();
  await expect(page.getByRole("dialog", { name: "Unemployment rate" })).toBeVisible();
  expect(await problems(page, "dialog")).toEqual([]);
});

test("the list of linked Indicators has no accessibility problem axe can find", async ({ page }) => {
  await open(page, "/");
  await page.getByRole("button", { name: /^Linked to/ }).first().click();
  await expect(page.getByRole("menuitem").first()).toBeVisible();
  expect(await problems(page, "menu")).toEqual([]);
});

test("the Breakdown list has no accessibility problem axe can find", async ({ page }) => {
  await open(page, "/data/job-openings");
  await page.getByRole("combobox", { name: "Breakdown" }).click();
  await expect(page.getByRole("option").first()).toBeVisible();
  expect(await problems(page, "listbox")).toEqual([]);
});

test("on a phone, the sheet a status opens has no accessibility problem axe can find", async ({ page, isMobile }) => {
  test.skip(!isMobile, "a computer goes straight to the card");
  await open(page, "/");
  await page.getByRole("table", { name: "What's open now?" }).getByRole("button", { name: /^Divergence detected since/ }).first().click();
  await expect(page.getByRole("dialog")).toBeVisible();
  expect(await problems(page, "dialog")).toEqual([]);
});
