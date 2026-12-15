/**
 * HTTP helpers: anonymous signed player sessions, same-origin checks, rate limits,
 * JSON body limits and uniform error responses.
 */
import crypto from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { ensurePlayer, getSecret } from "./db";
import { GameError } from "../engine/game";

const COOKIE = "r307_sid";

function sign(id: string): string {
  return crypto.createHmac("sha256", getSecret()).update(id).digest("base64url");
}

export function readSession(req: NextRequest): string | null {
  const raw = req.cookies.get(COOKIE)?.value;
  if (!raw) return null;
  const [id, mac] = raw.split(".");
  if (!id || !mac || !/^[a-f0-9-]{36}$/.test(id)) return null;
  const expected = sign(id);
  if (expected.length !== mac.length || !crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(mac))) return null;
  return id;
}

/** Returns the player id, creating an anonymous player if necessary. */
export function session(req: NextRequest): { playerId: string; setCookie?: string } {
  const existing = readSession(req);
  if (existing) return { playerId: existing };
  const id = crypto.randomUUID();
  ensurePlayer(id);
  return { playerId: id, setCookie: `${id}.${sign(id)}` };
}

export function withCookie(res: NextResponse, s: { setCookie?: string }, req: NextRequest) {
  if (s.setCookie) {
    res.cookies.set(COOKIE, s.setCookie, {
      httpOnly: true,
      sameSite: "lax",
      secure: req.nextUrl.protocol === "https:",
      path: "/",
      maxAge: 60 * 60 * 24 * 365,
    });
  }
  res.headers.set("Cache-Control", "no-store");
  return res;
}

export function sameOrigin(req: NextRequest): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return true; // non-browser clients; cookie is SameSite=Lax
  try {
    const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

const buckets = new Map<string, number[]>();
export function rateLimit(key: string, limit: number, windowMs = 60_000): boolean {
  const now = Date.now();
  const arr = (buckets.get(key) ?? []).filter((t) => now - t < windowMs);
  if (arr.length >= limit) {
    buckets.set(key, arr);
    return false;
  }
  arr.push(now);
  buckets.set(key, arr);
  if (buckets.size > 10_000) for (const k of buckets.keys()) { buckets.delete(k); if (buckets.size < 5000) break; }
  return true;
}

export async function readJson(req: NextRequest, maxBytes = 64 * 1024): Promise<unknown> {
  const len = Number(req.headers.get("content-length") ?? 0);
  if (len > maxBytes) throw new GameError("too_large", "Request too large");
  const text = await req.text();
  if (text.length > maxBytes) throw new GameError("too_large", "Request too large");
  try {
    return text ? JSON.parse(text) : {};
  } catch {
    throw new GameError("bad_json", "Malformed JSON");
  }
}

const STATUS: Record<string, number> = {
  not_found: 404, game_not_found: 404, locked: 403, closed: 409, conflict: 409, duplicate: 409,
  rate_limited: 429, too_large: 413, forbidden: 403,
};

export function errorResponse(e: unknown) {
  if (e instanceof GameError) {
    return NextResponse.json({ error: e.code, message: e.message }, { status: STATUS[e.code] ?? 400, headers: { "Cache-Control": "no-store" } });
  }
  console.error("[room307] unhandled", e);
  return NextResponse.json({ error: "internal", message: "Something went wrong in the precinct. Try again." }, { status: 500 });
}
