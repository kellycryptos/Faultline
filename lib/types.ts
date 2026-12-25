export type WorkspaceMode = "live" | "detonate" | "replay";

export type ChannelKind = "confirmed" | "modeled" | "saas" | "money" | "open";

export type EpistemicClass =
  | "confirmed"
  | "verified_model"
  | "estimate"
  | "simulated"
  | "open_question";

export type VerdictLabel =
  | "CONFIRMED"
  | "VERIFIED MODEL"
  | "ESTIMATE"
  | "SIMULATED"
  | "OPEN QUESTION";

export type EvidenceReliability = "high" | "moderate" | "limited" | "unverified";

export interface TraceStep {
  ok: boolean;
  text: string;
  ts: string;
  source?: string;
}

export interface RuntimeProvenance {
  mode: "telegraph-live" | "cascade-miner" | "public-api" | "verified-baseline";
  intent?: string;
  minerId?: string;
  minerSlug?: string;
  minerName?: string;
  signalHash?: string;
  receiptHash?: string;
  costUsd?: number;
  durationMs?: number;
  queriedAt: string;
}

export interface CascadeBranch {
  id: string;
  hop: number;
  parent: string | null;
  kind: ChannelKind;
  epistemicClass: EpistemicClass;
  visibleFrom: string; // YYYY-MM-DD for strict Replay isolation
  minSev?: number;
  minDur?: number; // 0=24H, 1=7D, 2=30D for Detonate horizon expansion
  sector?: string;
  affectedEntities?: string[];
  footprintTags?: string[];
  label: string;
  coords: [number, number]; // [lng, lat]
  metricBase: string;
  metricBest?: string;
  metricWorst?: string;
  metricByDuration?: [string, string, string]; // 24H, 7D, 30D
  /** Event probability (0..100). Null when historical confirmed fact or unresolved without numeric prior. */
  probBase: number;
  probRange?: [number, number]; // [best, worst] for modeled projections
  reliability: EvidenceReliability;
  verdict: VerdictLabel;
  consensus: string;
  brier: number;
  model: string;
  apis: string[];
  evalEngine: string;
  ask: string;
  answerSummary: string;
  timeHorizon: string;
  assumptions: string[];
  invalidationConditions: string[];
  unresolvedQuestions: string[];
  followUpSuggestions?: string[];
  trace: TraceStep[];
  provenance: RuntimeProvenance;
}

export interface FollowTheMoneyProfile {
  directLossEstimate: string;
  marketReaction?: string;
  asxTicker?: string;
  displacedDemandFlows: Array<{
    target: string;
    estimatedShift: string;
    confidence: "confirmed" | "modeled" | "estimate";
    caveat: string;
  }>;
  supplierCustomerExposure: string;
  historicalBenchmark: string;
}

export interface CascadeEntity {
  id: string;
  name: string;
  short: string;
  type: "incident" | "anchor";
  firstSeen: string; // YYYY-MM-DD
  dateLabel: string;
  coords: [number, number];
  sector: string;
  scope: string;
  sociClass: string;
  sociTier: string;
  status: ChannelKind;
  statusText: string;
  footprint: string[];
  affectedStates: string[];
  stableStates: string[];
  recoveredServices: string[];
  affectedServices: string[];
  unknowns: string[];
  evidenceGate?: string;
  summary: string;
  money?: FollowTheMoneyProfile;
  veins: CascadeBranch[];
  detonateVeins?: CascadeBranch[];
}

export interface FalsifiableClaim {
  id: string;
  entityId: string;
  miner: string;
  minerSlug?: string;
  text: string;
  conf: number; // 0..1 predicted probability
  createdDate: string; // YYYY-MM-DD
  resolveDate: string; // YYYY-MM-DD
  actual: 0 | 1 | null; // null = unresolved / pending
  resolutionNote?: string;
}

export interface WhatChangedEntry {
  id: string;
  ts: string;
  entityId: string;
  entityName: string;
  changeType:
    | "new_finding"
    | "probability_revised"
    | "follow_up_generated"
    | "claim_resolved"
    | "service_recovered";
  summary: string;
  whyItMatters: string;
  previousValue?: string;
  newValue?: string;
  triggeredFollowUp?: string;
  provenance: RuntimeProvenance;
}

export interface SignalStreamItem {
  id: string;
  ts: string;
  ent: string;
  prob: number;
  verdict: VerdictLabel;
  cls: string;
  model: string;
  apis: string[];
  consensus: string;
  ask: string;
  answerSummary?: string;
  derivedFollowUp?: string;
  trace: TraceStep[];
  provenance: RuntimeProvenance;
}

export interface WebhookSubscription {
  id: string;
  url: string;
  label: string;
  footprintFilter: string[];
  createdAt: string;
  lastTriggeredAt?: string;
  lastStatus?: number;
}

export interface WebhookDeliveryLog {
  id: string;
  subscriptionId: string;
  url: string;
  event: string;
  deliveredAt: string;
  ok: boolean;
  statusCode?: number;
  payloadSummary: string;
}

export interface FootprintPathHit {
  entityId: string;
  entityName: string;
  targetName: string;
  hopDepth: number;
  pathLabels: string[];
  pathBranchIds: string[];
  summary: string;
  exposureType: "direct" | "indirect_supply" | "indirect_saas" | "indirect_economic" | "indirect_gov_contract";
}

export interface FootprintProfile {
  tags: string[];
  organization?: string;
  sectors?: string[];
  states?: string[];
  vendors?: string[];
}

export interface ReplayStep {
  date: string;
  label: string;
  note: string;
}
