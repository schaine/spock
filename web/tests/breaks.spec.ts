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

test("a tick can be hit over at least 40 by 40 px, and never over its neighbour", async ({ page }) => {
  await openData(page);
  const ticks = page.getByRole("button", { name: /^Method change in/ });
  await expect(unemployment(page).getByRole("button", { name: /^Method change in FR/ })).toBeVisible();
  await expect(page.getByText(/^Loading /)).toHaveCount(0);
  const boxes = (await Promise.all((await ticks.all()).map((tick) => tick.boundingBox()))).map((box) => box!);
  // The unemployment rate's one tick has no neighbour.
  const alone = (await unemployment(page).getByRole("button", { name: /^Method change in FR/ }).boundingBox())!;
  expect(Math.round(alone.width)).toBe(40);
  expect(Math.round(alone.height)).toBe(40);
  for (const [i, a] of boxes.entries()) {
    for (const b of boxes.slice(i + 1)) {
      const apart = a.x + a.width <= b.x + 0.5 || b.x + b.width <= a.x + 0.5 || a.y + a.height <= b.y || b.y + b.height <= a.y;
      expect(apart).toBe(true);
    }
  }
});
