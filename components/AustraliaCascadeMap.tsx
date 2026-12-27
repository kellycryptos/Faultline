"use client";

import React, { useEffect, useRef, useState } from "react";
import { AU_CITIES, AU_STATES } from "@/lib/au-geo";
import {
  branchMetric,
  branchProb,
  getActiveBranches,
  getBranchLineageIds,
  kindColor,
  matchesFootprint,
} from "@/lib/cascade-view";
import { CascadeEntity, WorkspaceMode } from "@/lib/types";

interface HitTarget {
  type: "entity" | "vein";
  id: string;
  entId?: string;
  x: number;
  y: number;
  r: number;
  title: string;
  prob: string;
  hop?: number;
  color: string;
  impact: string;
  model: string;
  apis: string[];
}

interface Props {
  entities: Record<string, CascadeEntity>;
  mode: WorkspaceMode;
  selectedId: string | null;
  selectedVeinId: string | null;
  severity: number;
  detDuration: number;
  maxHop: number | null;
  asOfDate: string;
  channels: Record<string, boolean>;
  footprintTags: string[];
  highlightedPathIds: Set<string>;
  shockPulseKey: number;
  onSelectEntity: (id: string | null) => void;
  onSelectVein: (veinId: string) => void;
}

export function AustraliaCascadeMap({
  entities,
  mode,
  selectedId,
  selectedVeinId,
  severity,
  detDuration,
  maxHop,
  asOfDate,
  channels,
  footprintTags,
  highlightedPathIds,
  shockPulseKey,
  onSelectEntity,
  onSelectVein,
}: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const camRef = useRef({
    lng: 134.2,
    lat: -26.8,
    zoom: 1.0,
    tLng: 134.2,
    tLat: -26.8,
    tZoom: 1.0,
    dragging: false,
    lastX: 0,
    lastY: 0,
    moved: false,
  });

  const animRef = useRef({
    veinGrowth: 1,
    shockRing: 0,
  });

  const hitTargetsRef = useRef<HitTarget[]>([]);
  const [cursorStyle, setCursorStyle] = useState<"grab" | "grabbing" | "pointer">("grab");
  const [tooltip, setTooltip] = useState<{
    x: number;
    y: number;
    hit: HitTarget;
  } | null>(null);

  const latestPropsRef = useRef({
    entities,
    mode,
    selectedId,
    selectedVeinId,
    severity,
    detDuration,
    maxHop,
    asOfDate,
    channels,
    footprintTags,
    highlightedPathIds,
  });

  useEffect(() => {
    latestPropsRef.current = {
      entities,
      mode,
      selectedId,
      selectedVeinId,
      severity,
      detDuration,
      maxHop,
      asOfDate,
      channels,
      footprintTags,
      highlightedPathIds,
    };
  }, [
    entities,
    mode,
    selectedId,
    selectedVeinId,
    severity,
    detDuration,
    maxHop,
    asOfDate,
    channels,
    footprintTags,
    highlightedPathIds,
  ]);

  useEffect(() => {
    if (!selectedId) {
      camRef.current.tLng = 134.2;
      camRef.current.tLat = -26.8;
      camRef.current.tZoom = 1.0;
      return;
    }
    const ent = entities[selectedId];
    if (!ent) return;
    animRef.current.veinGrowth = 0;
    if (mode === "detonate") animRef.current.shockRing = 1.0;
    const z =
      selectedId === "woolworths"
        ? 1.38
        : selectedId === "yotpo"
          ? 1.5
          : selectedId === "aws-syd"
            ? 1.18
            : 1.62;
    camRef.current.tLng = ent.coords[0];
    camRef.current.tLat = ent.coords[1];
    camRef.current.tZoom = z;
  }, [selectedId, mode, entities]);

  useEffect(() => {
    if (shockPulseKey > 0 && mode === "detonate") {
      animRef.current.shockRing = 1.0;
    }
  }, [shockPulseKey, mode]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    if (!canvas || !wrap) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    function mercX(lng: number) {
      return (lng + 180) / 360;
    }
    function mercY(lat: number) {
      const rad = (lat * Math.PI) / 180;
      return (1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2;
    }
    function getBaseScale(w: number, h: number) {
      return Math.min(w, h) * 4.95;
    }
    function lngLatToScreen(lng: number, lat: number, w: number, h: number) {
      const cam = camRef.current;
      const scale = getBaseScale(w, h) * cam.zoom;
      return {
        x: w / 2 + (mercX(lng) - mercX(cam.lng)) * scale,
        y: h / 2 + (mercY(lat) - mercY(cam.lat)) * scale,
      };
    }

    function resize() {
      if (!wrap || !canvas || !ctx) return;
      const w = wrap.clientWidth;
      const h = wrap.clientHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.floor(w * dpr));
      canvas.height = Math.max(1, Math.floor(h * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    resize();
    window.addEventListener("resize", resize);

    function drawLabel(
      text: string,
      x: number,
      y: number,
      color: string,
      font: string,
      align: CanvasTextAlign = "left"
    ) {
      if (!ctx) return;
      ctx.save();
      ctx.font = font;
      ctx.textAlign = align;
      ctx.textBaseline = "middle";
      ctx.lineWidth = 3;
      ctx.strokeStyle = "#0A0D12";
      ctx.strokeText(text, x, y);
      ctx.fillStyle = color;
      ctx.fillText(text, x, y);
      ctx.restore();
    }

    function drawProbPill(
      probText: string,
      x: number,
      y: number,
      color: string,
      alignRight: boolean
    ) {
      if (!ctx) return 0;
      ctx.save();
      ctx.font = '600 9px "JetBrains Mono", ui-monospace, monospace';
      const tw = ctx.measureText(probText).width;
      const pw = tw + 10;
      const ph = 15;
      const rx = alignRight ? x - pw : x;
      const ry = y - ph / 2;

      ctx.fillStyle = "#10141C";
      ctx.strokeStyle = color;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(rx, ry, pw, ph, 3);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#E6ECF5";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(probText, rx + pw / 2, y + 0.5);
      ctx.restore();
      return pw;
    }

    function drawBranchCurve(
      p0: { x: number; y: number },
      p1: { x: number; y: number },
      color: string,
      width: number,
      dashed: boolean,
      growth: number,
      pulseT: number,
      alpha: number
    ) {
      if (!ctx) return;
      const dx = p1.x - p0.x;
      const dy = p1.y - p0.y;
      const cx1 = p0.x + dx * 0.42;
      const cy1 = p0.y + dy * 0.08 - Math.min(28, Math.abs(dx) * 0.08);
      const cx2 = p0.x + dx * 0.65;
      const cy2 = p1.y - dy * 0.1;

      const evalPt = (t: number) => {
        const u = 1 - t;
        return {
          x: u * u * u * p0.x + 3 * u * u * t * cx1 + 3 * u * t * t * cx2 + t * t * t * p1.x,
          y: u * u * u * p0.y + 3 * u * u * t * cy1 + 3 * u * t * t * cy2 + t * t * t * p1.y,
        };
      };

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.lineCap = "round";
      if (dashed) ctx.setLineDash([4, 4]);

      ctx.beginPath();
      const steps = 28;
      const maxS = Math.max(1, Math.floor(steps * growth));
      for (let i = 0; i <= maxS; i++) {
        const pt = evalPt(i / steps);
        if (i === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      }
      ctx.stroke();

      // Directional arrowhead near destination to clearly show cascade flow direction
      if (growth >= 0.85) {
        const tail = evalPt(0.84);
        const head = evalPt(0.95);
        const ang = Math.atan2(head.y - tail.y, head.x - tail.x);
        const sz = Math.max(4.5, width * 2.2);
        ctx.setLineDash([]);
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.moveTo(head.x, head.y);
        ctx.lineTo(head.x - sz * Math.cos(ang - 0.45), head.y - sz * Math.sin(ang - 0.45));
        ctx.lineTo(head.x - sz * Math.cos(ang + 0.45), head.y - sz * Math.sin(ang + 0.45));
        ctx.closePath();
        ctx.fill();
      }

      if (growth >= 0.98) {
        const pt = evalPt(pulseT);
        ctx.setLineDash([]);
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, Math.max(2, width + 0.5), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    let raf = 0;
    function render(now: number) {
      if (!wrap || !ctx) return;
      const cam = camRef.current;
      if (!cam.dragging) {
        cam.lng += (cam.tLng - cam.lng) * 0.12;
        cam.lat += (cam.tLat - cam.lat) * 0.12;
        cam.zoom += (cam.tZoom - cam.zoom) * 0.12;
      }
      if (animRef.current.veinGrowth < 1) {
        animRef.current.veinGrowth = Math.min(1, animRef.current.veinGrowth + 0.045);
      }
      if (animRef.current.shockRing > 0) {
        animRef.current.shockRing = Math.max(0, animRef.current.shockRing - 0.018);
      }

      const w = wrap.clientWidth;
      const h = wrap.clientHeight;
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = "#0A0D12";
      ctx.fillRect(0, 0, w, h);

      // Subtle Graticule
      ctx.save();
      ctx.strokeStyle = "rgba(255, 255, 255, 0.028)";
      ctx.lineWidth = 1;
      for (let lng = 110; lng <= 160; lng += 10) {
        const a = lngLatToScreen(lng, -8, w, h);
        const b = lngLatToScreen(lng, -46, w, h);
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
      for (let lat = -10; lat >= -45; lat -= 5) {
        const a = lngLatToScreen(108, lat, w, h);
        const b = lngLatToScreen(160, lat, w, h);
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
      ctx.restore();

      const props = latestPropsRef.current;
      const selEnt = props.selectedId ? props.entities[props.selectedId] : null;

      // Australian States
      AU_STATES.forEach((st) => {
        ctx.beginPath();
        st.coords.forEach((c, idx) => {
          const p = lngLatToScreen(c[0], c[1], w, h);
          if (idx === 0) ctx.moveTo(p.x, p.y);
          else ctx.lineTo(p.x, p.y);
        });
        ctx.closePath();

        let fill = "#121721";
        if (selEnt && selEnt.affectedStates.includes(st.id)) {
          if (props.mode !== "replay" || selEnt.firstSeen <= props.asOfDate) {
            fill =
              selEnt.status === "saas"
                ? "rgba(142, 114, 217, 0.10)"
                : "rgba(217, 83, 95, 0.10)";
          }
        }
        ctx.fillStyle = fill;
        ctx.fill();
        ctx.strokeStyle = "#222938";
        ctx.lineWidth = 1;
        ctx.stroke();

        const lp = lngLatToScreen(st.labelPos[0], st.labelPos[1], w, h);
        ctx.save();
        ctx.font = "500 9.5px ui-monospace, monospace";
        ctx.fillStyle = "rgba(139, 149, 167, 0.28)";
        ctx.textAlign = "center";
        ctx.fillText(st.id, lp.x, lp.y);
        if (selEnt && selEnt.stableStates.includes(st.id)) {
          ctx.fillStyle = "rgba(139, 149, 167, 0.72)";
          ctx.fillText("STABLE", lp.x, lp.y + 12);
        }
        ctx.restore();
      });

      // Major Cities
      AU_CITIES.forEach((c) => {
        const p = lngLatToScreen(c.coords[0], c.coords[1], w, h);
        ctx.fillStyle = "rgba(139, 149, 167, 0.35)";
        ctx.beginPath();
        ctx.arc(p.x, p.y, 1.6, 0, Math.PI * 2);
        ctx.fill();
        if (!selEnt) {
          drawLabel(
            c.name,
            p.x + 5,
            p.y,
            "rgba(139, 149, 167, 0.38)",
            "400 9.5px -apple-system, sans-serif"
          );
        }
      });

      const nextHits: HitTarget[] = [];

      // N-Hop Butterfly Cascade Veins
      if (selEnt && (props.mode !== "replay" || selEnt.firstSeen <= props.asOfDate)) {
        const origin = lngLatToScreen(selEnt.coords[0], selEnt.coords[1], w, h);
        const veins = getActiveBranches(selEnt, {
          mode: props.mode,
          severity: props.severity,
          detDuration: props.detDuration,
          asOfDate: props.asOfDate,
          channels: props.channels,
          maxHop: props.maxHop ?? undefined,
        });
        const byId = new Map(veins.map((v) => [v.id, v]));

        // Highlight full lineage back to origin for selected branch OR active Footprint path
        const selectedLineage = getBranchLineageIds(veins, props.selectedVeinId);
        const activeHighlightSet =
          props.highlightedPathIds.size > 0 ? props.highlightedPathIds : selectedLineage;

        if (animRef.current.shockRing > 0) {
          const rad = (1 - animRef.current.shockRing) * 95;
          ctx.save();
          ctx.strokeStyle = `rgba(217, 155, 56, ${(animRef.current.shockRing * 0.65).toFixed(2)})`;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(origin.x, origin.y, rad, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }

        const speed = 3400 - (props.severity / 100) * 1400;
        const basePulse = (now % speed) / speed;
        const baseAlpha = matchesFootprint(selEnt, props.footprintTags) ? 0.94 : 0.18;
        const placedBoxes: Array<{ x1: number; y1: number; x2: number; y2: number }> = [];
        const reserveLabelBox = (x: number, y: number, wBox: number, hBox: number, force = false) => {
          const box = { x1: x - 2, y1: y - hBox / 2 - 2, x2: x + wBox + 2, y2: y + hBox / 2 + 2 };
          if (!force) {
            const collides = placedBoxes.some(
              (b) => !(box.x2 < b.x1 || box.x1 > b.x2 || box.y2 < b.y1 || box.y1 > b.y2)
            );
            if (collides) return false;
          }
          placedBoxes.push(box);
          return true;
        };

        veins.forEach((v, idx) => {
          const parentV = v.parent ? byId.get(v.parent) : null;
          const p0 = parentV
            ? lngLatToScreen(parentV.coords[0], parentV.coords[1], w, h)
            : origin;
          const p1 = lngLatToScreen(v.coords[0], v.coords[1], w, h);
          const col = kindColor(v.kind);
          const prob = branchProb(v, props.mode, props.severity, props.detDuration);
          const isSelV = props.selectedVeinId === v.id;
          const inLineage = activeHighlightSet.has(v.id);
          const hasLineageFilter = activeHighlightSet.size > 0;
          const edgeAlpha = hasLineageFilter ? (inLineage ? 0.98 : 0.25) : baseAlpha;
          const probScale = 0.8 + (prob / 100) * 1.3;
          const hopWeight = Math.max(0.75, 1.35 - (v.hop - 1) * 0.14);
          const width = isSelV || inLineage ? 2.6 : 1.25 * probScale * hopWeight;
          const dashed =
            v.kind === "modeled" || v.kind === "open" || v.epistemicClass === "simulated";

          drawBranchCurve(
            p0,
            p1,
            col,
            width,
            dashed,
            animRef.current.veinGrowth,
            (basePulse + v.hop * 0.18 + idx * 0.08) % 1,
            edgeAlpha
          );

          ctx.save();
          ctx.globalAlpha = edgeAlpha;
          ctx.fillStyle = col;
          ctx.strokeStyle = inLineage ? "#FFFFFF" : "#0A0D12";
          ctx.lineWidth = inLineage ? 2 : 1.5;
          const nodeRadius = isSelV ? 5.6 : Math.max(3.1, 4.6 - (v.hop - 1) * 0.35);
          ctx.beginPath();
          ctx.arc(p1.x, p1.y, nodeRadius, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          const onLeft = p1.x < origin.x;
          const pillX = p1.x + (onLeft ? -8 : 8);
          const pillText =
            v.epistemicClass === "confirmed" ? `H${v.hop}·FACT` : `H${v.hop}·${prob}%`;
          const pw = drawProbPill(pillText, pillX, p1.y, col, onLeft);
          const lblX = onLeft ? pillX - pw - 5 : pillX + pw + 5;
          ctx.font = "500 10.5px -apple-system, sans-serif";
          const lblW = ctx.measureText(v.label).width;
          const lblStartX = onLeft ? lblX - lblW : lblX;
          let labelY = p1.y;
          if (!reserveLabelBox(lblStartX, labelY, lblW, 14, isSelV || inLineage)) {
            if (reserveLabelBox(lblStartX, labelY + 15, lblW, 14, false)) {
              labelY += 15;
            } else if (reserveLabelBox(lblStartX, labelY - 15, lblW, 14, false)) {
              labelY -= 15;
            }
          }
          drawLabel(
            v.label,
            lblX,
            labelY,
            isSelV || inLineage ? "#FFFFFF" : "#D8E0EC",
            "500 10.5px -apple-system, sans-serif",
            onLeft ? "right" : "left"
          );
          ctx.restore();

          nextHits.push({
            type: "vein",
            id: v.id,
            entId: selEnt.id,
            x: p1.x,
            y: p1.y,
            r: 14,
            hop: v.hop,
            title: v.label,
            prob: v.epistemicClass === "confirmed" ? `H${v.hop} CONFIRMED` : `H${v.hop} · ${prob}%`,
            color: col,
            impact:
              branchMetric(v, props.mode, props.severity, props.detDuration) || v.verdict,
            model: v.model,
            apis: v.apis,
          });
        });
      }

      // Primary Anchor & Incident Pins
      const placedEntLabels: Array<{ x1: number; y1: number; x2: number; y2: number }> = [];
      Object.values(props.entities).forEach((ent) => {
        if (props.mode === "replay" && ent.type === "incident" && ent.firstSeen > props.asOfDate) {
          return;
        }
        const p = lngLatToScreen(ent.coords[0], ent.coords[1], w, h);
        const isSel = props.selectedId === ent.id;
        const alpha = matchesFootprint(ent, props.footprintTags) || isSel ? 1.0 : 0.15;
        const col = ent.type === "anchor" ? "#7B879C" : kindColor(ent.status);

        ctx.save();
        ctx.globalAlpha = alpha;
        if (ent.type === "anchor") {
          ctx.translate(p.x, p.y);
          ctx.rotate(Math.PI / 4);
          ctx.fillStyle = isSel ? "#D99B38" : "#10141C";
          ctx.strokeStyle = isSel ? "#D99B38" : "#8B95A7";
          ctx.lineWidth = 1.5;
          ctx.fillRect(-4.5, -4.5, 9, 9);
          ctx.strokeRect(-4.5, -4.5, 9, 9);
        } else {
          if (isSel) {
            ctx.strokeStyle = col;
            ctx.lineWidth = 1.2;
            ctx.globalAlpha = 0.45;
            ctx.beginPath();
            ctx.arc(p.x, p.y, 10, 0, Math.PI * 2);
            ctx.stroke();
            ctx.globalAlpha = alpha;
          }
          ctx.fillStyle = col;
          ctx.strokeStyle = "#0A0D12";
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.arc(p.x, p.y, isSel ? 5.8 : 4.6, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
        ctx.restore();

        let ox = 9;
        let oy = 0;
        let align: CanvasTextAlign = "left";
        if (ent.id === "woolworths") { ox = -9; oy = -10; align = "right"; }
        if (ent.id === "yotpo") { ox = 9; oy = -14; align = "left"; }
        if (ent.id === "home-affairs") { ox = -9; oy = -2; align = "right"; }
        if (ent.id === "nab") { ox = -9; oy = 10; align = "right"; }
        if (ent.id === "auspost") { ox = -9; oy = -8; align = "right"; }
        if (ent.id === "bunnings") { ox = 9; oy = 12; align = "left"; }
        if (ent.id === "aldi") { ox = -9; oy = -12; align = "right"; }
        if (ent.id === "agd") { ox = 9; oy = 11; align = "left"; }
        if (ent.id === "aws-syd") { ox = 9; oy = 13; align = "left"; }
        if (ent.id === "port-melb") { ox = 9; oy = 22; align = "left"; }

        ctx.save();
        ctx.font = "600 11px -apple-system, sans-serif";
        const wEntLbl = ctx.measureText(ent.short).width;
        const lx1 = align === "right" ? p.x + ox - wEntLbl : p.x + ox;
        const ly1 = p.y + oy - 7;
        const entBox = { x1: lx1 - 2, y1: ly1 - 2, x2: lx1 + wEntLbl + 2, y2: ly1 + 16 };
        const overlapsExisting = placedEntLabels.some(
          (b) => !(entBox.x2 < b.x1 || entBox.x1 > b.x2 || entBox.y2 < b.y1 || entBox.y1 > b.y2)
        );
        const showAnchorLabel = isSel || !overlapsExisting || !props.selectedId;
        if (showAnchorLabel) {
          placedEntLabels.push(entBox);
          ctx.globalAlpha = props.selectedId && !isSel ? Math.min(alpha, 0.58) : alpha;
          drawLabel(
            ent.short,
            p.x + ox,
            p.y + oy,
            isSel ? "#FFFFFF" : "#CFD8E6",
            "600 11px -apple-system, sans-serif",
            align
          );
        }
        ctx.restore();

        nextHits.push({
          type: "entity",
          id: ent.id,
          x: p.x,
          y: p.y,
          r: 15,
          title: ent.name,
          prob: ent.statusText,
          color: col,
          impact: `${ent.sector} · ${ent.sociClass}`,
          model: ent.type === "anchor" ? "Detonate Anchor" : "Active Case",
          apis: [ent.dateLabel],
        });
      });

      hitTargetsRef.current = nextHits;
      raf = requestAnimationFrame(render);
    }

    raf = requestAnimationFrame(render);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
    };
  }, []);

  function findHit(mx: number, my: number): HitTarget | null {
    const targets = hitTargetsRef.current;
    for (let i = targets.length - 1; i >= 0; i--) {
      const t = targets[i];
      const dx = mx - t.x;
      const dy = my - t.y;
      if (dx * dx + dy * dy <= t.r * t.r) return t;
    }
    return null;
  }

  function handleMouseDown(e: React.MouseEvent<HTMLCanvasElement>) {
    camRef.current.dragging = true;
    camRef.current.moved = false;
    camRef.current.lastX = e.clientX;
    camRef.current.lastY = e.clientY;
    setCursorStyle("grabbing");
  }

  function handleMouseMove(e: React.MouseEvent<HTMLCanvasElement>) {
    const wrap = wrapRef.current;
    if (!wrap) return;
    const rect = wrap.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    const cam = camRef.current;

    if (cam.dragging) {
      const dx = e.clientX - cam.lastX;
      const dy = e.clientY - cam.lastY;
      if (Math.abs(dx) > 2 || Math.abs(dy) > 2) cam.moved = true;
      cam.lastX = e.clientX;
      cam.lastY = e.clientY;
      const scale = Math.min(rect.width, rect.height) * 4.95 * cam.zoom;
      cam.lng -= (dx / scale) * 360;
      cam.lat = Math.max(-46, Math.min(-8, cam.lat + (dy / scale) * 230));
      cam.tLng = cam.lng;
      cam.tLat = cam.lat;
      setTooltip(null);
      return;
    }

    const hit = findHit(mx, my);
    setCursorStyle(hit ? "pointer" : "grab");
    if (hit) {
      setTooltip({
        x: Math.min(rect.width - 285, Math.max(10, mx + 14)),
        y: Math.min(rect.height - 95, Math.max(10, my - 12)),
        hit,
      });
    } else {
      setTooltip(null);
    }
  }

  function handleMouseUp(e: React.MouseEvent<HTMLCanvasElement>) {
    const cam = camRef.current;
    if (!cam.dragging) return;
    cam.dragging = false;
    setCursorStyle("grab");
    if (!cam.moved && wrapRef.current) {
      const rect = wrapRef.current.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      const hit = findHit(mx, my);
      if (hit) {
        if (hit.type === "entity") onSelectEntity(hit.id);
        else if (hit.type === "vein") onSelectVein(hit.id);
      }
    }
  }

  function handleWheel(e: React.WheelEvent<HTMLCanvasElement>) {
    const wrap = wrapRef.current;
    if (!wrap) return;
    const rect = wrap.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    const cam = camRef.current;
    const scaleBefore = Math.min(rect.width, rect.height) * 4.95 * cam.zoom;
    const wxBefore = (cam.lng + 180) / 360 + (mx - rect.width / 2) / scaleBefore;
    const wyBefore =
      (1 -
        Math.log(Math.tan((cam.lat * Math.PI) / 180) + 1 / Math.cos((cam.lat * Math.PI) / 180)) /
          Math.PI) /
        2 +
      (my - rect.height / 2) / scaleBefore;

    const factor = e.deltaY < 0 ? 1.14 : 0.88;
    cam.zoom = Math.max(0.8, Math.min(4.5, cam.zoom * factor));
    cam.tZoom = cam.zoom;

    const scaleAfter = Math.min(rect.width, rect.height) * 4.95 * cam.zoom;
    const wxAfter = (cam.lng + 180) / 360 + (mx - rect.width / 2) / scaleAfter;
    const wyAfter =
      (1 -
        Math.log(Math.tan((cam.lat * Math.PI) / 180) + 1 / Math.cos((cam.lat * Math.PI) / 180)) /
          Math.PI) /
        2 +
      (my - rect.height / 2) / scaleAfter;

    const lngBefore = wxBefore * 360 - 180;
    const lngAfter = wxAfter * 360 - 180;
    const latOf = (wy: number) => {
      const n = Math.PI - 2 * Math.PI * wy;
      return (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));
    };
    cam.lng += lngBefore - lngAfter;
    cam.lat += latOf(wyBefore) - latOf(wyAfter);
    cam.tLng = cam.lng;
    cam.tLat = cam.lat;
  }

  return (
    <div className="canvas-wrap" ref={wrapRef}>
      <canvas
        ref={canvasRef}
        style={{ display: "block", width: "100%", height: "100%", cursor: cursorStyle }}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={() => {
          camRef.current.dragging = false;
          setTooltip(null);
        }}
        onWheel={handleWheel}
      />

      <div className="map-controls" aria-label="Map camera controls">
        <button
          className="mc-btn"
          title="Zoom in"
          onClick={() => {
            camRef.current.tZoom = Math.min(4.5, camRef.current.tZoom * 1.28);
          }}
        >
          +
        </button>
        <button
          className="mc-btn"
          title="Zoom out"
          onClick={() => {
            camRef.current.tZoom = Math.max(0.8, camRef.current.tZoom * 0.78);
          }}
        >
          −
        </button>
        <button
          className="mc-btn"
          title="Reset Australia view"
          onClick={() => {
            camRef.current.tLng = 134.2;
            camRef.current.tLat = -26.8;
            camRef.current.tZoom = 1.0;
          }}
        >
          Reset
        </button>
        <button
          className="mc-btn"
          title="Show all incidents overview"
          onClick={() => {
            onSelectEntity(null);
            camRef.current.tLng = 134.2;
            camRef.current.tLat = -26.8;
            camRef.current.tZoom = 1.0;
          }}
        >
          All
        </button>
      </div>

      {tooltip && (
        <div className="map-tooltip" style={{ left: tooltip.x, top: tooltip.y }}>
          <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 8, marginBottom: 4 }}>
            <div style={{ fontSize: 12, fontWeight: 600, color: "var(--text-primary)", lineHeight: 1.3 }}>
              {tooltip.hit.title}
            </div>
            <div
              className="mono"
              style={{
                fontSize: 10.5,
                fontWeight: 600,
                padding: "1px 5px",
                borderRadius: 3,
                color: tooltip.hit.color,
                border: `1px solid ${tooltip.hit.color}`,
                whiteSpace: "nowrap",
              }}
            >
              {tooltip.hit.prob}
            </div>
          </div>
          <div style={{ fontSize: 11, color: "var(--text-secondary)", marginBottom: 6, lineHeight: 1.4 }}>
            {tooltip.hit.impact}
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 4, paddingTop: 6, borderTop: "1px solid var(--border)" }}>
            <span className="mono" style={{ fontSize: 9.5, color: "var(--text-secondary)", background: "var(--bg-elevated)", border: "1px solid var(--border)", padding: "1px 5px", borderRadius: 3 }}>
              {tooltip.hit.model}
            </span>
            {tooltip.hit.apis.slice(0, 2).map((a) => (
              <span
                key={a}
                className="mono"
                style={{ fontSize: 9.5, color: "var(--text-secondary)", background: "var(--bg-elevated)", border: "1px solid var(--border)", padding: "1px 5px", borderRadius: 3 }}
              >
                {a}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
