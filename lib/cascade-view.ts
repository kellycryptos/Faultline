import {
  CascadeBranch,
  CascadeEntity,
  ChannelKind,
  FootprintPathHit,
  WorkspaceMode,
} from "./types";

export function branchMetric(
  v: CascadeBranch,
  mode: WorkspaceMode,
  severity: number,
  detDuration: number
): string {
  if (mode === "detonate" && v.metricByDuration) {
    const base = v.metricByDuration[detDuration] ?? v.metricBase;
    if (severity < 30 && v.metricBest) return `${base} · ${v.metricBest}`;
    if (severity > 70 && v.metricWorst) return `${base} · ${v.metricWorst}`;
    return base;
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
  severity: number,
  detDuration: number = 1
): number {
  if (v.epistemicClass === "confirmed") return 100;
  if (v.epistemicClass === "open_question") return 0;

  if (mode === "detonate") {
    const durBonus = detDuration === 0 ? -12 : detDuration === 2 ? 12 : 0;
    const sevDelta = Math.round(((severity - 50) / 50) * 16);
    const base = v.probRange
      ? Math.round(v.probRange[0] + (severity / 100) * (v.probRange[1] - v.probRange[0]))
      : v.probBase;
    return Math.max(8, Math.min(98, base + durBonus + sevDelta));
  }

  if (v.probRange) {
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
    detDuration?: number;
    asOfDate: string;
    channels?: Record<string, boolean>;
    maxHop?: number;
  }
): CascadeBranch[] {
  if (!ent) return [];
  const isDet = options.mode === "detonate";
  const detDur = options.detDuration ?? 1;
  const raw = isDet && ent.detonateVeins ? ent.detonateVeins : ent.veins;

  const candidateList = raw.filter((v) => {
    if (options.mode === "replay" && v.visibleFrom > options.asOfDate) {
      return false;
    }
    if (typeof options.maxHop === "number" && v.hop > options.maxHop) {
      return false;
    }
    if (isDet && typeof v.minDur === "number" && detDur < v.minDur) {
      return false;
    }
    if (
      (v.kind === "modeled" || v.epistemicClass === "simulated" || v.epistemicClass === "estimate") &&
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

  // Ensure no child branch renders if its parent was filtered out (preserves tree integrity)
  const keptIds = new Set<string>();
  const sorted = [...candidateList].sort((a, b) => a.hop - b.hop);
  const result: CascadeBranch[] = [];
  for (const v of sorted) {
    if (!v.parent || keptIds.has(v.parent)) {
      keptIds.add(v.id);
      result.push(v);
    }
  }
  return result;
}

export function getBranchLineageIds(
  branches: CascadeBranch[],
  branchId: string | null
): Set<string> {
  const lineage = new Set<string>();
  if (!branchId) return lineage;
  const byId = new Map(branches.map((b) => [b.id, b]));
  let cur: CascadeBranch | undefined = byId.get(branchId);
  let guard = 0;
  while (cur && guard < 20) {
    lineage.add(cur.id);
    cur = cur.parent ? byId.get(cur.parent) : undefined;
    guard++;
  }
  return lineage;
}

export function findIndirectFootprintPaths(
  entities: Record<string, CascadeEntity>,
  query: string,
  options: { mode: WorkspaceMode; severity: number; detDuration: number; asOfDate: string }
): FootprintPathHit[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const hits: FootprintPathHit[] = [];

  for (const ent of Object.values(entities)) {
    const branches = getActiveBranches(ent, options);
    const byId = new Map(branches.map((b) => [b.id, b]));

    const entMatchText = `${ent.name} ${ent.sector} ${ent.sociClass} ${ent.summary} ${ent.footprint.join(" ")}`.toLowerCase();
    if (entMatchText.includes(q)) {
      hits.push({
        entityId: ent.id,
        entityName: ent.name,
        targetName: query.trim(),
        hopDepth: 0,
        pathLabels: [ent.short],
        pathBranchIds: [],
        summary: `Direct exposure at ${ent.name} (${ent.statusText})`,
        exposureType: "direct",
      });
    }

    for (const b of branches) {
      const text = `${b.label} ${b.answerSummary} ${b.sector || ""} ${(b.affectedEntities || []).join(" ")} ${(b.footprintTags || []).join(" ")} ${b.apis.join(" ")}`.toLowerCase();
      if (!text.includes(q)) continue;

      const pathLabels: string[] = [];
      const pathBranchIds: string[] = [];
      let cur: CascadeBranch | undefined = b;
      let guard = 0;
      while (cur && guard < 15) {
        pathLabels.unshift(cur.label);
        pathBranchIds.unshift(cur.id);
        cur = cur.parent ? byId.get(cur.parent) : undefined;
        guard++;
      }
      pathLabels.unshift(ent.short);

      const exposureType: FootprintPathHit["exposureType"] =
        b.kind === "saas"
          ? "indirect_saas"
          : b.kind === "money"
            ? "indirect_economic"
            : /austender|services australia|ato|defence|federal/i.test(text)
              ? "indirect_gov_contract"
              : "indirect_supply";

      hits.push({
        entityId: ent.id,
        entityName: ent.name,
        targetName: query.trim(),
        hopDepth: b.hop,
        pathLabels,
        pathBranchIds,
        summary: b.answerSummary,
        exposureType,
      });
    }
  }

  return hits.sort((a, b) => a.hopDepth - b.hopDepth);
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
      { label: "Federal Buyer", val: "Services AU A$182M" },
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
