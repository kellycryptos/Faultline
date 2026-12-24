import { CascadeBranch, CascadeEntity, ChannelKind, WorkspaceMode } from "./types";

export function branchMetric(
  v: CascadeBranch,
  mode: WorkspaceMode,
  severity: number,
  detDuration: number
): string {
  if (mode === "detonate" && v.metricByDuration) {
    return v.metricByDuration[detDuration] ?? v.metricBase;
  }
  if (v.epistemicClass === "confirmed") {
    return v.metricBase;
  }
  if (severity < 30 && v.metricBest) return v.metricBest;
  if (severity > 70 && v.metricWorst) return v.metricWorst;
  return v.metricBase;
}

export function branchProb(
  v: CascadeBranch,
  mode: WorkspaceMode,
  severity: number
): number {
  if (v.epistemicClass === "confirmed") return 100;
  if (v.epistemicClass === "open_question") return 0;
  if (mode !== "detonate" && v.probRange) {
    const [lo, hi] = v.probRange;
    return Math.round(lo + (severity / 100) * (hi - lo));
  }
  return v.probBase;
}

export function getActiveBranches(
  ent: CascadeEntity | null,
  options: {
    mode: WorkspaceMode;
    severity: number;
    asOfDate: string;
    channels?: Record<string, boolean>;
  }
): CascadeBranch[] {
  if (!ent) return [];
  const isDet = options.mode === "detonate";
  const raw = isDet && ent.detonateVeins ? ent.detonateVeins : ent.veins;

  return raw.filter((v) => {
    if (options.mode === "replay" && v.visibleFrom > options.asOfDate) {
      return false;
    }
    if (
      !isDet &&
      v.kind === "modeled" &&
      typeof v.minSev === "number" &&
      options.severity < v.minSev
    ) {
      return false;
    }
    if (options.channels && v.kind !== "open" && !options.channels[v.kind]) {
      return false;
    }
    return true;
  });
}

export function getEntityKpis(
  ent: CascadeEntity,
  mode: WorkspaceMode,
  severity: number,
  detDuration: number
): Array<{ label: string; val: string }> {
  const isDet = mode === "detonate";
  const dMult = detDuration === 0 ? 0.45 : detDuration === 2 ? 1.85 : 1.0;

  if (ent.id === "woolworths") {
    if (isDet) {
      const sales = Math.round((180 + severity * 3.8) * dMult);
      const trucks = Math.round((18 + severity * 0.52) * dMult);
      return [
        { label: "Simulated Sales Hit", val: `A$${sales}M` },
        { label: "Cold-Chain Idled", val: `${trucks} /day` },
        { label: "Horizon", val: ["24H", "7D", "30D"][detDuration] },
      ];
    }
    const projDrag =
      severity < 30
        ? "A$180M–A$320M"
        : severity > 70
          ? "A$850M–A$1.1B"
          : "A$450M–A$720M";
    const trucks = Math.round(12 + (severity / 100) * 42);
    const skus = Math.round(8 + (severity / 100) * 30);
    return [
      { label: "Confirmed / Q2 Est.", val: severity < 30 ? "A$180M+" : projDrag },
      { label: "Cold-Chain Idled", val: `${trucks} /day` },
      { label: "Linked Basket Drag", val: `${skus} SKUs` },
    ];
  }

  if (ent.id === "yotpo") {
    return [
      { label: "AU Brands Hit", val: "12+ named" },
      { label: "Phish Cascade", val: `${Math.round(56 + (severity / 100) * 30)}%` },
      { label: "Payment Cards", val: "0 Compromised" },
    ];
  }

  if (ent.id === "auspost") {
    return [
      { label: "Physical Delivery", val: "Operational" },
      { label: "Court Order", val: "NSW Injunction" },
      { label: "Scam Pretext", val: `${Math.round(55 + (severity / 100) * 33)}%` },
    ];
  }

  if (ent.id === "home-affairs" || ent.id === "agd") {
    return [
      { label: "Core Systems", val: "Unaffected" },
      { label: "Retail Link", val: "0% Disjoint" },
      { label: "Open Questions", val: `${ent.unknowns.length} active` },
    ];
  }

  if (ent.id === "bunnings") {
    if (isDet) {
      return [
        { label: "Delayed Sites", val: String(Math.round((380 + severity * 10) * dMult)) },
        { label: "Trade Shift", val: `A$${Math.round((12 + severity * 0.4) * dMult)}M` },
        { label: "Horizon", val: ["24H", "7D", "30D"][detDuration] },
      ];
    }
    return [
      { label: "Records Exposed", val: "~70,000" },
      { label: "Stores", val: "Operational" },
      { label: "BEC Risk", val: `${Math.round(26 + (severity / 100) * 38)}%` },
    ];
  }

  if (ent.id === "aldi") {
    return [
      { label: "Customer Data", val: "0 Compromised" },
      { label: "Store Supply", val: "Undisrupted" },
      { label: "Scope", val: "Supplier Portals" },
    ];
  }

  if (ent.id === "nab") {
    if (isDet) {
      return [
        { label: "SME Payroll Lag", val: ["4h", "48h", "5d+"][detDuration] },
        { label: "Deposit Shift", val: `A$${Math.round((110 + severity * 3.5) * dMult)}M` },
        { label: "Horizon", val: ["24H", "7D", "30D"][detDuration] },
      ];
    }
    return [
      { label: "Failover Prob", val: `${Math.round(20 + (severity / 100) * 36)}%` },
      { label: "Data Loss", val: "None" },
      { label: "Status", val: "Recovered" },
    ];
  }

  if (ent.id === "aws-syd") {
    return isDet
      ? [
          { label: "Workloads Hit", val: `${Math.round((190 + severity * 4.2) * dMult)}+` },
          { label: "Failover Load", val: `+${Math.round(35 + severity * 0.5)}%` },
          { label: "Horizon", val: ["24H", "7D", "30D"][detDuration] },
        ]
      : [
          { label: "Region Status", val: "Healthy" },
          { label: "AZs Online", val: "3 / 3" },
          { label: "Mode", val: "Detonate Ready" },
        ];
  }

  if (ent.id === "port-melb") {
    return isDet
      ? [
          {
            label: "TEU Backlog",
            val: `${Math.round((8 + severity * 0.25) * (detDuration === 0 ? 1 : detDuration === 1 ? 4.5 : 14))}k TEU`,
          },
          { label: "Trucks Queued", val: `${Math.round(440 + severity * 12)}/day` },
          { label: "Horizon", val: ["24H", "7D", "30D"][detDuration] },
        ]
      : [
          { label: "Terminal Status", val: "Operational" },
          { label: "Dwell Time", val: "Normal" },
          { label: "Mode", val: "Detonate Ready" },
        ];
  }

  return [
    { label: "Status", val: ent.statusText },
    { label: "Branches", val: String(ent.veins.length) },
    { label: "Scope", val: ent.scope },
  ];
}

export function matchesFootprint(ent: CascadeEntity, tags: string[]): boolean {
  if (!tags.length) return true;
  return ent.footprint.some((t) => tags.includes(t));
}

export function kindColor(kind: ChannelKind): string {
  if (kind === "confirmed") return "#D9535F";
  if (kind === "modeled") return "#D99B38";
  if (kind === "saas") return "#8E72D9";
  if (kind === "money") return "#34A87B";
  return "#7B879C";
}
