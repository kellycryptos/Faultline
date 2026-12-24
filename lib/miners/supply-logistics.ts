export interface SupplyLogisticsQuery {
  node?: string;
  durationHours?: number;
  severity?: number;
}

export interface SupplyLogisticsResult {
  miner: string;
  intent: string;
  node: string;
  durationHours: number;
  severity: number;
  quantifiedImpact: {
    affectedMovementsPerDay: number;
    shelfBufferHours: number;
    linkedSkuDrag: number;
    teuBacklogEstimate: number | null;
    diversionPorts: string[];
  };
  assumptions: string[];
  invalidationConditions: string[];
  uncertaintyNote: string;
  checkedAt: string;
}

export async function runSupplyLogisticsMiner(
  input: SupplyLogisticsQuery
): Promise<SupplyLogisticsResult> {
  const node = (input.node || "SE-QLD Horticulture & Brisbane DC").trim();
  const durationHours = Math.max(1, Math.min(720, Number(input.durationHours ?? 168)));
  const severity = Math.max(0, Math.min(100, Number(input.severity ?? 50)));
  const isPort = /melbourne|port|botany|bass/i.test(node);
  const sevScale = 0.5 + (severity / 100) * 1.1;
  const durScale = durationHours <= 24 ? 0.45 : durationHours <= 168 ? 1.0 : 1.75;

  return {
    miner: "cascade-au-supply-logistics",
    intent: "LIVE_PORT_CONGESTION_GENERAL",
    node,
    durationHours,
    severity,
    quantifiedImpact: {
      affectedMovementsPerDay: isPort
        ? Math.round((440 + severity * 12) * durScale)
        : Math.round((12 + (severity / 100) * 42) * durScale),
      shelfBufferHours: isPort ? 72 : 60,
      linkedSkuDrag: isPort ? 0 : Math.round((6 + (severity / 100) * 32) * sevScale),
      teuBacklogEstimate: isPort
        ? Math.round((8000 + severity * 250) * (durationHours <= 24 ? 1 : durationHours <= 168 ? 4.5 : 14))
        : null,
      diversionPorts: isPort
        ? ["Port Botany (NSW)", "Port of Brisbane (QLD)"]
        : ["Direct-to-Store Dairy/Egg Bypass", "Coles / Independent Grocers"],
    },
    assumptions: [
      isPort
        ? "Calibrated on 2023 DP World Australia container terminal cyber shutdown dwell curves."
        : "Assumes automated warehouse picking remains constrained while dairy/eggs/poultry use direct-to-store bypass.",
      "Assumes secondary carrier absorption absorbs ~15–20% of displaced volume.",
    ],
    invalidationConditions: [
      isPort
        ? "Terminal Gate/TOS manual paper fallback restores >60% container turns within 48h."
        : "Direct-to-store bypass extended to short-shelf-life horticulture/berries.",
    ],
    uncertaintyNote:
      "Structural estimate derived from ABS Freight I/O ratios and historical disruption benchmarks; not live private carrier telemetry.",
    checkedAt: new Date().toISOString(),
  };
}
