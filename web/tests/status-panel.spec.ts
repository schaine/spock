import { expect, type Locator, type Page, test } from "@playwright/test";
import {
  CHECKS_RAN_ON,
  FOUND_ON_FIRST_RUN,
  NO_LONGER_MET,
  TODAY,
  W1_US_SENTENCE,
  W4_FR_SENTENCE,
  W4_US_ENDED_2020_SENTENCE,
  W4_US_ENDED_2025_SENTENCE,
  W6_FR_SENTENCE,
  W6_US_ENDED_SENTENCE,
  W6_US_SENTENCE,
  W8_US_EU_SENTENCE,
  W8_US_FR_ENDED_SENTENCE,
  W8_US_FR_SENTENCE,
} from "./test-database";

// The "i" panel of each Watched relationship card (issue #153, ADR 0007 and ADR 0009 as amended on 2026-12-25):
// its id, its kind and its status, with the opening date and the factual sentence of what is Open. The card
// itself shows none of them.

async function open(page: Page, address = "/") {
  await page.clock.setFixedTime(TODAY);
  await page.goto(address);
  // The server draws the cards before the page answers a tap; once their charts have loaded, it does.
  await expect(page.getByRole("region").first()).toBeVisible();
  await expect(page.getByText("Loading the chart")).toHaveCount(0);
}

const W1 = "Are workers getting their share of AI's gains?";
const W4 = "Are young people hit first?";
const W5 = "Are employers hiring less without laying off yet?";
const W6 = "Are households getting worried and cutting back?";
const W8 = "Is AI adoption showing up in productivity, and where first?";
const W9 = "Is the AI boom paying for itself?";

const card = (page: Page, question: string) => page.getByRole("region", { name: question, exact: true });
const infoButton = (page: Page, question: string) =>
  card(page, question).getByRole("button", { name: `About ${question}`, exact: true });

async function openPanel(page: Page, question: string) {
  await infoButton(page, question).click();
  const panel = page.getByRole("dialog", { name: question, exact: true });
  await expect(panel).toBeVisible();
  return panel;
}

/** Each text sits under the one before it, once a phone's sheet has finished sliding up. */
async function expectInOrder(...texts: Locator[]) {
  await expect(async () => {
    const tops = [];
    for (const text of texts) tops.push((await text.boundingBox())!.y);
    expect(tops).toEqual([...tops].sort((a, b) => a - b));
  }).toPass({ timeout: 5000 });
}

test("no card shows its id, its kind or its status; W9 still says Worldwide", async ({ page }) => {
  await open(page);
  // The Status grid, which does say the statuses, is not one of these regions.
  const cards = page.getByRole("region");
  await expect(card(page, W1)).toBeVisible();
  await expect(page.getByRole("button", { name: /^About / })).toHaveCount(9);
  for (const words of [/^W\d$/, /^(Divergence|Pattern)$/, /detected/, /^Not checked/, /^Too little history/]) {
    await expect(cards.getByText(words)).toHaveCount(0);
  }
  await expect(cards.getByText("Worldwide", { exact: true })).toHaveCount(1);
  await expect(card(page, W9).getByText("Worldwide", { exact: true })).toBeVisible();
});

test("an Open Divergence's panel gives its id and kind, then its status, opening date and sentence", async ({ page }) => {
  await open(page);
  const panel = await openPanel(page, W1);
  const status = panel.getByText("Divergence detected · since Apr 2026", { exact: true });
  const sentence = panel.getByText(W1_US_SENTENCE, { exact: true });
  await expect(status).toBeVisible();
  await expect(sentence).toBeVisible();
  await expect(panel.getByText("Divergence", { exact: true })).toBeVisible();
  await expectInOrder(panel.getByText("W1", { exact: true }), status, sentence);
  // Found on an ordinary night, so nothing says it was found looking back.
  await expect(panel.getByText(/^Found on/)).toHaveCount(0);
});

test("an Open Pattern's panel gives its status, opening date and sentence", async ({ page }) => {
  await open(page);
  const panel = await openPanel(page, W6);
  await expect(panel.getByText("W6", { exact: true })).toBeVisible();
  await expect(panel.getByText("Pattern", { exact: true })).toBeVisible();
  await expect(panel.getByText("Pattern detected · since Aug 2026", { exact: true })).toBeVisible();
  await expect(panel.getByText(W6_US_SENTENCE, { exact: true })).toBeVisible();
});

