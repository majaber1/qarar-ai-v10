import { describe, expect, it, beforeAll } from "vitest";
import crypto from "node:crypto";

beforeAll(() => { process.env.DATABASE_PATH = ":memory:"; process.env.AI_PROVIDER = "demo"; });

describe("Persistence & service", () => {
  it("saves, resumes, isolates players and preserves character memory", async () => {
    const svc = await import("@/server/service");
    const db = await import("@/server/db");
    const p1 = crypto.randomUUID(), p2 = crypto.randomUUID();
    db.ensurePlayer(p1); db.ensurePlayer(p2);
    const v = svc.newGame(p1);
    await svc.act(p1, v.id, { type: "ask", character: "layla", text: "Where were you last night?", lang: "en" } as never);
    await svc.act(p1, v.id, { type: "visit", location: "suite_307" });
    const resumed = svc.getView(p1, v.id);
    expect(resumed.clock).toBeGreaterThan(v.clock);
    expect(resumed.claims.some((c) => c.id === "c_layla_home")).toBe(true);
    const tr = svc.transcript(p1, v.id, "layla");
    expect(tr.length).toBe(2);
    expect(tr[0].speaker).toBe("detective");
    // other players cannot read the game
    expect(() => svc.getView(p2, v.id)).toThrow(/not found/);
    expect(svc.games(p2)).toHaveLength(0);
    expect(svc.games(p1)).toHaveLength(1);
  });

  it("detects stale writes (optimistic concurrency)", async () => {
    const db = await import("@/server/db");
    const svc = await import("@/server/service");
    const p = crypto.randomUUID(); db.ensurePlayer(p);
    const v = svc.newGame(p);
    const g = db.loadGame(p, v.id)!;
    expect(db.saveGame(p, g.state, g.version)).toBe(true);
    expect(db.saveGame(p, g.state, g.version)).toBe(false);
  });

  it("rejects malformed actions", async () => {
    const svc = await import("@/server/service");
    expect(() => svc.parseAction({ type: "nuke" })).toThrow();
    expect(() => svc.parseAction({ type: "visit", location: "../../etc" })).toThrow();
    expect(() => svc.parseAction({ type: "ask", character: "layla", text: "x".repeat(5000) })).toThrow();
    expect(svc.parseAction({ type: "visit", location: "garage" })).toEqual({ type: "visit", location: "garage" });
  });
});
