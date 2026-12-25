import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { runAutonomousInvestigation } from "@/lib/cascade-engine";

export const dynamic = "force-dynamic";

const InvestigateSchema = z.object({
  entityId: z.string().min(1).max(64).optional(),
  question: z.string().min(5).max(800),
  intent: z.string().min(3).max(80).optional(),
  parentBranchId: z.string().max(64).optional(),
  expandDepth: z.number().int().min(1).max(3).optional(),
  useTelegraphLive: z.boolean().optional(),
});

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = InvestigateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid investigation request", issues: parsed.error.issues.map((i) => i.message) },
        { status: 400 }
      );
    }

    const result = await runAutonomousInvestigation(parsed.data);
    return NextResponse.json(result);
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
  }
}
