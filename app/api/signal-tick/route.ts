import { NextRequest, NextResponse } from "next/server";
import { runAutonomousInvestigation } from "@/lib/cascade-engine";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const entityId = typeof body?.entityId === "string" ? body.entityId : undefined;
  const result = await runAutonomousInvestigation({ entityId });
  return NextResponse.json(result);
}
