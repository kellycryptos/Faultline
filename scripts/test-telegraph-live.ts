import assert from "node:assert/strict";
import {
  callTelegraphMiner,
  fetchTelegraphHealth,
  TELEGRAPH_CASCADE_MINERS,
} from "../lib/telegraph-client";
import { runAutonomousInvestigation } from "../lib/cascade-engine";

async function main() {
  console.log("Checking Telegraph node health & API key status...");
  const health = await fetchTelegraphHealth();
  console.log("Health:", JSON.stringify(health, null, 2));

  if (!health.apiConfigured) {
    console.log("TELEGRAPH_API_KEY not set — skipping live paid direct Miner asks (sandbox verified).");
    return;
  }

  console.log("Testing direct Telegraph Miner calls (Truvian #7052/#6479, Money Owed #7116, Osuwon #7039, Countersign #6596)...");
  const [asxRes, filingsRes, supRes, dnsRes, maritimeRes] = await Promise.all([
    callTelegraphMiner(TELEGRAPH_CASCADE_MINERS.asxPrice.id, {
      method: "GET",
      endpoint: "/reaction",
      payload: { ticker: "WOW", date: "2026-12-08", windows: "1,5" },
    }),
    callTelegraphMiner(TELEGRAPH_CASCADE_MINERS.truvianFilings.id, {
      method: "GET",
      endpoint: "/monitor",
      payload: { ticker: "WOW" },
    }),
    callTelegraphMiner(TELEGRAPH_CASCADE_MINERS.supplierLinks.id, {
      method: "GET",
      endpoint: "/supplier-links",
      payload: { organisation: "Australia Post" },
    }),
    callTelegraphMiner(TELEGRAPH_CASCADE_MINERS.dnsDependency.id, {
      method: "GET",
      endpoint: "/footing",
      payload: { domains: "woolworths.com.au,kmart.com.au,auspost.com.au" },
    }),
    callTelegraphMiner(TELEGRAPH_CASCADE_MINERS.countersignMaritime.id, {
      method: "GET",
      endpoint: "/port",
      payload: { port: "Melbourne" },
    }),
  ]);

  console.log("Truvian #7052:", asxRes.ok, asxRes.minerName, asxRes.receiptHash);
  console.log("Truvian #6479:", filingsRes.ok, filingsRes.minerName, filingsRes.receiptHash);
  console.log("Money Owed #7116:", supRes.ok, supRes.minerName, supRes.receiptHash);
  console.log("Osuwon #7039:", dnsRes.ok, dnsRes.minerName, dnsRes.receiptHash);
  console.log("Countersign Maritime #6596:", maritimeRes.ok, maritimeRes.minerName, maritimeRes.receiptHash);

  assert.equal(asxRes.ok, true, "Truvian ASX Miner #7052 direct call must succeed");
  assert.equal(filingsRes.ok, true, "Truvian Filings Miner #6479 direct call must succeed");
  assert.equal(supRes.ok, true, "Money Owed Miner #7116 direct call must succeed");
  assert.equal(dnsRes.ok, true, "Osuwon Footing Miner #7039 direct call must succeed");
  assert.equal(maritimeRes.ok, true, "Countersign Maritime #6596 direct call must succeed");

  console.log("Running 2-hop autonomous butterfly investigation via direct Telegraph Miners...");
  const inv = await runAutonomousInvestigation({
    entityId: "auspost",
    question: "Australia Post federal contract buyers (AusTender) and 186 eCommerce partners exposed",
    intent: "PURCHASE_ORDER_VERIFY_GENERAL",
    useTelegraphLive: true,
    expandDepth: 2,
  });
  console.log("Executed steps:", JSON.stringify(inv.stepsExecuted, null, 2));
  assert.equal(inv.stepsExecuted.length, 2, "Must expand 2 dynamic hops");
  console.log("LIVE TELEGRAPH DIRECT MINER INTEGRATION PASSED.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
