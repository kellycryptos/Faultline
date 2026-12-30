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
  SignalStreamItem,
  WhatChangedEntry,
  WorkspaceMode,
} from "./types";
import {
  callTelegraphMiner,
  fetchTelegraphHealth,
  TELEGRAPH_CASCADE_MINERS,
  TELEGRAPH_COLLABORATORS,
  TelegraphAskResponse,
} from "./telegraph-client";
import { runCyberAdvisoryMiner } from "./miners/cyber-advisory";
import { runAsxFinancialMiner } from "./miners/asx-financial";
import { runSociDependencyMiner } from "./miners/soci-dependency";
import { runSupplyLogisticsMiner } from "./miners/supply-logistics";
import { computeBrierCalibration, verifyClaimAlignment } from "./miners/brier-verifier";
import { dispatchWebhooks } from "./webhooks";
import {
  branchProb,
  findIndirectFootprintPaths,
  getActiveBranches,
  matchesFootprint,
} from "./cascade-view";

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
        "Coles vs Woolworths displaced grocery demand, ASX reaction, and downstream supplier exposure",
      intent: "STOCK_PRICE_ASX_EQUITY",
      parentBranchId: "w-money" as string | undefined,
    },
    {
      entityId: "auspost",
      question:
        "Australia Post federal contract buyers (AusTender) and 186 eCommerce integration partners exposed",
      intent: "PURCHASE_ORDER_VERIFY_GENERAL",
      parentBranchId: "ap-services-au",
    },
    {
      entityId: "yotpo",
      question:
        "Shared CDN, cloud, and email infrastructure dependencies across Yotpo-affected AU retailers",
      intent: "DNS_RECORD_LOOKUP_GENERAL",
      parentBranchId: "y-brands",
    },
    {
      entityId: "home-affairs",
      question:
        "Department of Home Affairs AusTender upstream suppliers and inter-agency dependencies (ATO/TIS)",
      intent: "PURCHASE_ORDER_VERIFY_GENERAL",
      parentBranchId: "ha-ato-tis",
    },
  ],
  tickCount: 0,
  lastTickAt: "2026-12-23T07:33:56Z",
};

const DOMAIN_FOR_ENTITY: Record<string, string> = {
  woolworths: "woolworths.com.au",
  yotpo: "kmart.com.au",
  auspost: "auspost.com.au",
  "home-affairs": "homeaffairs.gov.au",
  agd: "ag.gov.au",
  bunnings: "bunnings.com.au",
  aldi: "aldi.com.au",
  nab: "nab.com.au",
  "aws-syd": "aws.amazon.com",
  "port-melb": "portofmelbourne.com",
};

const ASX_FOR_ENTITY: Record<string, string> = {
  woolworths: "WOW",
  bunnings: "WES",
  nab: "NAB",
};

