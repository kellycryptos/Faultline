import React from "react";
import { CascadeDesk } from "@/components/CascadeDesk";
import { getCascadeSnapshot } from "@/lib/cascade-engine";
import { getTelegraphConfig } from "@/lib/telegraph-client";

export const dynamic = "force-dynamic";

export default function HomePage() {
  const snap = getCascadeSnapshot({ mode: "live", severity: 50, asOf: "2026-12-23" });
  const tgReady = Boolean(getTelegraphConfig().apiKey);

  return (
    <CascadeDesk
      initial={{
        entities: snap.entities,
        claims: snap.calibration.visibleClaims,
        calibrationRows: snap.calibration.rows,
        overallBrier: snap.calibration.overallBrier,
        whatChanged: snap.whatChanged,
        stream: snap.stream,
        telegraphReady: tgReady,
      }}
    />
  );
}
