import { expect, type Locator, type Page, test } from "@playwright/test";
import { TODAY } from "./test-database";

// The Polish rules of the design system (issue #160; design-system/README.md, Polish): numbers with fixed-width
// digits, headings that break evenly, controls easy to hit, no missing state and no movement for those who ask for none.

async function open(page: Page, address: string) {
  await page.clock.setFixedTime(TODAY);
  await page.goto(address);
  await expect(page.getByText(/^Loading /)).toHaveCount(0);
}

/** The smallest side of a control's clickable box, in pixels (issue #160). */
const SMALLEST = 40;

/** The controls on screen a click or a tap does not reach over the whole smallest box around them. */
async function tooSmall(controls: Locator): Promise<string[]> {
  return controls.evaluateAll((all, smallest) => {
    // The browser rounds to whole pixels, so the last one is left out.
    const reach = smallest / 2 - 1;
    return all.flatMap((control) => {
      // Shown for screen readers only, or at this screen size not at all.
      if (!control.checkVisibility() || control.matches(":disabled, [aria-disabled=true]")) return [];
      // A link inside a sentence takes its line's height: a taller one would cover the lines around it.
      const around = control.parentElement!;
      if (control.matches("a") && getComputedStyle(around).display !== "flex" && around.textContent !== control.textContent) return [];
      control.scrollIntoView({ block: "center", inline: "center" });
      const { left, top, width, height } = control.getBoundingClientRect();
      const [x, y] = [left + width / 2, top + height / 2];
      const missedFrom = (shift: number) =>
        [-reach, 0, reach].flatMap((dx) =>
          [-reach, 0, reach].filter((dy) => !control.contains(document.elementFromPoint(x + shift + dx, y + dy))).map((dy) => `${dx},${dy}`),
        );
      // Beside another button, the box may lean 4 px to the other side.
      const missed = [0, -4, 4].map(missedFrom).sort((a, b) => a.length - b.length)[0];
      const name = control.getAttribute("aria-label") ?? control.textContent;
      return missed.length ? [`${name} (${Math.round(width)} × ${Math.round(height)}): ${missed.join(" ")}`] : [];
    });
  }, SMALLEST);
}

const controlsOf = (root: Page | Locator) =>
  root.getByRole("button").or(root.getByRole("link")).or(root.getByRole("radio")).or(root.getByRole("tab")).or(root.getByRole("combobox"));

for (const address of ["/", "/insights/w5", "/insights/w6", "/data", "/data?tab=ai-investment", "/data/unemployment-rate", "/data/job-openings", "/sources", "/terms"]) {
  test(`every control of ${address} can be clicked over at least 40 by 40 px`, async ({ page }) => {
    await open(page, address);
    // Two exceptions: ticks for Breaks on neighbouring dates (breaks.spec.ts) and the names of a Pattern's grid (below).
    const controls = controlsOf(page).and(page.locator(':not([aria-label^="Method change in"]):not([aria-label="Indicators"] a)'));
    await expect(controls.first()).toBeVisible();
    expect(await tooSmall(controls)).toEqual([]);
  });
}

test("the controls a card opens can be clicked over at least 40 by 40 px", async ({ page }) => {
  await open(page, "/data");
  await page.getByRole("button", { name: "About Unemployment rate" }).click();
  const panel = page.getByRole("dialog", { name: "Unemployment rate" });
  await expect(panel).toBeVisible();
  // The sheet of a phone slides up first.
  await page.waitForTimeout(300);
  expect(await tooSmall(controlsOf(panel))).toEqual([]);

  await open(page, "/");
  await page.getByRole("button", { name: /^Linked to/ }).first().click();
  await expect(page.getByRole("menuitem").first()).toBeVisible();
  await page.waitForTimeout(300);
  expect(await tooSmall(page.getByRole("menuitem"))).toEqual([]);
});

test("latest values use fixed-width digits and never wrap for balance", async ({ page }) => {
  await open(page, "/data");
  const value = page.getByRole("region", { name: "Unemployment rate", exact: true }).getByText("4.4%", { exact: true });
  await expect(value).toHaveCSS("font-variant-numeric", "tabular-nums");
  await expect(value).toHaveCSS("text-wrap-mode", "nowrap");
});

test("headings and questions break evenly; sentences avoid a lone last word", async ({ page }) => {
  await open(page, "/");
  await expect(page.getByRole("heading", { level: 3 }).first()).toHaveCSS("text-wrap-style", "balance");
  await expect(page.getByRole("rowheader").first()).toHaveCSS("text-wrap-style", "balance");
  await expect(page.getByText("One check: productivity against real pay per hour", { exact: false })).toHaveCSS("text-wrap-style", "pretty");
});

