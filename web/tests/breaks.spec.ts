import { expect, type Page, test } from "@playwright/test";
import { BREAKS, MAJOR_BREAK_DATE, TODAY } from "./test-database";

// Major Breaks on charts (issue #82; spec #71, stories 32, 33 and 35): a discreet
// tick on the time axis, whose date and explanation show under "Method change"
// when a Visitor points at it (computer) or taps it (phone). Minor Breaks never show.

async function openData(page: Page, address = "/data") {
  await page.clock.setFixedTime(TODAY);
  await page.goto(address);
}

const unemployment = (page: Page) => page.getByRole("region", { name: "Unemployment rate", exact: true });

test("a major Break in the period shown appears as a tick, with its date and explanation under Method change", async ({
  page,
  isMobile,
}) => {
  await openData(page);
  const tick = unemployment(page).getByRole("button", { name: `Method change in FR, ${MAJOR_BREAK_DATE}` });
  await expect(tick).toBeVisible();

  if (isMobile) await tick.tap();
  else await tick.hover();
  const explanation = page.getByRole("dialog", { name: "Method change" });
  await expect(explanation).toBeVisible();
  await expect(explanation).toContainText(`FR · ${MAJOR_BREAK_DATE}`);
  await expect(explanation).toContainText(BREAKS.major.explanation);
});

test("a minor Break never appears on the chart", async ({ page }) => {
  await openData(page);
  const card = unemployment(page);
  // France has a major and a minor Break: only the major one has a tick. The EU has only a minor one.
  await expect(card.getByRole("button", { name: /^Method change in FR/ })).toHaveCount(1);
  await expect(card.getByRole("button", { name: `Method change in FR, ${MAJOR_BREAK_DATE}` })).toBeVisible();
  await expect(card.getByRole("button", { name: /^Method change in EU/ })).toHaveCount(0);
});

test("a Region not shown shows none of its Breaks", async ({ page }) => {
  await openData(page, "/data?region=US");
  const card = unemployment(page);
  await expect(card.getByRole("img", { name: /Unemployment rate, US/ })).toBeVisible();
  await expect(card.getByRole("button", { name: /^Method change/ })).toHaveCount(0);
});
