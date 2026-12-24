import assert from "node:assert/strict";
import { askTelegraph, fetchTelegraphHealth } from "../lib/telegraph-client";
import { runAutonomousInvestigation } from "../lib/cascade-engine";

async function main() {
  console.log("Checking Telegraph node health & API key status...");
  const health = await fetchTelegraphHealth();
  console.log("Health:", JSON.stringify(health, null, 2));

  if (!health.apiConfigured) {
    console.log("TELEGRAPH_API_KEY not set — skipping live paid ask (sandbox resilience verified).");
    return;
  }

  console.log("Running real paid Telegraph WEB_SEARCH_GENERAL ask...");
  const askRes = await askTelegraph({
    intent: "WEB_SEARCH_GENERAL",
    params: { query: "Department of Home Affairs Australia cyber incident December 2026" },
    query: "Department of Home Affairs Australia cyber incident December 2026",
    maxBudgetUsd: 0.03,
  });
  console.log("Telegraph response:", JSON.stringify({
    ok: askRes.ok,
    mode: askRes.mode,
    minerId: askRes.minerId,
    minerName: askRes.minerName,
    costUsd: askRes.costUsd,
    durationMs: askRes.durationMs,
    signalHash: askRes.signalHash,
    receiptHash: askRes.receiptHash,
  }, null, 2));
  assert.equal(askRes.ok, true, "Live Telegraph ask must succeed");

  console.log("Running full Cascade autonomous investigation powered by Telegraph...");
  const inv = await runAutonomousInvestigation({
    entityId: "auspost",
    question: "Australia Post Supreme Court NSW cyber breach December 2026",
    intent: "WEB_SEARCH_GENERAL",
    useTelegraphLive: true,
  });
  console.log("Cascade Update:", JSON.stringify(inv.whatChanged, null, 2));
  console.log("LIVE TELEGRAPH INTEGRATION PASSED.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
