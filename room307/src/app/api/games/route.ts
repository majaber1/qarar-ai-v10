import { NextResponse, type NextRequest } from "next/server";
import { errorResponse, rateLimit, sameOrigin, session, withCookie } from "@/server/http";
import { games, newGame } from "@/server/service";
import { GameError } from "@/engine/game";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const s = session(req);
    return withCookie(NextResponse.json({ games: games(s.playerId) }), s, req);
  } catch (e) {
    return errorResponse(e);
  }
}

export async function POST(req: NextRequest) {
  try {
    if (!sameOrigin(req)) throw new GameError("forbidden", "Cross-origin request refused");
    const s = session(req);
    if (!rateLimit(`new:${s.playerId}`, 10)) throw new GameError("rate_limited", "Too many new investigations. Slow down, detective.");
    return withCookie(NextResponse.json({ view: newGame(s.playerId) }, { status: 201 }), s, req);
  } catch (e) {
    return errorResponse(e);
  }
}
