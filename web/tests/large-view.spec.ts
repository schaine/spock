import { expect, type Page, test } from "@playwright/test";
import { JOB_VACANCIES_FR_PUBLISHING_LATEST, MAJOR_BREAK_DATE, TODAY } from "./test-database";

// The large view of one Indicator (issue #85; spec #71, stories 44 to 51): a full
// page with its own address, opened by a card's Expand button, with its own Region
// and period, a choice of breakdown, a Monthly / Quarterly switch where both exist,
// and a switch for the Break ticks.

async function openData(page: Page, address = "/data") {
  await page.clock.setFixedTime(TODAY);
  await page.goto(address);
}

/** A card on the Data dashboard, or the large view's chart with its Region tags: a region named after the Indicator. */
const card = (page: Page, name: string) => page.getByRole("region", { name, exact: true });
const largeView = card;

test("Expand on job openings opens its page; an industry group shows France's group and No data for the US", async ({
  page,
  isMobile,
}) => {
  await openData(page, "/data?region=FR");
  await card(page, "Job openings").getByRole("link", { name: "Expand Job openings" }).click();

  await expect(page).toHaveURL("/data/job-openings?region=FR");
  // Breadcrumbs, "← Jobs / Job openings", stand for the title: the tab is a link, the Indicator is the page.
  const breadcrumb = page.getByRole("navigation", { name: "Breadcrumb" });
  await expect(breadcrumb).toHaveText(/^\s*Jobs\s*\/\s*Job openings\s*$/);
  await expect(breadcrumb.getByRole("heading", { level: 1, name: "Job openings" })).toBeVisible();
  await expect(breadcrumb.getByRole("link", { name: "Jobs", exact: true })).toBeVisible();
  // It starts from the Data dashboard's Region and period, and from the total.
  await expect(page.getByRole("radiogroup", { name: "Region" }).getByRole("radio", { checked: true })).toHaveText("FR");
  await expect(page.getByRole("radiogroup", { name: "Period" }).getByRole("radio", { checked: true })).toHaveText("10Y");
  const breakdown = page.getByRole("combobox", { name: "Breakdown" });
  // The total is named for what it adds up: every industry.
  await expect(breakdown).toHaveText("All industries");
  // The breakdown sits on the line of the Region and period choices.
  const regionBox = (await page.getByRole("radiogroup", { name: "Region" }).boundingBox())!;
  const breakdownBox = (await breakdown.boundingBox())!;
  if (!isMobile) {
    expect(Math.abs(breakdownBox.y + breakdownBox.height / 2 - (regionBox.y + regionBox.height / 2))).toBeLessThan(2);
  }

  await page.getByRole("radio", { name: "All regions" }).click();
  await breakdown.click();
  await page.getByRole("option", { name: "Publishing, broadcasting and content" }).click();
  await expect(page).toHaveURL(/breakdown=publishing-broadcasting-and-content/);

  const view = largeView(page, "Job openings");
  const tags = view.getByRole("listitem");
  // 4,210 job vacancies, moved up the scale like every count on a tile.
  await expect(tags.filter({ hasText: /^France/ })).toContainText(
    `${(JOB_VACANCIES_FR_PUBLISHING_LATEST / 1000).toFixed(1)}`,
  );
  await expect(tags.filter({ hasText: /^France/ })).toContainText("thousand vacancies");
  await expect(view.getByText("No data for US", { exact: true })).toBeVisible();
  await expect(view.getByRole("img", { name: /^Job openings, FR, / })).toBeVisible();

  // A shared link opens the same group.
  await page.reload();
  await expect(page.getByRole("combobox", { name: "Breakdown" })).toHaveText("Publishing, broadcasting and content");
  await expect(largeView(page, "Job openings").getByText("No data for US", { exact: true })).toBeVisible();
});

