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
    maxAskUsd: Number(readEnvValue("TELEGRAPH_MAX_ASK_USD") || "0.15"),
  };
}

export interface TelegraphAskOptions {
  query?: string;
  intent?: string;
  params?: Record<string, unknown>;
  minerSlug?: string;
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
  const idempotencyKey = `cascade-${crypto.randomBytes(8).toString("hex")}`;
  const targetPath = opts.minerSlug
    ? `/engine/ask/${encodeURIComponent(opts.minerSlug)}`
    : "/engine/ask";

  const body: Record<string, unknown> = {};
  if (opts.query) body.query = opts.query;
  if (opts.intent) body.intent = opts.intent;
  if (opts.params) body.params = opts.params;
  if (!opts.minerSlug) {
    body.maxBudgetUsd = budget;
    body.idempotencyKey = idempotencyKey;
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
      signal: AbortSignal.timeout(opts.timeoutMs ?? 25_000),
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
      intent: r?.intent || opts.intent,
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