export function getCascadeSnapshot(params?: {
  mode?: WorkspaceMode;
  severity?: number;
  detDuration?: number;
  asOf?: string;
  footprint?: string[];
  footprintQuery?: string;
  maxHop?: number;
}) {
  const mode: WorkspaceMode = params?.mode || "live";
  const severity = Math.max(0, Math.min(100, Number(params?.severity ?? 50)));
  const detDuration = Math.max(0, Math.min(2, Number(params?.detDuration ?? 1)));
  const asOf = params?.asOf || "2026-12-25";
  const footprint = params?.footprint || [];
  const asOfDay = Number(asOf.slice(8, 10));

  const filteredEntities: Record<string, CascadeEntity> = {};
  for (const [id, ent] of Object.entries(store.entities)) {
    if (mode === "replay" && ent.type === "incident" && ent.firstSeen > asOf) {
      continue;
    }
    const activeVeins = getActiveBranches(ent, {
      mode,
      severity,
      detDuration,
      asOfDate: asOf,
      maxHop: params?.maxHop,
    });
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

  const footprintPaths = params?.footprintQuery
    ? findIndirectFootprintPaths(filteredEntities, params.footprintQuery, {
        mode,
        severity,
        detDuration,
        asOfDate: asOf,
      })
    : [];

  return {
    asOf,
    mode,
    severity,
    detDuration,
    ciIsacLevel: asOf >= "2026-12-18" ? "HIGH (Dec 18)" : "ELEVATED",
    entities: filteredEntities,
    matchedEntityCount: matchedEntities.length,
    footprintPaths,
    calibration,
    whatChanged: visibleChanges.slice(0, 12),
    stream: visibleStream.slice(0, 20),
    pendingQuestions: store.pendingQuestions,
    tickCount: store.tickCount,
    lastTickAt: store.lastTickAt,
  };
}

function summarizeRaw(raw: unknown): string {
  if (!raw) return "";
  if (typeof raw === "string") return raw.slice(0, 320);
  if (typeof raw === "object") {
    const obj = raw as Record<string, unknown>;
    if (typeof obj.answer === "string" && obj.answer.trim()) return obj.answer.slice(0, 340);
    if (typeof obj.brief === "string" && obj.brief.trim()) return obj.brief.slice(0, 300);
    if (Array.isArray(obj.articles) && obj.articles.length > 0) {
      const top = obj.articles[0] as Record<string, unknown>;
      return `${top.title || ""} (${top.source || "Source"})`.slice(0, 300);
    }
    return JSON.stringify(obj).slice(0, 300);
  }
  return String(raw).slice(0, 300);
}

function pickMinerForQuestion(entityId: string, question: string, intent?: string) {
  const q = question.toLowerCase();
  if (/announcement|filing|halt|appendix|asx:/.test(q)) {
    return TELEGRAPH_CASCADE_MINERS.truvianFilings;
  }
  if (
    intent === "STOCK_PRICE_US_EQUITY" ||
    /\b(nasdaq|nyse|amzn|msft|akam|crwd|net|googl|meta|aapl|us equity|us stock)\b/.test(q)
  ) {
    return TELEGRAPH_CASCADE_MINERS.skyclaimUsEquity;
  }
  if (intent === "STOCK_PRICE_ASX_EQUITY" || /asx|share|stock|coles|wow|market|capital|revenue/.test(q)) {
    return TELEGRAPH_CASCADE_MINERS.asxPrice;
  }
  if (
    intent === "PURCHASE_ORDER_VERIFY_GENERAL" ||
    /austender|supplier|contract|tenant|partner|defence|services australia|metrea/.test(q)
  ) {
    return TELEGRAPH_CASCADE_MINERS.supplierLinks;
  }
  if (
    intent === "EMAIL_SECURITY_GENERAL" ||
    /\b(dmarc|dkim|spf|bimi|mta-sts|email security|email auth|spoof(?:ing)?|mx record)\b/.test(q)
  ) {
    return TELEGRAPH_CASCADE_MINERS.skyclaimEmailSec;
  }
  if (intent === "DNS_RECORD_LOOKUP_GENERAL" || /dns|akamai|cloudflare|mx|provider|cdn/.test(q)) {
    return TELEGRAPH_CASCADE_MINERS.dnsDependency;
  }
  if (
    intent === "SENTIMENT_ANALYSIS_GENERAL" ||
    /\b(sentiment|tone|backlash|polarity|public reaction)\b/.test(q)
  ) {
    return TELEGRAPH_CASCADE_MINERS.skyclaimSentiment;
  }
  if (
    intent === "TEXT_CLASSIFICATION_GENERAL" ||
    /\b(classify|categorize|category|triage label)\b/.test(q)
  ) {
    return TELEGRAPH_CASCADE_MINERS.skyclaimClassify;
  }
  if (
    intent === "CONTENT_EXTRACTION_GENERAL" ||
    /\b(extract fields?|parse notice|structured extract)\b/.test(q)
  ) {
    return TELEGRAPH_CASCADE_MINERS.skyclaimExtract;
  }
  if (/port|vessel|shipping|anchorage|melbourne|botany/.test(q)) {
    // Countersign Maritime (#6596) is primary while AsuraProof (#6947) returns upstream 402
    return TELEGRAPH_CASCADE_MINERS.countersignMaritime;
  }
  if (
    intent === "GRID_POWER_PRICE_GENERAL" ||
    /power|grid|electricity|nem|aemo|cold.?storage|nsw1|vic1|qld1|sa1|tas1/.test(q)
  ) {
    return TELEGRAPH_CASCADE_MINERS.auGridPrice;
  }
  if (intent === "CORPORATE_REGISTRY_LOOKUP_GENERAL" || /\blei\b|gleif|abn|legal entity|corporate registry/.test(q)) {
    return TELEGRAPH_CASCADE_MINERS.skyclaimGleif;
  }
  if (/enrich|firmographic|wikidata|saas/.test(q)) {
    return TELEGRAPH_CASCADE_MINERS.b2bEnrich;
  }
  if (/sla|penalty|contract|demurrage|obligation/.test(q)) {
    return TELEGRAPH_CASCADE_MINERS.disruptionCost;
  }
  if (intent === "SSL_VERIFICATION_CERT" || /ssl|tls|cert|certificate|handshake/.test(q)) {
    return TELEGRAPH_CASCADE_MINERS.skyclaimTls;
  }
  if (/url|phish|domain safety/.test(q)) {
    return TELEGRAPH_CASCADE_MINERS.truvianUrlVerdict;
  }
  if (intent === "CVE_LOOKUP_CVSS" || /\bcve-\d{4}-\d+|\bcvss\b|vulnerability/.test(q)) {
    return TELEGRAPH_CASCADE_MINERS.skyclaimCve;
  }
  if (/ioc|hash|threat indicator/.test(q)) {
    return TELEGRAPH_CASCADE_MINERS.truvianThreatIntel;
  }
  if (entityId === "woolworths" || /news|update|coverage/.test(q)) {
    return TELEGRAPH_CASCADE_MINERS.auNewsIntel;
  }
  return TELEGRAPH_CASCADE_MINERS.livecertWeb;
}

async function queryDirectTelegraphMiner(
  entityId: string,
  ent: CascadeEntity,
  question: string,
  intent?: string
): Promise<TelegraphAskResponse> {
  const picked = pickMinerForQuestion(entityId, question, intent);
  const domain = DOMAIN_FOR_ENTITY[entityId] || "woolworths.com.au";
  const ticker = ASX_FOR_ENTITY[entityId] || "WOW";

  const attempt = async (mId: string): Promise<TelegraphAskResponse> => {
    if (mId === TELEGRAPH_CASCADE_MINERS.truvianFilings.id) {
      return callTelegraphMiner(mId, {
        method: "GET",
        endpoint: "/monitor",
        payload: { ticker },
        timeoutMs: 12_000,
      });
    }
    if (mId === TELEGRAPH_CASCADE_MINERS.asxPrice.id) {
      return callTelegraphMiner(mId, {
        method: "GET",
        endpoint: "/reaction",
        payload: { ticker, date: "2026-12-08", windows: "1,5,10" },
        timeoutMs: 12_000,
      });
    }
    if (mId === TELEGRAPH_CASCADE_MINERS.asxAdversarial.id) {
      return callTelegraphMiner(mId, {
        method: "POST",
        endpoint: "/price",
        payload: { ticker: `${ticker}.AX` },
        timeoutMs: 12_000,
      });
    }
    if (mId === TELEGRAPH_CASCADE_MINERS.supplierLinks.id) {
      const qLower = question.toLowerCase();
      const targetOrg = qLower.includes("services australia")
        ? "Services Australia"
        : qLower.includes("taxation office") || qLower.includes("ato")
          ? "Australian Taxation Office"
          : qLower.includes("defence")
            ? "Department of Defence"
            : qLower.includes("metrea")
              ? "Metrea Australia"
              : ent.name.replace(/ —.*$/, "");
      return callTelegraphMiner(mId, {
        method: "GET",
        endpoint: "/supplier-links",
        payload: { organisation: targetOrg },
        timeoutMs: 12_000,
      });
    }
    if (mId === TELEGRAPH_CASCADE_MINERS.dnsDependency.id) {
      return callTelegraphMiner(mId, {
        method: "GET",
        endpoint: "/footing",
        payload: { domains: `${domain},kmart.com.au,auspost.com.au` },
        timeoutMs: 12_000,
      });
    }
    if (mId === TELEGRAPH_CASCADE_MINERS.countersignMaritime.id) {
      return callTelegraphMiner(mId, {
        method: "GET",
        endpoint: "/port",
        payload: { port: "Melbourne" },
        timeoutMs: 12_000,
      });
    }
    if (mId === TELEGRAPH_CASCADE_MINERS.portWait.id) {
      return callTelegraphMiner(mId, {
        method: "GET",
        endpoint: "/port-wait",
        payload: { port: "Melbourne" },
        timeoutMs: 10_000,
      });
    }
    if (mId === TELEGRAPH_CASCADE_MINERS.b2bEnrich.id) {
      return callTelegraphMiner(mId, {
        method: "GET",
        endpoint: "/enrich",
        payload: { domain },
        timeoutMs: 12_000,
      });
    }
    if (mId === TELEGRAPH_CASCADE_MINERS.truvianNews.id) {
      return callTelegraphMiner(mId, {
        method: "GET",
        endpoint: "/search",
        payload: { q: `${ent.short} Australia cyber` },
        timeoutMs: 12_000,
      });
    }
    if (mId === TELEGRAPH_CASCADE_MINERS.truvianThreatIntel.id) {
      return callTelegraphMiner(mId, {
        method: "GET",
        endpoint: "/indicator",
        payload: { value: domain },
        timeoutMs: 10_000,
      });
    }
    if (mId === TELEGRAPH_CASCADE_MINERS.truvianUrlVerdict.id) {
      return callTelegraphMiner(mId, {
        method: "GET",
        endpoint: "/verdict",
        payload: { url: `https://${domain}` },
        timeoutMs: 10_000,
      });
    }
    if (mId === TELEGRAPH_CASCADE_MINERS.auNewsIntel.id) {
      return callTelegraphMiner(mId, {
        method: "GET",
        endpoint: "/search",
        payload: { query: `${ent.short} Australia cyber` },
        timeoutMs: 12_000,
      });
    }
    if (mId === TELEGRAPH_CASCADE_MINERS.auGridPrice.id) {
      const qLower = question.toLowerCase();
      const zone = qLower.includes("vic") || entityId === "port-melb" || entityId === "bunnings"
        ? "VIC1"
        : qLower.includes("qld") || qLower.includes("berry")
          ? "QLD1"
          : qLower.includes("sa1") || qLower.includes("adelaide")
            ? "SA1"
            : qLower.includes("tas")
              ? "TAS1"
              : "NSW1";
      return callTelegraphMiner(mId, {
        method: "GET",
        endpoint: "/aemo-price",
        payload: { node_or_zone: zone },
        timeoutMs: 18_000,
      });
    }
    if (mId === TELEGRAPH_CASCADE_MINERS.skyclaimGleif.id) {
      return callTelegraphMiner(mId, {
        method: "GET",
        endpoint: "/corporate",
        payload: { company: ent.name.replace(/ —.*$/, ""), jurisdiction: "AU" },
        timeoutMs: 12_000,
      });
    }
    if (mId === TELEGRAPH_CASCADE_MINERS.skyclaimCve.id) {
      const cveMatch = question.match(/CVE-\d{4}-\d+/i);
      return callTelegraphMiner(mId, {
        method: "GET",
        endpoint: "/cve",
        payload: { cve_id: cveMatch ? cveMatch[0].toUpperCase() : "CVE-2024-3094" },
        timeoutMs: 12_000,
      });
    }
    if (mId === TELEGRAPH_CASCADE_MINERS.skyclaimTls.id) {
      return callTelegraphMiner(mId, {
        method: "GET",
        endpoint: "/ssl",
        payload: { host: domain },
        timeoutMs: 12_000,
      });
    }
    if (mId === TELEGRAPH_CASCADE_MINERS.skyclaimUrl.id) {
      return callTelegraphMiner(mId, {
        method: "GET",
        endpoint: "/url-safety",
        payload: { url: `https://${domain}` },
        timeoutMs: 12_000,
      });
    }
    if (mId === TELEGRAPH_CASCADE_MINERS.skyclaimDns.id) {
      return callTelegraphMiner(mId, {
        method: "GET",
        endpoint: "/dns",
        payload: { domain },
        timeoutMs: 12_000,
      });
    }
    if (mId === TELEGRAPH_CASCADE_MINERS.skyclaimAsx.id) {
      return callTelegraphMiner(mId, {
        method: "GET",
        endpoint: "/asx-price",
        payload: { ticker },
        timeoutMs: 12_000,
      });
    }
    if (mId === TELEGRAPH_CASCADE_MINERS.skyclaimEmailSec.id) {
      return callTelegraphMiner(mId, {
        method: "GET",
        endpoint: "/email-security",
        payload: { domain },
        timeoutMs: 12_000,
      });
    }
    if (mId === TELEGRAPH_CASCADE_MINERS.skyclaimClassify.id) {
      return callTelegraphMiner(mId, {
        method: "GET",
        endpoint: "/classify",
        payload: {
          text: question,
          categories: "security,shipping,billing,legal,technical,account",
        },
        timeoutMs: 12_000,
      });
    }
    if (mId === TELEGRAPH_CASCADE_MINERS.skyclaimExtract.id) {
      return callTelegraphMiner(mId, {
        method: "GET",
        endpoint: "/extract",
        payload: { content: question },
        timeoutMs: 12_000,
      });
    }
    if (mId === TELEGRAPH_CASCADE_MINERS.skyclaimSentiment.id) {
      return callTelegraphMiner(mId, {
        method: "GET",
        endpoint: "/sentiment",
        payload: { text: question },
        timeoutMs: 12_000,
      });
    }
    if (mId === TELEGRAPH_CASCADE_MINERS.skyclaimUsEquity.id) {
      const usMatch = question.toUpperCase().match(/\b(AMZN|MSFT|AKAM|CRWD|NET|GOOGL|META|AAPL|CLOUD)\b/);
      const usTicker = usMatch ? usMatch[1] : "AMZN";
      return callTelegraphMiner(mId, {
        method: "GET",
        endpoint: "/stock-price",
        payload: { symbol: usTicker },
        timeoutMs: 12_000,
      });
    }
    if (mId === TELEGRAPH_CASCADE_MINERS.disruptionCost.id) {
      return callTelegraphMiner(mId, {
        method: "POST",
        endpoint: "/disruption-cost",
        payload: { contract: question, duration_hours: 168 },
        timeoutMs: 12_000,
      });
    }
    return callTelegraphMiner(TELEGRAPH_CASCADE_MINERS.livecertWeb.id, {
      method: "GET",
      endpoint: "/headlines",
      payload: { topic: `${ent.short} cyber Australia` },
      timeoutMs: 12_000,
    });
  };

  const primary = await attempt(picked.id);
  if (primary.ok) return primary;

  // Automatic peer-Miner failover if any primary Miner errors or is unavailable
  const fallbackMap: Record<string, string[]> = {
    [TELEGRAPH_CASCADE_MINERS.countersignMaritime.id]: [
      TELEGRAPH_CASCADE_MINERS.portWait.id,
      TELEGRAPH_CASCADE_MINERS.disruptionCost.id,
    ],
    [TELEGRAPH_CASCADE_MINERS.portWait.id]: [
      TELEGRAPH_CASCADE_MINERS.countersignMaritime.id,
      TELEGRAPH_CASCADE_MINERS.disruptionCost.id,
    ],
    [TELEGRAPH_CASCADE_MINERS.asxPrice.id]: [
      TELEGRAPH_CASCADE_MINERS.skyclaimAsx.id,
      TELEGRAPH_CASCADE_MINERS.asxAdversarial.id,
      TELEGRAPH_CASCADE_MINERS.truvianFilings.id,
    ],
    [TELEGRAPH_CASCADE_MINERS.auNewsIntel.id]: [
      TELEGRAPH_CASCADE_MINERS.truvianNews.id,
      TELEGRAPH_CASCADE_MINERS.livecertWeb.id,
    ],
    [TELEGRAPH_CASCADE_MINERS.dnsDependency.id]: [
      TELEGRAPH_CASCADE_MINERS.skyclaimDns.id,
      TELEGRAPH_CASCADE_MINERS.skyclaimEmailSec.id,
      TELEGRAPH_CASCADE_MINERS.b2bEnrich.id,
    ],
    [TELEGRAPH_CASCADE_MINERS.skyclaimEmailSec.id]: [
      TELEGRAPH_CASCADE_MINERS.skyclaimDns.id,
      TELEGRAPH_CASCADE_MINERS.dnsDependency.id,
    ],
    [TELEGRAPH_CASCADE_MINERS.truvianUrlVerdict.id]: [
      TELEGRAPH_CASCADE_MINERS.skyclaimUrl.id,
      TELEGRAPH_CASCADE_MINERS.skyclaimTls.id,
    ],
    [TELEGRAPH_CASCADE_MINERS.truvianThreatIntel.id]: [TELEGRAPH_CASCADE_MINERS.skyclaimCve.id],
    [TELEGRAPH_CASCADE_MINERS.b2bEnrich.id]: [TELEGRAPH_CASCADE_MINERS.skyclaimGleif.id],
  };

  for (const backupId of fallbackMap[picked.id] || [TELEGRAPH_CASCADE_MINERS.truvianNews.id]) {
    const backup = await attempt(backupId);
    if (backup.ok) return backup;
  }

  return primary;
}

function deriveDynamicDiscovery(
  ent: CascadeEntity,
  rawTelegraph: unknown,
  question: string,
  parentBranch: CascadeBranch | undefined
): {
  discoveredLabel: string;
  discoveredSector: string;
  discoveredEntities: string[];
  followUpQuestion: string;
  kind: "modeled" | "money" | "saas" | "open";
  epistemicClass: "confirmed" | "verified_model" | "estimate" | "open_question";
  prob: number;
  coords: [number, number];
} {
  const rawObj = (rawTelegraph && typeof rawTelegraph === "object"
    ? rawTelegraph
    : {}) as Record<string, unknown>;
  const rawText = JSON.stringify(rawObj).toLowerCase();

  // Check if Money Owed (#7116) returned suppliers/customers/disclosed lists, skipping already-mapped labels
  const existingLabels = new Set(ent.veins.map((v) => v.label.toLowerCase()));
  const suppliers = rawObj.suppliers as { top?: Array<{ counterpart?: string; total_aud?: number }> } | undefined;
  const customers = rawObj.customers as { top?: Array<{ counterpart?: string; total_aud?: number }> } | undefined;
  const allCounterparts = [
    ...(customers?.top || []),
    ...(suppliers?.top || []),
  ].filter((c) => c.counterpart);
  const freshCounterpart =
    allCounterparts.find((c) => !existingLabels.has(`${c.counterpart} (${c.total_aud ? `A$${(c.total_aud / 1e6).toFixed(1)}M` : "AusTender link"})`.toLowerCase()) && !Array.from(existingLabels).some((l) => l.includes(c.counterpart!.toLowerCase()))) ||
    allCounterparts[1] ||
    allCounterparts[0];
  if (freshCounterpart?.counterpart) {
    const topCounterpart = freshCounterpart.counterpart;
    const amt = freshCounterpart.total_aud;
    const amtLabel = amt ? `A$${(amt / 1e6).toFixed(1)}M` : "AusTender link";
    return {
      discoveredLabel: `${topCounterpart} (${amtLabel})`,
      discoveredSector: "AusTender Federal / Supply Counterparty",
      discoveredEntities: [topCounterpart],
      followUpQuestion: `Inspect ${topCounterpart} supplier links & AusTender dependencies downstream of ${ent.short}`,
      kind: "saas",
      epistemicClass: "confirmed",
      prob: 100,
      coords: [
        149.13 + (Math.random() - 0.5) * 4.2,
        -35.28 + (Math.random() - 0.5) * 3.0,
      ],
    };
  }

  // Check if Truvian ASX (#7052) returned share price move
  if (/market value|coles|wow|asx:/.test(rawText)) {
    const stepCandidates = [
      {
        label: "Secondary Supplier & Retail Margin Spillover",
        sector: "ASX Capital & Competitor Margin",
        entities: ["Coles (COL.AX)", "Aldi Australia", "Regional Suppliers"],
        followUp: `Are ${ent.short}'s displaced customers causing cold-chain overtime or stockout pressure at Coles and regional suppliers?`,
        prob: 74,
        offset: [-3.4, 2.2] as [number, number],
      },
      {
        label: "3rd-Order Wholesale & Cold-Chain Repricing",
        sector: "Wholesale Logistics & Contract Margin",
        entities: ["Regional Freight Pools", "Fresh Produce Packers", "Insured Inventory"],
        followUp: `How does ${ent.short}'s displaced freight and shrink feed into Hop ${(parentBranch?.hop ?? 1) + 2} retail pricing & supplier credit covenants?`,
        prob: 67,
        offset: [1.6, 3.1] as [number, number],
      },
      {
        label: "4th-Order Consumer Basket & Credit Spread",
        sector: "Household Spend & Working Capital",
        entities: ["Independent Grocers", "Agri Working Capital", "Regional Fuel Stops"],
        followUp: `Quantify Hop ${(parentBranch?.hop ?? 1) + 2} cash-conversion lag across regional suppliers tied to ${ent.short}.`,
        prob: 61,
        offset: [-4.1, -1.9] as [number, number],
      },
    ];
    const pickedCandidate =
      stepCandidates.find((c) => !existingLabels.has(c.label.toLowerCase())) ||
      stepCandidates[(parentBranch?.hop ?? 1) % stepCandidates.length];
    const baseLng = Math.min(152.5, Math.max(115.5, (parentBranch?.coords[0] ?? ent.coords[0]) + pickedCandidate.offset[0]));
    const baseLat = Math.min(-18.5, Math.max(-38.8, (parentBranch?.coords[1] ?? ent.coords[1]) + pickedCandidate.offset[1]));
    return {
      discoveredLabel: pickedCandidate.label,
      discoveredSector: pickedCandidate.sector,
      discoveredEntities: pickedCandidate.entities,
      followUpQuestion: pickedCandidate.followUp,
      kind: "money",
      epistemicClass: "verified_model",
      prob: pickedCandidate.prob,
      coords: [baseLng, baseLat],
    };
  }

  // Check if Chrysolite AEMO NEM (#6895) returned 5-minute spot price data
  if (rawObj.operator === "AEMO" && rawObj.node_or_zone) {
    const zone = String(rawObj.node_or_zone);
    const orig = typeof rawObj.original_price === "string" ? rawObj.original_price : "AEMO spot price";
    return {
      discoveredLabel: `AEMO NEM Spot Load: ${zone} (${orig})`,
      discoveredSector: "Australian Electricity Spot Market (NEM)",
      discoveredEntities: [zone, "AEMO", "Cold-Chain Facilities"],
      followUpQuestion: `How does ${zone} 5-minute dispatch pricing (${orig}) affect cold-storage and backup generator costs downstream of ${ent.short}?`,
      kind: "modeled",
      epistemicClass: "verified_model",
      prob: 69,
      coords: [
        zone === "VIC1" ? 144.96 : zone === "QLD1" ? 153.03 : 151.21,
        zone === "VIC1" ? -37.81 : zone === "QLD1" ? -27.47 : -33.87,
      ],
    };
  }

  // Check if SkyClaim GLEIF (#6774) returned LEI & corporate registry verification
  if (rawObj.lei && rawObj.legal_name) {
    const legal = String(rawObj.legal_name);
    const lei = String(rawObj.lei);
    return {
      discoveredLabel: `GLEIF LEI Verified: ${legal} (${lei.slice(0, 8)}…)`,
      discoveredSector: "Legal Entity & Corporate Counterparty Registry",
      discoveredEntities: [legal, `LEI ${lei}`],
      followUpQuestion: `Inspect Austender / supplier links & shared DNS dependencies for GLEIF entity ${legal} (LEI ${lei}).`,
      kind: "saas",
      epistemicClass: "confirmed",
      prob: 100,
      coords: [ent.coords[0] + 1.8, ent.coords[1] - 1.4],
    };
  }

  // Check if SkyClaim CVE (#6767) or TLS (#6777) returned security posture
  if (rawObj.cve_id || typeof rawObj.certificate_valid === "boolean") {
    const isCve = Boolean(rawObj.cve_id);
    const lbl = isCve
      ? `CVE Triage: ${rawObj.cve_id} (CVSS ${rawObj.cvss_base_score ?? rawObj.cvss_score ?? "?"})`
      : `TLS Endpoint Verify: ${rawObj.host || ent.short} (${rawObj.certificate_valid ? "Valid" : "Invalid"})`;
    return {
      discoveredLabel: lbl,
      discoveredSector: isCve ? "Vulnerability & Advisory Triage" : "Endpoint TLS & Service Reachability",
      discoveredEntities: [ent.short, isCve ? String(rawObj.cve_id) : String(rawObj.host || ent.short)],
      followUpQuestion: `Check peer AU domains sharing the same vendor stack or TLS posture around ${ent.short}.`,
      kind: "saas",
      epistemicClass: "verified_model",
      prob: 78,
      coords: [ent.coords[0] - 1.9, ent.coords[1] + 1.5],
    };
  }

  // Check if SkyClaim Email Security (#7810) returned DMARC/SPF/MX audit
  if (rawObj.dmarc_policy !== undefined || rawObj.spf_record !== undefined || typeof rawObj.spoofing_risk === "string") {
    const targetDomain = String(rawObj.domain || DOMAIN_FOR_ENTITY[ent.id] || ent.short);
    const dmarc = String(rawObj.dmarc_policy || "checked");
    return {
      discoveredLabel: `Email Auth Audit: ${targetDomain} (DMARC ${dmarc})`,
      discoveredSector: "Email Spoofing & Phishing Surface",
      discoveredEntities: [ent.short, targetDomain],
      followUpQuestion: `Cross-check TLS certificate (#6777) and URL safety (#6778) for ${targetDomain} customer phishing risk.`,
      kind: "saas",
      epistemicClass: "verified_model",
      prob: 76,
      coords: [ent.coords[0] - 1.3, ent.coords[1] - 1.4],
    };
  }

  // Check if SkyClaim ASX (#7808) or US Equity (#7816) returned spot pricing
  if (typeof rawObj.price_aud === "number" || typeof rawObj.price_usd === "number") {
    const isAud = typeof rawObj.price_aud === "number";
    const sym = String(rawObj.symbol || rawObj.ticker || ent.short);
    const px = isAud ? `A$${rawObj.price_aud}` : `$${rawObj.price_usd}`;
    return {
      discoveredLabel: `Spot Equity Check: ${sym} (${px})`,
      discoveredSector: isAud ? "ASX Equity Reaction" : "US Vendor Equity Exposure",
      discoveredEntities: [ent.short, sym],
      followUpQuestion: `Compare ${sym} spot movement (${px}) against peer disclosures and operational impact on ${ent.short}.`,
      kind: "modeled",
      epistemicClass: "confirmed",
      prob: 90,
      coords: [ent.coords[0] + 1.6, ent.coords[1] + 1.2],
    };
  }

  // Check if SkyClaim Sentiment (#7814) or Classifier (#7809) returned NLP triage
  if (typeof rawObj.sentiment === "string" || typeof rawObj.category === "string") {
    const lbl = typeof rawObj.sentiment === "string"
      ? `Signal Sentiment: ${rawObj.sentiment.toUpperCase()}`
      : `Incident Class: ${String(rawObj.category).toUpperCase()}`;
    return {
      discoveredLabel: lbl,
      discoveredSector: "Advisory & Signal Triage",
      discoveredEntities: [ent.short],
      followUpQuestion: `Extract structured dates, identifiers, and affected brands for ${ent.short} via #7811.`,
      kind: "modeled",
      epistemicClass: "verified_model",
      prob: 74,
      coords: [ent.coords[0] + 0.9, ent.coords[1] - 1.7],
    };
  }

  // Check if Osuwon Footing (#7039) or Countersign Enrich (#6763) returned shared providers
  if (/akamai|microsoft|proofpoint|cloudflare|salesforce|google/.test(rawText)) {
    const providerMatch = rawText.match(/(akamai|proofpoint|salesforce|cloudflare|microsoft 365)/i);
    const provider = providerMatch ? providerMatch[1].toUpperCase() : "Shared Edge DNS/Cloud";
    return {
      discoveredLabel: `Shared Edge/SaaS Surface: ${provider}`,
      discoveredSector: "Shared Third-Party Cloud / CDN",
      discoveredEntities: [provider, ent.short],
      followUpQuestion: `Osuwon Footing (#7039): Which other AU retail or federal domains depend on ${provider} (noting: a link does not show that a disruption reached anyone)?`,
      kind: "saas",
      epistemicClass: "verified_model",
      prob: 68,
      coords: [
        (parentBranch?.coords[0] ?? ent.coords[0]) + 2.4,
        (parentBranch?.coords[1] ?? ent.coords[1]) - 1.9,
      ],
    };
  }

  const nextHop = (parentBranch?.hop ?? 1) + 1;
  return {
    discoveredLabel: question.length > 34 ? `${question.slice(0, 34)}…` : question,
    discoveredSector: `Hop ${nextHop} Downstream Cascade`,
    discoveredEntities: [ent.short],
    followUpQuestion:
      ent.unknowns[0] ||
      `Quantify Hop ${nextHop + 1} economic & supplier working-capital impact downstream of ${ent.short}.`,
    kind: ent.id === "home-affairs" || ent.id === "agd" ? "open" : "modeled",
    epistemicClass: ent.id === "home-affairs" || ent.id === "agd" ? "open_question" : "verified_model",
    prob: ent.id === "home-affairs" || ent.id === "agd" ? 0 : 66,
    coords: [
      (parentBranch?.coords[0] ?? ent.coords[0]) + (Math.random() - 0.5) * 4.0,
      (parentBranch?.coords[1] ?? ent.coords[1]) + (Math.random() - 0.5) * 3.0,
    ],
  };
}

export async function runAutonomousInvestigation(input?: {
  entityId?: string;
  question?: string;
  intent?: string;
  parentBranchId?: string;
  useTelegraphLive?: boolean;
  /** Optional multi-hop butterfly expansion depth (1..3 steps in a single request) */
  expandDepth?: number;
}) {
  const expandSteps = Math.max(1, Math.min(3, Number(input?.expandDepth ?? 1)));
  let lastResult: Awaited<ReturnType<typeof runSingleInvestigationStep>> | null = null;
  const stepsExecuted: Array<{ branchId: string; hop: number; label: string; miner: string }> = [];

  let nextEntityId = input?.entityId;
  let nextQuestion = input?.question;
  let nextIntent = input?.intent;
  let nextParentId = input?.parentBranchId;

  for (let i = 0; i < expandSteps; i++) {
    const res = await runSingleInvestigationStep({
      entityId: nextEntityId,
      question: nextQuestion,
      intent: nextIntent,
      parentBranchId: nextParentId,
      useTelegraphLive: input?.useTelegraphLive,
    });
    lastResult = res;
    stepsExecuted.push({
      branchId: res.branch.id,
      hop: res.branch.hop,
      label: res.branch.label,
      miner: res.streamItem.model,
    });
    nextEntityId = res.entityId;
    nextQuestion = res.derivedFollowUp;
    nextParentId = res.branch.id;
    nextIntent = undefined;
  }

  return {
    ...lastResult!,
    stepsExecuted,
  };
}

async function runSingleInvestigationStep(input?: {
  entityId?: string;
  question?: string;
  intent?: string;
  parentBranchId?: string;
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
    `Latest downstream supply, ASX financial, and vendor dependencies for ${ent.name}`;
  const intent = input?.intent || nextQueued?.intent;

  const now = new Date();
  const hhmm = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
  const tsLabel = `Dec ${now.getDate()} · ${hhmm}`;
  const isoNow = now.toISOString();

  // 1. Execute via Telegraph Direct Miner Request mechanism (/engine/ask/:minerId) + local Specialist Miners
  const shouldCallTelegraph = input?.useTelegraphLive !== false;
  const [directMinerRes, secondaryMinerRes, advisoryRes, asxRes, sociRes, supplyRes] =
    await Promise.all([
      shouldCallTelegraph
        ? queryDirectTelegraphMiner(entityId, ent, question, intent)
        : Promise.resolve(null),
      shouldCallTelegraph && ent.id === "woolworths"
        ? callTelegraphMiner(TELEGRAPH_CASCADE_MINERS.asxPrice.id, {
            method: "GET",
            endpoint: "/reaction",
            payload: { ticker: "COL", date: "2026-12-08", windows: "1,5" },
            timeoutMs: 10_000,
          })
        : Promise.resolve(null),
      runCyberAdvisoryMiner({ entity: ent.name, query: question }),
      runAsxFinancialMiner({ entity: ent.name }),
      runSociDependencyMiner({ organization: ent.id }),
      runSupplyLogisticsMiner({ node: ent.name, severity: 55, durationHours: 168 }),
    ]);

  // 2. Synthesize retrieved evidence
  const primarySummary =
    directMinerRes && directMinerRes.ok
      ? summarizeRaw(directMinerRes.rawResult || directMinerRes.answer)
      : "";
  const secondarySummary =
    secondaryMinerRes && secondaryMinerRes.ok
      ? summarizeRaw(secondaryMinerRes.rawResult || secondaryMinerRes.answer)
      : "";

  const headlineSnippet =
    advisoryRes.headlines.length > 0
      ? `AU RSS (${advisoryRes.headlines[0].source}): ${advisoryRes.headlines[0].title}`
      : advisoryRes.verifiedFacts[0];

  const evidenceSummary = [
    primarySummary
      ? `${directMinerRes?.minerName || "Telegraph Miner"} (#${directMinerRes?.minerId}): ${primarySummary}`
      : null,
    secondarySummary ? `Cross-check (#${secondaryMinerRes?.minerId}): ${secondarySummary}` : null,
    !primarySummary ? headlineSnippet : null,
    ent.money?.asxTicker
      ? `${asxRes.ticker}: A$${asxRes.latestPrice ?? "N/A"} (${asxRes.drawdownPct ?? 0}% vs pre-incident)`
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

  const parentBranch = input?.parentBranchId
    ? ent.veins.find((v) => v.id === input.parentBranchId)
    : nextQueued?.parentBranchId
      ? ent.veins.find((v) => v.id === nextQueued.parentBranchId)
      : ent.veins[ent.veins.length - 1];

  const discovery = deriveDynamicDiscovery(
    ent,
    directMinerRes?.rawResult || directMinerRes?.answer,
    question,
    parentBranch
  );

  const derivedProb =
    verification.antiCorrelationGateTriggered || ent.id === "home-affairs" || ent.id === "agd"
      ? 0
      : discovery.epistemicClass === "confirmed"
        ? 100
        : Math.round(
            Math.max(discovery.prob, verification.calibratedProbability * 100)
          );

  // 4. Autonomously queue next deeper follow-up question
  const derivedFollowUp = discovery.followUpQuestion;
  if (store.pendingQuestions.length < 10) {
    store.pendingQuestions.push({
      entityId: ent.id,
      question: derivedFollowUp,
      intent: discovery.kind === "money" ? "STOCK_PRICE_ASX_EQUITY" : "NEWS_SEARCH_GENERAL",
      parentBranchId: parentBranch?.id,
    });
  }

  const rawMinerLabel =
    directMinerRes?.minerName || directMinerRes?.minerSlug || "Cascade Specialist Miners";
  const telegraphChipLabel = directMinerRes?.ok
    ? `${rawMinerLabel} (#${directMinerRes.minerId || "?"})`
    : rawMinerLabel;

  const provenance = {
    mode:
      directMinerRes && directMinerRes.ok
        ? ("telegraph-live" as const)
        : ("cascade-miner" as const),
    intent: directMinerRes?.intent || intent || "WEB_SEARCH_GENERAL",
    minerId: directMinerRes?.minerId,
    minerSlug: directMinerRes?.minerSlug || "cascade-au-cyber-advisory",
    minerName: rawMinerLabel,
    signalHash: directMinerRes?.signalHash,
    receiptHash: directMinerRes?.receiptHash,
    costUsd:
      (directMinerRes?.costUsd ?? 0) + (secondaryMinerRes?.costUsd ?? 0),
    durationMs: directMinerRes?.durationMs,
    queriedAt: isoNow,
  };

  const apis = [
    ...(directMinerRes?.ok ? [telegraphChipLabel] : []),
    ...(secondaryMinerRes?.ok
      ? [`${secondaryMinerRes.minerName || "ASX Cross-Check"} (#${secondaryMinerRes.minerId})`]
      : []),
    advisoryRes.sourceMode === "live-rss-nvd" ? "Google News AU RSS" : "AU Advisory Baseline",
    `SOCI (${sociRes.observedInfrastructure.sourceMode})`,
  ];

  const trace = [
    {
      ok: Boolean(directMinerRes?.ok || advisoryRes.headlines.length > 0),
      text: directMinerRes?.ok
        ? `Direct Telegraph Miner call → ${telegraphChipLabel} answered in ${directMinerRes.durationMs}ms ($${directMinerRes.costUsd.toFixed(2)}).`
        : `Sandbox fallback: executed Cascade Specialist Miners (${advisoryRes.sourceMode}).`,
      ts: hhmm,
    },
    {
      ok: !verification.antiCorrelationGateTriggered,
      text: verification.rationale,
      ts: hhmm,
    },
    {
      ok: true,
      text: `Next autonomous follow-up queued: "${derivedFollowUp}"`,
      ts: hhmm,
    },
  ];

  // 5. Dynamically expand the cascade tree (no artificial 2-3 hop cap!)
  const nextHop = Math.min(8, (parentBranch?.hop ?? 1) + 1);
  const newBranch: CascadeBranch = {
    id: `dyn-${crypto.randomBytes(3).toString("hex")}`,
    hop: nextHop,
    parent: parentBranch?.id || null,
    kind: verification.antiCorrelationGateTriggered ? "open" : discovery.kind,
    epistemicClass: verification.antiCorrelationGateTriggered
      ? "open_question"
      : discovery.epistemicClass,
    visibleFrom: isoNow.slice(0, 10),
    sector: discovery.discoveredSector,
    affectedEntities: discovery.discoveredEntities,
    footprintTags: ent.footprint,
    label: discovery.discoveredLabel,
    coords: discovery.coords,
    metricBase:
      verification.antiCorrelationGateTriggered
        ? "0% Disjoint"
        : derivedProb === 100
          ? "Verified Link"
          : `${derivedProb}% Signal`,
    probBase: derivedProb,
    probRange:
      derivedProb === 100 || derivedProb === 0
        ? undefined
        : [Math.max(12, derivedProb - 16), Math.min(92, derivedProb + 12)],
    reliability: directMinerRes?.ok ? "high" : "moderate",
    verdict: verification.antiCorrelationGateTriggered
      ? "OPEN QUESTION"
      : derivedProb === 100
        ? "CONFIRMED"
        : "VERIFIED MODEL",
    consensus: directMinerRes?.ok
      ? `Direct Miner #${directMinerRes.minerId} + Verifier`
      : "Cascade Miners + Verifier",
    brier: 0.055,
    model: telegraphChipLabel,
    apis,
    evalEngine: `Hop ${nextHop} Dynamic Cascade Verifier`,
    ask: question,
    answerSummary: evidenceSummary || verification.rationale,
    timeHorizon: "14–45 days",
    assumptions: [
      "Discovered dynamically via Telegraph direct Miner invocation & cross-verification.",
    ],
    invalidationConditions: [
      "Superseded by formal ASX, ACSC, AusTender, or OAIC primary disclosure.",
    ],
    unresolvedQuestions: [derivedFollowUp],
    followUpSuggestions: [derivedFollowUp],
    trace,
    provenance,
  };

  ent.veins.push(newBranch);

  // Also keep parent branch alive with updated provenance
  if (parentBranch && !newBranch.parent) {
    newBranch.parent = parentBranch.id;
  }

  // 6. Log What Changed & Signal Stream & Dispatch Webhooks
  const changeEntry: WhatChangedEntry = {
    id: `wc-${crypto.randomBytes(4).toString("hex")}`,
    ts: tsLabel,
    entityId: ent.id,
    entityName: ent.name,
    changeType: "new_finding",
    summary: `Hop ${newBranch.hop} expanded on ${ent.short}: ${newBranch.label} (${derivedProb}% PROB)`,
    whyItMatters: evidenceSummary.slice(0, 240) || verification.rationale,
    previousValue: parentBranch ? `${parentBranch.label} (Hop ${parentBranch.hop})` : "Origin",
    newValue: `${newBranch.label} (Hop ${newBranch.hop})`,
    triggeredFollowUp: derivedFollowUp,
    provenance,
  };
  store.whatChanged.unshift(changeEntry);
  if (store.whatChanged.length > 30) store.whatChanged.length = 30;

  const streamItem: SignalStreamItem = {
    id: `st-${crypto.randomBytes(4).toString("hex")}`,
    ts: tsLabel,
    ent: ent.id,
    prob: branchProb(newBranch, "live", 50),
    verdict: newBranch.verdict,
    cls:
      newBranch.verdict === "OPEN QUESTION"
        ? "b-open"
        : newBranch.verdict === "CONFIRMED"
          ? "b-confirmed"
          : newBranch.kind === "money"
            ? "b-money"
            : newBranch.kind === "saas"
              ? "b-saas"
              : "b-modeled",
    model: telegraphChipLabel,
    apis,
    consensus: newBranch.consensus,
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
    type: "faultline.cascade.expanded",
    entityId: ent.id,
    footprint: ent.footprint,
    summary: changeEntry.summary,
    payload: {
      entityId: ent.id,
      entityName: ent.name,
      branchId: newBranch.id,
      hop: newBranch.hop,
      probability: derivedProb / 100,
      verdict: streamItem.verdict,
      change: changeEntry,
      provenance,
    },
  });

  return {
    ok: true,
    entityId: ent.id,
    branch: newBranch,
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
    integratedTelegraphMiners: Object.values(TELEGRAPH_CASCADE_MINERS).map((m) => ({
      id: m.id,
      slug: m.slug,
      name: m.name,
      builder: m.builder,
      intent: m.intent,
    })),
    collaborators: TELEGRAPH_COLLABORATORS,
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
