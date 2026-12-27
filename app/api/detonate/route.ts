import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCascadeSnapshot } from "@/lib/cascade-engine";
import {
  branchMetric,
  branchProb,
  getActiveBranches,
  getEntityKpis,
} from "@/lib/cascade-view";

export const dynamic = "force-dynamic";

const DetonateSchema = z.object({
  targetId: z.string().min(1).max(64).default("aws-syd"),
  duration: z.enum(["24H", "7D", "30D"]).default("7D"),
  severity: z.number().min(0).max(100).default(50),
  maxHop: z.number().int().min(1).max(8).optional(),
});

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = DetonateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid simulation input", issues: parsed.error.issues.map((i) => i.message) },
        { status: 400 }
      );
    }

    const durIdx = parsed.data.duration === "24H" ? 0 : parsed.data.duration === "30D" ? 2 : 1;
    const snap = getCascadeSnapshot({
      mode: "detonate",
      severity: parsed.data.severity,
      detDuration: durIdx,
      maxHop: parsed.data.maxHop,
    });
    const ent = snap.entities[parsed.data.targetId];
    if (!ent) {
      return NextResponse.json({ error: "Target anchor or entity not found" }, { status: 404 });
    }

    const veins = getActiveBranches(ent, {
      mode: "detonate",
      severity: parsed.data.severity,
      detDuration: durIdx,
      asOfDate: snap.asOf,
      maxHop: parsed.data.maxHop,
    });
    return NextResponse.json({
      simulated: true,
      warning: "SYNTHETIC_DETONATE: Hypothetical disruption projection, not an active incident.",
      target: ent.id,
      name: ent.name,
      duration: parsed.data.duration,
      severity: parsed.data.severity,
      kpis: getEntityKpis(ent, "detonate", parsed.data.severity, durIdx),
      branches: veins.map((v) => ({
        id: v.id,
        hop: v.hop,
        label: v.label,
        verdict: "SIMULATED",
        metric: branchMetric(v, "detonate", parsed.data.severity, durIdx),
        probabilityPct: branchProb(v, "detonate", parsed.data.severity, durIdx),
        assumptions: v.assumptions,
        invalidationConditions: v.invalidationConditions,
      })),
    });
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
  }
}
