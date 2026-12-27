import { NextRequest, NextResponse } from "next/server";
import { getCascadeSnapshot } from "@/lib/cascade-engine";
import {
  branchMetric,
  branchProb,
  getActiveBranches,
  getEntityKpis,
} from "@/lib/cascade-view";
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
  const rawMaxHop = searchParams.get("maxHop");
  const maxHop = rawMaxHop ? Number(rawMaxHop) : undefined;
  const asOf = searchParams.get("asOf") || "2026-12-23";

  const snapshot = getCascadeSnapshot({ mode, severity, detDuration, asOf, maxHop });
  const entity = snapshot.entities[id];
  if (!entity) {
    return NextResponse.json({ error: "Incident or anchor not found" }, { status: 404 });
  }

  const branches = getActiveBranches(entity, {
    mode,
    severity,
    detDuration,
    asOfDate: asOf,
    maxHop,
  });
  return NextResponse.json({
    asOf,
    mode,
    severity,
    detDuration,
    entity: {
      ...entity,
      kpis: getEntityKpis(entity, mode, severity, detDuration),
      branches: branches.map((b) => ({
        ...b,
        computedMetric: branchMetric(b, mode, severity, detDuration),
        computedProbPct: branchProb(b, mode, severity, detDuration),
      })),
    },
  });
}