test("the Monthly switch on business failures shows the monthly Series, and the address keeps it", async ({
  page,
  isMobile,
}) => {
  await openData(page, "/data/business-failures?region=FR");
  const view = largeView(page, "Business failures");
  // Quarterly by default, as on the card.
  await expect(page.getByRole("radiogroup", { name: "Frequency" }).getByRole("radio", { checked: true })).toHaveText(
    "Quarterly",
  );
  // The tile shows no date: the chart's last point does.
  const latestPoint = async (period: string) => {
    await largeView(page, "Business failures").getByRole("img", { name: /^Business failures/ }).focus();
    await page.keyboard.press("End");
    await expect(page.getByRole("status").filter({ hasText: period })).toBeVisible();
  };
  await latestPoint("Q2 2026");
  // The switch sits on the line of the Region and period choices; on a phone they wrap.
  if (!isMobile) {
    const frequencyBox = (await page.getByRole("radiogroup", { name: "Frequency" }).boundingBox())!;
    const periodBox = (await page.getByRole("radiogroup", { name: "Period" }).boundingBox())!;
    expect(Math.abs(frequencyBox.y - periodBox.y)).toBeLessThan(2);
  }

  await page.getByRole("radio", { name: "Monthly" }).click();
  await expect(page).toHaveURL("/data/business-failures?region=FR&frequency=monthly");
  await latestPoint("Sep 2026");
  await expect(view).toContainText("Monthly");

  await page.reload();
  await expect(page.getByRole("radio", { name: "Monthly" })).toBeChecked();
  await latestPoint("Sep 2026");
});

test("hiding Method changes removes the Break ticks; the period changed here leaves the Data dashboard's alone", async ({
  page,
}) => {
  await openData(page, "/data?region=FR");
  await card(page, "Unemployment rate").getByRole("link", { name: "Expand Unemployment rate" }).click();
  await expect(page).toHaveURL("/data/unemployment-rate?region=FR");

  const view = largeView(page, "Unemployment rate");
  const tick = view.getByRole("button", { name: `Method change in FR, ${MAJOR_BREAK_DATE}` });
  await expect(tick).toBeVisible();
  const methodChanges = page.getByRole("button", { name: "Method changes" });
  await expect(methodChanges).toHaveAttribute("aria-pressed", "true");
  await methodChanges.click();
  await expect(methodChanges).toHaveAttribute("aria-pressed", "false");
  await expect(view.getByRole("button", { name: /^Method change in/ })).toHaveCount(0);
  await methodChanges.click();
  await expect(tick).toBeVisible();

  await page.getByRole("radio", { name: "30Y" }).click();
  await expect(page).toHaveURL("/data/unemployment-rate?region=FR&period=30Y");
  await expect(view.getByRole("img", { name: /Unemployment rate/ })).toHaveAccessibleName(/Dec 1996 to Dec 2026/);

  await page.getByRole("navigation", { name: "Breadcrumb" }).getByRole("link", { name: "Jobs", exact: true }).click();
  await expect(page).toHaveURL("/data?region=FR&tab=jobs");
  await expect(page.getByRole("radiogroup", { name: "Period" }).getByRole("radio", { checked: true })).toHaveText("10Y");
  await expect(card(page, "Unemployment rate").getByRole("img", { name: /Unemployment rate/ })).toHaveAccessibleName(
    /Dec 2016 to Dec 2026/,
  );
});

test("from a shared link, the breadcrumb goes back to its Indicator's tab", async ({ page }) => {
  await openData(page, "/data/business-failures?region=FR&period=30Y");
  await page.getByRole("navigation", { name: "Breadcrumb" }).getByRole("link", { name: "Finance & failures" }).click();
  await expect(page).toHaveURL("/data?tab=finance-and-failures");
  await expect(page.getByRole("tab", { name: "Finance & failures", selected: true })).toBeVisible();
});

test("the breakdowns are listed in alphabetical order, after the total; with no total, the first one is shown", async ({
  page,
}) => {
  await openData(page, "/data/job-openings");
  await page.getByRole("combobox", { name: "Breakdown" }).click();
  await expect(page.getByRole("option")).toHaveText([
    "All industries",
    "Information",
    "Professional, scientific, technical, administrative and support services",
    "Publishing, broadcasting and content",
    "Telecoms, IT and information services",
  ]);
  await page.keyboard.press("Escape");

  // Employment in the information and professional-services industries has no total.
  await openData(page, "/data/employment-in-the-information-and-professional-services-industries");
  await expect(page.getByRole("combobox", { name: "Breakdown" })).toHaveText("Computer systems design");
});
