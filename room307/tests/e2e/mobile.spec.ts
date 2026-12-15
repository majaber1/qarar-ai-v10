import { test, expect } from "@playwright/test";
import { tid, newGame, search, openPerson, ask } from "./helpers";

test("mobile: bottom navigation, no horizontal overflow, interrogation works", async ({ page }) => {
  await newGame(page, "en");
  await expect(page.locator(".bottomnav")).toBeVisible();
  await expect(page.locator(".sidenav")).toBeHidden();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(1);
  await search(page, "suite_307", ["h_bathroom"]);
  await openPerson(page, "karim");
  await ask(page, "Where were you last night?");
  await expect(tid(page, "ask-input")).toBeInViewport();
  const overflow2 = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow2).toBeLessThanOrEqual(1);
});
