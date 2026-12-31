import { expect, test } from "@playwright/test";

test("pages use the design system's colours and fonts", async ({ page }) => {
  await page.goto("/data");
  // light-grey page background, black ink, Newsreader titles, Urbanist text.
  await expect(page.locator("body")).toHaveCSS("background-color", "rgb(242, 247, 247)");
  await expect(page.locator("body")).toHaveCSS("color", "rgb(18, 23, 23)");
  await expect(page.locator("body")).toHaveCSS("font-family", /^Urbanist/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveCSS("font-family", /^Newsreader/);
});

test("the titles of the Insights dashboard step down from the page to its sections to their cards", async ({ page }) => {
  await page.goto("/");
  const size = async (name: string, level: number) =>
    Number.parseFloat(await page.getByRole("heading", { name, level, exact: true }).evaluate((title) => getComputedStyle(title).fontSize));
  // Minor Third from 16 px, the same on a phone (Owner, 2026-12-31).
  expect(await size("Insights", 1)).toBeCloseTo(23.04, 1);
  expect(await size("Is AI arriving?", 2)).toBeCloseTo(19.2, 1);
  expect(await size("Are young people hit first?", 3)).toBeCloseTo(16, 1);
  expect(await size("Over time", 2)).toBeCloseTo(16, 1);
});

test("the Sources notice sits in a design system card", async ({ page }) => {
  await page.goto("/sources");
  const card = page.locator("[data-slot=card]", { hasText: "FRED® API" });
  // paper background, 24 px radius.
  await expect(card).toHaveCSS("background-color", "rgb(251, 254, 254)");
  await expect(card).toHaveCSS("border-radius", "24px");
});

test("small texts keep the design system's size and weight beside their colour", async ({ page, isMobile }) => {
  test.skip(isMobile, "On a phone the dock hides its labels, and there is no hover.");
  await page.goto("/data");
  // label-1, one step below the 16 px base on the Minor Third scale: Urbanist 500, 13.33 px.
  const label = page.getByRole("navigation", { name: "Main" }).getByText("Sources", { exact: true });
  await expect(label).toHaveCSS("font-weight", "500");
  await expect(label).toHaveCSS("font-size", /^13\.33/);
  // A tooltip is in label-1 too, and follows the browser's text size: 15 px once it is set to 18 px in place of 16.
  // This description is then cut short, so pointing at it opens a tooltip.
  await page.addStyleTag({ content: "html { font-size: 18px }" });
  await page.getByRole("region", { name: "Youth unemployment rate" }).getByText("% of young labour force", { exact: true }).first().hover();
  const tooltip = page.getByText("% of young labour force", { exact: true }).and(page.locator("[data-side]"));
  await expect(tooltip).toBeVisible();
  await expect(tooltip).toHaveCSS("font-size", /^(14\.99|15px)/);
});
