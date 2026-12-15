/**
 * AI provider abstraction. Providers only ever receive *rendering directives*
 * (persona + what to convey this turn) — never the Case Truth.
 *
 * Supported: demo (deterministic, no keys), anthropic (official SDK),
 * openai, gemini, openai_compatible (Ollama, LM Studio, vLLM, llama.cpp …).
 */
import Anthropic from "@anthropic-ai/sdk";

export type ProviderName = "demo" | "anthropic" | "openai" | "gemini" | "openai_compatible";

export interface CompletionRequest {
  /** Stable, cacheable instructions (actor rules + persona). */
  system: string;
  /** Volatile per-turn directive. */
  user: string;
  maxTokens: number;
}

export interface CompletionResult {
  text: string;
  inputTokens: number;
  outputTokens: number;
  cachedInputTokens?: number;
  refused?: boolean;
}

export interface LLMProvider {
  name: ProviderName;
  model: string;
  complete(req: CompletionRequest, signal: AbortSignal): Promise<CompletionResult>;
}

export interface AiConfig {
  provider: ProviderName;
  model: string;
  apiKey?: string;
  baseUrl?: string;
  timeoutMs: number;
  maxOutputTokens: number;
  gameTokenBudget: number;
  priceInputPerMTok: number;
  priceOutputPerMTok: number;
}

const DEFAULT_MODELS: Record<ProviderName, string> = {
  demo: "deterministic",
  anthropic: "claude-opus-5-5",
  openai: "gpt-5-mini",
  gemini: "gemini-2.5-flash",
  openai_compatible: "llama3.1",
};

/** USD per 1M tokens [input, output]. Override with AI_PRICE_INPUT/AI_PRICE_OUTPUT. */
const PRICES: Record<string, [number, number]> = {
  "claude-opus-5-5": [4, 20],
  "claude-sonnet-5-5": [2, 10],
  "claude-haiku-5-5": [0.1, 0.5],
  "claude-fable-5-2": [8, 40],
};

export function loadAiConfig(env: NodeJS.ProcessEnv = process.env): AiConfig {
  const raw = (env.AI_PROVIDER ?? "demo").toLowerCase();
  const provider = (["demo", "anthropic", "openai", "gemini", "openai_compatible"].includes(raw) ? raw : "demo") as ProviderName;
  const model = env.AI_MODEL || DEFAULT_MODELS[provider];
  const keyByProvider: Record<ProviderName, string | undefined> = {
    demo: undefined,
    anthropic: env.ANTHROPIC_API_KEY,
    openai: env.OPENAI_API_KEY,
    gemini: env.GEMINI_API_KEY,
    openai_compatible: env.OPENAI_COMPATIBLE_API_KEY,
  };
  const price = PRICES[model] ?? [0, 0];
  return {
    provider,
    model,
    apiKey: keyByProvider[provider],
    baseUrl: env.AI_BASE_URL,
    timeoutMs: Number(env.AI_TIMEOUT_MS ?? 15000),
    maxOutputTokens: Number(env.AI_MAX_OUTPUT_TOKENS ?? 1200),
    gameTokenBudget: Number(env.AI_GAME_TOKEN_BUDGET ?? 150000),
    priceInputPerMTok: env.AI_PRICE_INPUT ? Number(env.AI_PRICE_INPUT) : price[0],
    priceOutputPerMTok: env.AI_PRICE_OUTPUT ? Number(env.AI_PRICE_OUTPUT) : price[1],
  };
}

/* ---------------- Anthropic (official SDK) ---------------- */
/** Models that accept server-side refusal fallbacks. */
const FALLBACK_MODELS = /^claude-(opus-5-5|opus-5|sonnet-5-5|fable-5-[12])$/;

