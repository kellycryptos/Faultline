import crypto from "node:crypto";
import {
  INITIAL_CLAIMS,
  INITIAL_ENTITIES,
  INITIAL_STREAM,
  INITIAL_WHAT_CHANGED,
} from "./cascade-data";
import {
  CascadeBranch,
  CascadeEntity,
  FalsifiableClaim,
  SignalStreamItem,
  WhatChangedEntry,
  WorkspaceMode,
} from "./types";
import { askTelegraph, fetchTelegraphHealth } from "./telegraph-client";
import { runCyberAdvisoryMiner } from "./miners/cyber-advisory";
import { runAsxFinancialMiner } from "./miners/asx-financial";
import { runSociDependencyMiner } from "./miners/soci-dependency";
import { runSupplyLogisticsMiner } from "./miners/supply-logistics";
import { computeBrierCalibration, verifyClaimAlignment } from "./miners/brier-verifier";
import { dispatchWebhooks } from "./webhooks";
import { branchProb, getActiveBranches, matchesFootprint } from "./cascade-view";

function cloneEntities(src: Record<string, CascadeEntity>): Record<string, CascadeEntity> {
  return JSON.parse(JSON.stringify(src));
}

const store = {
  entities: cloneEntities(INITIAL_ENTITIES),
  claims: [...INITIAL_CLAIMS],
  whatChanged: [...INITIAL_WHAT_CHANGED],
  stream: [...INITIAL_STREAM],
  pendingQuestions: [
    {
      entityId: "woolworths",
      question:
        "Are Coles and independent grocers absorbing displaced Woolworths fresh produce & strawberry supply without pre-Christmas bottlenecks?",
      intent: "WEB_SEARCH_GENERAL",
    },
    {
      entityId: "auspost",
      question:
        "Have NSW Supreme Court interim injunctions stopped dark-web distribution of Australia Post consignment records?",
      intent: "NEWS_SEARCH_GENERAL",
    },
    {
      entityId: "home-affairs",
      question:
        "Has the Australian Signals Directorate (ASD) or Home Affairs published any update on whether non-core portal form data was exfiltrated?",
      intent: "WEB_SEARCH_GENERAL",
    },
    {
      entityId: "yotpo",
      question:
        "Have additional Australian eCommerce merchants disclosed exposure from the December 10 Yotpo breach?",
      intent: "NEWS_SEARCH_GENERAL",
    },
  ],
  tickCount: 0,
  lastTickAt: "2026-12-23T07:33:56Z",
};

export function getCascadeSnapshot(params?: {
  mode?: WorkspaceMode;
  severity?: number;
  detDuration?: number;
  asOf?: string;
  footprint?: string[];
  selectedEntityId?: string;
}) {
  const mode: WorkspaceMode = params?.mode || "live";
  const severity = Math.max(0, Math.min(100, Number(params?.severity ?? 50)));
  const detDuration = Math.max(0, Math.min(2, Number(params?.detDuration ?? 1)));
  const asOf = params?.asOf || "2026-12-23";
  const footprint = params?.footprint || [];

  const filteredEntities: Record<string, CascadeEntity> = {};
  for (const [id, ent] of Object.entries(store.entities)) {
    if (mode === "replay" && ent.type === "incident" && ent.firstSeen > asOf) {
      continue;
    }
    const activeVeins = getActiveBranches(ent, {
      mode,
      severity,
      asOfDate: asOf,
    });
    const asOfDay = Number(asOf.slice(8, 10));
    const displayDateLabel =
      mode === "replay" && ent.type === "incident" && asOf < "2026-12-23"
        ? `As of Dec ${asOfDay}`
        : ent.dateLabel;
    filteredEntities[id] = {
      ...ent,
      dateLabel: displayDateLabel,
      veins: mode === "detonate" ? ent.veins : activeVeins,
      detonateVeins: mode === "detonate" ? activeVeins : ent.detonateVeins,
    };
  }

  const calibration = computeBrierCalibration(
    store.claims,
    mode === "replay" ? asOf : undefined
  );

  const visibleStream =
    mode === "replay"
      ? store.stream.filter((s) => s.provenance.queriedAt.slice(0, 10) <= asOf)
      : store.stream;

  const visibleChanges =
    mode === "replay"
      ? store.whatChanged.filter((w) => w.provenance.queriedAt.slice(0, 10) <= asOf)
      : store.whatChanged;

  const matchedEntities = Object.values(filteredEntities).filter((e) =>
    matchesFootprint(e, footprint)
  );

  return {
    asOf,
    mode,
    severity,
    detDuration,
    ciIsacLevel: asOf >= "2026-12-18" ? "HIGH (Dec 18)" : "ELEVATED",
    entities: filteredEntities,
    matchedEntityCount: matchedEntities.length,
    calibration,
    whatChanged: visibleChanges.slice(0, 12),
    stream: visibleStream.slice(0, 20),
    pendingQuestions: store.pendingQuestions,
    tickCount: store.tickCount,
    lastTickAt: store.lastTickAt,
  };
}

