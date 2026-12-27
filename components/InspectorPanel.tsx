"use client";

import React, { useMemo, useState } from "react";
import { REPLAY_STEPS, TELEGRAPH_COLLABORATORS } from "@/lib/au-geo";
import {
  branchMetric,
  branchProb,
  getActiveBranches,
  getEntityKpis,
  kindColor,
  matchesFootprint,
} from "@/lib/cascade-view";
import { BrierCalibrationRow } from "@/lib/miners/brier-verifier";
import {
  CascadeEntity,
  FalsifiableClaim,
  VerdictLabel,
  WhatChangedEntry,
  WorkspaceMode,
} from "@/lib/types";

type TabType = "cascade" | "calibration" | "mcp";
type McpToolType =
  | "get_live_cascades"
  | "get_verification_trace"
  | "check_footprint_exposure"
  | "get_what_changed"
  | "simulate_detonate"
  | "get_reflex_triggers";

interface Props {
  entities: Record<string, CascadeEntity>;
  claims: FalsifiableClaim[];
  calibrationRows: BrierCalibrationRow[];
  overallBrier: number | null;
  whatChanged: WhatChangedEntry[];
  mode: WorkspaceMode;
  severity: number;
  detDuration: number;
  maxHop?: number | null;
  replayIdx: number;
  asOfDate: string;
  channels: Record<string, boolean>;
  footprintTags: string[];
  selectedId: string | null;
  selectedVeinId: string | null;
  activeTab: TabType;
  investigating: boolean;
  onChangeTab: (tab: TabType) => void;
  onSelectEntity: (id: string | null) => void;
  onSelectVein: (id: string | null) => void;
  onInvestigate: (
    entityId: string,
    question: string,
    options?: { parentBranchId?: string; expandDepth?: number }
  ) => Promise<void>;
  onFireWebhook: (entityId: string) => Promise<void>;
  onToast: (msg: string) => void;
}

function verdictBadgeCls(verdict: VerdictLabel): string {
  if (verdict === "CONFIRMED") return "b-confirmed";
  if (verdict === "VERIFIED MODEL" || verdict === "ESTIMATE") return "b-modeled";
  if (verdict === "SIMULATED") return "b-saas";
  return "b-open";
}

function renderHighlightedJson(obj: unknown) {
  const str = JSON.stringify(obj, null, 2);
  const re =
    /("(?:\\u[a-zA-Z0-9]{4}|\\[^u]|[^\\"])*"(?:\s*:)?|\b(?:true|false|null)\b|-?\d+(?:\.\d*)?(?:[eE][+\-]?\d+)?)/g;
  const nodes: React.ReactNode[] = [];
  let lastIndex = 0;
  let key = 0;
  for (const match of str.matchAll(re)) {
    const idx = match.index ?? 0;
    if (idx > lastIndex) {
      nodes.push(<React.Fragment key={key++}>{str.slice(lastIndex, idx)}</React.Fragment>);
    }
    const part = match[0];
    let cls = "jn";
    if (part.startsWith('"')) cls = part.endsWith(":") ? "jk" : "js";
    else if (part === "true" || part === "false" || part === "null") cls = "jb";
    nodes.push(
      <span key={key++} className={cls}>
        {part}
      </span>
    );
    lastIndex = idx + part.length;
  }
  if (lastIndex < str.length) {
    nodes.push(<React.Fragment key={key++}>{str.slice(lastIndex)}</React.Fragment>);
  }
  return nodes;
}

