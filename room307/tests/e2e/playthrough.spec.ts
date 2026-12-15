import { test, expect } from "@playwright/test";
import { tid, newGame, nav, search, lab, openPerson, ask, present } from "./helpers";

test.describe("Case 001 — full investigation (English)", () => {
  test("investigate, interrogate, prove contradictions, accuse correctly, see the report", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    const id = await newGame(page, "en");
    const clock0 = await tid(page, "clock").innerText();

    // Crime scene
    await search(page, "suite_307", ["h_bathroom", "h_desk", "h_nightstand", "h_tray", "h_sofa", "h_briefcase", "h_door"]);
    await expect(tid(page, "clock")).not.toHaveText(clock0);
    await lab(page, "e_body", "e_autopsy"); // homicide → night manager available
    await lab(page, "e_door_lock", "e_lock_memory");

    // Testimony: Layla says she was home
    await openPerson(page, "layla");
    const r1 = await ask(page, "Where were you last night?");
    await expect(r1).not.toBeEmpty();

    // Hotel systems
    await search(page, "front_desk", ["h_complaints", "h_terminal", "h_keys", "h_console"]);
    await lab(page, "e_security_console", "e_security_audit");
    await search(page, "corridor_3f", ["h_camera", "h_cart"]);
    await lab(page, "e_cart_bookend", "e_fibre_report");
    await search(page, "garage", ["h_booth"]);

    // Confront Layla with the parking record → secret
    await openPerson(page, "layla");
    await present(page, "e_parking");
    await expect(tid(page, "breakthrough")).toBeVisible();

    // Witnesses
    await openPerson(page, "huda");
    await present(page, "e_lock_memory");
    await openPerson(page, "sami");
    await present(page, "e_cart_bookend");
    await search(page, "front_desk", ["h_personnel"]);
    await search(page, "staff_lockers", ["h_locker"]);
    await lab(page, "e_blazer", "e_blazer_blood");

    // Night manager
    await openPerson(page, "omar");
    await ask(page, "Where were you last night?");
    await ask(page, "Did master key 02 leave the cabinet?");

    // Contradiction: Omar's key claim vs the key register
    await nav(page, "notebook");
    const claim = page.locator('[data-testid^="challenge-c_omar_"]').first();
    await expect(claim).toBeVisible();
    const claimId = (await claim.getAttribute("data-testid"))!.replace("challenge-", "");
    await claim.click();
    await expect(tid(page, "challenge-modal")).toBeVisible();
    const proofFor: Record<string, string> = { c_omar_key: "e_key_register", c_omar_desk: "e_lock_memory", c_omar_never_met: "e_hr_file", c_omar_camera: "e_security_audit", c_omar_log: "e_security_audit" };
    await tid(page, `proof-${proofFor[claimId] ?? "e_lock_memory"}`).click();
    await expect(tid(page, "challenge-verdict")).toContainText(/.+/);
    await page.keyboard.press("Escape");
    await expect(page.locator('[data-testid="challenge-modal"]')).toHaveCount(0);

    // Notes persist
    await tid(page, "note-input").fill("Omar's key 02 log does not match the register.");
    await page.keyboard.press("Enter");
    await expect(tid(page, "note")).toBeVisible();

    // Timeline & board render
    await nav(page, "timeline");
    await expect(tid(page, "timeline")).toBeVisible();
    await nav(page, "board");
    await expect(tid(page, "board")).toBeVisible();

    // Accusation
    await nav(page, "accuse");
    await tid(page, "accuse-omar").click();
    await tid(page, "motive-m_revenge").click();
    await tid(page, "method-me_bookend_staged").click();
    for (const e of ["e_autopsy", "e_lock_memory", "e_fibre_report", "e_huda_statement", "e_security_audit", "e_hr_file"]) await tid(page, `cite-${e}`).click();
    await tid(page, "accuse-submit").click();
    await tid(page, "accuse-confirm").click();
    await page.waitForURL(new RegExp(`/game/${id}/report`));
    await expect(tid(page, "verdict")).toBeVisible();
    await expect(tid(page, "culprit")).toContainText(/Omar/);
    const score = parseInt((await tid(page, "score").innerText()).trim(), 10);
    expect(score).toBeGreaterThanOrEqual(80);
    expect(errors).toEqual([]);
  });
});
