/**
 * AI rendering path against a local OpenAI-compatible mock.
 * Run: E2E_AI_PROVIDER=openai_compatible E2E_AI_BASE_URL=http://127.0.0.1:3418/v1 npx playwright test ai.spec --trace off
 */
import { test, expect } from "@playwright/test";
import { tid, newGame, openPerson, ask, search, present } from "./helpers";

test.skip(!process.env.E2E_AI_PROVIDER, "AI path only");
const MOCK = "http://127.0.0.1:3418";

test("LLM voices lines, never receives the truth, and leaks fall back to authored lines", async ({ page, request }) => {
  const meta = await (await request.get("/api/meta")).json();
  expect(meta.ai.provider).toBe("openai_compatible");
  expect(meta.ai.configured).toBe(true);

  await newGame(page, "en");
  await openPerson(page, "layla");
  const r1 = await ask(page, "Where were you last night?");
  await expect(r1).toContainText("Listen, detective.");

  // memory: the second prompt includes the earlier exchange
  await search(page, "garage", ["h_booth"]);
  await openPerson(page, "layla");
  await present(page, "e_parking");

  // a leaking model reply is rejected by the guard → authored line shown
  const r3 = await ask(page, "LEAKTEST where were you?");
  await expect(r3).not.toContainText("Omar");
  await expect(r3).not.toContainText("master key 02");

  // Arabic rendering
  await tid(page, "lang-toggle").click();
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await openPerson(page, "karim");
  const r4 = await ask(page, "أين كنت ليلة أمس؟");
  await expect(r4).toContainText("اسمع يا محقق");

  const log: { system: string; user: string }[] = await (await request.get(`${MOCK}/log`)).json();
  expect(log.length).toBeGreaterThanOrEqual(4);
  const all = log.map((l) => l.system + "\n" + l.user).join("\n").toLowerCase();
  expect(all).not.toContain("culprit");
  expect(all).not.toContain("m_revenge");
  expect(all).not.toContain("omar farid"); // the killer's name is never sent before he is even met
  const withMemory = log.filter((l) => l.user.includes("RECENT EXCHANGE:") && l.user.includes("DETECTIVE: Where were you last night?"));
  expect(withMemory.length).toBeGreaterThan(0);

  // usage is tracked on the game
  const id = page.url().split("/game/")[1].split(/[/?#]/)[0];
  const view = await page.evaluate(async (gid) => (await fetch(`/api/games/${gid}`)).json(), id);
  expect(view.view.ai.calls).toBeGreaterThanOrEqual(4);
  expect(view.view.ai.fallbacks).toBeGreaterThanOrEqual(1);
});
