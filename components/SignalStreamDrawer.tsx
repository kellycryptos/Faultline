"use client";

import React from "react";
import { SignalStreamItem } from "@/lib/types";

interface Props {
  open: boolean;
  items: SignalStreamItem[];
  tickRunning: boolean;
  autoCycle: boolean;
  telegraphReady: boolean;
  onToggleAutoCycle: () => void;
  onRunTick: () => Promise<void>;
  onClose: () => void;
  onSelectEntity: (id: string) => void;
}

export function SignalStreamDrawer({
  open,
  items,
  tickRunning,
  autoCycle,
  telegraphReady,
  onToggleAutoCycle,
  onRunTick,
  onClose,
  onSelectEntity,
}: Props) {
  return (
    <aside className={`stream-drawer ${open ? "open" : ""}`} aria-label="Telegraph Signal Stream">
      <div
        style={{
          padding: "12px 14px",
          borderBottom: "1px solid var(--border)",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 8,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 600, fontSize: 12.5 }}>
          <span className="stream-dot" />
          <span>Telegraph Signal Stream</span>
          <span
            className="mono"
            style={{
              fontSize: 9.5,
              padding: "1px 5px",
              borderRadius: 3,
              background: telegraphReady ? "var(--c-money-bg)" : "var(--c-open-bg)",
              color: telegraphReady ? "#5EC99F" : "#9FAAC0",
            }}
          >
            {telegraphReady ? "TELEGRAPH LIVE" : "SANDBOX"}
          </span>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <button
            className={`pill-btn ${autoCycle ? "active" : ""}`}
            onClick={onToggleAutoCycle}
            title="Toggle autonomous background investigation loop"
          >
            {autoCycle ? "Auto: ON" : "Auto: OFF"}
          </button>
          <button
            className="pill-btn"
            disabled={tickRunning}
            onClick={onRunTick}
          >
            {tickRunning ? "Running..." : "+ Run Signal Tick"}
          </button>
          <button
            className="mc-btn"
            style={{ border: "1px solid var(--border)", borderRadius: 4 }}
            onClick={onClose}
            title="Close"
          >
            ×
          </button>
        </div>
      </div>

      {tickRunning && (
        <div
          className="mono"
          style={{
            padding: "8px 14px",
            borderBottom: "1px solid var(--border)",
            background: "var(--bg-canvas)",
            fontSize: 10,
            color: "var(--c-money)",
            display: "flex",
            alignItems: "center",
            gap: 8,
          }}
        >
          <span className="stream-dot" />
          <span>Executing Telegraph Ask → Specialist Miners → Independent Verifier...</span>
        </div>
      )}

      <div
        style={{
          flex: 1,
          overflowY: "auto",
          padding: "12px 14px",
          display: "flex",
          flexDirection: "column",
          gap: 10,
        }}
      >
        {items.map((s) => (
          <div
            key={s.id}
            onClick={() => {
              onClose();
              onSelectEntity(s.ent);
            }}
            style={{
              padding: "10px 11px",
              borderRadius: 5,
              background: "var(--bg-elevated)",
              border: "1px solid var(--border)",
              cursor: "pointer",
              display: "flex",
              flexDirection: "column",
              gap: 7,
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span className="mono" style={{ fontSize: 10, color: "var(--text-muted)" }}>
                {s.ts}
              </span>
              <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <span className="mono" style={{ fontSize: 10.5, fontWeight: 600 }}>
                  {s.prob}% PROB
                </span>
                <span className={`badge ${s.cls}`}>{s.verdict}</span>
              </div>
            </div>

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
                ASK · {s.model}
              </div>
              <div style={{ fontSize: 11.5, lineHeight: 1.45 }}>{s.ask}</div>
            </div>

            {s.answerSummary && (
              <div style={{ fontSize: 11, color: "var(--text-primary)", lineHeight: 1.4 }}>
                {s.answerSummary}
              </div>
            )}

            <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
              {s.trace.map((t, idx) => (
                <div
                  key={idx}
                  style={{
                    display: "grid",
                    gridTemplateColumns: "14px 1fr auto",
                    gap: 6,
                    fontSize: 11,
                    color: "var(--text-secondary)",
                  }}
                >
                  <span className="mono" style={{ color: t.ok ? "#34A87B" : "#D99B38" }}>
                    {t.ok ? "✓" : "!"}
                  </span>
                  <span>{t.text}</span>
                  <span className="mono" style={{ fontSize: 9.5, color: "var(--text-muted)" }}>
                    {t.ts}
                  </span>
                </div>
              ))}
            </div>

            {s.derivedFollowUp && (
              <div className="mono" style={{ fontSize: 9.5, color: "#E8B55E", borderTop: "1px solid var(--border)", paddingTop: 5 }}>
                NEXT AUTO-ASK → {s.derivedFollowUp}
              </div>
            )}

            <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
              {s.apis.map((a) => (
                <span
                  key={a}
                  className="mono"
                  style={{
                    padding: "2px 6px",
                    borderRadius: 3,
                    background: "var(--bg-canvas)",
                    border: "1px solid var(--border)",
                    fontSize: 9.5,
                    color: "var(--text-secondary)",
                  }}
                >
                  {a}
                </span>
              ))}
              {s.provenance.receiptHash && (
                <span className="mono" style={{ padding: "2px 6px", borderRadius: 3, background: "var(--bg-canvas)", border: "1px solid rgba(52,168,123,0.35)", fontSize: 9.5, color: "#5EC99F" }}>
                  receipt {s.provenance.receiptHash.slice(0, 10)}…
                </span>
              )}
            </div>
          </div>
        ))}
      </div>
    </aside>
  );
}