function summarizeTelegraphResult(raw: unknown): string {
  if (!raw) return "";
  if (typeof raw === "string") return raw.slice(0, 320);
  if (typeof raw === "object") {
    const obj = raw as Record<string, unknown>;
    if (typeof obj.answer === "string" && obj.answer.trim()) return obj.answer.slice(0, 360);
    if (typeof obj.brief === "string" && obj.brief.trim()) return obj.brief.slice(0, 320);
    if (Array.isArray(obj.articles) && obj.articles.length > 0) {
      const top = obj.articles[0] as Record<string, unknown>;
      return `${top.title || ""} (${top.source || "Source"})`.slice(0, 320);
    }
    return JSON.stringify(obj).slice(0, 320);
  }
  return String(raw).slice(0, 320);
}

export async function runAutonomousInvestigation(input?: {
  entityId?: string;
  question?: string;
  intent?: string;
  useTelegraphLive?: boolean;
}) {
  const nextQueued =
    !input?.question && store.pendingQuestions.length > 0
      ? store.pendingQuestions.shift()!
      : null;

  const entityId = input?.entityId || nextQueued?.entityId || "woolworths";
  const ent = store.entities[entityId] || store.entities.woolworths;
  const question =
    input?.question?.trim() ||
    nextQueued?.question ||
    `Latest verified operational and financial cascade status for ${ent.name} in Australia (December 2026)`;
  const intent = input?.intent || nextQueued?.intent || "WEB_SEARCH_GENERAL";

  const now = new Date();
  const hhmm = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
  const tsLabel = `Dec ${now.getDate()} · ${hhmm}`;
  const isoNow = now.toISOString();

  // 1. Run Telegraph LIS/Engine ask + relevant Cascade Specialist Miners concurrently
  const shouldCallTelegraph = input?.useTelegraphLive !== false;
  const [telegraphRes, advisoryRes, asxRes, sociRes, supplyRes] = await Promise.all([
    shouldCallTelegraph
      ? askTelegraph({
          intent,
          params: { query: question },
          query: question,
          maxBudgetUsd: 0.03,
          timeoutMs: 14_000,
        })
      : Promise.resolve(null),
    runCyberAdvisoryMiner({ entity: ent.name, query: question }),
    runAsxFinancialMiner({ entity: ent.name }),
    runSociDependencyMiner({ organization: ent.id }),
    runSupplyLogisticsMiner({ node: ent.name, severity: 55, durationHours: 168 }),
  ]);

  // 2. Synthesize retrieved evidence
  const telegraphSummary =
    telegraphRes && telegraphRes.ok
      ? summarizeTelegraphResult(telegraphRes.rawResult || telegraphRes.answer)
      : "";

  const headlineSnippet =
    advisoryRes.headlines.length > 0
      ? `AU RSS (${advisoryRes.headlines[0].source}): ${advisoryRes.headlines[0].title}`
      : advisoryRes.verifiedFacts[0];

  const evidenceSummary = [
    telegraphSummary ? `Telegraph: ${telegraphSummary}` : null,
    headlineSnippet,
    ent.money?.asxTicker
      ? `${asxRes.ticker}: A$${asxRes.latestPrice ?? "N/A"} (${asxRes.drawdownPct ?? 0}% vs 30d peak; ${asxRes.sourceMode})`
      : null,
  ]
    .filter(Boolean)
    .join(" | ");

  // 3. Independent Verification & Anti-Correlation Gate
  const verification = verifyClaimAlignment({
    claim: question,
    evidenceText: `${evidenceSummary} ${ent.evidenceGate || ""}`,
    proposedProb: ent.id === "home-affairs" || ent.id === "agd" ? 0.05 : 0.72,
  });

  const derivedProb =
    verification.antiCorrelationGateTriggered || ent.id === "home-affairs"
      ? 0
      : Math.round(verification.calibratedProbability * 100);

  // 4. Autonomously derive next follow-up question from findings & uncertainties
  const derivedFollowUp =
    ent.unknowns[0]
      ? `Investigate unresolved question for ${ent.short}: ${ent.unknowns[0]}`
      : `Monitor ${ent.short} secondary supplier & SOCI ${ent.sociClass} dependencies for status changes.`;

  if (store.pendingQuestions.length < 8) {
    store.pendingQuestions.push({
      entityId: ent.id,
      question: derivedFollowUp,
      intent: ent.id === "woolworths" ? "NEWS_SEARCH_GENERAL" : "WEB_SEARCH_GENERAL",
    });
  }

  const provenance = {
    mode:
      telegraphRes && telegraphRes.ok
        ? ("telegraph-live" as const)
        : ("cascade-miner" as const),
    intent: telegraphRes?.intent || intent,
    minerId: telegraphRes?.minerId,
    minerSlug: telegraphRes?.minerSlug || "cascade-au-cyber-advisory",
    minerName:
      telegraphRes?.minerName || "Cascade Specialist Miners + Verifier",
    signalHash: telegraphRes?.signalHash,
    receiptHash: telegraphRes?.receiptHash,
    costUsd: telegraphRes?.costUsd ?? 0,
    durationMs: telegraphRes?.durationMs,
    queriedAt: isoNow,
  };

  const rawMinerLabel = telegraphRes?.minerName || telegraphRes?.minerSlug || "LIS";
  const telegraphChipLabel = /^telegraph\b/i.test(rawMinerLabel)
    ? rawMinerLabel
    : `Telegraph ${rawMinerLabel}`;

  const apis = [
    ...(telegraphRes?.ok ? [telegraphChipLabel] : []),
    advisoryRes.sourceMode === "live-rss-nvd" ? "Google News AU RSS" : "AU Advisory Baseline",
    asxRes.sourceMode === "live-yahoo-asx" ? `Yahoo ASX (${asxRes.ticker})` : "ASX Snapshot",
    `SOCI (${sociRes.observedInfrastructure.sourceMode})`,
  ];

  const trace = [
    {
      ok: Boolean(telegraphRes?.ok || advisoryRes.headlines.length > 0),
      text: telegraphRes?.ok
        ? `${telegraphChipLabel} (id ${telegraphRes.minerId || "?"}) answered in ${telegraphRes.durationMs}ms ($${telegraphRes.costUsd.toFixed(2)}).`
        : `Telegraph live route unavailable or sandbox mode; executed Cascade Specialist Miners (${advisoryRes.sourceMode}).`,
      ts: hhmm,
    },
    {
      ok: !verification.antiCorrelationGateTriggered,
      text: verification.rationale,
      ts: hhmm,
    },
    {
      ok: true,
      text: `Autonomous follow-up queued: "${derivedFollowUp}"`,
      ts: hhmm,
    },
  ];

  // 5. Update entity branch or append newly discovered branch if custom investigation
  const isCustomOrNew = Boolean(input?.question);
  const existingTarget = ent.veins.find((v) => v.kind === "modeled" || v.kind === "money");
  let prevVal = "";
  let newVal = "";

  if (isCustomOrNew) {
    const newBranch: CascadeBranch = {
      id: `inv-${crypto.randomBytes(3).toString("hex")}`,
      hop: 2,
      parent: ent.veins[0]?.id || null,
      kind: verification.antiCorrelationGateTriggered ? "open" : "modeled",
      epistemicClass: verification.antiCorrelationGateTriggered
        ? "open_question"
        : "verified_model",
      visibleFrom: isoNow.slice(0, 10),
      label: question.length > 34 ? `${question.slice(0, 34)}…` : question,
      coords: [ent.coords[0] + (Math.random() - 0.5) * 3.2, ent.coords[1] + (Math.random() - 0.5) * 2.4],
      metricBase:
        verification.antiCorrelationGateTriggered
          ? "0% Disjoint"
          : `${derivedProb}% Signal`,
      probBase: derivedProb,
      probRange: [Math.max(10, derivedProb - 15), Math.min(92, derivedProb + 12)],
      reliability: telegraphRes?.ok ? "high" : "moderate",
      verdict: verification.antiCorrelationGateTriggered ? "OPEN QUESTION" : "VERIFIED MODEL",
      consensus: telegraphRes?.ok ? "Telegraph + Verifier" : "Cascade Miners + Verifier",
      brier: 0.065,
      model: provenance.minerName || "cascade-au-cyber-advisory",
      apis,
      evalEngine: "Independent Verifier + Anti-Correlation Gate",
      ask: question,
      answerSummary: evidenceSummary || verification.rationale,
      timeHorizon: "14–30 days",
      assumptions: [
        "Derived from latest public advisories, ASX feeds, and Telegraph queries.",
      ],
      invalidationConditions: [
        "Superseded by formal ASX, ACSC, or OAIC primary disclosure.",
      ],
      unresolvedQuestions: [derivedFollowUp],
      followUpSuggestions: [derivedFollowUp],
      trace,
      provenance,
    };
    ent.veins.push(newBranch);
    prevVal = "No prior branch";
    newVal = `${newBranch.label} (${derivedProb}% PROB)`;
  } else if (existingTarget) {
    const oldP = branchProb(existingTarget, "live", 50);
    const nextP =
      existingTarget.epistemicClass === "open_question"
        ? 0
        : Math.max(15, Math.min(92, oldP + (telegraphRes?.ok ? 2 : 1)));
    prevVal = `${existingTarget.label}: ${oldP}%`;
    newVal = `${existingTarget.label}: ${nextP}%`;
    existingTarget.probBase = nextP;
    if (existingTarget.probRange) {
      existingTarget.probRange = [
        Math.max(10, existingTarget.probRange[0]),
        Math.min(95, Math.max(nextP + 8, existingTarget.probRange[1])),
      ];
    }
    existingTarget.trace = [...existingTarget.trace.slice(-2), ...trace];
    existingTarget.provenance = provenance;
    if (telegraphSummary) {
      existingTarget.answerSummary = `${existingTarget.answerSummary} [Update ${hhmm}: ${telegraphSummary}]`;
    }
  }

  // 6. Log What Changed & Signal Stream & Dispatch Webhooks
  const changeEntry: WhatChangedEntry = {
    id: `wc-${crypto.randomBytes(4).toString("hex")}`,
    ts: tsLabel,
    entityId: ent.id,
    entityName: ent.name,
    changeType: isCustomOrNew ? "new_finding" : "follow_up_generated",
    summary: isCustomOrNew
      ? `Investigated "${question.slice(0, 80)}" → ${derivedProb}% PROB`
      : `Signal Tick verified ${ent.short} via ${provenance.minerName}`,
    whyItMatters: evidenceSummary.slice(0, 220) || verification.rationale,
    previousValue: prevVal,
    newValue: newVal,
    triggeredFollowUp: derivedFollowUp,
    provenance,
  };
  store.whatChanged.unshift(changeEntry);
  if (store.whatChanged.length > 30) store.whatChanged.length = 30;

  const streamItem: SignalStreamItem = {
    id: `st-${crypto.randomBytes(4).toString("hex")}`,
    ts: tsLabel,
    ent: ent.id,
    prob: derivedProb,
    verdict: verification.antiCorrelationGateTriggered ? "OPEN QUESTION" : "VERIFIED MODEL",
    cls: verification.antiCorrelationGateTriggered ? "b-open" : "b-modeled",
    model: provenance.minerName || "Telegraph LIS",
    apis,
    consensus: telegraphRes?.ok ? "Telegraph + Verifier" : "Cascade Miners",
    ask: question,
    answerSummary: evidenceSummary || verification.rationale,
    derivedFollowUp,
    trace,
    provenance,
  };
  store.stream.unshift(streamItem);
  if (store.stream.length > 30) store.stream.length = 30;

  store.tickCount += 1;
  store.lastTickAt = isoNow;

  const webhookDeliveries = await dispatchWebhooks({
    type: isCustomOrNew ? "cascade.investigation.completed" : "cascade.signal_tick.verified",
    entityId: ent.id,
    footprint: ent.footprint,
    summary: changeEntry.summary,
    payload: {
      entityId: ent.id,
      entityName: ent.name,
      probability: derivedProb / 100,
      verdict: streamItem.verdict,
      change: changeEntry,
      provenance,
    },
  });

  return {
    ok: true,
    entityId: ent.id,
    streamItem,
    whatChanged: changeEntry,
    derivedFollowUp,
    supplyModelSnapshot: supplyRes.quantifiedImpact,
    asxSnapshot: asxRes,
    webhookDeliveries,
  };
}

export async function getPlatformHealth() {
  const tg = await fetchTelegraphHealth();
  return {
    status: "ok",
    platform: "Faultline (powered by Telegraph Protocol)",
    telegraph: tg,
    mode: tg.apiConfigured ? "telegraph-live-ready" : "zero-config-sandbox",
    specialistMiners: [
      "cascade-au-cyber-advisory",
      "cascade-asx-financial-impact",
      "cascade-au-soci-dependency",
      "cascade-au-supply-logistics",
      "cascade-brier-claim-verifier",
    ],
    incidentCount: Object.values(store.entities).filter((e) => e.type === "incident").length,
    anchorCount: Object.values(store.entities).filter((e) => e.type === "anchor").length,
    tickCount: store.tickCount,
    lastTickAt: store.lastTickAt,
    timestamp: new Date().toISOString(),
  };
}
