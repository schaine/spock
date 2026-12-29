import { expect, test } from "@playwright/test";

test("pages use the design system's colours and fonts", async ({ page }) => {
  await page.goto("/data");
  // light-grey page background, black ink, Newsreader titles, Urbanist text.
  await expect(page.locator("body")).toHaveCSS("background-color", "rgb(242, 247, 247)");
  await expect(page.locator("body")).toHaveCSS("color", "rgb(18, 23, 23)");
  await expect(page.locator("body")).toHaveCSS("font-family", /^Urbanist/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveCSS("font-family", /^Newsreader/);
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
  // label-1: Urbanist 500, 16 px.
  const label = page.getByRole("navigation", { name: "Main" }).getByText("Sources", { exact: true });
  await expect(label).toHaveCSS("font-weight", "500");
  await expect(label).toHaveCSS("font-size", "16px");
  // label-2: 14 px. This description is cut short at 1280 px, so pointing at it opens a tooltip.
  await page.getByRole("region", { name: "Youth unemployment rate" }).getByText("% of young labour force", { exact: true }).first().hover();
  const tooltip = page.getByText("% of young labour force", { exact: true }).and(page.locator("[data-side]"));
  await expect(tooltip).toBeVisible();
  await expect(tooltip).toHaveCSS("font-size", "14px");
});
