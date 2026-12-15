import { NextResponse } from "next/server";
import { healthCheck } from "@/server/db";
import { aiStatus } from "@/ai/renderer";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function GET() {
  const db = healthCheck();
  const ai = aiStatus();
  return NextResponse.json({ status: db ? "ok" : "degraded", db, ai: { provider: ai.provider, configured: ai.configured, breakerOpen: ai.breakerOpen } }, { status: db ? 200 : 503 });
}
