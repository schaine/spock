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
