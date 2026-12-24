import { NextRequest, NextResponse } from "next/server";
import { runAsxFinancialMiner } from "@/lib/miners/asx-financial";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const ticker = searchParams.get("ticker") || undefined;
  const entity = searchParams.get("entity") || undefined;

  const result = await runAsxFinancialMiner({ ticker, entity });
  return NextResponse.json(result);
}