test("the names of a Pattern's grid keep their size and spacing, and answer up to the next row", async ({ page, isMobile }) => {
  await open(page, "/insights/w6");
  const name = page.getByRole("link", { name: "Saving rate", exact: true });
  const next = page.getByRole("link", { name: "Real consumption", exact: true });
  await expect(name).toHaveCSS("font-size", /^13\.33/);
  await name.evaluate((link) => link.scrollIntoView({ block: "center" }));
  const box = (await name.boundingBox())!;
  // The spacing the Owner approved in #182: 32 px rows 4 px apart, or on a phone 24 px for a name above 28 px, 8 px apart.
  expect((await next.boundingBox())!.y - box.y).toBeCloseTo(isMobile ? 60 : 36, 0);
  const answers = (y: number) => name.evaluate((link, at) => link.contains(document.elementFromPoint(link.getBoundingClientRect().left + 5, at)), y);
  expect(await answers(box.y - (isMobile ? 7 : 1))).toBe(true);
  expect(await answers(box.y + box.height + (isMobile ? -1 : 1))).toBe(true);
});

/** How wide the cta is drawn while it is pressed, against its width at rest. */
async function pressedScale(page: Page) {
  // The database cannot be reached, so the card offers its cta.
  await page.route("**/rest/v1/**", (route) => route.abort());
  await page.clock.setFixedTime(TODAY);
  await page.goto("/data");
  const cta = page.getByRole("region", { name: "Unemployment rate", exact: true }).getByRole("button", { name: "Reload data" });
  await expect(cta).toBeVisible({ timeout: 15_000 });
  const rest = (await cta.boundingBox())!.width;
  await cta.hover();
  await page.mouse.down();
  await page.waitForTimeout(200);
  return (await cta.boundingBox())!.width / rest;
}

test("pressing a cta shrinks it to 90%", async ({ page }) => {
  expect(await pressedScale(page)).toBeCloseTo(0.9, 2);
});

test("with reduced motion on, pressing a cta does not scale it", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  expect(await pressedScale(page)).toBe(1);
});

test("a cta pressed at the edge of its clickable box still works", async ({ page }) => {
  let reachable = false;
  await page.route("**/rest/v1/**", (route) => (reachable ? route.continue() : route.abort()));
  await page.clock.setFixedTime(TODAY);
  await page.goto("/data");
  const card = page.getByRole("region", { name: "Unemployment rate", exact: true });
  const cta = card.getByRole("button", { name: "Reload data" });
  await expect(cta).toBeVisible({ timeout: 15_000 });
  await cta.scrollIntoViewIfNeeded();
  reachable = true;
  const box = (await cta.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2 - 19);
  await page.mouse.down();
  await page.waitForTimeout(200);
  await page.mouse.up();
  await expect(card.getByText("Couldn't load this chart")).toHaveCount(0);
});

// A page opened from the dock reads the database from the browser, so the test can cut or slow it.
const PAGES = [
  { link: "Data", from: "/sources", loading: "Loading Data", failed: "Couldn't load the Data dashboard", loaded: "Unemployment rate" },
  { link: "Sources", from: "/data", loading: "Loading Sources", failed: "Couldn't load the Sources", loaded: "Unemployment rate" },
  { link: "Insights", from: "/sources", loading: "Loading Insights", failed: "Couldn't load the Watched relationships", loaded: "Are young people hit first?" },
];

for (const { link, from, loading, failed, loaded } of PAGES) {
  test(`${link} says when it cannot load, and Reload data loads it`, async ({ page }) => {
    await open(page, from);
    let reachable = false;
    await page.route("**/rest/v1/**", (route) => (reachable ? route.continue() : route.abort()));
    await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: link }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(link);
    await expect(page.getByText(failed)).toBeVisible();
    reachable = true;
    await page.getByRole("main").getByRole("button", { name: "Reload data" }).first().click();
    await expect(page.getByText(failed)).toHaveCount(0);
    await expect(page.getByRole("region", { name: loaded, exact: true })).toBeVisible();
  });

  test(`${link} shows its place while it loads`, async ({ page }) => {
    // On the real clock: the router lets a moment pass before it shows this.
    await page.goto(from);
    let release = () => {};
    const released = new Promise<void>((resolve) => (release = resolve));
    await page.route("**/rest/v1/**", async (route) => {
      await released;
      await route.continue();
    });
    await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: link }).click();
    await expect(page.getByText(loading, { exact: true })).toBeAttached();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(link);
    release();
    await expect(page.getByRole("region", { name: loaded, exact: true })).toBeVisible();
    await expect(page.getByText(loading, { exact: true })).toHaveCount(0);
  });
}

for (const { from, expand, failed } of [
  { from: "/data", expand: "Expand Unemployment rate", failed: "Couldn't load this Indicator" },
  { from: "/", expand: "Expand Are young people hit first?", failed: "Couldn't load this Watched relationship" },
]) {
  test(`a Large view opened from ${from} says when it cannot load, and Reload data loads it`, async ({ page }) => {
    await open(page, from);
    let reachable = false;
    await page.route("**/rest/v1/**", (route) => (reachable ? route.continue() : route.abort()));
    await page.getByRole("link", { name: expand }).click();
    await expect(page.getByText(failed)).toBeVisible();
    reachable = true;
    await page.getByRole("main").getByRole("button", { name: "Reload data" }).click();
    await expect(page.getByText(failed)).toHaveCount(0);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(expand.replace("Expand ", ""));
  });
}
