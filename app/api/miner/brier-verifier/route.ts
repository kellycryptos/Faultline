import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { verifyClaimAlignment } from "@/lib/miners/brier-verifier";

export const dynamic = "force-dynamic";

const BodySchema = z.object({
  claim: z.string().min(3).max(1000),
  evidenceText: z.string().min(3).max(4000),
  proposedProb: z.number().min(0).max(1).optional(),
});

export async function POST(req: NextRequest) {
  try {
    const raw = await req.json();
    const parsed = BodySchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid request payload", issues: parsed.error.issues.map((i) => i.message) },
        { status: 400 }
      );
    }
    return NextResponse.json(verifyClaimAlignment(parsed.data));
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }
}
