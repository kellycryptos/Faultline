import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { getCascadeSnapshot, runAutonomousInvestigation } from "../lib/cascade-engine";
import {
  branchMetric,
  branchProb,
  findIndirectFootprintPaths,
  getActiveBranches,
  getEntityKpis,
  matchesFootprint,
} from "../lib/cascade-view";
import { dispatchWebhooks, listWebhooks } from "../lib/webhooks";
import { WorkspaceMode } from "../lib/types";

const server = new McpServer({
  name: "faultline",
  version: "1.0.0",
});

const ok = (data: unknown) => ({
  content: [{ type: "text" as const, text: JSON.stringify(data, null, 2) }],
});

server.registerTool(
  "get_live_cascades",
  {
    title: "Get Australian Cyber Cascades",
    description:
      "Retrieve active Australian cyber incidents, multi-order branches, Follow the Money flows, and SOCI classifications with full provenance.",
    inputSchema: {
      mode: z.enum(["live", "detonate", "replay"]).optional(),
      severity: z.number().min(0).max(100).optional(),
      duration: z.enum(["24H", "7D", "30D"]).optional(),
      maxHop: z.number().int().min(1).max(8).optional(),
      asOf: z.string().optional().describe("ISO date YYYY-MM-DD for strict historical replay"),
      footprint: z.array(z.string()).optional(),
      entityId: z.string().optional(),
    },
  },
  async ({
    mode = "live",
    severity = 50,
    duration = "7D",
    maxHop,
    asOf = "2026-12-23",
    footprint = [],
    entityId,
  }) => {
    const durIdx = duration === "24H" ? 0 : duration === "30D" ? 2 : 1;
    const snap = getCascadeSnapshot({
      mode: mode as WorkspaceMode,
      severity,
      detDuration: durIdx,
      asOf,
      footprint,
      maxHop,
    });
    if (entityId) {
      const ent = snap.entities[entityId];
      if (!ent) return ok({ error: `Entity ${entityId} not found`, asOf });
      return ok({
        asOf,
        mode,
        severity,
        duration,
        entity: ent,
        kpis: getEntityKpis(ent, mode as WorkspaceMode, severity, durIdx),
      });
    }
    return ok(snap);
  }
);

server.registerTool(
  "get_verification_trace",
  {
    title: "Get Branch Verification Trace",
    description:
      "Inspect the Ask question, answer, evidence trace, assumptions, invalidation conditions, reliability, and probability for a branch.",
    inputSchema: {
      entityId: z.string().default("woolworths"),
      branchId: z.string().optional(),
      severity: z.number().min(0).max(100).optional(),
    },
  },
  async ({ entityId, branchId, severity = 50 }) => {
    const snap = getCascadeSnapshot({ mode: "live", severity });
    const ent = snap.entities[entityId];
    if (!ent) return ok({ error: `Entity ${entityId} not found` });
    const branch = branchId
      ? ent.veins.find((v) => v.id === branchId)
      : ent.veins[0];
    if (!branch) return ok({ error: "No matching branch found" });
    return ok({
      entityId,
      branchId: branch.id,
      epistemicClass: branch.epistemicClass,
      reliability: branch.reliability,
      probabilityPct: branchProb(branch, "live", severity),
      verdict: branch.verdict,
      ask: branch.ask,
      answer: branch.answerSummary,
      timeHorizon: branch.timeHorizon,
      assumptions: branch.assumptions,
      invalidationConditions: branch.invalidationConditions,
      provenance: branch.provenance,
      trace: branch.trace,
    });
  }
);

server.registerTool(
  "check_footprint_exposure",
  {
    title: "Check Enterprise or Government Footprint Exposure",
    description:
      "Assess direct/indirect exposure, SOCI Act 2018 context, affected/recovered services, and material updates for an enterprise footprint.",
    inputSchema: {
      tags: z.array(z.string()).default(["retail", "aws"]),
      organization: z.string().optional(),
      query: z.string().optional().describe("Trace indirect multi-hop paths reaching a specific enterprise, vendor, or sector"),
    },
  },
  async ({ tags, organization, query }) => {
    const snap = getCascadeSnapshot({ mode: "live", footprint: tags });
    const exposures = Object.values(snap.entities)
      .filter((e) => matchesFootprint(e, tags))
      .map((e) => ({
        id: e.id,
        name: e.name,
        sociClassification: `${e.sociClass} · ${e.sociTier}`,
        statusText: e.statusText,
        affectedStates: e.affectedStates,
        affectedServices: e.affectedServices,
        recoveredServices: e.recoveredServices,
        unknowns: e.unknowns,
      }));
    const indirectPaths =
      query || organization
        ? findIndirectFootprintPaths(snap.entities, query || organization || "", {
            mode: "live",
            severity: 50,
            detDuration: 1,
            asOfDate: snap.asOf,
          })
        : [];
    return ok({
      organization: organization || "Enterprise Profile",
      tags,
      matchedCount: exposures.length,
      exposures,
      indirectPaths,
      whatChanged: snap.whatChanged.filter((w) => exposures.some((e) => e.id === w.entityId)),
    });
  }
);

