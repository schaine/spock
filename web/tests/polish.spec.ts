import { expect, type Locator, type Page, test } from "@playwright/test";
import { TODAY } from "./test-database";

// The design system's Polish rules (issue #160): numbers that do not jiggle,
// controls that are easy to hit, and no movement when the device asks for less.

async function openData(page: Page) {
  await page.clock.setFixedTime(TODAY);
  await page.goto("/data");
  return page.getByRole("region", { name: "Unemployment rate", exact: true });
}

test("the latest values use fixed-width digits, so they do not jiggle when they change", async ({ page }) => {
  const card = await openData(page);
  for (const value of ["4.4%", "7.7%", "5.9%"]) {
    await expect(card.getByText(value, { exact: true })).toHaveCSS("font-variant-numeric", "tabular-nums");
  }
});

/** Opens the card with its data unreachable, so it shows its "Reload data" cta. */
async function reloadDataCta(page: Page) {
  await page.route("**/rest/v1/**", (route) => route.abort());
  const card = await openData(page);
  const cta = card.getByRole("button", { name: "Reload data" });
  await expect(cta).toBeVisible({ timeout: 15_000 });
  await expect(cta).toBeEnabled();
  return cta;
}

/** The cta's width while the mouse holds it down, once any press animation is over. */
async function widthWhilePressed(page: Page, cta: Locator) {
  const box = await cta.boundingBox();
  if (!box) throw new Error("the cta is not on screen");
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(300);
  const pressed = await cta.boundingBox();
  await page.mouse.up();
  return { atRest: box.width, pressed: pressed?.width ?? 0 };
}

test("pressing a cta shrinks it to 90%", async ({ page }) => {
  const { atRest, pressed } = await widthWhilePressed(page, await reloadDataCta(page));
  expect(pressed).toBeCloseTo(atRest * 0.9, 0);
});

test("with reduced motion on, pressing a cta does not shrink it", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const { atRest, pressed } = await widthWhilePressed(page, await reloadDataCta(page));
  expect(pressed).toBeCloseTo(atRest, 1);
});

/**
 * Checks that a click anywhere in a 40 × 40 px box centred on the control lands on it:
 * its clickable area is at least that big, and no neighbour's area covers part of it.
 */
async function expectHitAreaAtLeast40(control: Locator) {
  await expect(control).toBeVisible();
  // Waits until the control has stopped moving (a sheet sliding in).
  await control.scrollIntoViewIfNeeded();
  const missed = await control.evaluate((element) => {
    // In the middle of the screen, away from the dock at the bottom.
    element.scrollIntoView({ block: "center", inline: "center" });
    const box = element.getBoundingClientRect();
    const x = box.left + box.width / 2;
    const y = box.top + box.height / 2;
    // The box's last whole pixels: the browser finds what lies under a point in whole pixels.
    const reach = 19;
    return [
      [x - reach, y - reach],
      [x + reach, y - reach],
      [x - reach, y + reach],
      [x + reach, y + reach],
    ].flatMap(([px, py]) => {
      const hit = document.elementFromPoint(px, py);
      if (hit && element.contains(hit)) return [];
      // Names what the click lands on instead, to make a failure easy to read.
      const label = hit ? hit.getAttribute("aria-label") || hit.textContent?.trim().slice(0, 30) || hit.tagName : "nothing";
      return [`(${Math.round(px)}, ${Math.round(py)}) lands on ${label}`];
    });
  });
  expect(missed, `corners of the 40 × 40 px box that miss ${control}`).toEqual([]);
}

test("every control of the Data dashboard can be clicked or tapped over at least 40 × 40 px", async ({ page }) => {
  const card = await openData(page);
  // Once the figures show, the page has become interactive and stops replacing its elements.
  await expect(card.getByText("4.4%", { exact: true })).toBeVisible();
  const dock = page.getByRole("navigation", { name: "Main" });
  const controls = [
    dock.getByRole("link", { name: "Data" }),
    dock.getByRole("link", { name: "Sources" }),
    ...["All regions", "US", "EU", "FR"].map((name) => page.getByRole("radiogroup", { name: "Region" }).getByRole("radio", { name })),
    ...["5Y", "10Y", "30Y", "MAX"].map((name) => page.getByRole("radiogroup", { name: "Period" }).getByRole("radio", { name })),
    ...["Jobs", "Households"].map((name) => page.getByRole("tab", { name })),
    card.getByRole("button", { name: "About Unemployment rate" }),
    card.getByRole("button", { name: "Expand Unemployment rate" }),
    card.getByRole("button", { name: /^Method change in FR/ }),
  ];
  for (const control of controls) await expectHitAreaAtLeast40(control);
});

test("a card's Reload data cta can be clicked or tapped over at least 40 × 40 px", async ({ page }) => {
  await expectHitAreaAtLeast40(await reloadDataCta(page));
});

test("the i panel's controls can be clicked or tapped over at least 40 × 40 px", async ({ page, isMobile }) => {
  const card = await openData(page);
  await card.getByRole("button", { name: "About Unemployment rate" }).click();
  const panel = page.getByRole("dialog", { name: "Unemployment rate" });
  await expectHitAreaAtLeast40(panel.getByRole("link", { name: "Sources for Unemployment rate" }));
  if (isMobile) await expectHitAreaAtLeast40(panel.getByRole("button", { name: "Close" }));
});

test("the links of the Sources page can be clicked or tapped over at least 40 × 40 px", async ({ page }) => {
  await page.goto("/sources");
  for (const name of ["FRED® API Terms of Use", "Spock's terms", "Survey of Consumer Expectations", "New York Fed Terms of Use"]) {
    await expectHitAreaAtLeast40(page.getByRole("link", { name }));
  }
});
