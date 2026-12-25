import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCascadeSnapshot } from "@/lib/cascade-engine";
import { findIndirectFootprintPaths, matchesFootprint } from "@/lib/cascade-view";

export const dynamic = "force-dynamic";

const FootprintSchema = z.object({
  tags: z.array(z.string()).default([]),
  organization: z.string().max(120).optional(),
  query: z.string().max(120).optional(),
  states: z.array(z.string()).optional(),
  vendors: z.array(z.string()).optional(),
});

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = FootprintSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid footprint query" }, { status: 400 });
    }

    const snap = getCascadeSnapshot({ mode: "live", footprint: parsed.data.tags });
    const vendorsLower = (parsed.data.vendors || []).map((v) => v.toLowerCase());
    const statesUpper = (parsed.data.states || []).map((s) => s.toUpperCase());

    const exposures = Object.values(snap.entities)
      .filter((e) => {
        const tagMatch = matchesFootprint(e, parsed.data.tags);
        const stateMatch =
          statesUpper.length === 0 ||
          e.affectedStates.some((st) => statesUpper.includes(st));
        const vendorMatch =
          vendorsLower.length === 0 ||
          vendorsLower.some((v) =>
            `${e.name} ${e.summary} ${e.sector}`.toLowerCase().includes(v)
          );
        return tagMatch && (parsed.data.tags.length > 0 || stateMatch || vendorMatch);
      })
      .map((e) => ({
        id: e.id,
        name: e.name,
        type: e.type,
        sector: e.sector,
        sociClassification: `${e.sociClass} · ${e.sociTier}`,
        statusText: e.statusText,
        affectedStates: e.affectedStates,
        affectedServices: e.affectedServices,
        recoveredServices: e.recoveredServices,
        unknowns: e.unknowns,
      }));

    const searchTarget = parsed.data.query || parsed.data.organization || "";
    const indirectPaths = searchTarget
      ? findIndirectFootprintPaths(snap.entities, searchTarget, {
          mode: "live",
          severity: 50,
          detDuration: 1,
          asOfDate: snap.asOf,
        })
      : [];

    return NextResponse.json({
      organization: parsed.data.organization || "Enterprise / Gov Profile",
      activeTags: parsed.data.tags,
      matchedCount: exposures.length,
      exposures,
      indirectPaths,
      whatChanged: snap.whatChanged.filter((w) =>
        exposures.some((e) => e.id === w.entityId)
      ),
    });
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }
}
