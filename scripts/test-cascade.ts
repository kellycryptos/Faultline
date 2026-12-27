import assert from "node:assert/strict";
import { getCascadeSnapshot, runAutonomousInvestigation } from "../lib/cascade-engine";
import { computeBrierCalibration, verifyClaimAlignment } from "../lib/miners/brier-verifier";
import { runSupplyLogisticsMiner } from "../lib/miners/supply-logistics";
import { runAsxFinancialMiner } from "../lib/miners/asx-financial";
import { runSociDependencyMiner } from "../lib/miners/soci-dependency";
import { INITIAL_CLAIMS } from "../lib/cascade-data";
import { dispatchWebhooks, listWebhooks, registerWebhook } from "../lib/webhooks";

async function main() {
  console.log("1. Verifying Live snapshot & initial Australian coverage...");
  const live = getCascadeSnapshot({ mode: "live", severity: 50, asOf: "2026-12-23" });
  assert.ok(live.entities.woolworths, "Woolworths must exist");
  assert.ok(live.entities.yotpo, "Yotpo must exist");
  assert.ok(live.entities.auspost, "Australia Post must exist");
  assert.ok(live.entities["home-affairs"], "Home Affairs must exist");
  assert.ok(live.entities.agd, "Attorney-General's Dept must exist");
  assert.ok(live.entities.bunnings, "Bunnings must exist");
  assert.ok(live.entities.aldi, "Aldi must exist");
  assert.ok(live.entities.nab, "NAB must exist");
  assert.ok(live.entities["aws-syd"], "AWS Sydney anchor must exist");
  assert.ok(live.entities["port-melb"], "Port of Melbourne anchor must exist");

  console.log("2. Verifying strict Replay historical isolation (no future leakage)...");
  const dec04 = getCascadeSnapshot({ mode: "replay", asOf: "2026-12-04" });
  assert.ok(dec04.entities.woolworths, "Woolworths visible on Dec 4");
  assert.equal(dec04.entities.woolworths.dateLabel, "As of Dec 4", "Replay dateLabel must not show future Dec 23 range");
  assert.equal(dec04.entities.yotpo, undefined, "Yotpo must NOT appear on Dec 4");
  assert.equal(dec04.entities["home-affairs"], undefined, "Home Affairs must NOT appear on Dec 4");
  const dec04Claim = dec04.calibration.visibleClaims.find((c) => c.id === "cl-1");
  assert.equal(dec04Claim, undefined, "Claim created Dec 9 must not exist on Dec 4");

  const dec12 = getCascadeSnapshot({ mode: "replay", asOf: "2026-12-12" });
  const dec12WoolClaim = dec12.calibration.visibleClaims.find((c) => c.id === "cl-1");
  assert.ok(dec12WoolClaim, "cl-1 created Dec 9 is visible on Dec 12");
  assert.equal(dec12WoolClaim?.actual, null, "cl-1 resolves Dec 18, so on Dec 12 actual MUST remain null");

  console.log("3. Verifying Anti-Correlation Gate (no causal inference from simultaneous reporting)...");
  const gateCheck = verifyClaimAlignment({
    claim: "Home Affairs incident is linked to the Woolworths threat actor",
    evidenceText: "Zero shared IOCs; disjoint incident; opportunistic disparate syndicates.",
    proposedProb: 0.75,
  });
  assert.equal(gateCheck.antiCorrelationGateTriggered, true, "Anti-correlation gate must fire");
  assert.ok(gateCheck.calibratedProbability <= 0.1, "Probability must stay near zero when disjoint");

  console.log("4. Verifying Brier calibration math & unresolved claim handling...");
  const cal = computeBrierCalibration(INITIAL_CLAIMS, "2026-12-23");
  assert.ok(cal.overallBrier !== null && cal.overallBrier < 0.15, "Resolved Brier score computed");
  const pending = cal.visibleClaims.filter((c) => c.actual === null);
  assert.ok(pending.length >= 2, "Pending Q2/January claims remain unresolved");

  console.log("5. Verifying Specialist Miners (Supply, ASX, SOCI)...");
  const [supply, asx, soci] = await Promise.all([
    runSupplyLogisticsMiner({ node: "Port of Melbourne", durationHours: 168, severity: 60 }),
    runAsxFinancialMiner({ ticker: "WOW.AX" }),
    runSociDependencyMiner({ organization: "woolworths" }),
  ]);
  assert.ok(supply.quantifiedImpact.teuBacklogEstimate! > 0, "Port of Melbourne TEU backlog computed");
  assert.equal(asx.ticker, "WOW.AX");
  assert.equal(soci.sociClassification.regulatedUnderSoci2018, true);

  console.log("6. Verifying multi-hop butterfly expansion + indirect Footprint paths + webhook...");
  registerWebhook({ url: "http://127.0.0.1:9/unused-sink", label: "Test Sink" });
  const inv = await runAutonomousInvestigation({
    entityId: "woolworths",
    question: "Are Coles and independent grocers absorbing displaced SE-QLD berry volume?",
    useTelegraphLive: false,
    expandDepth: 2,
  });
  assert.equal(inv.ok, true);
  assert.equal(inv.stepsExecuted.length, 2, "Butterfly expandDepth=2 executes 2 chained hops");
  assert.ok(inv.branch.hop >= 3, "Dynamic cascade expands past 2 hops");
  assert.ok(inv.derivedFollowUp.length > 10, "Follow-up question autonomously generated");
  assert.ok(inv.webhookDeliveries.length >= 1, "Webhook delivery attempted");
  const fpSnap = getCascadeSnapshot({ mode: "live", footprintQuery: "Services Australia" });
  assert.ok(fpSnap.footprintPaths.length >= 1, "Indirect Footprint path finds Services Australia via AusPost");
  const hooks = listWebhooks();
  assert.ok(hooks.recentDeliveries.length >= 1);

  const d = await dispatchWebhooks({
    type: "cascade.test",
    entityId: "yotpo",
    footprint: ["yotpo"],
    summary: "Test dispatch",
    payload: {},
  });
  assert.ok(d.length >= 1);

  const det24Best = getCascadeSnapshot({ mode: "detonate", detDuration: 0, severity: 10 });
  const det30Worst = getCascadeSnapshot({ mode: "detonate", detDuration: 2, severity: 90 });
  const pom24 = det24Best.entities["port-melb"].detonateVeins || [];
  const pom30 = det30Worst.entities["port-melb"].detonateVeins || [];
  assert.ok(pom30.length > pom24.length, "30D Worst Detonate must uncover more cascade hops than 24H Best");

  console.log("ALL TELEGRAPH CASCADE UNIT & LIFECYCLE TESTS PASSED.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
