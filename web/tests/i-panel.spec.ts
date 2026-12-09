import { expect, type Page, test } from "@playwright/test";
import { TODAY } from "./test-database";

// The "i" panel of each card (issue #83; spec #71, stories 40 to 43 and 65):
// what the Indicator measures, why it matters for AI, Leading or Lagging, the
// rebasing explanation when the chart is Rebased, and a link to the Sources page.

async function openData(page: Page, address = "/data") {
  await page.clock.setFixedTime(TODAY);
  await page.goto(address);
}

const card = (page: Page, name: string) => page.getByRole("region", { name, exact: true });

async function openPanel(page: Page, name: string) {
  await card(page, name).getByRole("button", { name: `About ${name}` }).click();
  const panel = page.getByRole("dialog", { name });
  await expect(panel).toBeVisible();
  return panel;
}

test("the unemployment rate's i panel says what it measures, why it matters, and that it is Lagging", async ({ page }) => {
  await openData(page);
  const panel = await openPanel(page, "Unemployment rate");
  await expect(panel).toContainText("Share of people who want a job and are looking for one, but have none.");
  await expect(panel).toContainText("Lagging");
  await expect(panel).toContainText("tends to move after");
});

test("every Indicator card's i panel has its two lines and its Leading or Lagging label", async ({ page }) => {
  await openData(page);
  for (const tab of ["Jobs", "Wages & productivity", "Households", "Finance & failures", "AI investment"]) {
    await page.getByRole("tab", { name: tab }).click();
    const tabPanel = page.getByRole("tabpanel");
    const buttons = tabPanel.getByRole("button", { name: /^About / });
    await expect(buttons.first()).toBeVisible();
    // A loading card has no "About" button yet: wait for every card, then open each by its name, so a
    // card that finishes loading cannot shift the list under the test.
    await expect(tabPanel.getByText(/^Loading /)).toHaveCount(0);
    const names = (await buttons.evaluateAll((all) => all.map((b) => b.getAttribute("aria-label")!)))
      .map((label) => label.replace(/^About /, ""));
    for (const name of names) {
      await tabPanel.getByRole("button", { name: `About ${name}`, exact: true }).click();
      const panel = page.getByRole("dialog", { name });
      // What it measures, why it matters, then Leading or Lagging: each a sentence.
      const lines = panel.getByRole("paragraph");
      await expect(lines.nth(0)).toHaveText(/\w.*\.$/);
      await expect(lines.nth(1)).toHaveText(/\w.*\.$/);
      await expect(lines.nth(2)).toHaveText(/^(Leading|Lagging)\. It tends to move (before|after)/);
      await page.keyboard.press("Escape");
      await expect(panel).toBeHidden();
    }
  }
});

test("the i panel's link lands on the Indicator's section of the Sources page", async ({ page }) => {
  await openData(page);
  const panel = await openPanel(page, "Unemployment rate");
  await panel.getByRole("link", { name: "Sources for Unemployment rate" }).click();
  await expect(page).toHaveURL("/sources#unemployment-rate");
  const section = page.getByRole("region", { name: "Unemployment rate", exact: true });
  await expect(section).toBeInViewport();
});

test("the rebasing explanation appears only when the chart is Rebased", async ({ page }) => {
  await openData(page);
  // Total employment with All regions is Rebased in Jan 2017 (see rebasing.spec.ts).
  const employment = await openPanel(page, "Total employment");
  await expect(employment).toContainText("each line is set to 100 in Jan 2017");
  await page.keyboard.press("Escape");

  const unemployment = await openPanel(page, "Unemployment rate");
  await expect(unemployment).toContainText("Lagging");
  await expect(unemployment).not.toContainText("Rebased");
  await page.keyboard.press("Escape");

  await page.getByRole("radio", { name: "US" }).click();
  await expect(card(page, "Total employment").getByRole("img", { name: /Total employment, US/ })).toBeVisible();
  const oneRegion = await openPanel(page, "Total employment");
  await expect(oneRegion).toContainText("Lagging");
  await expect(oneRegion).not.toContainText("Rebased");
});

test("the i panel is a small pop-over on a computer and a sheet at the bottom of the screen on a phone", async ({ page }, testInfo) => {
  await openData(page);
  const panel = await openPanel(page, "Unemployment rate");
  const screen = page.viewportSize()!;
  if (testInfo.project.name === "phone") {
    // The sheet slides up: wait until it rests on the bottom edge, full width.
    await expect.poll(async () => {
      const box = (await panel.boundingBox())!;
      return [box.width, Math.round(box.y + box.height)];
    }).toEqual([screen.width, screen.height]);
  } else {
    expect((await panel.boundingBox())!.width).toBeLessThan(screen.width / 2);
  }
});
