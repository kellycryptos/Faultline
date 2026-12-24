import { NextRequest, NextResponse } from "next/server";
import { getCascadeSnapshot } from "@/lib/cascade-engine";
import { fetchTelegraphLeaderboard } from "@/lib/telegraph-client";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const asOf = searchParams.get("asOf") || undefined;
  const snap = getCascadeSnapshot({
    mode: asOf ? "replay" : "live",
    asOf: asOf || "2026-12-23",
  });
  const leaderboard = await fetchTelegraphLeaderboard("WEB_SEARCH_GENERAL");

  return NextResponse.json({
    asOf: asOf || "2026-12-23",
    calibration: snap.calibration,
    telegraphEpoch: leaderboard?.epoch ?? null,
    telegraphTopMiners: leaderboard?.intents?.WEB_SEARCH_GENERAL ?? [],
  });
}