test("the panel follows the Region chosen, and says when a Divergence was found looking back", async ({ page }) => {
  await open(page, "/?region=FR");
  const panel = await openPanel(page, W4);
  await expect(panel.getByText("Divergence detected · since Mar 2026", { exact: true })).toBeVisible();
  await expect(panel.getByText(W4_FR_SENTENCE, { exact: true })).toBeVisible();
  await expect(panel.getByText(FOUND_ON_FIRST_RUN, { exact: true })).toBeVisible();
  await page.keyboard.press("Escape");
  // No longer met after a Revision, so not Open.
  const households = await openPanel(page, W6);
  await expect(households.getByText(`Nothing detected · checked ${CHECKS_RAN_ON}`, { exact: true })).toBeVisible();
});

test("a panel with nothing Open says so in one quiet line, then that nothing has ended", async ({ page }) => {
  for (const { address, question, words } of [
    { address: "/", question: W5, words: "Not checked yet" },
    { address: "/", question: W9, words: "Too little history to check yet" },
    { address: "/?region=FR", question: W1, words: "Not checked: missing data" },
    { address: "/?region=EU", question: W4, words: "Too little history to check yet" },
  ]) {
    await open(page, address);
    const panel = await openPanel(page, question);
    await expect(panel.getByRole("paragraph")).toHaveText([words, "Nothing has ended yet."]);
  }
});

test("the panel opens with Enter and closes with Escape, not on hover, and the card keeps its height", async ({ page }) => {
  await open(page);
  await expect(card(page, W1).getByRole("img", { name: /^Productivity and Real pay per hour/ })).toBeVisible();
  const button = infoButton(page, W1);
  // Hidden included: an open sheet hides the page behind it from assistive technology.
  const cardAnyway = page.getByRole("region", { name: W1, exact: true, includeHidden: true });
  const before = (await cardAnyway.boundingBox())!.height;
  await button.hover();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await button.focus();
  await page.keyboard.press("Enter");
  const panel = page.getByRole("dialog", { name: W1, exact: true });
  await expect(panel.getByText(W1_US_SENTENCE, { exact: true })).toBeVisible();
  expect((await cardAnyway.boundingBox())!.height).toBe(before);
  await page.keyboard.press("Escape");
  await expect(panel).toHaveCount(0);
  await expect(button).toBeFocused();
});

test("the panel is a small pop-over on a computer and a sheet from the bottom on a phone", async ({ page }, testInfo) => {
  await open(page);
  const panel = await openPanel(page, W1);
  const screen = page.viewportSize()!;
  if (testInfo.project.name === "phone") {
    // The sheet slides up: wait until it rests on the bottom edge, full width.
    await expect.poll(async () => {
      const box = (await panel.boundingBox())!;
      return [box.width, Math.round(box.y + box.height)];
    }).toEqual([screen.width, screen.height]);
  } else {
    expect((await panel.boundingBox())!.width).toBeLessThan(screen.width / 2);
  }
});

test("a Large view shows the status, opening date and sentence under its title, with the chips behind its i", async ({ page }) => {
  await open(page, "/insights/w1");
  const main = page.getByRole("main");
  const status = main.getByText("Divergence detected · since Apr 2026", { exact: true });
  const sentence = main.getByText(W1_US_SENTENCE, { exact: true });
  await expect(status).toBeVisible();
  await expectInOrder(page.getByRole("heading", { level: 1, name: W1 }), status, sentence, card(page, W1));
  await expect(main.getByText("W1", { exact: true })).toHaveCount(0);
  await expect(main.getByText("Divergence", { exact: true })).toHaveCount(0);

  const panel = await openPanel(page, W1);
  await expect(panel.getByText("W1", { exact: true })).toBeVisible();
  await expect(panel.getByText("Divergence", { exact: true })).toBeVisible();
  await expect(panel.getByText(W1_US_SENTENCE, { exact: true })).toBeVisible();
});

test("a Pattern's Large view has the same i, and the label of what was found looking back shows under the title", async ({ page }) => {
  await open(page, "/insights/w6");
  const panel = await openPanel(page, W6);
  await expect(panel.getByText("W6", { exact: true })).toBeVisible();
  await expect(panel.getByText("Pattern", { exact: true })).toBeVisible();

  await open(page, "/insights/w4?region=FR");
  await expect(page.getByText(FOUND_ON_FIRST_RUN, { exact: true })).toBeVisible();
});

// The Past list that ends each panel (issue #154).

const past = (panel: Locator) => panel.getByRole("list", { name: "Past", exact: true }).getByRole("listitem");

