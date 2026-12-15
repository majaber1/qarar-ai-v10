import { NextResponse } from "next/server";
import { meta } from "@/server/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function GET() {
  return NextResponse.json(meta());
}
