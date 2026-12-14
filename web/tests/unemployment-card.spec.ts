import { expect, type Page, test } from "@playwright/test";
import { TODAY } from "./test-database";

// The first Indicator card of the Data dashboard (issue #77), read from the
// test database's saved values, with All regions and 10 years.

async function openData(page: Page) {
  await page.clock.setFixedTime(TODAY);
  await page.goto("/data");
  return page.getByRole("region", { name: "Unemployment rate", exact: true });
}

test("with saved values, the card shows each Region's latest value, its period and its change over a year", async ({ page }) => {
  const card = await openData(page);
  const region = (name: string) => card.getByRole("listitem").filter({ hasText: name });

  await expect(region("United States")).toContainText("4.4%");
  await expect(region("United States")).toContainText("Oct 2026");
  await expect(region("United States")).toContainText("+0.3 pts (1Y)");

  await expect(region("France")).toContainText("7.7%");
  await expect(region("France")).toContainText("Sep 2026");
  await expect(region("France")).toContainText("+0.1 pts (1Y)");

  await expect(region("European Union")).toContainText("5.9%");
  await expect(region("European Union")).toContainText("Sep 2026");
  await expect(region("European Union")).toContainText("−0.1 pts (1Y)");
});

test("the Jobs family is titled with its full name above the card", async ({ page }) => {
  await openData(page);
  await expect(page.getByRole("heading", { level: 2, name: "Jobs and labour markets" })).toBeVisible();
});

test("the episode bands that fall in the last 10 years are shown with their names", async ({ page }) => {
  const card = await openData(page);
  const chart = card.getByRole("img", { name: /Unemployment rate/ });
  // Only the Covid shock (2020–2021) falls in Dec 2016 – Dec 2026; narrow charts shorten its name.
  await expect(chart.getByText(/^Covid( shock)?$/)).toBeVisible();
  await expect(chart.getByText(/Internet|GFC|Global financial crisis/)).toHaveCount(0);
});

test("a card whose data fails shows Reload data, and clicking it loads the card", async ({ page }) => {
  // The database cannot be reached until the Visitor clicks Reload data.
  let reachable = false;
  await page.route("**/rest/v1/**", (route) => (reachable ? route.continue() : route.abort()));
  const card = await openData(page);

  await expect(card.getByText("Couldn't load this chart")).toBeVisible({ timeout: 15_000 });
  reachable = true;
  await card.getByRole("button", { name: "Reload data" }).click();

  await expect(card.getByText("Couldn't load this chart")).toHaveCount(0);
  await expect(card.getByRole("listitem").filter({ hasText: "United States" })).toContainText("4.4%");
});

test("pressing a Region's tile hides its line and takes it out of the tooltip; pressing it again brings it back", async ({ page }) => {
  const card = await openData(page);
  const france = card.getByRole("button", { name: /France/ });
  await expect(france).toHaveAttribute("aria-pressed", "true");

  await france.click();
  await expect(france).toHaveAttribute("aria-pressed", "false");
  const chart = card.getByRole("img", { name: /^Unemployment rate, US, EU, / });
  await expect(chart).toBeVisible();
  // The tooltip leaves France out, though its value at that date is known.
  await chart.focus();
  await page.keyboard.press("End");
  await page.keyboard.press("ArrowLeft");
  const values = page.getByRole("status").filter({ hasText: "Sep 2026" });
  await expect(values).toContainText("EU");
  await expect(values).not.toContainText("FR");

  await france.click();
  await expect(france).toHaveAttribute("aria-pressed", "true");
  await expect(card.getByRole("img", { name: /^Unemployment rate, US, EU, FR, / })).toBeVisible();
});

test("following the chart shows the date and each Region's value at that date", async ({ page }) => {
  const card = await openData(page);
  const chart = card.getByRole("img", { name: /Unemployment rate/ });
  // The keyboard reaches the same line as the pointer: End is the last date, one step back is September.
  await chart.focus();
  await page.keyboard.press("End");
  await page.keyboard.press("ArrowLeft");
  const values = page.getByRole("status").filter({ hasText: "Sep 2026" });
  await expect(values).toContainText("FR");
  await expect(values).toContainText("7.7%");
  await expect(values).toContainText("EU");
  await expect(values).toContainText("5.9%");
});

test("pointing at the chart, or tapping it on a phone, shows the values at that date", async ({ page, isMobile }) => {
  const card = await openData(page);
  const chart = card.getByRole("img", { name: /Unemployment rate/ });
  // In the middle of the screen, clear of the floating navigation dock at the bottom.
  await chart.evaluate((element) => element.scrollIntoView({ block: "center" }));
  const box = (await chart.boundingBox())!;
  // The far right of the chart is October 2026, the latest US value.
  const [x, y] = [box.x + box.width - 2, box.y + box.height / 2];
  if (isMobile) await page.touchscreen.tap(x, y);
  else await page.mouse.move(x, y);
  await expect(page.getByRole("status").filter({ hasText: "Oct 2026" })).toContainText("4.4%");
});

test("on a computer the chart names each Region at the end of its line; on a phone the Region tiles do", async ({ page, isMobile }) => {
  const card = await openData(page);
  const chart = card.getByRole("img", { name: /Unemployment rate/ });
  for (const region of ["US", "EU", "FR"]) {
    if (isMobile) await expect(chart.getByText(region, { exact: true })).toHaveCount(0);
    else await expect(chart.getByText(region, { exact: true })).toBeVisible();
  }
});

test("each Region tile shows a sample of its line, so it matches the chart", async ({ page }) => {
  const card = await openData(page);
  const region = (name: string) => card.getByRole("listitem").filter({ hasText: name });
  await expect(region("United States").getByRole("img", { name: "Solid black line" })).toBeVisible();
  await expect(region("European Union").getByRole("img", { name: "Dashed black line" })).toBeVisible();
  await expect(region("France").getByRole("img", { name: "Solid grey line" })).toBeVisible();
});
