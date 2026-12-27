import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Pause, Play, RotateCcw, Search, ZoomIn, ZoomOut } from 'lucide-react';
import type { TargetPanelRecord } from '../../types/module3';
import { atlasReceptorToTargetPanel, HUMAN_ATLAS_NODES, type HumanAtlasNode } from './humanAtlasData';

interface HumanAnatomyAtlas3DProps {
  onSelectReceptor: (target: TargetPanelRecord) => void;
}

type AtlasTab = 'receptors' | 'umap' | 'pathways';
type NodeFilter = 'ALL' | 'ORGAN' | 'CELL';

function pseudoRand(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

export const HumanAnatomyAtlas3D: React.FC<HumanAnatomyAtlas3DProps> = ({ onSelectReceptor }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const dragRef = useRef<{ active: boolean; x: number; y: number }>({ active: false, x: 0, y: 0 });
  const projectedRef = useRef<Array<{ node: HumanAtlasNode; sx: number; sy: number; r: number }>>([]);

  const [selectedId, setSelectedId] = useState<string>('liver');
  const [query, setQuery] = useState('');
  const [kindFilter, setKindFilter] = useState<NodeFilter>('ALL');
  const [rightTab, setRightTab] = useState<AtlasTab>('receptors');
  const [rotY, setRotY] = useState(0.22);
  const [rotX, setRotX] = useState(0.08);
  const [zoom, setZoom] = useState(1.0);
  const [autoSpin, setAutoSpin] = useState(true);

  const selectedNode = useMemo(
    () => HUMAN_ATLAS_NODES.find((n) => n.id === selectedId) || HUMAN_ATLAS_NODES[0],
    [selectedId]
  );

  const filteredNodes = useMemo(() => {
    const q = query.trim().toLowerCase();
    return HUMAN_ATLAS_NODES.filter((n) => {
      if (kindFilter !== 'ALL' && n.kind !== kindFilter) return false;
      if (!q) return true;
      return (
        n.name.toLowerCase().includes(q) ||
        n.system.toLowerCase().includes(q) ||
        n.pathway.toLowerCase().includes(q) ||
        n.diseases.some((d) => d.toLowerCase().includes(q)) ||
        n.receptors.some((r) => r.gene.toLowerCase().includes(q) || r.name.toLowerCase().includes(q) || r.pdb_or_af_id.toLowerCase().includes(q))
      );
    });
  }, [query, kindFilter]);

  // Auto-select first matching organ/cell when user searches
  useEffect(() => {
    if (!query.trim()) return;
    if (filteredNodes.length > 0 && !filteredNodes.some((n) => n.id === selectedId)) {
      setSelectedId(filteredNodes[0].id);
    }
  }, [query, filteredNodes, selectedId]);

  // Smooth auto-spin (gentle, pauses while dragging)
  useEffect(() => {
    if (!autoSpin) return;
    let raf = 0;
    const tick = () => {
      if (!dragRef.current.active) {
        setRotY((y) => y + 0.0045);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [autoSpin]);

  // Deterministic UMAP scatter points (Panel D style)
  const umapPoints = useMemo(() => {
    const pts: Array<{ x: number; y: number; color: string; nodeId: string }> = [];
    HUMAN_ATLAS_NODES.forEach((node, nIdx) => {
      const count = node.kind === 'ORGAN' ? 18 : 10;
      for (let i = 0; i < count; i++) {
        const ang = pseudoRand(nIdx * 100 + i) * Math.PI * 2;
        const dist = (0.015 + pseudoRand(nIdx * 100 + i + 50) * 0.055);
        pts.push({
          x: Math.max(0.05, Math.min(0.95, node.umapCenter[0] + Math.cos(ang) * dist)),
          y: Math.max(0.06, Math.min(0.94, node.umapCenter[1] + Math.sin(ang) * dist)),
          color: node.color,
          nodeId: node.id,
        });
      }
    });
    return pts;
  }, []);

  // Draw 3D rotating translucent human body + vasculature + clickable organs/cells
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    // Subtle radial dark bioluminescent studio backdrop
    const bg = ctx.createRadialGradient(w * 0.5, h * 0.44, 18, w * 0.5, h * 0.5, w * 0.65);
    bg.addColorStop(0, '#10313a');
    bg.addColorStop(0.55, '#0b1821');
    bg.addColorStop(1, '#070c12');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    const cosY = Math.cos(rotY), sinY = Math.sin(rotY);
    const cosX = Math.cos(rotX), sinX = Math.sin(rotX);
    const scale = 88 * zoom;

    const project = (x: number, y: number, z: number) => {
      const x1 = x * cosY - z * sinY;
      const z1 = x * sinY + z * cosY;
      const y2 = y * cosX - z1 * sinX;
      const z2 = y * sinX + z1 * cosX;
      const persp = 1 / (1 - z2 * 0.14);
      return { sx: w * 0.47 + x1 * scale * persp, sy: h * 0.54 - y2 * scale * persp, z: z2, p: persp };
    };

    // Draw translucent 3D body contour rings (head, torso, hips, legs)
    const drawEllipsoidRings = (cy: number, rx: number, rz: number, ryHalf: number, rings: number, color: string) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = 0.85;
      for (let r = 0; r < rings; r++) {
        const t = rings === 1 ? 0 : (r / (rings - 1)) * 2 - 1;
        const y = cy + t * ryHalf;
        const scaleR = Math.sqrt(Math.max(0.08, 1 - t * t * 0.85));
        ctx.beginPath();
        for (let i = 0; i <= 24; i++) {
          const a = (i / 24) * Math.PI * 2;
          const pt = project(Math.cos(a) * rx * scaleR, y, Math.sin(a) * rz * scaleR);
          if (i === 0) ctx.moveTo(pt.sx, pt.sy);
          else ctx.lineTo(pt.sx, pt.sy);
        }
        ctx.stroke();
      }
    };

    // Translucent cyan anatomical shell
    drawEllipsoidRings(1.56, 0.24, 0.26, 0.28, 6, 'rgba(114, 220, 229, 0.25)'); // Head
    drawEllipsoidRings(1.18, 0.12, 0.12, 0.14, 3, 'rgba(114, 220, 229, 0.2)');  // Neck
    drawEllipsoidRings(0.60, 0.46, 0.28, 0.54, 10, 'rgba(114, 220, 229, 0.22)'); // Torso
    drawEllipsoidRings(-0.08, 0.40, 0.26, 0.22, 4, 'rgba(114, 220, 229, 0.18)'); // Pelvis

    // Limbs (arms + legs)
    const limbs: Array<Array<[number, number, number]>> = [
      [[-0.46, 0.96, 0], [-0.58, 0.52, 0.04], [-0.66, 0.08, 0.1]], // Right arm
      [[0.46, 0.96, 0], [0.58, 0.52, 0.04], [0.66, 0.08, 0.1]],   // Left arm
      [[-0.22, -0.22, 0], [-0.24, -0.82, 0.04], [-0.26, -1.42, 0.06]], // Right leg
      [[0.22, -0.22, 0], [0.24, -0.82, 0.04], [0.26, -1.42, 0.06]],   // Left leg
    ];
    limbs.forEach((chain) => {
      ctx.beginPath();
      chain.forEach(([x, y, z], i) => {
        const pt = project(x, y, z);
        if (i === 0) ctx.moveTo(pt.sx, pt.sy);
        else ctx.lineTo(pt.sx, pt.sy);
      });
      ctx.strokeStyle = 'rgba(114, 220, 229, 0.28)';
      ctx.lineWidth = 10 * zoom;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.stroke();
    });

    // Major vascular networks (Arterial Red / Venous Blue) echoing reference Panel A
    const drawVessel = (pts: Array<[number, number, number]>, color: string, lw: number) => {
      ctx.beginPath();
      pts.forEach(([x, y, z], i) => {
        const pt = project(x, y, z);
        if (i === 0) ctx.moveTo(pt.sx, pt.sy);
        else ctx.lineTo(pt.sx, pt.sy);
      });
      ctx.strokeStyle = color;
      ctx.lineWidth = lw;
      ctx.stroke();
    };
    drawVessel([[0.04, 1.48, 0.08], [0.04, 0.88, 0.12], [0.02, 0.02, 0.10], [-0.20, -1.18, 0.06]], 'rgba(239, 68, 68, 0.55)', 2.1);
    drawVessel([[0.02, 0.02, 0.10], [0.20, -1.18, 0.06]], 'rgba(239, 68, 68, 0.55)', 1.8);
    drawVessel([[-0.04, 1.44, 0.05], [-0.04, 0.84, 0.08], [-0.02, 0.02, 0.06], [-0.16, -1.15, 0.02]], 'rgba(59, 130, 246, 0.5)', 2.0);
    drawVessel([[-0.02, 0.02, 0.06], [0.16, -1.15, 0.02]], 'rgba(59, 130, 246, 0.5)', 1.7);
    drawVessel([[0.08, 0.90, 0.12], [0.46, 0.90, 0.04], [0.64, 0.12, 0.10]], 'rgba(239, 68, 68, 0.42)', 1.4);
    drawVessel([[-0.08, 0.90, 0.08], [-0.46, 0.90, 0.04], [-0.64, 0.12, 0.10]], 'rgba(59, 130, 246, 0.42)', 1.4);
    // Subtle spinal neural trunk
    drawVessel([[0.0, 1.50, -0.10], [0.0, 0.0, -0.14], [0.42, -0.35, -0.02]], 'rgba(245, 166, 35, 0.35)', 1.2);

    // Depth-sorted clickable organs (1–18) & cells (19–26)
    const matchSet = new Set(filteredNodes.map((n) => n.id));
    const sorted = HUMAN_ATLAS_NODES.map((node) => {
      const pt = project(node.pos3d[0], node.pos3d[1], node.pos3d[2]);
      return { node, ...pt };
    }).sort((a, b) => a.z - b.z);

    projectedRef.current = sorted.map((s) => ({ node: s.node, sx: s.sx, sy: s.sy, r: s.node.radius * s.p + 5 }));

    sorted.forEach(({ node, sx, sy, p }) => {
      const isSelected = node.id === selectedId;
      const isMatch = matchSet.has(node.id);
      const r = Math.max(3.5, node.radius * p * (isSelected ? 1.28 : 1) * zoom);

      if (isSelected) {
        ctx.beginPath();
        ctx.arc(sx, sy, r + 6, 0, Math.PI * 2);
        ctx.fillStyle = `${node.color}40`;
        ctx.fill();
        ctx.strokeStyle = '#F5A623';
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }

      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.fillStyle = node.color;
      ctx.globalAlpha = isMatch || isSelected ? 0.92 : 0.22;
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.strokeStyle = '#070c12';
      ctx.lineWidth = 1;
      ctx.stroke();

      // Number badge inside/beside organ
      ctx.font = 'bold 7.5px IBM Plex Mono, monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#070c12';
      if (isMatch || isSelected) {
        ctx.fillText(String(node.index), sx, sy + 2.5);
      }

      // Callout label for active selection
      if (isSelected) {
        const lbl = `#${node.index} ${node.name}`;
        ctx.font = 'bold 9.5px IBM Plex Mono, monospace';
        const tw = ctx.measureText(lbl).width;
        const lx = Math.min(w - tw - 14, Math.max(10, sx + r + 8));
        const ly = Math.max(22, Math.min(h - 14, sy - 4));
        ctx.fillStyle = 'rgba(7, 12, 18, 0.92)';
        ctx.fillRect(lx - 4, ly - 10, tw + 8, 15);
        ctx.strokeStyle = '#F5A623';
        ctx.lineWidth = 1;
        ctx.strokeRect(lx - 4, ly - 10, tw + 8, 15);
        ctx.textAlign = 'left';
        ctx.fillStyle = '#fde68a';
        ctx.fillText(lbl, lx, ly + 1);
      }
    });

    // Floating legend badge for cell atlas zone
    ctx.font = '8.5px IBM Plex Mono, monospace';
    ctx.fillStyle = 'rgba(114, 220, 229, 0.85)';
    ctx.textAlign = 'right';
    ctx.fillText('CELL ATLAS (19–26) ↻', w - 10, 16);
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(228, 235, 242, 0.8)';
    ctx.fillText('360° HUMAN ORGAN & CELL ATLAS', 10, 16);
  }, [rotY, rotX, zoom, selectedId, filteredNodes]);

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const mx = ((e.clientX - rect.left) / rect.width) * canvas.width;
    const my = ((e.clientY - rect.top) / rect.height) * canvas.height;
    let best: { node: HumanAtlasNode; dist: number } | null = null;
    for (const p of projectedRef.current) {
      const d = Math.hypot(mx - p.sx, my - p.sy);
      if (d <= p.r + 6 && (!best || d < best.dist)) {
        best = { node: p.node, dist: d };
      }
    }
    if (best) setSelectedId(best.node.id);
  };

  return (
    <div className="space-y-2">
      {/* Search & Filter Toolbar */}
      <div className="flex flex-wrap items-center gap-1.5">
        <div className="relative flex-1 min-w-[180px]">
          <Search className="w-3 h-3 text-[#788b9e] absolute left-2 top-1/2 -translate-y-1/2" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search organ, cell, system, disease, or gene (e.g. liver, asthma, CYP3A4)…"
            className="w-full pl-6 pr-2 py-1 text-[10px] font-mono"
          />
        </div>
        <div className="inline-flex border border-[#263340] bg-[#0b1016] text-[9.5px] font-mono">
          {([
            { id: 'ALL', label: 'All (26)' },
            { id: 'ORGAN', label: 'Organs (1–18)' },
            { id: 'CELL', label: 'Cells (19–26)' },
          ] as Array<{ id: NodeFilter; label: string }>).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setKindFilter(f.id)}
              className={`px-1.5 py-0.5 ${kindFilter === f.id ? 'bg-[#F5A623] text-[#101316] font-bold' : 'text-[#788b9e] hover:text-white'}`}
            >
              {f.label}
            </button>
          ))}
        </div>
        <button type="button" onClick={() => setAutoSpin((s) => !s)} className="ws-btn p-1" title="Toggle 360° Auto-Rotate">
          {autoSpin ? <Pause className="w-3 h-3 text-[#F5A623]" /> : <Play className="w-3 h-3 text-[#6ee0b0]" />}
        </button>
        <button type="button" onClick={() => setZoom((z) => Math.min(1.8, z + 0.15))} className="ws-btn p-1"><ZoomIn className="w-3 h-3" /></button>
        <button type="button" onClick={() => setZoom((z) => Math.max(0.7, z - 0.15))} className="ws-btn p-1"><ZoomOut className="w-3 h-3" /></button>
        <button type="button" onClick={() => { setRotY(0.22); setRotX(0.08); setZoom(1); }} className="ws-btn p-1"><RotateCcw className="w-3 h-3" /></button>
      </div>

      {/* Main Split: 3D Rotating Human Body | Extracted Receptors + UMAP + Bubble Plot */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-2">
        <div className="md:col-span-6 space-y-1.5">
          <div className="relative border border-[#263340] bg-[#070c12]">
            <canvas
              ref={canvasRef}
              width={360}
              height={325}
              onClick={handleCanvasClick}
              onPointerDown={(e) => { dragRef.current = { active: true, x: e.clientX, y: e.clientY }; }}
              onPointerMove={(e) => {
                if (!dragRef.current.active) return;
                const dx = e.clientX - dragRef.current.x;
                const dy = e.clientY - dragRef.current.y;
                dragRef.current.x = e.clientX;
                dragRef.current.y = e.clientY;
                setRotY((y) => y + dx * 0.012);
                setRotX((x) => Math.max(-0.55, Math.min(0.55, x + dy * 0.008)));
              }}
              onPointerUp={() => { dragRef.current.active = false; }}
              onPointerLeave={() => { dragRef.current.active = false; }}
              className="w-full h-[290px] block cursor-grab active:cursor-grabbing"
            />
          </div>
          {/* Quick Clickable Organ/Cell Atlas Pills */}
          <div className="flex flex-wrap gap-1 max-h-[68px] overflow-y-auto pr-0.5">
            {filteredNodes.map((n) => (
              <button
                key={n.id}
                type="button"
                onClick={() => setSelectedId(n.id)}
                className={`px-1.5 py-0.5 text-[8.5px] font-mono border rounded-[2px] ${
                  n.id === selectedId
                    ? 'bg-[#241a09] border-[#F5A623] text-[#fde68a] font-bold'
                    : 'bg-[#0d141b] border-[#263340] text-[#b5c3d1] hover:border-[#F5A623]/60'
                }`}
              >
                <span className="inline-block w-1.5 h-1.5 rounded-full mr-1" style={{ backgroundColor: n.color }} />
                {n.index}. {n.name}
              </button>
            ))}
          </div>
        </div>

        {/* Right: Receptors / UMAP Atlas / Pathway Enrichment */}
        <div className="md:col-span-6 ws-well p-2 flex flex-col space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-1 border-b border-[#263340] pb-1.5">
            <div className="inline-flex gap-1 text-[9px] font-mono">
              {([
                { id: 'receptors', label: 'Receptors' },
                { id: 'umap', label: 'UMAP Atlas' },
                { id: 'pathways', label: 'Pathways' },
              ] as Array<{ id: AtlasTab; label: string }>).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setRightTab(t.id)}
                  className={`px-2 py-0.5 border ${
                    rightTab === t.id
                      ? 'bg-[#F5A623] text-[#101316] border-[#f9c870] font-bold'
                      : 'bg-[#10171f] text-[#b5c3d1] border-[#263340]'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
            <span className="text-[9px] font-mono text-[#72dce5]">#{selectedNode.index} {selectedNode.name}</span>
          </div>

          {rightTab === 'receptors' && (
            <div className="space-y-1.5 overflow-y-auto flex-1">
              <div className="text-[9.5px] text-[#b5c3d1] leading-snug">
                <strong className="text-[#e4ebf2]">{selectedNode.system}</strong> · <em>{selectedNode.pathway}</em>
                <div className="flex flex-wrap gap-1 mt-1">
                  {selectedNode.diseases.map((d) => (
                    <span key={d} className="px-1.5 py-0.5 text-[8.5px] font-mono bg-[#0B2A30] border border-[#19515a] text-[#72dce5]">
                      {d}
                    </span>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5 pt-1">
                {selectedNode.receptors.map((rec) => (
                  <div key={rec.gene} className="bg-[#0d141b] border border-[#263340] p-2 space-y-1">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-mono text-[10.5px] font-bold text-[#F5A623]">
                          {rec.gene} · {rec.name}
                        </div>
                        <div className="font-mono text-[9px] text-[#788b9e]">
                          UniProt {rec.uniprot_id} · {rec.pdb_or_af_id}{rec.resolution_a ? ` (${rec.resolution_a} Å)` : ''}
                        </div>
                      </div>
                      <span className={`px-1 py-0.5 text-[8px] font-mono ${rec.structure_source === 'ALPHAFOLD_DB' ? 'ws-chip-warn' : 'ws-chip-ok'}`}>
                        {rec.structure_source === 'ALPHAFOLD_DB' ? 'ALPHAFOLD' : 'PDB'}
                      </span>
                    </div>
                    <div className="text-[9.5px] text-[#d5e0eb]">{rec.role}</div>
                    <button
                      type="button"
                      onClick={() => onSelectReceptor(atlasReceptorToTargetPanel(selectedNode, rec))}
                      className="ws-btn-amber w-full py-1 text-[9.5px] font-bold inline-flex items-center justify-center gap-1"
                    >
                      Load in 3Dmol &amp; Dock <ArrowRight className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {rightTab === 'umap' && (
            <div className="space-y-1">
              <div className="text-[9px] font-mono text-[#788b9e]">
                Tissue &amp; Cell Cluster Atlas (UMAP1 vs UMAP2) — click any cluster to focus
              </div>
              <svg viewBox="0 0 280 220" className="w-full h-auto block bg-[#070c12] border border-[#263340]">
                {umapPoints.map((pt, idx) => (
                  <circle
                    key={idx}
                    cx={pt.x * 260 + 10}
                    cy={(1 - pt.y) * 190 + 12}
                    r={pt.nodeId === selectedId ? 3.2 : 2.1}
                    fill={pt.color}
                    opacity={pt.nodeId === selectedId ? 1 : 0.65}
                    className="cursor-pointer"
                    onClick={() => setSelectedId(pt.nodeId)}
                  />
                ))}
                <text x="140" y="213" textAnchor="middle" fontSize="8" fill="#788b9e" fontFamily="IBM Plex Mono, monospace">UMAP1</text>
                <text x="9" y="110" textAnchor="middle" fontSize="8" fill="#788b9e" fontFamily="IBM Plex Mono, monospace" transform="rotate(-90 9 110)">UMAP2</text>
              </svg>
            </div>
          )}

          {rightTab === 'pathways' && (
            <div className="space-y-1">
              <div className="text-[9px] font-mono text-[#788b9e]">
                Tissue Pathway Enrichment (−log10 p-value)
              </div>
              <svg viewBox="0 0 280 230" className="w-full h-auto block bg-[#070c12] border border-[#263340]">
                {HUMAN_ATLAS_NODES.slice(0, 10)
                  .sort((a, b) => b.enrichmentNegLogP - a.enrichmentNegLogP)
                  .map((n, idx) => {
                    const y = 18 + idx * 19.5;
                    const maxP = 140;
                    const cx = 78 + (Math.min(maxP, n.enrichmentNegLogP) / maxP) * 182;
                    const rad = 3.5 + Math.sqrt(n.enrichmentNegLogP) * 0.45;
                    const isSel = n.id === selectedId;
                    return (
                      <g key={n.id} className="cursor-pointer" onClick={() => setSelectedId(n.id)}>
                        <line x1="74" y1={y} x2="266" y2={y} stroke="rgba(45,58,72,0.35)" strokeWidth="0.6" />
                        <text x="70" y={y + 3} textAnchor="end" fontSize="7.5" fill={isSel ? '#F5A623' : '#b5c3d1'} fontFamily="IBM Plex Mono, monospace">
                          {n.name.slice(0, 12)}
                        </text>
                        <circle cx={cx} cy={y} r={rad} fill={n.color} opacity={isSel ? 1 : 0.78} stroke={isSel ? '#F5A623' : 'none'} strokeWidth="1.2" />
                        <text x={cx + rad + 3} y={y + 2.5} fontSize="6.5" fill="#788b9e" fontFamily="IBM Plex Mono, monospace">
                          {n.enrichmentNegLogP.toFixed(0)}
                        </text>
                      </g>
                    );
                  })}
                <text x="172" y="224" textAnchor="middle" fontSize="7.5" fill="#788b9e" fontFamily="IBM Plex Mono, monospace">
                  -log10(p-value)
                </text>
              </svg>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
