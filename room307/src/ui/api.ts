"use client";
import type { PlayerView } from "@/engine/view";
import type { TranscriptMessage } from "@/engine/types";

export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string) {
    super(message);
  }
}

async function request<T>(url: string, init?: RequestInit, retries = 2): Promise<T> {
  let lastErr: unknown;
  for (let i = 0; i <= retries; i++) {
    try {
      const res = await fetch(url, { ...init, headers: { "content-type": "application/json", ...(init?.headers ?? {}) }, credentials: "same-origin" });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        const err = new ApiError(res.status, body.error ?? "error", body.message ?? res.statusText);
        // Retry only transient failures.
        if ((res.status >= 500 || res.status === 409 && body.error === "conflict") && i < retries) {
          lastErr = err;
          await new Promise((r) => setTimeout(r, 300 * (i + 1)));
          continue;
        }
        throw err;
      }
      return body as T;
    } catch (e) {
      if (e instanceof ApiError) throw e;
      lastErr = e;
      if (i < retries) await new Promise((r) => setTimeout(r, 400 * (i + 1)));
    }
  }
  throw lastErr instanceof Error ? new ApiError(0, "network", lastErr.message) : new ApiError(0, "network", "Network error");
}

export interface ActionResponse<O = Record<string, unknown>> {
  view: PlayerView;
  outcome?: O;
  messages?: TranscriptMessage[];
}

export const api = {
  newGame: () => request<{ view: PlayerView }>("/api/games", { method: "POST", body: "{}" }, 0),
  listGames: () => request<{ games: { id: string; status: string; updatedAt: number; clock: number; evidence: number; score: number | null; correct: boolean | null }[] }>("/api/games"),
  getGame: (id: string) => request<{ view: PlayerView }>(`/api/games/${id}`),
  transcript: (id: string, character: string) => request<{ messages: TranscriptMessage[] }>(`/api/games/${id}/transcript?character=${encodeURIComponent(character)}`),
  act: <O = Record<string, unknown>>(id: string, action: Record<string, unknown>) =>
    request<ActionResponse<O>>(`/api/games/${id}/action`, { method: "POST", body: JSON.stringify(action) }, action.type === "ask" || action.type === "present" || action.type === "accuse" ? 0 : 2),
  meta: () => request<{ ai: { provider: string; model: string; configured: boolean } }>("/api/meta"),
};
