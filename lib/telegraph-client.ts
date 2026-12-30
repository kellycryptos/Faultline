import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

const DEFAULT_NODE_URL = "https://devnode.telegraphprotocol.com";
const DEFAULT_API_URL = "https://backend.telegraphprotocol.com";

function readEnvValue(key: string): string {
  const direct = process.env[key]?.trim();
  if (direct) return direct;

  for (const candidate of [
    path.resolve(process.cwd(), ".env"),
    path.resolve(process.cwd(), "..", ".env"),
  ]) {
    if (!fs.existsSync(/*turbopackIgnore: true*/ candidate)) continue;
    try {
      const text = fs.readFileSync(/*turbopackIgnore: true*/ candidate, "utf8");
      for (const line of text.split(/\r?\n/)) {
        const m = line.match(/^\s*([A-Za-z0-9_]+)\s*=\s*(.*)\s*$/);
        if (m && m[1] === key) {
          return m[2].replace(/^['"]|['"]$/g, "").trim();
        }
      }
    } catch {
      // ignore unreadable env
    }
  }
  return "";
}

export function getTelegraphConfig() {
  return {
    nodeUrl: (readEnvValue("TELEGRAPH_NODE_URL") || DEFAULT_NODE_URL).replace(/\/+$/, ""),
    apiUrl: (readEnvValue("TELEGRAPH_API_URL") || DEFAULT_API_URL).replace(/\/+$/, ""),
    apiKey: readEnvValue("TELEGRAPH_API_KEY"),
    maxAskUsd: Number(readEnvValue("TELEGRAPH_MAX_ASK_USD") || "0.25"),
  };
}

export { TELEGRAPH_COLLABORATORS } from "./au-geo";

/**
 * Curated directory of active community & Cascade-specialist Telegraph Miners
 * invoked through Telegraph's direct Miner request mechanism (`POST /engine/ask/:miner`).
 * Note: direct endpoint requests (`method`, `endpoint`, `payload`) address the miner by numeric ID;
 * intent+params requests work with either slug or numeric ID.
 */
export const TELEGRAPH_CASCADE_MINERS = {
  supplierLinks: {
    id: "7116",
    slug: "moneyowed-supplier-links",
    name: "MONEY OWED Supplier Links",
    builder: "MONEY OWED",
    endpoint: "/supplier-links",
    method: "GET" as const,
    intent: "PURCHASE_ORDER_VERIFY_GENERAL",
  },
  dnsDependency: {
    id: "7039",
    slug: "osuwon-footing",
    name: "Osuwon Footing",
    builder: "ace-coderr",
    endpoint: "/footing",
    method: "GET" as const,
    intent: "DNS_RECORD_LOOKUP_GENERAL",
  },
  b2bEnrich: {
    id: "6763",
    slug: "countersign-enrich",
    name: "Countersign B2B & SaaS Enricher",
    builder: "ANThonyRix (Countersign)",
    endpoint: "/enrich",
    method: "GET" as const,
    intent: "B2B_IDENTITY_ENRICHMENT_GENERAL",
  },
  auNewsIntel: {
    id: "6762",
    slug: "countersign-intel",
    name: "Countersign AU & Cyber News",
    builder: "ANThonyRix (Countersign)",
    endpoint: "/search",
    method: "GET" as const,
    intent: "NEWS_SEARCH_GENERAL",
  },
  asxPrice: {
    id: "7052",
    slug: "truvian-asx-price",
    name: "Truvian ASX Share Price",
    builder: "mrnetwork0001 (Truvian)",
    endpoint: "/reaction",
    method: "GET" as const,
    intent: "STOCK_PRICE_ASX_EQUITY",
  },
  truvianFilings: {
    id: "6479",
    slug: "truvian-filings",
    name: "Truvian ASX Filings Monitor",
    builder: "mrnetwork0001 (Truvian)",
    endpoint: "/monitor",
    method: "GET" as const,
    intent: "STOCK_PRICE_ASX_EQUITY",
  },
  asxAdversarial: {
    id: "7043",
    slug: "asx-share-price",
    name: "ASX Share Price (AdversarialEval)",
    builder: "Ritapossible (AdversarialEval)",
    endpoint: "/price",
    method: "POST" as const,
    intent: "STOCK_PRICE_ASX_EQUITY",
  },
  truvianNews: {
    id: "7064",
    slug: "truvian-news-search",
    name: "Truvian News Search",
    builder: "mrnetwork0001 (Truvian)",
    endpoint: "/search",
    method: "GET" as const,
    intent: "NEWS_SEARCH_GENERAL",
  },
  truvianHeadlines: {
    id: "7065",
    slug: "truvian-news-headlines",
    name: "Truvian News Headlines",
    builder: "mrnetwork0001 (Truvian)",
    endpoint: "/list",
    method: "GET" as const,
    intent: "NEWS_HEADLINES_GENERAL",
  },
  truvianThreatIntel: {
    id: "7056",
    slug: "truvian-threat-intel",
    name: "Truvian Threat Intelligence",
    builder: "mrnetwork0001 (Truvian)",
    endpoint: "/indicator",
    method: "GET" as const,
    intent: "THREAT_INTELLIGENCE_INDICATOR",
  },
  truvianUrlVerdict: {
    id: "7068",
    slug: "truvian-url-verdict",
    name: "Truvian URL Verdict",
    builder: "mrnetwork0001 (Truvian)",
    endpoint: "/verdict",
    method: "GET" as const,
    intent: "URL_SCAN_VERDICT",
  },
  countersignMaritime: {
    id: "6596",
    slug: "countersign-maritime",
    name: "Countersign Maritime & Delay Risk",
    builder: "ANThonyRix (Countersign)",
    endpoint: "/port",
    method: "GET" as const,
    intent: "LIVE_PORT_CONGESTION_GENERAL",
  },
  portWait: {
    id: "6947",
    slug: "asuraproof-port-wait",
    name: "AsuraProof IMF PortWatch",
    builder: "AsuraProof",
    endpoint: "/port-wait",
    method: "GET" as const,
    intent: "LIVE_PORT_CONGESTION_GENERAL",
  },
  disruptionCost: {
    id: "7040",
    slug: "sensei-disruption-cost",
    name: "Sensei Disruption Cost Calculator",
    builder: "defisensei-maxxing (Sensei)",
    endpoint: "/disruption-cost",
    method: "POST" as const,
    intent: "CONTRACT_OBLIGATION_AUDIT_GENERAL",
  },
  livecertWeb: {
    id: "6347",
    slug: "livecert",
    name: "LiveCert Sourced Answers",
    builder: "LiveCert",
    endpoint: "/headlines",
    method: "GET" as const,
    intent: "WEB_SEARCH_GENERAL",
  },
  sentinelRisk: {
    id: "6229",
    slug: "sentinel-risk-oracle",
    name: "Telegraph Sentinel Risk Intelligence",
    builder: "Sentinel",
    endpoint: "/api/v1/miner/web-search",
    method: "POST" as const,
    intent: "WEB_SEARCH_GENERAL",
  },
  auGridPrice: {
    id: "6895",
    slug: "chrysolite-aemo-nem-price",
    name: "Chrysolite AEMO NEM Power Price",
    builder: "investor567768 (Chrysolite)",
    endpoint: "/aemo-price",
    method: "GET" as const,
    intent: "GRID_POWER_PRICE_GENERAL",
  },
  skyclaimGleif: {
    id: "6774",
    slug: "skyclaim-gleif-corp-v1",
    name: "SkyClaim GLEIF Legal Entity Verifier",
    builder: "kellycryptos (SkyClaim)",
    endpoint: "/corporate",
    method: "GET" as const,
    intent: "CORPORATE_REGISTRY_LOOKUP_GENERAL",
  },
  skyclaimCve: {
    id: "6767",
    slug: "skyclaim-cve-nvd-osv-v1",
    name: "SkyClaim CVE/NVD/OSV Triage",
    builder: "kellycryptos (SkyClaim)",
    endpoint: "/cve",
    method: "GET" as const,
    intent: "CVE_LOOKUP_CVSS",
  },
  skyclaimTls: {
    id: "6777",
    slug: "skyclaim-tls-cert-v1",
    name: "SkyClaim TLS/SSL Certificate Inspector",
    builder: "kellycryptos (SkyClaim)",
    endpoint: "/ssl",
    method: "GET" as const,
    intent: "SSL_VERIFICATION_CERT",
  },
  skyclaimUrl: {
    id: "6778",
    slug: "skyclaim-url-phish-v1",
    name: "SkyClaim URL Safety & Phish Verifier",
    builder: "kellycryptos (SkyClaim)",
    endpoint: "/url-safety",
    method: "GET" as const,
    intent: "URL_SCAN_VERDICT",
  },
  skyclaimDns: {
    id: "6769",
    slug: "skyclaim-dns-ip-v1",
    name: "SkyClaim DNS & IP Geolocation",
    builder: "kellycryptos (SkyClaim)",
    endpoint: "/dns",
    method: "GET" as const,
    intent: "DNS_RECORD_LOOKUP_GENERAL",
  },
  skyclaimAsx: {
    id: "7808",
    slug: "skyclaim-asx-equity-v1",
    name: "SkyClaim ASX Live Equity Feed",
    builder: "kellycryptos (SkyClaim)",
    endpoint: "/asx-price",
    method: "GET" as const,
    intent: "STOCK_PRICE_ASX_EQUITY",
  },
  skyclaimClassify: {
    id: "7809",
    slug: "skyclaim-classify-v1",
    name: "SkyClaim Text Classifier",
    builder: "kellycryptos (SkyClaim)",
    endpoint: "/classify",
    method: "GET" as const,
    intent: "TEXT_CLASSIFICATION_GENERAL",
  },
  skyclaimEmailSec: {
    id: "7810",
    slug: "skyclaim-email-sec-v1",
    name: "SkyClaim Email Authentication Auditor",
    builder: "kellycryptos (SkyClaim)",
    endpoint: "/email-security",
    method: "GET" as const,
    intent: "EMAIL_SECURITY_GENERAL",
  },
  skyclaimExtract: {
    id: "7811",
    slug: "skyclaim-extract-v1",
    name: "SkyClaim Structured Content Extractor",
    builder: "kellycryptos (SkyClaim)",
    endpoint: "/extract",
    method: "GET" as const,
    intent: "CONTENT_EXTRACTION_GENERAL",
  },
  skyclaimSentiment: {
    id: "7814",
    slug: "skyclaim-sentiment-v1",
    name: "SkyClaim Sentiment & Polarity Scorer",
    builder: "kellycryptos (SkyClaim)",
    endpoint: "/sentiment",
    method: "GET" as const,
    intent: "SENTIMENT_ANALYSIS_GENERAL",
  },
  skyclaimUsEquity: {
    id: "7816",
    slug: "skyclaim-us-equity-v1",
    name: "SkyClaim US Equity Spot Feed",
    builder: "kellycryptos (SkyClaim)",
    endpoint: "/stock-price",
    method: "GET" as const,
    intent: "STOCK_PRICE_US_EQUITY",
  },
} as const;

export interface TelegraphAskOptions {
  query?: string;
  intent?: string;
  params?: Record<string, unknown>;
  /** Miner slug or numeric ID for Telegraph's direct Miner request (`/engine/ask/:miner`) */
  minerSlug?: string;
  /** Direct endpoint path on the named Miner (requires numeric miner ID in `minerSlug`) */
  endpoint?: string;
  method?: "GET" | "POST";
  payload?: Record<string, unknown>;
  maxBudgetUsd?: number;
  timeoutMs?: number;
}

export interface TelegraphAskResponse {
  ok: boolean;
  mode: "telegraph-live" | "offline-fallback";
  intent?: string;
  minerId?: string;
  minerSlug?: string;
  minerName?: string;
  answer: unknown;
  rawResult?: unknown;
  signalHash?: string;
  receiptHash?: string;
  costUsd: number;
  durationMs: number;
  fulfillment?: unknown;
  warnings?: unknown;
  error?: string;
}

/**
 * Executes an intelligence request through Telegraph's direct Miner request
 * mechanism (`POST /engine/ask/:miner`) or auto-routed LIS (`POST /engine/ask`).
 */
export async function askTelegraph(opts: TelegraphAskOptions): Promise<TelegraphAskResponse> {
  const cfg = getTelegraphConfig();
  const t0 = Date.now();

  if (!cfg.apiKey) {
    return {
      ok: false,
      mode: "offline-fallback",
      answer: null,
      costUsd: 0,
      durationMs: Date.now() - t0,
      error: "TELEGRAPH_API_KEY not configured (Zero-Config Sandbox Mode active)",
    };
  }

  const budget = Math.min(opts.maxBudgetUsd ?? cfg.maxAskUsd, cfg.maxAskUsd);
  const idempotencyKey = `faultline-${crypto.randomBytes(8).toString("hex")}`;
  const targetPath = opts.minerSlug
    ? `/engine/ask/${encodeURIComponent(opts.minerSlug)}`
    : "/engine/ask";

  const body: Record<string, unknown> = {};
  if (opts.endpoint) {
    // Direct Miner endpoint invocation through Telegraph Protocol
    body.method = opts.method || "GET";
    body.endpoint = opts.endpoint;
    body.payload = opts.payload || {};
  } else {
    if (opts.query) body.query = opts.query;
    if (opts.intent) body.intent = opts.intent;
    if (opts.params) body.params = opts.params;
    if (!opts.minerSlug) {
      body.maxBudgetUsd = budget;
      body.idempotencyKey = idempotencyKey;
    }
  }

  try {
    const res = await fetch(`${cfg.apiUrl}${targetPath}`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${cfg.apiKey}`,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(opts.timeoutMs ?? 20_000),
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return {
        ok: false,
        mode: "offline-fallback",
        answer: null,
        costUsd: 0,
        durationMs: Date.now() - t0,
        error: `Telegraph HTTP ${res.status}: ${data?.message || data?.error || "request failed"}`,
      };
    }

    const r = data?.result ?? data;
    const payments = Array.isArray(r?.payments) ? r.payments : [];
    const firstPayment = payments[0] ?? {};
    const receiptHash =
      firstPayment?.receipt_hash || data?.receipt?.receipt_hash || undefined;
    const signalHash = r?.signal_hash || firstPayment?.signal_hash || undefined;

    return {
      ok: true,
      mode: "telegraph-live",
      intent: r?.intent || firstPayment?.intent || opts.intent,
      minerId: r?.miner_id ? String(r.miner_id) : undefined,
      minerSlug: firstPayment?.miner || opts.minerSlug,
      minerName: r?.miner_name,
      answer: r?.result ?? r,
      rawResult: firstPayment?.raw_result ?? r?.result,
      signalHash,
      receiptHash,
      costUsd: Number(r?.cost_usd ?? 0.01),
      durationMs: Number(r?.duration_ms ?? Date.now() - t0),
      fulfillment: r?.fulfillment,
      warnings: r?.warnings,
    };
  } catch (err) {
    return {
      ok: false,
      mode: "offline-fallback",
      answer: null,
      costUsd: 0,
      durationMs: Date.now() - t0,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

/**
 * Convenience helper for Telegraph direct Miner endpoint requests (`/engine/ask/:minerId`).
 */
export async function callTelegraphMiner(
  minerIdOrSlug: string,
  opts: {
    endpoint?: string;
    method?: "GET" | "POST";
    payload?: Record<string, unknown>;
    intent?: string;
    params?: Record<string, unknown>;
    query?: string;
    timeoutMs?: number;
  }
): Promise<TelegraphAskResponse> {
  return askTelegraph({
    minerSlug: minerIdOrSlug,
    endpoint: opts.endpoint,
    method: opts.method,
    payload: opts.payload,
    intent: opts.intent,
    params: opts.params,
    query: opts.query,
    timeoutMs: opts.timeoutMs,
  });
}

export async function fetchTelegraphLeaderboard(intent?: string) {
  const cfg = getTelegraphConfig();
  try {
    const q = intent ? `intent=${encodeURIComponent(intent)}&limit=5` : "limit=3";
    const res = await fetch(`${cfg.nodeUrl}/leaderboard/miners?${q}`, {
      signal: AbortSignal.timeout(4500),
      cache: "no-store",
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

export async function fetchTelegraphHealth() {
  const cfg = getTelegraphConfig();
  const result: {
    nodeUrl: string;
    apiConfigured: boolean;
    escrowBalanceUsd: string | null;
    epoch: number | null;
    rankedIntentCount: number;
  } = {
    nodeUrl: cfg.nodeUrl,
    apiConfigured: Boolean(cfg.apiKey),
    escrowBalanceUsd: null,
    epoch: null,
    rankedIntentCount: 0,
  };

  await Promise.all([
    (async () => {
      if (!cfg.apiKey) return;
      try {
        const res = await fetch(`${cfg.apiUrl}/engine/escrow/balance`, {
          headers: { Authorization: `Bearer ${cfg.apiKey}` },
          signal: AbortSignal.timeout(3500),
          cache: "no-store",
        });
        if (res.ok) {
          const data = await res.json();
          result.escrowBalanceUsd = data?.effectiveBalance ?? null;
        }
      } catch {
        // graceful fallback
      }
    })(),
    (async () => {
      try {
        const res = await fetch(`${cfg.nodeUrl}/leaderboard/miners?limit=1`, {
          signal: AbortSignal.timeout(3500),
          cache: "no-store",
        });
        if (res.ok) {
          const data = await res.json();
          result.epoch = data?.epoch ?? null;
          result.rankedIntentCount = Object.keys(data?.intents || {}).length;
        }
      } catch {
        // graceful fallback
      }
    })(),
  ]);

  return result;
}
