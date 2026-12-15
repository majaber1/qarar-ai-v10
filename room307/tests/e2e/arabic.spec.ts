import { test, expect } from "@playwright/test";
import { tid, newGame, search, openPerson, ask, present, nav } from "./helpers";

test("Arabic RTL gameplay: interrogate in Arabic and get Arabic replies", async ({ page }) => {
  await newGame(page, "ar");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.locator("html")).toHaveAttribute("lang", "ar");
  await search(page, "garage", ["h_booth"]);
  await openPerson(page, "layla");
  const r = await ask(page, "أين كنتِ ليلة أمس؟");
  await expect(r).toContainText(/[؀-ۿ]/);
  await present(page, "e_parking");
  await expect(tid(page, "breakthrough")).toContainText(/[؀-ۿ]/);
  await nav(page, "notebook");
  await expect(tid(page, "testimony")).toContainText(/[؀-ۿ]/);
  // switch language mid-game
  await tid(page, "lang-toggle").click();
  await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
});
