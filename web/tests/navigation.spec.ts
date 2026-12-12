import { expect, test } from "@playwright/test";

test("the navigation dock shows Signals, Data and Sources and marks the current page", async ({ page }) => {
  await page.goto("/data");
  const nav = page.getByRole("navigation", { name: "Main" });
  await expect(nav.getByRole("link", { name: "Data" })).toHaveAttribute("aria-current", "page");
  await expect(nav.getByRole("link", { name: "Sources" })).not.toHaveAttribute("aria-current");

  await nav.getByRole("link", { name: "Sources" }).click();
  await expect(page).toHaveURL("/sources");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Sources");
  await expect(nav.getByRole("link", { name: "Sources" })).toHaveAttribute("aria-current", "page");
  await expect(nav.getByRole("link", { name: "Data" })).not.toHaveAttribute("aria-current");
});

test("the dock's Signals entry brings the Visitor back to the Signals dashboard", async ({ page }) => {
  await page.goto("/sources");
  const nav = page.getByRole("navigation", { name: "Main" });
  await nav.getByRole("link", { name: "Signals" }).click();
  await expect(page).toHaveURL("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Signals");
});

test("there is no footer", async ({ page }) => {
  await page.goto("/sources");
  await expect(page.getByRole("contentinfo")).toHaveCount(0);
});

test("the navigation dock holds only the Signals, Data and Sources buttons, without the Spock name", async ({ page }) => {
  await page.goto("/data");
  const nav = page.getByRole("navigation", { name: "Main" });
  await expect(nav.getByRole("link")).toHaveCount(3);
  await expect(nav.getByText("Spock")).toHaveCount(0);
});
