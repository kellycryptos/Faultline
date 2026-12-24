import { NextRequest, NextResponse } from "next/server";
import { getCascadeSnapshot } from "@/lib/cascade-engine";
import { WorkspaceMode } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const rawMode = searchParams.get("mode");
  const mode: WorkspaceMode =
    rawMode === "detonate" || rawMode === "replay" ? rawMode : "live";
  const severity = Number(searchParams.get("severity") ?? 50);
  const detDuration = Number(searchParams.get("detDuration") ?? 1);
  const asOf = searchParams.get("asOf") || "2026-12-23";
  const fpParam = searchParams.get("footprint") || "";
  const footprint = fpParam ? fpParam.split(",").map((s) => s.trim()).filter(Boolean) : [];

  const snapshot = getCascadeSnapshot({
    mode,
    severity: Number.isFinite(severity) ? severity : 50,
    detDuration: Number.isFinite(detDuration) ? detDuration : 1,
    asOf,
    footprint,
  });

  return NextResponse.json(snapshot);
}
