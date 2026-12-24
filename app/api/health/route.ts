import { NextResponse } from "next/server";
import { getPlatformHealth } from "@/lib/cascade-engine";

export const dynamic = "force-dynamic";

export async function GET() {
  const health = await getPlatformHealth();
  return NextResponse.json(health);
}
