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
  // No element may extend past the viewport edge (catches overflow hidden inside containers too).
  const offenders = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>(".main *")]
    .filter((el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.right > window.innerWidth + 1 && getComputedStyle(el).position !== "fixed"; })
    .slice(0, 5).map((el) => `${el.tagName}.${el.className}`));
  expect(offenders).toEqual([]);
});
