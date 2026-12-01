import { expect, test } from "@playwright/test";

test("the Terms page says that using Spock means agreeing to FRED's terms, with a link to them", async ({ page }) => {
  await page.goto("/terms");
  await expect(page.getByText("By using Spock, you agree to be bound by the FRED® API Terms of Use.")).toBeVisible();
  await expect(page.getByRole("link", { name: "FRED® API Terms of Use" })).toHaveAttribute(
    "href",
    "https://fred.stlouisfed.org/docs/api/terms_of_use.html",
  );
});
