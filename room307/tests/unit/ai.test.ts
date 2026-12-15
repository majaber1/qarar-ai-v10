import { describe, expect, it, beforeEach } from "vitest";
import { getCase } from "@/engine/registry";
import * as E from "@/engine/game";
import { renderLine, refineTopic, _resetBreaker } from "@/ai/renderer";
import { checkRendered, lockedSpoilerTerms } from "@/ai/guard";
import { loadAiConfig, createProvider, type LLMProvider, type CompletionRequest, type AiConfig } from "@/ai/providers";

const idx = getCase("case001");
const cfg: AiConfig = { ...loadAiConfig({} as NodeJS.ProcessEnv), provider: "openai_compatible", model: "mock", baseUrl: "http://mock", gameTokenBudget: 5000, timeoutMs: 500 };

function mock(reply: string | ((r: CompletionRequest) => string), opts: { fail?: boolean; refused?: boolean; delay?: number } = {}) {
  const calls: CompletionRequest[] = [];
  const p: LLMProvider = {
    name: "openai_compatible",
    model: "mock",
    async complete(req, signal) {
      calls.push(req);
      if (opts.delay) await new Promise((res, rej) => { const t = setTimeout(res, opts.delay); signal.addEventListener("abort", () => { clearTimeout(t); rej(new Error("aborted")); }); });
      if (opts.fail) throw new Error("upstream 500");
      return { text: typeof reply === "function" ? reply(req) : reply, inputTokens: 900, outputTokens: 60, refused: opts.refused };
    },
  };
  return { p, calls };
}

beforeEach(() => _resetBreaker());

describe("AI provider configuration", () => {
  it("defaults to deterministic demo mode with no keys", () => {
    const c = loadAiConfig({} as NodeJS.ProcessEnv);
    expect(c.provider).toBe("demo");
    expect(createProvider(c)).toBeNull();
  });
  it("selects Anthropic with the current default model when a key is present", () => {
    const c = loadAiConfig({ AI_PROVIDER: "anthropic", ANTHROPIC_API_KEY: "sk-test" } as unknown as NodeJS.ProcessEnv);
    expect(c.model).toBe("claude-opus-5-5");
    expect(createProvider(c)?.name).toBe("anthropic");
  });
  it("supports OpenAI-compatible local servers", () => {
    const c = loadAiConfig({ AI_PROVIDER: "openai_compatible", AI_BASE_URL: "http://localhost:11434/v1" } as unknown as NodeJS.ProcessEnv);
    expect(createProvider(c)?.name).toBe("openai_compatible");
  });
});