class AnthropicProvider implements LLMProvider {
  name: ProviderName = "anthropic";
  private client: Anthropic;
  constructor(public model: string, apiKey: string | undefined, baseURL?: string, timeout = 15000) {
    this.client = new Anthropic({ apiKey, baseURL, timeout, maxRetries: 1 });
  }
  async complete(req: CompletionRequest, signal: AbortSignal): Promise<CompletionResult> {
    const response = await this.client.beta.messages.create(
      {
        model: this.model,
        max_tokens: req.maxTokens,
        ...(FALLBACK_MODELS.test(this.model) ? { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" as const } : {}),
        // Short in-character lines: low effort keeps latency and cost down.
        output_config: { effort: "low" },
        system: [{ type: "text", text: req.system, cache_control: { type: "ephemeral" } }],
        messages: [{ role: "user", content: req.user }],
      },
      { signal },
    );
    const text = response.content.map((b) => (b.type === "text" ? b.text : "")).join("").trim();
    return {
      text,
      inputTokens: response.usage.input_tokens + (response.usage.cache_creation_input_tokens ?? 0),
      outputTokens: response.usage.output_tokens,
      cachedInputTokens: response.usage.cache_read_input_tokens ?? 0,
      refused: response.stop_reason === "refusal",
    };
  }
}

/* ---------------- OpenAI & OpenAI-compatible (REST) ---------------- */
class OpenAIProvider implements LLMProvider {
  constructor(public name: ProviderName, public model: string, private apiKey: string | undefined, private baseUrl: string) {}
  async complete(req: CompletionRequest, signal: AbortSignal): Promise<CompletionResult> {
    const official = this.name === "openai";
    const body: Record<string, unknown> = {
      model: this.model,
      messages: [
        { role: "system", content: req.system },
        { role: "user", content: req.user },
      ],
    };
    body[official ? "max_completion_tokens" : "max_tokens"] = req.maxTokens;
    const res = await fetch(`${this.baseUrl.replace(/\/$/, "")}/chat/completions`, {
      method: "POST",
      headers: { "content-type": "application/json", ...(this.apiKey ? { authorization: `Bearer ${this.apiKey}` } : {}) },
      body: JSON.stringify(body),
      signal,
    });
    if (!res.ok) throw new Error(`${this.name} HTTP ${res.status}`);
    const json = (await res.json()) as { choices?: { message?: { content?: string; refusal?: string | null } }[]; usage?: { prompt_tokens?: number; completion_tokens?: number } };
    const msg = json.choices?.[0]?.message;
    return { text: (msg?.content ?? "").trim(), inputTokens: json.usage?.prompt_tokens ?? 0, outputTokens: json.usage?.completion_tokens ?? 0, refused: !!msg?.refusal };
  }
}

/* ---------------- Google Gemini (REST) ---------------- */
class GeminiProvider implements LLMProvider {
  name: ProviderName = "gemini";
  constructor(public model: string, private apiKey: string | undefined, private baseUrl = "https://generativelanguage.googleapis.com") {}
  async complete(req: CompletionRequest, signal: AbortSignal): Promise<CompletionResult> {
    const res = await fetch(`${this.baseUrl.replace(/\/$/, "")}/v1beta/models/${encodeURIComponent(this.model)}:generateContent`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": this.apiKey ?? "" },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: req.system }] },
        contents: [{ role: "user", parts: [{ text: req.user }] }],
        generationConfig: { maxOutputTokens: req.maxTokens },
      }),
      signal,
    });
    if (!res.ok) throw new Error(`gemini HTTP ${res.status}`);
    const json = (await res.json()) as { candidates?: { content?: { parts?: { text?: string }[] }; finishReason?: string }[]; usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number } };
    const c = json.candidates?.[0];
    return {
      text: (c?.content?.parts ?? []).map((p) => p.text ?? "").join("").trim(),
      inputTokens: json.usageMetadata?.promptTokenCount ?? 0,
      outputTokens: json.usageMetadata?.candidatesTokenCount ?? 0,
      refused: c?.finishReason === "SAFETY",
    };
  }
}

export function createProvider(cfg: AiConfig): LLMProvider | null {
  switch (cfg.provider) {
    case "anthropic":
      return cfg.apiKey || cfg.baseUrl ? new AnthropicProvider(cfg.model, cfg.apiKey, cfg.baseUrl, cfg.timeoutMs) : null;
    case "openai":
      return cfg.apiKey ? new OpenAIProvider("openai", cfg.model, cfg.apiKey, cfg.baseUrl ?? "https://api.openai.com/v1") : null;
    case "gemini":
      return cfg.apiKey ? new GeminiProvider(cfg.model, cfg.apiKey, cfg.baseUrl) : null;
    case "openai_compatible":
      return cfg.baseUrl ? new OpenAIProvider("openai_compatible", cfg.model, cfg.apiKey, cfg.baseUrl) : null;
    default:
      return null;
  }
}
