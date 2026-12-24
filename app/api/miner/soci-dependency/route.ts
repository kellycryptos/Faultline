import { NextRequest, NextResponse } from "next/server";
import { runSociDependencyMiner } from "@/lib/miners/soci-dependency";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const organization = searchParams.get("organization") || undefined;
  const domain = searchParams.get("domain") || undefined;

  const result = await runSociDependencyMiner({ organization, domain });
  return NextResponse.json(result);
}
