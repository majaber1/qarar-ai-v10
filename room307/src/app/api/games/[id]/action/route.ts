import { NextResponse, type NextRequest } from "next/server";
import { errorResponse, rateLimit, readJson, sameOrigin, session, withCookie } from "@/server/http";
import { act, parseAction } from "@/server/service";
import { GameError } from "@/engine/game";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  try {
    if (!sameOrigin(req)) throw new GameError("forbidden", "Cross-origin request refused");
    const { id } = await ctx.params;
    if (!/^[a-f0-9-]{36}$/.test(id)) throw new GameError("game_not_found", "Investigation not found");
    const s = session(req);
    const action = parseAction(await readJson(req));
    const limit = action.type === "ask" || action.type === "present" ? 40 : 120;
    if (!rateLimit(`act:${action.type === "ask" || action.type === "present" ? "talk" : "other"}:${s.playerId}`, limit)) {
      throw new GameError("rate_limited", "Slow down, detective.");
    }
    const result = await act(s.playerId, id, action);
    return withCookie(NextResponse.json(result), s, req);
  } catch (e) {
    return errorResponse(e);
  }
}