describe("Rendering pipeline", () => {
  it("never sends the case truth or locked secrets to the model", async () => {
    const s = E.createGame(idx, "g1");
    E.visit(idx, s, "suite_307");
    E.search(idx, s, "suite_307", "h_bathroom");
    const t = E.interrogate(idx, s, "layla", "Where were you last night?");
    const { p, calls } = mock((r) => r.user.split("LINE TO DELIVER (en): ")[1].split("\n")[0]);
    const out = await renderLine(idx, s, t.directive, "en", [], { cfg, provider: p });
    expect(out.ai).toBe(true);
    const sent = calls.map((c) => c.system + c.user).join("\n");
    expect(sent).not.toContain(idx.def.solution.summary.en.slice(0, 50));
    for (const ch of idx.def.characters) for (const sec of ch.secrets) {
      if (!s.characters[ch.id]?.revealedSecrets.includes(sec.id)) expect(sent).not.toContain(sec.confession.text.en.slice(0, 40));
    }
    expect(sent.toLowerCase()).not.toContain("culprit");
    expect(sent).not.toMatch(/omar/i);
  });

  it("falls back to the authored line when the model leaks a locked spoiler", async () => {
    const s = E.createGame(idx, "g2");
    const t = E.interrogate(idx, s, "karim", "Where were you?");
    const terms = lockedSpoilerTerms(idx, s);
    expect(terms.length).toBeGreaterThan(0);
    const { p } = mock(`Fine. I'll tell you: ${terms[0]}.`);
    const out = await renderLine(idx, s, t.directive, "en", [], { cfg, provider: p });
    expect(out.ai).toBe(false);
    expect(out.reason).toMatch(/spoiler|unauthorised|invented/);
    expect(s.ai.fallbacks).toBe(1);
  });

  it("rejects invented times, fourth-wall breaks and wrong language", () => {
    const s = E.createGame(idx, "g3");
    const convey = "I was at home all night.";
    expect(checkRendered("I was home by 23:15, all night.", convey, "en", idx, s, "layla").ok).toBe(false);
    expect(checkRendered("As an AI language model I cannot say.", convey, "en", idx, s, "layla").ok).toBe(false);
    expect(checkRendered("I was home. All night.", convey, "ar", idx, s, "layla").ok).toBe(false);
    expect(checkRendered("Home. All night, Detective.", convey, "en", idx, s, "layla").ok).toBe(true);
  });

  it("enforces the per-game token budget", async () => {
    const s = E.createGame(idx, "g4");
    const t = E.interrogate(idx, s, "karim", "Where were you?");
    const { p, calls } = mock("I was working late.");
    s.ai.inputTokens = 5000;
    const out = await renderLine(idx, s, t.directive, "en", [], { cfg, provider: p });
    expect(out.reason).toBe("budget");
    expect(calls).toHaveLength(0);
    expect(s.ai.budgetExhausted).toBe(true);
  });

  it("tracks token usage and cost", async () => {
    const s = E.createGame(idx, "g5");
    const t = E.interrogate(idx, s, "karim", "Where were you?");
    const { p } = mock((r) => r.user.split("LINE TO DELIVER (en): ")[1].split("\n")[0]);
    await renderLine(idx, s, t.directive, "en", [], { cfg: { ...cfg, priceInputPerMTok: 4, priceOutputPerMTok: 20 }, provider: p });
    expect(s.ai.calls).toBe(1);
    expect(s.ai.inputTokens).toBe(900);
    expect(s.ai.costUsd).toBeCloseTo((900 * 4 + 60 * 20) / 1e6, 8);
  });

  it("recovers from provider errors and opens the circuit breaker after 3 failures", async () => {
    const s = E.createGame(idx, "g6");
    const t = E.interrogate(idx, s, "karim", "Where were you?");
    const { p, calls } = mock("x", { fail: true });
    for (let i = 0; i < 3; i++) expect((await renderLine(idx, s, t.directive, "en", [], { cfg, provider: p })).ai).toBe(false);
    const after = await renderLine(idx, s, t.directive, "en", [], { cfg, provider: p });
    expect(after.reason).toBe("breaker");
    expect(calls).toHaveLength(3);
  });

  it("times out slow providers", async () => {
    const s = E.createGame(idx, "g7");
    const t = E.interrogate(idx, s, "karim", "Where were you?");
    const { p } = mock("late", { delay: 2000 });
    const out = await renderLine(idx, s, t.directive, "en", [], { cfg: { ...cfg, timeoutMs: 50 }, provider: p });
    expect(out.ai).toBe(false);
  });

  it("handles model refusals", async () => {
    const s = E.createGame(idx, "g8");
    const t = E.interrogate(idx, s, "karim", "Where were you?");
    const { p } = mock("", { refused: true });
    const out = await renderLine(idx, s, t.directive, "en", [], { cfg, provider: p });
    expect(out.reason).toBe("refused");
  });

  it("topic refinement only accepts public topic ids", async () => {
    const s = E.createGame(idx, "g9");
    expect(await refineTopic(idx, s, "hmm", { cfg, provider: mock("t_alibi").p })).toBe("t_alibi");
    expect(await refineTopic(idx, s, "hmm", { cfg, provider: mock("s_omar_confession").p })).toBeNull();
  });
});