server.registerTool(
  "simulate_detonate",
  {
    title: "Simulate Hypothetical Disruption (Detonate)",
    description:
      "Simulate a 24H, 7D, or 30D hypothetical outage on an anchor or enterprise (e.g. aws-syd, port-melb, woolworths, nab, bunnings).",
    inputSchema: {
      targetId: z.string().default("aws-syd"),
      duration: z.enum(["24H", "7D", "30D"]).default("7D"),
      severity: z.number().min(0).max(100).default(50),
    },
  },
  async ({ targetId, duration, severity }) => {
    const durIdx = duration === "24H" ? 0 : duration === "30D" ? 2 : 1;
    const snap = getCascadeSnapshot({ mode: "detonate", severity, detDuration: durIdx });
    const ent = snap.entities[targetId];
    if (!ent) return ok({ error: `Target ${targetId} not found` });
    const veins = getActiveBranches(ent, {
      mode: "detonate",
      severity,
      detDuration: durIdx,
      asOfDate: snap.asOf,
    });
    return ok({
      simulated: true,
      target: ent.id,
      name: ent.name,
      duration,
      severity,
      kpis: getEntityKpis(ent, "detonate", severity, durIdx),
      branches: veins.map((v) => ({
        id: v.id,
        hop: v.hop,
        label: v.label,
        verdict: "SIMULATED",
        metric: branchMetric(v, "detonate", severity, durIdx),
        probabilityPct: branchProb(v, "detonate", severity, durIdx),
      })),
    });
  }
);

server.registerTool(
  "investigate_cascade_question",
  {
    title: "Initiate Telegraph Investigation",
    description:
      "Run an autonomous Telegraph + Cascade Specialist Miner investigation on an entity/question, verify findings, derive follow-up questions, and update Cascade state.",
    inputSchema: {
      entityId: z.string().optional(),
      question: z.string().min(5),
      intent: z.string().optional(),
      parentBranchId: z.string().optional(),
      expandDepth: z.number().int().min(1).max(3).optional(),
    },
  },
  async ({ entityId, question, intent, parentBranchId, expandDepth }) => {
    const result = await runAutonomousInvestigation({
      entityId,
      question,
      intent,
      parentBranchId,
      expandDepth,
    });
    return ok(result);
  }
);

server.registerTool(
  "get_what_changed_and_calibration",
  {
    title: "Get What Changed & Brier Calibration",
    description:
      "Retrieve material intelligence updates, immutable prediction outcomes, and Brier calibration scores as of a date.",
    inputSchema: {
      asOf: z.string().optional(),
    },
  },
  async ({ asOf = "2026-12-23" }) => {
    const snap = getCascadeSnapshot({ mode: "replay", asOf });
    return ok({
      asOf,
      whatChanged: snap.whatChanged,
      calibration: snap.calibration,
      webhooks: listWebhooks(),
    });
  }
);

server.registerTool(
  "dispatch_reflex_webhook",
  {
    title: "Dispatch Reflex Webhook",
    description: "Trigger registered enterprise webhook sinks with a Cascade reflex event.",
    inputSchema: {
      entityId: z.string().default("woolworths"),
      summary: z.string().default("Cascade reflex trigger check"),
    },
  },
  async ({ entityId, summary }) => {
    const deliveries = await dispatchWebhooks({
      type: "cascade.mcp.reflex",
      entityId,
      footprint: ["retail", "aws", "federal"],
      summary,
      payload: { entityId, summary, timestamp: new Date().toISOString() },
    });
    return ok({ deliveries });
  }
);

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch((err) => {
  console.error("Cascade MCP server error:", err);
  process.exit(1);
});
