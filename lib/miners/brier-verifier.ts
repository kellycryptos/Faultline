import { FalsifiableClaim } from "../types";

export interface BrierCalibrationRow {
  miner: string;
  resolvedCount: number;
  pendingCount: number;
  brierScore: number | null;
  accuracyPct: number | null;
}

export function computeBrierCalibration(
  claims: FalsifiableClaim[],
  asOfDate?: string
): {
  rows: BrierCalibrationRow[];
  visibleClaims: FalsifiableClaim[];
  overallBrier: number | null;
} {
  const cutoff = asOfDate || "9999-12-31";
  const visibleClaims = claims
    .filter((c) => c.createdDate <= cutoff)
    .map((c) => {
      // Strict Replay isolation: never leak outcomes resolved after asOfDate!
      if (asOfDate && c.resolveDate > asOfDate) {
        return { ...c, actual: null as 0 | 1 | null, resolutionNote: "Pending as of selected replay date." };
      }
      return c;
    });

  const byMiner = new Map<
    string,
    { bSum: number; resolved: number; pending: number; hits: number }
  >();

  let totalBSum = 0;
  let totalResolved = 0;

  for (const c of visibleClaims) {
    const entry = byMiner.get(c.miner) || { bSum: 0, resolved: 0, pending: 0, hits: 0 };
    if (c.actual === 0 || c.actual === 1) {
      const b = Math.pow(c.conf - c.actual, 2);
      entry.bSum += b;
      entry.resolved += 1;
      totalBSum += b;
      totalResolved += 1;
      if ((c.conf >= 0.5 && c.actual === 1) || (c.conf < 0.5 && c.actual === 0)) {
        entry.hits += 1;
      }
    } else {
      entry.pending += 1;
    }
    byMiner.set(c.miner, entry);
  }

  const rows: BrierCalibrationRow[] = Array.from(byMiner.entries())
    .map(([miner, s]) => ({
      miner,
      resolvedCount: s.resolved,
      pendingCount: s.pending,
      brierScore: s.resolved > 0 ? Number((s.bSum / s.resolved).toFixed(3)) : null,
      accuracyPct: s.resolved > 0 ? Math.round((s.hits / s.resolved) * 100) : null,
    }))
    .sort((a, b) => (a.brierScore ?? 99) - (b.brierScore ?? 99));

  return {
    rows,
    visibleClaims,
    overallBrier: totalResolved > 0 ? Number((totalBSum / totalResolved).toFixed(3)) : null,
  };
}

export function verifyClaimAlignment(params: {
  claim: string;
  evidenceText: string;
  proposedProb?: number;
}) {
  const claimLower = params.claim.toLowerCase();
  const evLower = params.evidenceText.toLowerCase();
  const mentionsDisjoint =
    /no shared ioc|disjoint|not linked|zero evidence|unconfirmed|opportunistic/i.test(evLower);
  const claimsCausalLink =
    /linked to|same actor|caused by|coordinated|proves/i.test(claimLower);

  const correlationBlocked = claimsCausalLink && mentionsDisjoint;
  const calibratedProb = correlationBlocked
    ? 0.05
    : Math.max(0.05, Math.min(0.95, params.proposedProb ?? 0.65));

  return {
    miner: "cascade-brier-claim-verifier",
    intent: "FACT_CHECK_GENERAL",
    verdict: correlationBlocked
      ? "FALSIFIED_OR_UNSUPPORTED_LINK"
      : mentionsDisjoint
      ? "UNCERTAIN_OR_OPEN"
      : "CORROBORATED",
    calibratedProbability: Number(calibratedProb.toFixed(2)),
    antiCorrelationGateTriggered: correlationBlocked,
    rationale: correlationBlocked
      ? "Independent verification blocked unsupported causal claim: simultaneous reporting or shared infrastructure without shared IOCs cannot establish attribution."
      : "Claim evaluated against primary evidence without unsupported causal leap.",
    checkedAt: new Date().toISOString(),
  };
}
