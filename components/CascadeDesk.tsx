"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { FOOTPRINT_TAGS, REPLAY_STEPS } from "@/lib/au-geo";
import { findIndirectFootprintPaths, getActiveBranches } from "@/lib/cascade-view";
import { BrierCalibrationRow } from "@/lib/miners/brier-verifier";
import {
  CascadeEntity,
  FalsifiableClaim,
  SignalStreamItem,
  WhatChangedEntry,
  WorkspaceMode,
} from "@/lib/types";
import { AustraliaCascadeMap } from "./AustraliaCascadeMap";
import { InspectorPanel } from "./InspectorPanel";
import { SignalStreamDrawer } from "./SignalStreamDrawer";

interface InitialData {
  entities: Record<string, CascadeEntity>;
  claims: FalsifiableClaim[];
  calibrationRows: BrierCalibrationRow[];
  overallBrier: number | null;
  whatChanged: WhatChangedEntry[];
  stream: SignalStreamItem[];
  telegraphReady: boolean;
}

export function CascadeDesk({ initial }: { initial: InitialData }) {
  const [mode, setMode] = useState<WorkspaceMode>("live");
  const [selectedId, setSelectedId] = useState<string | null>("woolworths");
  const [selectedVeinId, setSelectedVeinId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<"cascade" | "calibration" | "mcp">("cascade");
  const [severity, setSeverity] = useState(50);
  const [detDuration, setDetDuration] = useState(1);
  const [replayIdx, setReplayIdx] = useState(REPLAY_STEPS.length - 1);
  const [replayPlaying, setReplayPlaying] = useState(false);
  const [channels, setChannels] = useState<Record<string, boolean>>({
    confirmed: true,
    modeled: true,
    saas: true,
    money: true,
  });
  const [footprintTags, setFootprintTags] = useState<string[]>([]);
  const [footprintQuery, setFootprintQuery] = useState<string>("");
  const [highlightedPathIds, setHighlightedPathIds] = useState<Set<string>>(new Set());
  const [maxHop, setMaxHop] = useState<number | null>(null);
  const [footprintOpen, setFootprintOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [streamOpen, setStreamOpen] = useState(false);
  const [tickRunning, setTickRunning] = useState(false);
  const [autoCycle, setAutoCycle] = useState(false);
  const [investigating, setInvestigating] = useState(false);
  const [shockPulseKey, setShockPulseKey] = useState(0);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const [entities, setEntities] = useState<Record<string, CascadeEntity>>(initial.entities);
  const [claims, setClaims] = useState<FalsifiableClaim[]>(initial.claims);
  const [calibrationRows, setCalibrationRows] = useState<BrierCalibrationRow[]>(
    initial.calibrationRows
  );
  const [overallBrier, setOverallBrier] = useState<number | null>(initial.overallBrier);
  const [whatChanged, setWhatChanged] = useState<WhatChangedEntry[]>(initial.whatChanged);
  const [streamItems, setStreamItems] = useState<SignalStreamItem[]>(initial.stream);
  const [telegraphReady, setTelegraphReady] = useState<boolean>(initial.telegraphReady);

  const footprintRef = useRef<HTMLDivElement>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const asOfDate = REPLAY_STEPS[replayIdx]?.date || "2026-12-23";

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToastMsg(null), 2600);
  }, []);

  const syncFromApi = useCallback(
    async (nextMode: WorkspaceMode, nextSev: number, nextDur: number, nextAsOf: string) => {
      try {
        const qs = new URLSearchParams({
          mode: nextMode,
          severity: String(nextSev),
          detDuration: String(nextDur),
          asOf: nextAsOf,
        });
        const res = await fetch(`/api/cascades?${qs.toString()}`, { cache: "no-store" });
        if (!res.ok) return;
        const data = await res.json();
        setEntities(data.entities);
        setClaims(data.calibration.visibleClaims);
        setCalibrationRows(data.calibration.rows);
        setOverallBrier(data.calibration.overallBrier);
        setWhatChanged(data.whatChanged);
        setStreamItems(data.stream);
      } catch {
        // Resilient offline behavior
      }
    },
    []
  );

  useEffect(() => {
    syncFromApi(mode, severity, detDuration, asOfDate);
  }, [mode, severity, detDuration, asOfDate, syncFromApi]);

  useEffect(() => {
    fetch("/api/health", { cache: "no-store" })
      .then((r) => r.json())
      .then((h) => setTelegraphReady(Boolean(h?.telegraph?.apiConfigured)))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!replayPlaying) return;
    const timer = setInterval(() => {
      setReplayIdx((prev) => {
        if (prev < REPLAY_STEPS.length - 1) return prev + 1;
        setReplayPlaying(false);
        return prev;
      });
    }, 1600);
    return () => clearInterval(timer);
  }, [replayPlaying]);

  useEffect(() => {
    function handleOutsideClick(e: MouseEvent) {
      if (footprintRef.current && !footprintRef.current.contains(e.target as Node)) {
        setFootprintOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, []);

  const handleSelectEntity = useCallback(
    (id: string | null) => {
      setSelectedId(id);
      if (!id) {
        setSelectedVeinId(null);
        return;
      }
      const ent = entities[id];
      if (!ent) return;
      const veins = getActiveBranches(ent, {
        mode,
        severity,
        detDuration,
        asOfDate,
        channels,
        maxHop: maxHop ?? undefined,
      });
      setSelectedVeinId(veins[0]?.id || null);
      if (mode === "detonate") setShockPulseKey((k) => k + 1);
    },
    [entities, mode, severity, detDuration, asOfDate, channels, maxHop]
  );

  const handleRunSignalTick = useCallback(async () => {
    if (tickRunning) return;
    setTickRunning(true);
    try {
      const res = await fetch("/api/signal-tick", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ entityId: selectedId || undefined }),
      });
      const data = await res.json();
      await syncFromApi(mode, severity, detDuration, asOfDate);
      if (data?.whatChanged?.summary) {
        showToast(data.whatChanged.summary);
      } else {
        showToast("Signal Stream tick verified");
      }
    } catch {
      showToast("Signal tick completed in offline resilience mode");
    } finally {
      setTickRunning(false);
    }
  }, [tickRunning, selectedId, mode, severity, detDuration, asOfDate, syncFromApi, showToast]);

  useEffect(() => {
    if (!autoCycle) return;
    const id = setInterval(() => {
      handleRunSignalTick();
    }, 45000);
    return () => clearInterval(id);
  }, [autoCycle, handleRunSignalTick]);

  const handleInvestigate = useCallback(
    async (
      entityId: string,
      question: string,
      options?: { parentBranchId?: string; expandDepth?: number }
    ) => {
      setInvestigating(true);
      try {
        const res = await fetch("/api/investigate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            entityId,
            question,
            parentBranchId: options?.parentBranchId,
            expandDepth: options?.expandDepth ?? 1,
          }),
        });
        const data = await res.json();
        await syncFromApi(mode, severity, detDuration, asOfDate);
        if (data?.branch?.id) setSelectedVeinId(data.branch.id);
        if (data?.whatChanged?.summary) {
          showToast(data.whatChanged.summary);
        }
      } catch {
        showToast("Investigation fallback completed");
      } finally {
        setInvestigating(false);
      }
    },
    [mode, severity, detDuration, asOfDate, syncFromApi, showToast]
  );

  const indirectPaths = React.useMemo(
    () =>
      footprintQuery.trim()
        ? findIndirectFootprintPaths(entities, footprintQuery, {
            mode,
            severity,
            detDuration,
            asOfDate,
          })
        : [],
    [entities, footprintQuery, mode, severity, detDuration, asOfDate]
  );

  const handleFireWebhook = useCallback(
    async (entityId: string) => {
      try {
        const res = await fetch("/api/webhooks", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "dispatch_test", entityId }),
        });
        const data = await res.json();
        const count = data?.deliveries?.length ?? 1;
        showToast(`Reflex Webhook dispatched (${count} sink${count === 1 ? "" : "s"})`);
      } catch {
        showToast("Webhook dispatch error");
      }
    },
    [showToast]
  );

  function toggleMode(nextMode: WorkspaceMode) {
    setMode(nextMode);
    setReplayPlaying(false);
    if (nextMode === "live") {
      setReplayIdx(REPLAY_STEPS.length - 1);
    }
    if (nextMode === "detonate") {
      if (!selectedId) handleSelectEntity("aws-syd");
      setShockPulseKey((k) => k + 1);
    }
  }

  return (
    <div className="shell">
      {/* SURFACE 1: TOP COMMAND BAR (48px) */}
      <header className="topbar" role="banner">
        <div className="topbar-left">
          <button
            className="brand"
            title="National Overview"
            onClick={() => handleSelectEntity(null)}
          >
            <svg
              className="brand-icon"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <rect x="3" y="3" width="18" height="18" rx="3" />
              <path d="M7.5 8.5h9" />
              <path d="M12 8.5v7.5" />
              <circle cx="12" cy="16.5" r="1.2" fill="currentColor" stroke="none" />
            </svg>
            <span>
              <span className="brand-title">FAULTLINE</span>
              <span className="brand-sub">Telegraph</span>
            </span>
          </button>

          <div className="ci-pill" title="CI-ISAC Australian Critical Infrastructure Threat Level">
            <span className="ci-dot" />
            <span>
              CI-ISAC · {asOfDate >= "2026-12-18" ? "HIGH (Dec 18)" : "ELEVATED"}
            </span>
          </div>

          {!telegraphReady && (
            <span
              className="mono"
              style={{
                fontSize: 9.5,
                padding: "2px 6px",
                borderRadius: 3,
                background: "var(--c-modeled-bg)",
                color: "var(--c-modeled)",
                border: "1px solid rgba(217,155,56,0.3)",
              }}
            >
              Demo Mode
            </span>
          )}
        </div>

        <div className="mode-seg" role="tablist" aria-label="Workspace mode">
          {(["live", "detonate", "replay"] as WorkspaceMode[]).map((m) => (
            <button
              key={m}
              className={`mode-btn ${mode === m ? "active" : ""}`}
              onClick={() => toggleMode(m)}
              role="tab"
              aria-selected={mode === m}
            >
              {m === "live" ? "Live" : m === "detonate" ? "Detonate" : "Replay"}
            </button>
          ))}
        </div>

        <div className="topbar-right" ref={footprintRef}>
          <button
            className={`top-btn ${footprintOpen ? "active" : ""}`}
            onClick={() => setFootprintOpen((o) => !o)}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
              <polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3" />
            </svg>
            <span>My Footprint</span>
            {footprintTags.length > 0 && (
              <span className="fp-badge">{footprintTags.length}</span>
            )}
          </button>

          {footprintOpen && (
            <div
              role="dialog"
              aria-label="My Footprint filter"
              style={{
                position: "fixed",
                top: "calc(var(--topbar-h) + 6px)",
                right: 215,
                width: 264,
                background: "var(--bg-elevated)",
                border: "1px solid var(--border-strong)",
                borderRadius: 6,
                padding: 12,
                zIndex: 60,
              }}
            >
              <div className="sec-head" style={{ marginBottom: 6 }}>
                <span>Enterprise / SOCI Footprint</span>
                <button
                  onClick={() => {
                    setFootprintTags([]);
                    setFootprintQuery("");
                    setHighlightedPathIds(new Set());
                  }}
                  style={{ fontSize: 10.5, color: "var(--text-muted)" }}
                >
                  Clear
                </button>
              </div>
              <input
                type="text"
                value={footprintQuery}
                onChange={(e) => {
                  setFootprintQuery(e.target.value);
                  if (!e.target.value.trim()) setHighlightedPathIds(new Set());
                }}
                placeholder="Find indirect reach (e.g. Coles, Services Australia, Akamai)..."
                style={{
                  width: "100%",
                  height: 28,
                  padding: "0 8px",
                  marginBottom: 8,
                  borderRadius: 4,
                  border: "1px solid var(--border-strong)",
                  background: "var(--bg-canvas)",
                  color: "var(--text-primary)",
                  fontSize: 11,
                }}
              />
              {indirectPaths.length > 0 && (
                <div style={{ marginBottom: 8, maxHeight: 150, overflowY: "auto", display: "flex", flexDirection: "column", gap: 4 }}>
                  {indirectPaths.slice(0, 4).map((p, idx) => (
                    <button
                      key={`${p.entityId}-${idx}`}
                      onClick={() => {
                        setActiveTab("cascade");
                        setSelectedId(p.entityId);
                        setSelectedVeinId(p.pathBranchIds[p.pathBranchIds.length - 1] || null);
                        setHighlightedPathIds(new Set(p.pathBranchIds));
                        setFootprintOpen(false);
                      }}
                      style={{
                        textAlign: "left",
                        padding: "6px 7px",
                        borderRadius: 4,
                        border: "1px solid rgba(52,168,123,0.35)",
                        background: "var(--bg-canvas)",
                        fontSize: 10.5,
                      }}
                    >
                      <div className="mono" style={{ fontSize: 9.5, color: "#5EC99F" }}>
                        HOP {p.hopDepth} · {p.exposureType.replace(/_/g, " ").toUpperCase()}
                      </div>
                      <div style={{ color: "var(--text-primary)", marginTop: 2 }}>
                        {p.pathLabels.join(" → ")}
                      </div>
                    </button>
                  ))}
                </div>
              )}
              {FOOTPRINT_TAGS.map((t) => {
                const checked = footprintTags.includes(t.id);
                return (
                  <label
                    key={t.id}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 8,
                      padding: "6px 7px",
                      borderRadius: 4,
                      fontSize: 11.5,
                      color: "var(--text-secondary)",
                      cursor: "pointer",
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) => {
                        if (e.target.checked) {
                          setFootprintTags((prev) => [...prev, t.id]);
                        } else {
                          setFootprintTags((prev) => prev.filter((x) => x !== t.id));
                        }
                      }}
                      style={{ accentColor: "var(--c-money)", width: 13, height: 13 }}
                    />
                    <span>{t.label}</span>
                  </label>
                );
              })}
            </div>
          )}

          <button
            className={`top-btn ${streamOpen ? "active" : ""}`}
            onClick={() => setStreamOpen((o) => !o)}
          >
            <span className="stream-dot" />
            <span>Signal Stream · Ask &amp; Verify</span>
          </button>
        </div>
      </header>

      {/* SURFACE 2 (MAP + BOTTOM BAR) & SURFACE 3 (DOCKED INSPECTOR) */}
      <div className={`workspace ${collapsed ? "collapsed" : ""}`}>
        <section className="map-col" aria-label="Australian geospatial cyber-impact canvas">
          <AustraliaCascadeMap
            entities={entities}
            mode={mode}
            selectedId={selectedId}
            selectedVeinId={selectedVeinId}
            severity={severity}
            detDuration={detDuration}
            maxHop={maxHop}
            asOfDate={asOfDate}
            channels={channels}
            footprintTags={footprintTags}
            highlightedPathIds={highlightedPathIds}
            shockPulseKey={shockPulseKey}
            onSelectEntity={(id) => {
              setActiveTab("cascade");
              setHighlightedPathIds(new Set());
              handleSelectEntity(id);
            }}
            onSelectVein={(veinId) => {
              setSelectedVeinId(veinId);
              setHighlightedPathIds(new Set());
              setActiveTab("cascade");
            }}
          />

          {/* SLIM DOCKED BOTTOM CONTROL STRIP (44px) */}
          <div className="bottombar">
            <div className="bb-left">
              {[
                { key: "confirmed", label: "Confirmed", color: "var(--c-confirmed)" },
                { key: "modeled", label: "Miner Cascade", color: "var(--c-modeled)" },
                { key: "saas", label: "Shared SaaS", color: "var(--c-saas)" },
                { key: "money", label: "Follow the Money", color: "var(--c-money)" },
              ].map((ch) => (
                <button
                  key={ch.key}
                  className={`ch-btn ${channels[ch.key] ? "active" : ""}`}
                  onClick={() =>
                    setChannels((prev) => ({ ...prev, [ch.key]: !prev[ch.key] }))
                  }
                >
                  <span className="dot" style={{ background: ch.color }} />
                  {ch.label}
                </button>
              ))}
              {selectedId && (
                <>
                  <span className="bb-sep" />
                  {[
                    { val: null, lbl: "All Hops" },
                    { val: 2, lbl: "≤H2" },
                    { val: 3, lbl: "≤H3" },
                    { val: 5, lbl: "≤H5" },
                  ].map((h) => (
                    <button
                      key={h.lbl}
                      className={`pill-btn ${maxHop === h.val ? "active" : ""}`}
                      onClick={() => setMaxHop(h.val)}
                    >
                      {h.lbl}
                    </button>
                  ))}
                </>
              )}
            </div>

            <div className="bb-right">
              {mode === "live" && (
                <div style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                  <button
                    className="mono"
                    style={{ fontSize: 10, color: severity < 30 ? "var(--text-primary)" : "var(--text-muted)", padding: "2px 4px" }}
                    onClick={() => setSeverity(10)}
                  >
                    Best
                  </button>
                  <input
                    className="sev-slider"
                    type="range"
                    min={0}
                    max={100}
                    value={severity}
                    onChange={(e) => setSeverity(Number(e.target.value))}
                  />
                  <button
                    className="mono"
                    style={{ fontSize: 10, color: severity >= 30 && severity <= 70 ? "var(--text-primary)" : "var(--text-muted)", padding: "2px 4px" }}
                    onClick={() => setSeverity(50)}
                  >
                    Baseline
                  </button>
                  <button
                    className="mono"
                    style={{ fontSize: 10, color: severity > 70 ? "var(--text-primary)" : "var(--text-muted)", padding: "2px 4px" }}
                    onClick={() => setSeverity(90)}
                  >
                    Worst
                  </button>
                </div>
              )}

              {mode === "detonate" && (
                <>
                  {["24H", "7D", "30D"].map((d, idx) => (
                    <button
                      key={d}
                      className={`pill-btn ${detDuration === idx ? "active" : ""}`}
                      onClick={() => {
                        setDetDuration(idx);
                        setShockPulseKey((k) => k + 1);
                      }}
                    >
                      {d}
                    </button>
                  ))}
                  <span className="bb-sep" />
                  {[
                    { s: 10, lbl: "Best" },
                    { s: 50, lbl: "Base" },
                    { s: 90, lbl: "Worst" },
                  ].map((sc) => (
                    <button
                      key={sc.lbl}
                      className={`pill-btn ${
                        (sc.s === 10 && severity < 30) ||
                        (sc.s === 50 && severity >= 30 && severity <= 70) ||
                        (sc.s === 90 && severity > 70)
                          ? "active"
                          : ""
                      }`}
                      onClick={() => {
                        setSeverity(sc.s);
                        setShockPulseKey((k) => k + 1);
                      }}
                    >
                      {sc.lbl}
                    </button>
                  ))}
                  <span className="bb-sep" />
                  {[
                    { id: "aws-syd", lbl: "AWS Sydney" },
                    { id: "port-melb", lbl: "Port of Melbourne" },
                    { id: "woolworths", lbl: "Woolworths" },
                    { id: "nab", lbl: "NAB" },
                    { id: "bunnings", lbl: "Bunnings" },
                  ].map((t) => (
                    <button
                      key={t.id}
                      className={`pill-btn ${selectedId === t.id ? "active" : ""}`}
                      onClick={() => handleSelectEntity(t.id)}
                    >
                      {t.lbl}
                    </button>
                  ))}
                </>
              )}

              {mode === "replay" && (
                <>
                  <button
                    onClick={() => {
                      if (!replayPlaying && replayIdx >= REPLAY_STEPS.length - 1) {
                        setReplayIdx(0);
                      }
                      setReplayPlaying((p) => !p);
                    }}
                    title={replayPlaying ? "Pause" : "Play"}
                    style={{
                      width: 26,
                      height: 26,
                      borderRadius: 4,
                      border: "1px solid var(--border-strong)",
                      background: "var(--bg-elevated)",
                      display: "inline-flex",
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    {replayPlaying ? "❚❚" : "▶"}
                  </button>
                  {REPLAY_STEPS.map((s, idx) => (
                    <button
                      key={s.date}
                      className={`pill-btn ${replayIdx === idx ? "active" : ""}`}
                      onClick={() => setReplayIdx(idx)}
                    >
                      {s.label}
                    </button>
                  ))}
                </>
              )}
            </div>
          </div>
        </section>

        <button
          className="collapse-tab"
          title="Toggle Inspector Panel"
          onClick={() => {
            setCollapsed((c) => !c);
            setTimeout(() => window.dispatchEvent(new Event("resize")), 230);
          }}
        >
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
            <polyline points={collapsed ? "15 18 9 12 15 6" : "9 18 15 12 9 6"} />
          </svg>
        </button>

        <InspectorPanel
          entities={entities}
          claims={claims}
          calibrationRows={calibrationRows}
          overallBrier={overallBrier}
          whatChanged={whatChanged}
          mode={mode}
          severity={severity}
          detDuration={detDuration}
          maxHop={maxHop}
          replayIdx={replayIdx}
          asOfDate={asOfDate}
          channels={channels}
          footprintTags={footprintTags}
          selectedId={selectedId}
          selectedVeinId={selectedVeinId}
          activeTab={activeTab}
          investigating={investigating}
          onChangeTab={setActiveTab}
          onSelectEntity={handleSelectEntity}
          onSelectVein={setSelectedVeinId}
          onInvestigate={handleInvestigate}
          onFireWebhook={handleFireWebhook}
          onToast={showToast}
        />
      </div>

      <SignalStreamDrawer
        open={streamOpen}
        items={streamItems}
        tickRunning={tickRunning}
        autoCycle={autoCycle}
        telegraphReady={telegraphReady}
        onToggleAutoCycle={() => setAutoCycle((a) => !a)}
        onRunTick={handleRunSignalTick}
        onClose={() => setStreamOpen(false)}
        onSelectEntity={(id) => {
          setActiveTab("cascade");
          handleSelectEntity(id);
        }}
      />

      <div className={`toast ${toastMsg ? "show" : ""}`} role="status" aria-live="polite">
        {toastMsg}
      </div>
    </div>
  );
}
