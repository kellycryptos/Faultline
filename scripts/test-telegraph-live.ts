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

  console.log("Testing direct Telegraph Miner calls (Truvian #7052/#6479, Money Owed #7116, Osuwon #7039, Countersign #6596, Chrysolite #6895)...");
  const [asxRes, filingsRes, supRes] = await Promise.all([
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
  ]);
  const [dnsRes, maritimeRes, nemRes] = await Promise.all([
    callTelegraphMiner(TELEGRAPH_CASCADE_MINERS.dnsDependency.id, {
      method: "GET",
      endpoint: "/footing",
      payload: { domains: "woolworths.com.au,kmart.com.au,auspost.com.au" },
    }),
    callTelegraphMiner(TELEGRAPH_CASCADE_MINERS.countersignMaritime.id, {
      method: "GET",
      endpoint: "/port",
      payload: { port: "Melbourne" },
      timeoutMs: 25_000,
    }),
    callTelegraphMiner(TELEGRAPH_CASCADE_MINERS.auGridPrice.id, {
      method: "GET",
      endpoint: "/aemo-price",
      payload: { node_or_zone: "VIC1" },
      timeoutMs: 25_000,
    }),
  ]);

  console.log("Truvian #7052:", asxRes.ok, asxRes.minerName, asxRes.receiptHash, asxRes.error || "");
  console.log("Truvian #6479:", filingsRes.ok, filingsRes.minerName, filingsRes.receiptHash, filingsRes.error || "");
  console.log("Money Owed #7116:", supRes.ok, supRes.minerName, supRes.receiptHash, supRes.error || "");
  console.log("Osuwon #7039:", dnsRes.ok, dnsRes.minerName, dnsRes.receiptHash, dnsRes.error || "");
  console.log("Countersign Maritime #6596:", maritimeRes.ok, maritimeRes.minerName, maritimeRes.receiptHash, maritimeRes.error || "");
  console.log("Chrysolite AEMO #6895:", nemRes.ok, nemRes.minerName, nemRes.receiptHash, nemRes.error || "");

  console.log("Testing SkyClaim approved Telegraph Miners (#6774 GLEIF, #6767 CVE, #6777 TLS, #6778 URL, #6769 DNS)...");
  const [gleifRes, cveRes, tlsRes] = await Promise.all([
    callTelegraphMiner(TELEGRAPH_CASCADE_MINERS.skyclaimGleif.id, {
      method: "GET",
      endpoint: "/corporate",
      payload: { company: "Woolworths Group Limited", jurisdiction: "AU" },
    }),
    callTelegraphMiner(TELEGRAPH_CASCADE_MINERS.skyclaimCve.id, {
      method: "GET",
      endpoint: "/cve",
      payload: { cve_id: "CVE-2024-3094" },
    }),
    callTelegraphMiner(TELEGRAPH_CASCADE_MINERS.skyclaimTls.id, {
      method: "GET",
      endpoint: "/ssl",
      payload: { host: "woolworths.com.au" },
    }),
  ]);
  console.log("SkyClaim GLEIF #6774:", gleifRes.ok, gleifRes.receiptHash, gleifRes.error || "");
  console.log("SkyClaim CVE #6767:", cveRes.ok, cveRes.receiptHash, cveRes.error || "");
  console.log("SkyClaim TLS #6777:", tlsRes.ok, tlsRes.receiptHash, tlsRes.error || "");
  assert.equal(gleifRes.ok, true, "SkyClaim GLEIF #6774 must succeed");
  assert.equal(cveRes.ok, true, "SkyClaim CVE #6767 must succeed");
  assert.equal(tlsRes.ok, true, "SkyClaim TLS #6777 must succeed");

  console.log("Testing newly approved SkyClaim Miners (#7808 ASX, #7810 EmailSec, #7814 Sentiment, #7816 US Equity)...");
  const [asxBackupRes, emailSecRes, sentRes, usEqRes] = await Promise.all([
    callTelegraphMiner(TELEGRAPH_CASCADE_MINERS.skyclaimAsx.id, {
      method: "GET",
      endpoint: "/asx-price",
      payload: { ticker: "WOW" },
    }),
    callTelegraphMiner(TELEGRAPH_CASCADE_MINERS.skyclaimEmailSec.id, {
      method: "GET",
      endpoint: "/email-security",
      payload: { domain: "woolworths.com.au" },
    }),
    callTelegraphMiner(TELEGRAPH_CASCADE_MINERS.skyclaimSentiment.id, {
      method: "GET",
      endpoint: "/sentiment",
      payload: { text: "Severe data breach caused customer outrage and halted online orders." },
    }),
    callTelegraphMiner(TELEGRAPH_CASCADE_MINERS.skyclaimUsEquity.id, {
      method: "GET",
      endpoint: "/stock-price",
      payload: { symbol: "AMZN" },
    }),
  ]);
  console.log("SkyClaim ASX #7808:", asxBackupRes.ok, asxBackupRes.receiptHash, asxBackupRes.error || "");
  console.log("SkyClaim EmailSec #7810:", emailSecRes.ok, emailSecRes.receiptHash, emailSecRes.error || "");
  console.log("SkyClaim Sentiment #7814:", sentRes.ok, sentRes.receiptHash, sentRes.error || "");
  console.log("SkyClaim US Equity #7816:", usEqRes.ok, usEqRes.receiptHash, usEqRes.error || "");
  assert.equal(asxBackupRes.ok, true, "SkyClaim ASX #7808 must succeed");
  assert.equal(emailSecRes.ok, true, "SkyClaim EmailSec #7810 must succeed");
  assert.equal(sentRes.ok, true, "SkyClaim Sentiment #7814 must succeed");
  assert.equal(usEqRes.ok, true, "SkyClaim US Equity #7816 must succeed");

  assert.equal(asxRes.ok, true, "Truvian ASX Miner #7052 direct call must succeed");
  assert.equal(filingsRes.ok, true, "Truvian Filings Miner #6479 direct call must succeed");
  assert.equal(supRes.ok, true, "Money Owed Miner #7116 direct call must succeed");
  assert.equal(dnsRes.ok, true, "Osuwon Footing Miner #7039 direct call must succeed");
  assert.equal(maritimeRes.ok, true, "Countersign Maritime #6596 direct call must succeed");
  assert.equal(nemRes.ok, true, "Chrysolite AEMO NEM #6895 direct call must succeed");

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
