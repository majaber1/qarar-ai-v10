import { expect, type Page } from "@playwright/test";

export const tid = (page: Page, id: string) => page.locator(`[data-testid="${id}"]:visible`).first();

export async function newGame(page: Page, lang: "en" | "ar" = "en") {
  await page.context().addCookies([{ name: "r307_lang", value: lang, url: page.url().startsWith("http") ? page.url() : "http://127.0.0.1:3317" }]);
  await page.goto("/");
  await tid(page, "new-game").click();
  await page.waitForURL(/\/game\//);
  await expect(tid(page, "briefing")).toBeVisible();
  await tid(page, "take-case").click();
  await expect(tid(page, "location-suite_307")).toBeVisible();
  return page.url().split("/game/")[1].split(/[/?#]/)[0];
}

export async function nav(page: Page, panel: string) {
  await tid(page, `nav-${panel}`).click();
}

async function settle(page: Page) {
  // wait for in-flight actions (buttons get disabled while busy)
  await page.waitForFunction(() => !document.querySelector("[aria-busy='true']"), undefined, { timeout: 15_000 }).catch(() => {});
}

export async function openLocation(page: Page, loc: string) {
  await nav(page, "scenes");
  const card = tid(page, `location-${loc}`);
  if (!(await card.isVisible().catch(() => false))) {
    await page.getByRole("button", { name: /←/ }).first().click();
  }
  await tid(page, `location-${loc}`).click();
  await expect(tid(page, "scene")).toBeVisible();
}

export async function search(page: Page, loc: string, hotspots: string[]) {
  await openLocation(page, loc);
  for (const h of hotspots) {
    await tid(page, `hotspot-${h}`).click();
    await expect(tid(page, "search-result")).toBeVisible();
    await tid(page, "close-modal").click();
    await expect(page.locator('[data-testid="search-result"]')).toHaveCount(0);
  }
  await settle(page);
}

export async function lab(page: Page, ev: string, produces: string) {
  await nav(page, "evidence");
  await tid(page, `evidence-${ev}`).click();
  await expect(tid(page, "evidence-modal")).toBeVisible();
  await tid(page, "send-lab").click();
  await expect(page.locator('[data-testid="send-lab"]')).toHaveCount(0);
  await page.keyboard.press("Escape");
  await page.locator(".modal-back").first().click({ position: { x: 5, y: 5 } }).catch(() => {});
  for (let i = 0; i < 6; i++) {
    if (await page.locator(`[data-testid="evidence-${produces}"]`).count()) break;
    await tid(page, "wait-lab").click();
    await page.waitForTimeout(300);
  }
  await expect(tid(page, `evidence-${produces}`)).toBeVisible();
}

export async function openPerson(page: Page, who: string) {
  await nav(page, "talk");
  if (await page.locator('[data-testid="interrogation-room"]').count()) {
    const end = page.locator(".room button.btn--ghost").first();
    await end.click();
  }
  await tid(page, `person-${who}`).click();
  await expect(tid(page, "interrogation-room")).toBeVisible();
}

export async function ask(page: Page, text: string) {
  const before = await page.locator('[data-testid="reply"]').count();
  await tid(page, "ask-input").fill(text);
  await tid(page, "ask-send").click();
  await expect(page.locator('[data-testid="reply"]')).toHaveCount(before + 1, { timeout: 20_000 });
  await expect(tid(page, "ask-input")).toBeEnabled();
  return page.locator('[data-testid="reply"]').last();
}

export async function present(page: Page, ev: string) {
  const before = await page.locator('[data-testid="reply"]').count();
  await tid(page, "present-open").click();
  await tid(page, `present-${ev}`).click();
  await expect(page.locator('[data-testid="reply"]')).toHaveCount(before + 1, { timeout: 20_000 });
  await expect(tid(page, "ask-input")).toBeEnabled();
  return page.locator('[data-testid="reply"]').last();
}

export async function shot(page: Page, name: string) {
  await page.screenshot({ path: `docs/screenshots/${name}.png`, fullPage: false });
}