export function InspectorPanel({
  entities,
  claims,
  calibrationRows,
  overallBrier,
  whatChanged,
  mode,
  severity,
  detDuration,
  maxHop,
  replayIdx,
  asOfDate,
  channels,
  footprintTags,
  selectedId,
  selectedVeinId,
  activeTab,
  investigating,
  onChangeTab,
  onSelectEntity,
  onSelectVein,
  onInvestigate,
  onFireWebhook,
  onToast,
}: Props) {
  const [mcpTool, setMcpTool] = useState<McpToolType>("get_live_cascades");
  const [customQuestion, setCustomQuestion] = useState("");

  const selectedEntity = selectedId ? entities[selectedId] || null : null;

  const activeVeins = useMemo(() => {
    return getActiveBranches(selectedEntity, {
      mode,
      severity,
      detDuration,
      asOfDate,
      channels,
      maxHop: maxHop ?? undefined,
    });
  }, [selectedEntity, mode, severity, detDuration, asOfDate, channels, maxHop]);

  const mcpPayload = useMemo(() => {
    if (mcpTool === "get_verification_trace") {
      const fallbackEnt = entities.woolworths;
      const v =
        activeVeins.find((x) => x.id === selectedVeinId) ||
        activeVeins[0] ||
        fallbackEnt?.veins[0];
      if (!v) return { tool: mcpTool, status: "no_branch_selected" };
      return {
        tool: "get_verification_trace",
        as_of_timestamp: asOfDate,
        branch_id: v.id,
        epistemic_class: v.epistemicClass,
        reliability: v.reliability,
        eval_probability: branchProb(v, mode, severity, detDuration) / 100,
        verdict: v.verdict,
        ask_question: v.ask,
        answer: v.answerSummary,
        time_horizon: v.timeHorizon,
        assumptions: v.assumptions,
        invalidation_conditions: v.invalidationConditions,
        provenance: v.provenance,
        trace: v.trace,
      };
    }

    if (mcpTool === "check_footprint_exposure") {
      const hits = Object.values(entities)
        .filter((e) => matchesFootprint(e, footprintTags))
        .map((e) => ({
          id: e.id,
          name: e.name,
          soci_classification: `${e.sociClass} · ${e.sociTier}`,
          status: e.statusText,
          affected_services: e.affectedServices,
          recovered_services: e.recoveredServices,
        }));
      return {
        tool: "check_footprint_exposure",
        as_of_timestamp: asOfDate,
        active_footprint: footprintTags,
        matched_count: hits.length,
        exposures: hits,
      };
    }

    if (mcpTool === "get_what_changed") {
      return {
        tool: "get_what_changed",
        as_of_timestamp: asOfDate,
        material_changes: whatChanged.slice(0, 5),
      };
    }

    if (mcpTool === "simulate_detonate") {
      const target = selectedEntity || entities["aws-syd"];
      const simVeins = target ? target.detonateVeins || target.veins : [];
      return {
        tool: "simulate_detonate",
        simulated: true,
        target: target?.id,
        duration: ["24H", "7D", "30D"][detDuration],
        severity,
        kpis: target ? getEntityKpis(target, "detonate", severity, detDuration) : [],
        branches: simVeins.map((v) => ({
          id: v.id,
          label: v.label,
          verdict: "SIMULATED",
          metric: branchMetric(v, mode, severity, detDuration),
          probability: branchProb(v, "detonate", severity, detDuration) / 100,
        })),
      };
    }

    if (mcpTool === "get_reflex_triggers") {
      const wowBranch = entities.woolworths?.veins.find((v) => v.id === "w-growers");
      return {
        tool: "get_reflex_triggers",
        target_bus: "Cascade REST Webhook / MCP",
        as_of_timestamp: asOfDate,
        triggers: [
          {
            id: "rfx-wow-coldchain",
            entity: "woolworths",
            eval_probability: wowBranch ? branchProb(wowBranch, mode, severity) / 100 : 0.68,
            action: "alert_cold_chain_contingency",
          },
          {
            id: "rfx-yotpo-tokens",
            entity: "yotpo",
            eval_probability: 1.0,
            action: "audit_yotpo_integration_and_phishing_defense",
          },
        ],
      };
    }

    return {
      tool: "get_live_cascades",
      mode,
      as_of_timestamp: asOfDate,
      severity_index: severity,
      ci_isac_level: asOfDate >= "2026-12-18" ? "HIGH (Dec 18)" : "ELEVATED",
      active_footprint: footprintTags,
      selected_entity: selectedEntity
        ? {
            id: selectedEntity.id,
            name: selectedEntity.name,
            soci_classification: `${selectedEntity.sociClass} · ${selectedEntity.sociTier}`,
            recovered_services: selectedEntity.recoveredServices,
            affected_services: selectedEntity.affectedServices,
            unknowns: selectedEntity.unknowns,
            money: selectedEntity.money,
            branches: activeVeins.map((v) => ({
              id: v.id,
              hop: v.hop,
              label: v.label,
              epistemic_class: v.epistemicClass,
              reliability: v.reliability,
              eval_probability: branchProb(v, mode, severity, detDuration) / 100,
              verdict: v.verdict,
              model: v.model,
              provenance: v.provenance,
            })),
          }
        : "national_overview",
    };
  }, [
    mcpTool,
    entities,
    activeVeins,
    selectedVeinId,
    asOfDate,
    mode,
    severity,
    footprintTags,
    whatChanged,
    selectedEntity,
    detDuration,
  ]);

  function copyJson(obj: unknown, msg: string) {
    navigator.clipboard?.writeText(JSON.stringify(obj, null, 2)).catch(() => {});
    onToast(msg);
  }

  return (
    <aside className="inspector" aria-label="Intelligence Inspector">
      <div className="insp-tabs" role="tablist">
        <button
          className={`tab-btn ${activeTab === "cascade" ? "active" : ""}`}
          onClick={() => onChangeTab("cascade")}
        >
          Cascade &amp; Verify
        </button>
        <button
          className={`tab-btn ${activeTab === "calibration" ? "active" : ""}`}
          onClick={() => onChangeTab("calibration")}
        >
          Eval Calibration
        </button>
        <button
          className={`tab-btn ${activeTab === "mcp" ? "active" : ""}`}
          onClick={() => onChangeTab("mcp")}
        >
          Agent MCP
        </button>
      </div>

      <div className="insp-body">
        {activeTab === "calibration" && (
          <div>
            <div className="sec-head">
              <span>Miner Calibration Leaderboard</span>
              <span>
                {overallBrier !== null ? `Avg Brier ${overallBrier.toFixed(3)}` : "Pending"} ·{" "}
                {REPLAY_STEPS[replayIdx]?.label || "Dec 23"}
              </span>
            </div>
            <table style={{ width: "100%", borderCollapse: "collapse", marginBottom: 14, fontSize: 11 }}>
              <thead>
                <tr>
                  <th style={{ textAlign: "left", fontFamily: "var(--font-mono)", fontSize: 9.5, textTransform: "uppercase", color: "var(--text-muted)", padding: "6px 4px", borderBottom: "1px solid var(--border)" }}>
                    Miner
                  </th>
                  <th style={{ textAlign: "left", fontFamily: "var(--font-mono)", fontSize: 9.5, textTransform: "uppercase", color: "var(--text-muted)", padding: "6px 4px", borderBottom: "1px solid var(--border)" }}>
                    Brier
                  </th>
                  <th style={{ textAlign: "left", fontFamily: "var(--font-mono)", fontSize: 9.5, textTransform: "uppercase", color: "var(--text-muted)", padding: "6px 4px", borderBottom: "1px solid var(--border)" }}>
                    Acc
                  </th>
                </tr>
              </thead>
              <tbody>
                {calibrationRows.map((r) => (
                  <tr key={r.miner}>
                    <td className="mono" style={{ padding: "7px 4px", borderBottom: "1px solid var(--border)", fontSize: 10, color: "var(--text-primary)" }}>
                      {r.miner}
                    </td>
                    <td className="mono" style={{ padding: "7px 4px", borderBottom: "1px solid var(--border)", color: "var(--text-secondary)" }}>
                      {r.brierScore !== null ? r.brierScore.toFixed(3) : "—"}
                    </td>
                    <td className="mono" style={{ padding: "7px 4px", borderBottom: "1px solid var(--border)", color: "var(--text-secondary)" }}>
                      {r.accuracyPct !== null ? `${r.accuracyPct}% (${r.resolvedCount})` : `0 (${r.pendingCount} open)`}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="sec-head">
              <span>Immutable Prediction Ledger</span>
              <span>Replay Synced</span>
            </div>
            {claims.map((c) => {
              const resolved = c.actual === 0 || c.actual === 1;
              const status = !resolved ? "Pending" : c.actual === 1 ? "Confirmed" : "Falsified";
              const bCls = !resolved ? "b-open" : c.actual === 1 ? "b-money" : "b-confirmed";
              const brier = resolved ? Math.pow(c.conf - (c.actual as number), 2).toFixed(3) : "Unresolved";
              return (
                <div
                  key={c.id}
                  style={{
                    padding: "9px 10px",
                    borderRadius: 5,
                    background: "var(--bg-elevated)",
                    border: "1px solid var(--border)",
                    marginBottom: 7,
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 4 }}>
                    <span className="mono" style={{ fontSize: 10, color: "var(--text-primary)" }}>
                      {c.miner}
                    </span>
                    <span className={`badge ${bCls}`}>{status}</span>
                  </div>
                  <div style={{ fontSize: 11.5, color: "var(--text-primary)", lineHeight: 1.45, marginBottom: 5 }}>
                    {c.text}
                  </div>
                  {c.resolutionNote && (
                    <div style={{ fontSize: 10.5, color: "var(--text-secondary)", marginBottom: 5 }}>
                      {c.resolutionNote}
                    </div>
                  )}
                  <div className="mono" style={{ display: "flex", justifyContent: "space-between", fontSize: 10, color: "var(--text-muted)" }}>
                    <span>Prob {(c.conf * 100).toFixed(0)}% · Due {c.resolveDate}</span>
                    <span>Brier: {brier}</span>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {activeTab === "mcp" && (
          <div>
            <div className="sec-head">
              <span>Agent MCP &amp; REST Parity</span>
              <span>/api/cascades</span>
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 4, marginBottom: 10 }}>
              {(
                [
                  "get_live_cascades",
                  "get_verification_trace",
                  "check_footprint_exposure",
                  "get_what_changed",
                  "simulate_detonate",
                  "get_reflex_triggers",
                ] as McpToolType[]
              ).map((t) => (
                <button
                  key={t}
                  className="mono"
                  onClick={() => setMcpTool(t)}
                  style={{
                    height: 24,
                    padding: "0 7px",
                    borderRadius: 4,
                    border: `1px solid ${mcpTool === t ? "var(--border-strong)" : "var(--border)"}`,
                    background: mcpTool === t ? "var(--bg-hover)" : "var(--bg-canvas)",
                    fontSize: 10,
                    color: mcpTool === t ? "var(--text-primary)" : "var(--text-secondary)",
                  }}
                >
                  {t}
                </button>
              ))}
            </div>

            <div
              style={{
                background: "var(--bg-canvas)",
                border: "1px solid var(--border)",
                borderRadius: 5,
                overflow: "hidden",
                marginBottom: 10,
              }}
            >
              <div
                className="mono"
                style={{
                  padding: "6px 10px",
                  borderBottom: "1px solid var(--border)",
                  display: "flex",
                  justifyContent: "space-between",
                  fontSize: 10,
                  color: "var(--text-muted)",
                }}
              >
                <span>application/json</span>
                <span>{asOfDate}</span>
              </div>
              <pre
                className="mono"
                style={{
                  padding: 10,
                  fontSize: 10.5,
                  lineHeight: 1.5,
                  color: "#CBD5E1",
                  overflow: "auto",
                  maxHeight: "calc(100vh - 290px)",
                  whiteSpace: "pre",
                }}
              >
                {renderHighlightedJson(mcpPayload)}
              </pre>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
              <button
                onClick={() => copyJson(mcpPayload, "Agent MCP JSON copied")}
                style={{
                  height: 32,
                  borderRadius: 5,
                  border: "1px solid var(--border-strong)",
                  background: "var(--bg-elevated)",
                  fontSize: 11.5,
                  fontWeight: 500,
                }}
              >
                Copy JSON
              </button>
              <button
                onClick={() => onFireWebhook(selectedEntity?.id || "woolworths")}
                style={{
                  height: 32,
                  borderRadius: 5,
                  border: "1px solid var(--border-strong)",
                  background: "var(--bg-elevated)",
                  fontSize: 11.5,
                  fontWeight: 500,
                }}
              >
                Fire Reflex Webhook
              </button>
            </div>

            <div style={{ marginTop: 14, paddingTop: 12, borderTop: "1px solid var(--border)" }}>
              <div className="sec-head" style={{ marginBottom: 6 }}>
                <span>Telegraph Builders</span>
                <span>{TELEGRAPH_COLLABORATORS.length} contributors</span>
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
                {TELEGRAPH_COLLABORATORS.map((c) => (
                  <a
                    key={c.builder}
                    href={c.url}
                    target="_blank"
                    rel="noreferrer"
                    style={{
                      display: "block",
                      padding: "7px 8px",
                      borderRadius: 4,
                      border: "1px solid var(--border)",
                      background: "var(--bg-elevated)",
                      textDecoration: "none",
                      color: "inherit",
                    }}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 6 }}>
                      <span style={{ fontSize: 11, fontWeight: 600, color: "var(--text-primary)" }}>
                        {c.builder}
                      </span>
                      <span className="mono" style={{ fontSize: 9.5, color: "#5EC99F" }}>
                        {c.miners}
                      </span>
                    </div>
                    <div style={{ fontSize: 10, color: "var(--text-muted)", marginTop: 2, lineHeight: 1.35 }}>
                      {c.role}
                    </div>
                  </a>
                ))}
              </div>
            </div>
          </div>
        )}

        {activeTab === "cascade" && !selectedEntity && (
          <div>
            <div
              style={{
                padding: "11px 12px",
                borderRadius: 5,
                background: "var(--bg-elevated)",
                border: "1px solid var(--border)",
                marginBottom: 12,
              }}
            >
              <div className="sec-head" style={{ marginBottom: 4 }}>
                <span>National Overview</span>
                <span>{REPLAY_STEPS[replayIdx]?.label || "Dec 23"}, 2026</span>
              </div>
              <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 4 }}>
                Faultline · Australia Cyber-Impact Desk
              </div>
              <div style={{ fontSize: 11.5, color: "var(--text-secondary)", lineHeight: 1.5 }}>
                {mode === "replay"
                  ? `Replay (${REPLAY_STEPS[replayIdx]?.label}): ${REPLAY_STEPS[replayIdx]?.note}.`
                  : mode === "detonate"
                    ? "Select any anchor or entity to simulate 24H / 7D / 30D cascade propagation."
                    : "Select an incident or anchor to inspect verified consequences, Follow the Money flows, and Telegraph provenance."}
              </div>
            </div>

            {whatChanged.length > 0 && (
              <div style={{ marginBottom: 12 }}>
                <div className="sec-head">
                  <span>What Changed</span>
                  <span>{whatChanged.length} updates</span>
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
                  {whatChanged.slice(0, 3).map((wc) => (
                    <button
                      key={wc.id}
                      onClick={() => onSelectEntity(wc.entityId)}
                      style={{
                        textAlign: "left",
                        padding: "8px 10px",
                        borderRadius: 5,
                        border: "1px solid var(--border)",
                        background: "var(--bg-canvas)",
                      }}
                    >
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 3 }}>
                        <span style={{ fontSize: 11.5, fontWeight: 600, color: "var(--text-primary)" }}>
                          {wc.entityName}
                        </span>
                        <span className="mono" style={{ fontSize: 9.5, color: "var(--c-money)" }}>
                          {wc.ts}
                        </span>
                      </div>
                      <div style={{ fontSize: 11, color: "var(--text-secondary)", lineHeight: 1.4 }}>
                        {wc.summary}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="sec-head">
              <span>Live Incidents &amp; Detonate Anchors</span>
              <span>{Object.keys(entities).length} nodes</span>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
              {Object.values(entities).map((e) => {
                const bCls =
                  e.status === "confirmed"
                    ? "b-confirmed"
                    : e.status === "saas"
                      ? "b-saas"
                      : "b-open";
                const dim = matchesFootprint(e, footprintTags) ? 1 : 0.3;
                return (
                  <button
                    key={e.id}
                    onClick={() => onSelectEntity(e.id)}
                    style={{
                      width: "100%",
                      textAlign: "left",
                      padding: "9px 10px",
                      borderRadius: 5,
                      border: "1px solid var(--border)",
                      background: "var(--bg-elevated)",
                      display: "flex",
                      flexDirection: "column",
                      gap: 4,
                      opacity: dim,
                    }}
                  >
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6 }}>
                      <span style={{ display: "flex", alignItems: "center", gap: 7, fontSize: 12, fontWeight: 500 }}>
                        <span className="dot" style={{ background: kindColor(e.status) }} />
                        {e.name}
                      </span>
                      <span className={`badge ${bCls}`}>{e.statusText}</span>
                    </div>
                    <div style={{ display: "flex", justifyContent: "space-between", fontSize: 10.5, color: "var(--text-muted)", paddingLeft: 13 }}>
                      <span>{e.sector}</span>
                      <span className="mono">{e.dateLabel}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {activeTab === "cascade" && selectedEntity && (
          <div>
            <button
              onClick={() => onSelectEntity(null)}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 4,
                fontSize: 11,
                color: "var(--text-muted)",
                marginBottom: 8,
              }}
            >
              ← National Overview
            </button>

            <div style={{ paddingBottom: 10, borderBottom: "1px solid var(--border)", marginBottom: 10 }}>
              <div style={{ fontSize: 15, fontWeight: 600, marginBottom: 3 }}>
                {selectedEntity.name}
              </div>
              <div style={{ fontSize: 11.5, color: "var(--text-secondary)" }}>
                {selectedEntity.sector}
              </div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 6 }}>
                <span
                  className={`badge ${
                    mode === "detonate"
                      ? "b-saas"
                      : selectedEntity.status === "saas"
                        ? "b-saas"
                        : selectedEntity.status === "confirmed"
                          ? "b-confirmed"
                          : "b-open"
                  }`}
                >
                  {mode === "detonate" && selectedEntity.detonateVeins
                    ? "SYNTHETIC DETONATE"
                    : selectedEntity.scope}
                </span>
                <span className="badge b-open">{selectedEntity.dateLabel}</span>
              </div>
            </div>

            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                padding: "7px 9px",
                borderRadius: 4,
                background: "var(--bg-canvas)",
                border: "1px solid var(--border)",
                fontSize: 11,
                color: "var(--text-secondary)",
                marginBottom: 10,
              }}
            >
              <span>SOCI: {selectedEntity.sociClass}</span>
              <span className="mono" style={{ fontSize: 10, color: "var(--text-muted)" }}>
                {selectedEntity.sociTier}
              </span>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 6, marginBottom: 10 }}>
              {getEntityKpis(selectedEntity, mode, severity, detDuration).map((k) => (
                <div
                  key={k.label}
                  style={{
                    padding: "8px 9px",
                    borderRadius: 5,
                    background: "var(--bg-elevated)",
                    border: "1px solid var(--border)",
                  }}
                >
                  <div className="mono" style={{ fontSize: 12.5, fontWeight: 600 }}>
                    {k.val}
                  </div>
                  <div style={{ fontSize: 10, color: "var(--text-muted)", marginTop: 2 }}>
                    {k.label}
                  </div>
                </div>
              ))}
            </div>

            {selectedEntity.evidenceGate && (
              <div
                style={{
                  padding: "9px 11px",
                  borderRadius: 5,
                  background: "var(--c-open-bg)",
                  border: "1px solid rgba(123, 135, 156, 0.35)",
                  marginBottom: 10,
                }}
              >
                <div className="mono" style={{ fontSize: 10, fontWeight: 600, textTransform: "uppercase", marginBottom: 3 }}>
                  Evidence Discipline Gate
                </div>
                <div style={{ fontSize: 11.5, color: "var(--text-secondary)", lineHeight: 1.45 }}>
                  {selectedEntity.evidenceGate}
                </div>
              </div>
            )}

            <p style={{ fontSize: 11.5, color: "var(--text-secondary)", lineHeight: 1.5, marginBottom: 10 }}>
              {selectedEntity.summary}
            </p>

            {/* Operational Status: Recovered vs Affected vs Unknown */}
            <div
              style={{
                padding: "8px 10px",
                borderRadius: 5,
                background: "var(--bg-canvas)",
                border: "1px solid var(--border)",
                marginBottom: 10,
                fontSize: 11,
                display: "flex",
                flexDirection: "column",
                gap: 5,
              }}
            >
              <div>
                <span className="mono" style={{ color: "var(--c-money)", fontSize: 9.5 }}>RECOVERED: </span>
                <span style={{ color: "var(--text-secondary)" }}>
                  {selectedEntity.recoveredServices.join(" · ")}
                </span>
              </div>
              <div>
                <span className="mono" style={{ color: "var(--c-confirmed)", fontSize: 9.5 }}>AFFECTED: </span>
                <span style={{ color: "var(--text-secondary)" }}>
                  {selectedEntity.affectedServices.join(" · ")}
                </span>
              </div>
              <div>
                <span className="mono" style={{ color: "var(--c-open)", fontSize: 9.5 }}>UNKNOWN: </span>
                <span style={{ color: "var(--text-secondary)" }}>
                  {selectedEntity.unknowns.join(" · ")}
                </span>
              </div>
            </div>

            {/* Follow the Money */}
            {selectedEntity.money && mode !== "detonate" && (
              <div
                style={{
                  padding: "9px 10px",
                  borderRadius: 5,
                  background: "var(--bg-elevated)",
                  border: "1px solid rgba(52, 168, 123, 0.3)",
                  marginBottom: 12,
                }}
              >
                <div className="sec-head" style={{ marginBottom: 5, color: "#5EC99F" }}>
                  <span>Follow the Money</span>
                  <span>{selectedEntity.money.asxTicker || "Economic Flow"}</span>
                </div>
                <div style={{ fontSize: 11, color: "var(--text-primary)", marginBottom: 4 }}>
                  {selectedEntity.money.directLossEstimate}
                </div>
                {selectedEntity.money.marketReaction && (
                  <div className="mono" style={{ fontSize: 10, color: "#E8B55E", marginBottom: 5 }}>
                    {selectedEntity.money.marketReaction}
                  </div>
                )}
                {selectedEntity.money.displacedDemandFlows.map((flow) => (
                  <div
                    key={flow.target}
                    style={{
                      paddingTop: 5,
                      marginTop: 5,
                      borderTop: "1px solid var(--border)",
                      fontSize: 10.5,
                    }}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", color: "var(--text-primary)" }}>
                      <span>{flow.target}</span>
                      <span className="mono" style={{ color: "#5EC99F" }}>{flow.estimatedShift}</span>
                    </div>
                    <div style={{ color: "var(--text-muted)", fontSize: 10, marginTop: 2 }}>
                      {flow.caveat}
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="sec-head">
              <span>Cascade Branches · Ask → Verify</span>
              <span>{activeVeins.length} active</span>
            </div>

            {mode !== "replay" && (
              <button
                disabled={investigating}
                onClick={() =>
                  onInvestigate(
                    selectedEntity.id,
                    selectedEntity.unknowns[0] ||
                      `Expand next 2 downstream dependencies & economic consequences for ${selectedEntity.name}`,
                    {
                      parentBranchId: selectedVeinId || activeVeins[activeVeins.length - 1]?.id,
                      expandDepth: 2,
                    }
                  )
                }
                style={{
                  width: "100%",
                  height: 28,
                  marginBottom: 8,
                  borderRadius: 4,
                  border: "1px solid rgba(52, 168, 123, 0.45)",
                  background: "var(--c-money-bg)",
                  color: "#5EC99F",
                  fontSize: 10.5,
                  fontFamily: "var(--font-mono)",
                }}
              >
                {investigating
                  ? "Expanding Butterfly via Direct Telegraph Miners..."
                  : "+ Expand Butterfly (+2 Hops via Telegraph Miners)"}
              </button>
            )}

            {activeVeins.map((v) => {
              const isSel = selectedVeinId === v.id;
              const prob = branchProb(v, mode, severity, detDuration);
              const col = kindColor(v.kind);
              const probDisplay =
                v.epistemicClass === "confirmed"
                  ? "CONFIRMED"
                  : v.epistemicClass === "open_question"
                    ? "0% LINK"
                    : `${prob}% PROB`;

              return (
                <div
                  key={v.id}
                  data-vein-card={v.id}
                  style={{
                    borderRadius: 5,
                    border: `1px solid ${isSel ? "var(--border-strong)" : "var(--border)"}`,
                    background: "var(--bg-elevated)",
                    marginBottom: 7,
                    overflow: "hidden",
                  }}
                >
                  <button
                    onClick={() => onSelectVein(isSel ? null : v.id)}
                    style={{
                      width: "100%",
                      textAlign: "left",
                      padding: "9px 10px",
                      display: "flex",
                      flexDirection: "column",
                      gap: 6,
                    }}
                  >
                    <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 8 }}>
                      <span style={{ display: "flex", alignItems: "center", gap: 7, minWidth: 0 }}>
                        <span className="dot" style={{ background: col }} />
                        <span style={{ fontSize: 12, fontWeight: 600, lineHeight: 1.3 }}>
                          {v.label}
                        </span>
                      </span>
                      <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", flexShrink: 0, gap: 3 }}>
                        <span className="mono" style={{ fontSize: 10.5, fontWeight: 600, color: col }}>
                          {probDisplay}
                        </span>
                        <div style={{ width: 66, height: 3, background: "#232B3A", borderRadius: 2, overflow: "hidden" }}>
                          <div style={{ width: `${prob}%`, height: "100%", background: col }} />
                        </div>
                      </div>
                    </div>

                    <div style={{ display: "flex", justifyContent: "space-between", fontSize: 10.5, color: "var(--text-secondary)" }}>
                      <span className="mono">{branchMetric(v, mode, severity, detDuration)}</span>
                      <span>
                        Rel: {v.reliability.toUpperCase()} · Brier {v.brier.toFixed(3)}
                      </span>
                    </div>

                    <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
                      <span className="mono" style={{ padding: "2px 6px", borderRadius: 3, background: "var(--bg-canvas)", border: "1px solid var(--border-strong)", fontSize: 9.5 }}>
                        {v.model}
                      </span>
                      {v.apis.slice(0, 2).map((a) => (
                        <span key={a} className="mono" style={{ padding: "2px 6px", borderRadius: 3, background: "var(--bg-canvas)", border: "1px solid var(--border)", fontSize: 9.5, color: "var(--text-secondary)" }}>
                          {a}
                        </span>
                      ))}
                      <span className={`badge ${verdictBadgeCls(v.verdict)}`} style={{ height: 17 }}>
                        {v.verdict}
                      </span>
                    </div>
                  </button>

                  {isSel && (
                    <div
                      style={{
                        padding: 10,
                        borderTop: "1px solid var(--border)",
                        background: "var(--bg-surface)",
                        display: "flex",
                        flexDirection: "column",
                        gap: 8,
                      }}
                    >
                      <div
                        style={{
                          padding: "8px 9px",
                          borderRadius: 4,
                          background: "var(--bg-canvas)",
                          border: "1px solid var(--border)",
                          borderLeft: "2px solid var(--c-modeled)",
                        }}
                      >
                        <div className="mono" style={{ fontSize: 9, fontWeight: 600, letterSpacing: "0.06em", textTransform: "uppercase", color: "var(--c-modeled)", marginBottom: 3 }}>
                          ASK · Investigation Question
                        </div>
                        <div style={{ fontSize: 11.5, lineHeight: 1.45 }}>{v.ask}</div>
                      </div>

                      <div style={{ fontSize: 11, color: "var(--text-primary)", lineHeight: 1.45 }}>
                        {v.answerSummary}
                      </div>

                      <div style={{ fontSize: 10.5, color: "var(--text-secondary)", background: "var(--bg-canvas)", padding: "7px 8px", borderRadius: 4, border: "1px solid var(--border)" }}>
                        <div><strong style={{ color: "var(--text-primary)" }}>Horizon:</strong> {v.timeHorizon}</div>
                        {v.assumptions.length > 0 && (
                          <div><strong style={{ color: "var(--text-primary)" }}>Assumptions:</strong> {v.assumptions.join("; ")}</div>
                        )}
                        {v.invalidationConditions.length > 0 && (
                          <div><strong style={{ color: "var(--text-primary)" }}>Invalidated if:</strong> {v.invalidationConditions.join("; ")}</div>
                        )}
                      </div>

                      <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
                        {v.trace.map((t, idx) => (
                          <div key={idx} style={{ display: "grid", gridTemplateColumns: "14px 1fr auto", gap: 6, fontSize: 11, color: "var(--text-secondary)" }}>
                            <span className="mono" style={{ color: t.ok ? "#34A87B" : "#D99B38" }}>
                              {t.ok ? "✓" : "!"}
                            </span>
                            <span>{t.text}</span>
                            <span className="mono" style={{ fontSize: 9.5, color: "var(--text-muted)" }}>{t.ts}</span>
                          </div>
                        ))}
                      </div>

                      <div className="mono" style={{ paddingTop: 6, borderTop: "1px solid var(--border)", fontSize: 9.5, color: "var(--text-muted)", display: "flex", flexDirection: "column", gap: 2 }}>
                        <div style={{ display: "flex", justifyContent: "space-between" }}>
                          <span>{v.evalEngine} · {v.consensus}</span>
                          <span>Hop {v.hop}</span>
                        </div>
                        {v.provenance.signalHash && (
                          <div>signal: {v.provenance.signalHash.slice(0, 18)}…</div>
                        )}
                      </div>

                      {(v.followUpSuggestions?.[0] || v.unresolvedQuestions[0]) && (
                        <button
                          disabled={investigating}
                          onClick={() =>
                            onInvestigate(
                              selectedEntity.id,
                              v.followUpSuggestions?.[0] || v.unresolvedQuestions[0],
                              { parentBranchId: v.id, expandDepth: 1 }
                            )
                          }
                          style={{
                            width: "100%",
                            height: 28,
                            borderRadius: 4,
                            border: "1px solid rgba(217, 155, 56, 0.45)",
                            background: "var(--c-modeled-bg)",
                            color: "var(--c-modeled)",
                            fontSize: 10.5,
                            fontFamily: "var(--font-mono)",
                          }}
                        >
                          {investigating ? "Investigating via Telegraph..." : "+ Investigate Follow-Up via Telegraph"}
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}

            {/* Direct Telegraph Follow-Up Query */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!customQuestion.trim() || investigating) return;
                const q = customQuestion.trim();
                setCustomQuestion("");
                onInvestigate(selectedEntity.id, q);
              }}
              style={{ display: "flex", gap: 6, marginTop: 8 }}
            >
              <input
                type="text"
                value={customQuestion}
                onChange={(e) => setCustomQuestion(e.target.value)}
                placeholder={`Ask Telegraph about ${selectedEntity.short}...`}
                style={{
                  flex: 1,
                  height: 30,
                  padding: "0 9px",
                  borderRadius: 5,
                  border: "1px solid var(--border)",
                  background: "var(--bg-canvas)",
                  color: "var(--text-primary)",
                  fontSize: 11,
                }}
              />
              <button
                type="submit"
                disabled={investigating || !customQuestion.trim()}
                className="mono"
                style={{
                  height: 30,
                  padding: "0 10px",
                  borderRadius: 5,
                  border: "1px solid var(--border-strong)",
                  background: "var(--bg-elevated)",
                  fontSize: 10.5,
                }}
              >
                {investigating ? "..." : "Ask"}
              </button>
            </form>

            <button
              onClick={() => {
                const brief =
                  `# Faultline Intelligence Brief — ${selectedEntity.name}\nDate: ${asOfDate}\nSOCI: ${selectedEntity.sociClass} (${selectedEntity.sociTier})\n` +
                  `Recovered: ${selectedEntity.recoveredServices.join("; ")}\n` +
                  `Affected: ${selectedEntity.affectedServices.join("; ")}\n` +
                  `Branches:\n` +
                  activeVeins
                    .map(
                      (v) =>
                        `- ${v.label}: ${branchProb(v, mode, severity)}% [${v.verdict}, reliability=${v.reliability}] (${v.model})`
                    )
                    .join("\n");
                navigator.clipboard?.writeText(brief).catch(() => {});
                onToast("Dated Evidence Brief copied to clipboard");
              }}
              style={{
                width: "100%",
                height: 32,
                borderRadius: 5,
                border: "1px solid var(--border-strong)",
                background: "var(--bg-elevated)",
                fontSize: 11.5,
                fontWeight: 500,
                marginTop: 8,
              }}
            >
              Export Dated Evidence Brief
            </button>
          </div>
        )}
      </div>
    </aside>
  );
}