test("the panel ends with the ended Divergences, newest first, each with both dates and its sentence", async ({ page }) => {
  await open(page);
  const panel = await openPanel(page, W4);
  await expect(past(panel)).toHaveText([
    `Jan 2025 to Jun 2025${W4_US_ENDED_2025_SENTENCE}`,
    // Found looking back, which its label says (ADR 0007).
    `May 2020 to Dec 2020${W4_US_ENDED_2020_SENTENCE}${FOUND_ON_FIRST_RUN}`,
  ]);
  await expectInOrder(
    panel.getByText("W4", { exact: true }),
    panel.getByText(`Nothing detected · checked ${CHECKS_RAN_ON}`, { exact: true }),
    panel.getByRole("heading", { name: "Past", exact: true }),
    past(panel).first(),
  );
});

test("the Past list follows the Region, and never holds an Open one", async ({ page }) => {
  // W4 is Open in France, where none has ended; the ended ones are in the United States.
  await open(page, "/?region=FR");
  const panel = await openPanel(page, W4);
  await expect(panel.getByText(W4_FR_SENTENCE, { exact: true })).toHaveCount(1);
  await expect(panel.getByRole("heading", { name: "Past", exact: true })).toBeVisible();
  await expect(panel.getByText("Nothing has ended yet.", { exact: true })).toBeVisible();
  await expect(past(panel)).toHaveCount(0);
  await page.keyboard.press("Escape");
  await page.getByRole("radio", { name: "US", exact: true }).click();
  await expect(past(await openPanel(page, W4))).toHaveCount(2);
});

test("an ended Pattern is in the Past list, under the one that is Open", async ({ page }) => {
  await open(page);
  const panel = await openPanel(page, W6);
  await expect(panel.getByText(W6_US_SENTENCE, { exact: true })).toHaveCount(1);
  await expect(past(panel)).toHaveText([`Feb 2022 to Jan 2023${W6_US_ENDED_SENTENCE}`]);
});

test("one no longer met after a Revision is in the Past list with its mark, though it never ended", async ({ page }) => {
  await open(page, "/?region=FR");
  await expect(past(await openPanel(page, W6))).toHaveText([`Opened Jul 2026${W6_FR_SENTENCE}${NO_LONGER_MET}`]);
});

test("W8's panel says every pair of Regions Open, whatever the Region, as the Status grid does", async ({ page }) => {
  for (const address of ["/", "/?region=EU"]) {
    await open(page, address);
    const panel = await openPanel(page, W8);
    await expectInOrder(
      panel.getByText("Divergence detected · US against FR · since Apr 2026", { exact: true }),
      panel.getByText(W8_US_FR_SENTENCE, { exact: true }),
      panel.getByText("Divergence detected · US against EU · since Jan 2026", { exact: true }),
      panel.getByText(W8_US_EU_SENTENCE, { exact: true }),
    );
  }
});

test("a Divergence between two Regions is in the Past list of both, and not of the third", async ({ page }) => {
  for (const region of ["US", "FR"]) {
    await open(page, `/?region=${region}`);
    await expect(past(await openPanel(page, W8))).toHaveText([`Jul 2020 to Apr 2021${W8_US_FR_ENDED_SENTENCE}`]);
  }
  await open(page, "/?region=EU");
  await expect((await openPanel(page, W8)).getByText("Nothing has ended yet.", { exact: true })).toBeVisible();
});

test("a Large view's panel ends with the same Past list, which follows its Region", async ({ page }) => {
  await open(page, "/insights/w4");
  await expect(page.getByRole("main").getByText(W4_US_ENDED_2025_SENTENCE, { exact: true })).toHaveCount(0);
  await expect(past(await openPanel(page, W4))).toHaveCount(2);
  await page.keyboard.press("Escape");
  await page.getByRole("radio", { name: "FR", exact: true }).click();
  await expect((await openPanel(page, W4)).getByText("Nothing has ended yet.", { exact: true })).toBeVisible();
});

test("a long Past list stays on the screen and scrolls to its oldest", async ({ page }) => {
  await page.setViewportSize({ width: page.viewportSize()!.width, height: 480 });
  await open(page);
  const panel = await openPanel(page, W4);
  await expect(panel).toBeInViewport({ ratio: 1 });
  const oldest = past(panel).last();
  await expect(oldest.getByText(FOUND_ON_FIRST_RUN)).not.toBeInViewport();
  await oldest.getByText(FOUND_ON_FIRST_RUN).scrollIntoViewIfNeeded();
  await expect(oldest.getByText(FOUND_ON_FIRST_RUN)).toBeInViewport({ ratio: 1 });
});
