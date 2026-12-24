import { NextRequest, NextResponse } from "next/server";
import { runCyberAdvisoryMiner } from "@/lib/miners/cyber-advisory";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const entity = searchParams.get("entity") || undefined;
  const query = searchParams.get("query") || undefined;
  const cveId = searchParams.get("cveId") || undefined;

  const result = await runCyberAdvisoryMiner({ entity, query, cveId });
  return NextResponse.json(result);
}
