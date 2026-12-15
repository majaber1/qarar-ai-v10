import { test } from "@playwright/test";
import { newGame, search, openPerson, ask } from "./helpers";

test.skip(!process.env.E2E_SHOWCASE, "showcase only");

test("mobile showcase", async ({ page }) => {
  await newGame(page, "en");
  await page.waitForTimeout(800);
  await page.screenshot({ path: "docs/screenshots/15-mobile-scenes.png" });
  await search(page, "suite_307", ["h_bathroom"]);
  await openPerson(page, "karim");
  await ask(page, "Where were you last night?");
  await page.waitForTimeout(900);
  await page.screenshot({ path: "docs/screenshots/16-mobile-interrogation.png" });
});
