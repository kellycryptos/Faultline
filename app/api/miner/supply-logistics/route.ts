import { NextRequest, NextResponse } from "next/server";
import { runSupplyLogisticsMiner } from "@/lib/miners/supply-logistics";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const node = searchParams.get("node") || undefined;
  const durationHours = searchParams.get("durationHours")
    ? Number(searchParams.get("durationHours"))
    : undefined;
  const severity = searchParams.get("severity")
    ? Number(searchParams.get("severity"))
    : undefined;

  const result = await runSupplyLogisticsMiner({ node, durationHours, severity });
  return NextResponse.json(result);
}
