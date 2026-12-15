/**
 * Captures the screenshots in docs/screenshots from the real running game.
 * Run: E2E_SHOWCASE=1 npx playwright test showcase --trace off
 */
import { test, expect, type Page } from "@playwright/test";
import { tid, newGame, nav, search, lab, openPerson, ask, present } from "./helpers";

test.skip(!process.env.E2E_SHOWCASE, "showcase only");
test.use({ deviceScaleFactor: 2, viewport: { width: 1440, height: 900 } });

const shot = (page: Page, name: string) => page.waitForTimeout(900).then(() => page.screenshot({ path: `docs/screenshots/${name}.png` }));

test("English showcase", async ({ page }) => {
  await page.goto("/");
  await shot(page, "01-title");
  await tid(page, "new-game").click();
  await page.waitForURL(/\/game\//);
  await expect(tid(page, "briefing")).toBeVisible();
  await shot(page, "02-briefing");
  await tid(page, "take-case").click();
  await shot(page, "03-scenes");
  await search(page, "suite_307", ["h_bathroom", "h_desk", "h_door", "h_sofa"]);
  await tid(page, "hotspot-h_nightstand").click();
  await expect(tid(page, "search-result")).toBeVisible();
  await shot(page, "04-crime-scene-search");
  await tid(page, "close-modal").click();
  await lab(page, "e_body", "e_autopsy");
  await tid(page, "evidence-e_autopsy").click();
  await shot(page, "05-evidence-autopsy");
  await page.keyboard.press("Escape");
  await search(page, "garage", ["h_booth"]);
  await openPerson(page, "layla");
  await ask(page, "Where were you last night?");
  await ask(page, "What was your relationship with Mr Haddad?");
  await shot(page, "06-interrogation");
  await present(page, "e_parking");
  await expect(tid(page, "breakthrough")).toBeVisible();
  await shot(page, "07-breakthrough");
  await nav(page, "notebook");
  await tid(page, "challenge-c_layla_home").click().catch(() => {});
  await shot(page, "08-notebook-challenge");
  await page.keyboard.press("Escape");
  await nav(page, "timeline");
  await shot(page, "09-timeline");
  await nav(page, "board");
  for (const ref of ["layla", "karim", "omar", "e_body", "e_parking", "e_bookend_single", "e_room_service_slip"]) {
    const b = page.locator(`[data-testid="tray-${ref}"]`);
    if (await b.count()) await b.first().click();
  }
  const pins = page.locator('[data-testid="pin"]');
  if ((await pins.count()) >= 5) {
    await pins.nth(0).click(); await pins.nth(4).click();   // Layla ↔ parking records
    await pins.nth(3).click(); await pins.nth(5).click();   // body ↔ bookend
  }
  await shot(page, "10-board");
  await nav(page, "accuse");
  await shot(page, "11-accuse");
});

test("Arabic showcase", async ({ page }) => {
  await newGame(page, "ar");
  await search(page, "garage", ["h_booth"]);
  await openPerson(page, "layla");
  await ask(page, "أين كنتِ ليلة أمس؟");
  await present(page, "e_parking");
  await shot(page, "12-arabic-interrogation");
  await nav(page, "scenes");
  await shot(page, "13-arabic-scenes");
});

test("Report showcase", async ({ page }) => {
  await newGame(page, "en");
  await search(page, "suite_307", ["h_bathroom", "h_sofa"]);
  await lab(page, "e_body", "e_autopsy");
  await nav(page, "accuse");
  await tid(page, "accuse-omar").click();
  await tid(page, "motive-m_revenge").click();
  await tid(page, "method-me_bookend_staged").click();
  await tid(page, "cite-e_autopsy").click();
  await tid(page, "accuse-submit").click();
  await tid(page, "accuse-confirm").click();
  await page.waitForURL(/\/report/);
  await shot(page, "14-report");
});
