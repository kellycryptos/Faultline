import { NextRequest, NextResponse } from "next/server";
import { getCascadeSnapshot } from "@/lib/cascade-engine";
import { branchMetric, branchProb, getEntityKpis } from "@/lib/cascade-view";
import { WorkspaceMode } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const { searchParams } = new URL(req.url);
  const rawMode = searchParams.get("mode");
  const mode: WorkspaceMode =
    rawMode === "detonate" || rawMode === "replay" ? rawMode : "live";
  const severity = Number(searchParams.get("severity") ?? 50);
  const detDuration = Number(searchParams.get("detDuration") ?? 1);
  const asOf = searchParams.get("asOf") || "2026-12-23";

  const snapshot = getCascadeSnapshot({ mode, severity, detDuration, asOf });
  const entity = snapshot.entities[id];
  if (!entity) {
    return NextResponse.json({ error: "Incident or anchor not found" }, { status: 404 });
  }

  const branches = mode === "detonate" ? entity.detonateVeins || [] : entity.veins;
  return NextResponse.json({
    asOf,
    mode,
    severity,
    entity: {
      ...entity,
      kpis: getEntityKpis(entity, mode, severity, detDuration),
      branches: branches.map((b) => ({
        ...b,
        computedMetric: branchMetric(b, mode, severity, detDuration),
        computedProbPct: branchProb(b, mode, severity),
      })),
    },
  });
}
