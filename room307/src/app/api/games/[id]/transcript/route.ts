import { NextResponse, type NextRequest } from "next/server";
import { errorResponse, session, withCookie } from "@/server/http";
import { transcript } from "@/server/service";
import { GameError } from "@/engine/game";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await ctx.params;
    if (!/^[a-f0-9-]{36}$/.test(id)) throw new GameError("game_not_found", "Investigation not found");
    const character = req.nextUrl.searchParams.get("character") ?? "";
    const s = session(req);
    return withCookie(NextResponse.json({ messages: transcript(s.playerId, id, character) }), s, req);
  } catch (e) {
    return errorResponse(e);
  }
}
