import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  ArrowRight,
  Eye,
  EyeOff,
  Pause,
  Play,
  RotateCcw,
  Search,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { TargetPanelRecord } from '../../types/module3';
import { atlasReceptorToTargetPanel, HUMAN_ATLAS_NODES } from './humanAtlasData';

interface HumanAnatomyAtlas3DProps {
  onSelectReceptor: (target: TargetPanelRecord) => void;
}

type AtlasTab = 'receptors' | 'umap' | 'pathways';
type NodeFilter = 'ALL' | 'ORGAN' | 'CELL';
type AnatomyLayer = 'cutaway' | 'organs' | 'vascular' | 'posterior';

interface LayerDef {
  id: AnatomyLayer;
  label: string;
  src: string;
  desc: string;
}

const ANATOMY_LAYERS: LayerDef[] = [
  { id: 'cutaway', label: 'Cutaway', src: '/atlas/human-anterior.webp', desc: 'Striated muscle + skeleton + organs + vessels' },
  { id: 'organs', label: 'Organs', src: '/atlas/human-organs.webp', desc: 'Translucent glass shell + internal viscera' },
  { id: 'vascular', label: 'Vascular', src: '/atlas/human-vascular.webp', desc: 'Arterial, venous, neural & lymphatic tree' },
  { id: 'posterior', label: 'Posterior', src: '/atlas/human-posterior.webp', desc: 'Dorsal muscles, spine, cerebellum & kidneys' },
];

// Normalized (0..100%) pin coordinates aligned precisely to the 864x1152 renders
const ANATOMICAL_PIN_MAP: Record<string, { x: number; y: number; side: 'anterior' | 'posterior' | 'both' }> = {
  brain: { x: 50, y: 11, side: 'both' },
  eye: { x: 46, y: 15.5, side: 'anterior' },
  thyroid: { x: 50, y: 24, side: 'anterior' },
  heart: { x: 52.5, y: 34, side: 'anterior' },
  lungs: { x: 43, y: 33, side: 'both' },
  liver: { x: 45, y: 42.5, side: 'anterior' },
  stomach: { x: 54, y: 44.5, side: 'anterior' },
  spleen: { x: 58, y: 42, side: 'both' },
  pancreas: { x: 50, y: 46.8, side: 'anterior' },
  kidney: { x: 54.5, y: 49, side: 'posterior' },
  adrenal: { x: 45.5, y: 47.5, side: 'posterior' },
  intestine: { x: 49, y: 54, side: 'anterior' },
  colon: { x: 43, y: 52, side: 'anterior' },
  bladder: { x: 50, y: 61.5, side: 'anterior' },
  skin: { x: 35, y: 46, side: 'both' },
  muscle: { x: 63, y: 37, side: 'both' },
  bone_marrow: { x: 42.5, y: 74, side: 'both' },
  lymph: { x: 41.5, y: 29, side: 'both' },
  // Blood & immune cells (19-26) arranged neatly along the right-side cellular callout lane
  t_cell: { x: 84, y: 24, side: 'both' },
  b_cell: { x: 84, y: 31, side: 'both' },
  macrophage: { x: 84, y: 38, side: 'both' },
  nk_cell: { x: 84, y: 45, side: 'both' },
  neutrophil: { x: 84, y: 52, side: 'both' },
  dendritic: { x: 84, y: 59, side: 'both' },
  rbc: { x: 84, y: 66, side: 'both' },
  platelet: { x: 84, y: 73, side: 'both' },
};

// Arterial, venous, and neural flow paths in normalized (0..100) coordinates for live animation
const ARTERIAL_PATHS: Array<Array<[number, number]>> = [
  [[51.5, 33], [50.5, 25], [49, 17], [48.5, 11]], // Left carotid
  [[51.5, 33], [49.5, 42], [49.5, 58], [43, 74], [42, 92]], // Desc aorta -> R femoral
  [[49.5, 58], [56, 74], [57, 92]], // Desc aorta -> L femoral
  [[50.5, 27], [38, 30], [28, 49], [22, 63]], // R arm arterial
];
const VENOUS_PATHS: Array<Array<[number, number]>> = [
  [[49, 13], [49.5, 24], [48.5, 33]], // Jugular -> SVC
  [[58, 92], [56.5, 72], [51, 57], [49, 34]], // L femoral -> IVC
  [[41, 92], [42.5, 72], [51, 57]], // R femoral -> IVC
  [[78, 63], [70, 49], [61, 31], [50.5, 29]], // L arm venous
];
const NEURAL_PATHS: Array<Array<[number, number]>> = [
  [[50, 12], [50, 26], [50, 44], [50, 60]], // Spinal cord
  [[50, 56], [54, 68], [55.5, 86]], // Sciatic L
  [[50, 56], [44.5, 68], [43, 86]], // Sciatic R
  [[50, 25], [37, 32], [29, 48]], // Brachial plexus R
];

function samplePolyline(path: Array<[number, number]>, t: number): [number, number] {
  const clamped = ((t % 1) + 1) % 1;
  const totalSegs = path.length - 1;
  const scaled = clamped * totalSegs;
  const idx = Math.min(totalSegs - 1, Math.floor(scaled));
  const localT = scaled - idx;
  const [x0, y0] = path[idx];
  const [x1, y1] = path[idx + 1];
  return [x0 + (x1 - x0) * localT, y0 + (y1 - y0) * localT];
}

function pseudoRand(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

export const HumanAnatomyAtlas3D: React.FC<HumanAnatomyAtlas3DProps> = ({ onSelectReceptor }) => {
  const physioCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const dragRef = useRef<{ active: boolean; x: number; y: number }>({ active: false, x: 0, y: 0 });

  const [selectedId, setSelectedId] = useState<string>('liver');
  const [query, setQuery] = useState('');
  const [kindFilter, setKindFilter] = useState<NodeFilter>('ALL');
  const [rightTab, setRightTab] = useState<AtlasTab>('receptors');
  const [layer, setLayer] = useState<AnatomyLayer>('cutaway');
  const [showPins, setShowPins] = useState(true);
  const [livePhysio, setLivePhysio] = useState(true);
  const [autoSway, setAutoSway] = useState(true);
  const [yaw, setYaw] = useState(0); // -180..180 deg visual tilt / flip
  const [pitch, setPitch] = useState(0);
  const [zoom, setZoom] = useState(1.0);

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
        n.receptors.some(
          (r) =>
            r.gene.toLowerCase().includes(q) ||
            r.name.toLowerCase().includes(q) ||
            r.pdb_or_af_id.toLowerCase().includes(q)
        )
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

  // Determine effective anterior/posterior render when dragging past 90°
  const isShowingPosterior = layer === 'posterior' || Math.abs(yaw) > 90;
  const activeLayerObj = useMemo(() => {
    if (isShowingPosterior) {
      return ANATOMY_LAYERS.find((l) => l.id === 'posterior')!;
    }
    return ANATOMY_LAYERS.find((l) => l.id === layer) || ANATOMY_LAYERS[0];
  }, [layer, isShowingPosterior]);

  // Gentle 3D breathing sway when idle
  useEffect(() => {
    if (!autoSway) return;
    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      if (!dragRef.current.active) {
        const elapsed = (now - start) / 1000;
        setYaw((prev) => {
          // Gently oscillate ±14° around front or posterior view
          const base = Math.abs(prev) > 90 ? (prev > 0 ? 180 : -180) : 0;
          return base + Math.sin(elapsed * 0.55) * 14;
        });
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [autoSway]);

  // Live animated hemodynamic blood flow, neural action potentials & heartbeat pulse
  useEffect(() => {
    const canvas = physioCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    if (!livePhysio) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      return;
    }

    let raf = 0;
    const start = performance.now();

    const draw = (now: number) => {
      const t = (now - start) / 1000;
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      // 1. Cardiac heartbeat pulse (~72 BPM) at left thorax
      const beatPhase = (t * 1.2) % 1;
      const lub = Math.exp(-Math.pow((beatPhase - 0.14) / 0.055, 2));
      const dub = 0.65 * Math.exp(-Math.pow((beatPhase - 0.28) / 0.045, 2));
      const pulse = Math.min(1, lub + dub);
      if (!isShowingPosterior) {
        const hx = w * 0.525;
        const hy = h * 0.34;
        const hr = 14 + pulse * 26;
        const hg = ctx.createRadialGradient(hx, hy, 2, hx, hy, hr);
        hg.addColorStop(0, `rgba(255, 75, 75, ${0.42 * pulse})`);
        hg.addColorStop(0.6, `rgba(255, 60, 60, ${0.14 * pulse})`);
        hg.addColorStop(1, 'rgba(255, 60, 60, 0)');
        ctx.fillStyle = hg;
        ctx.beginPath();
        ctx.arc(hx, hy, hr, 0, Math.PI * 2);
        ctx.fill();
      }

      // 2. Arterial red blood-flow particles
      ARTERIAL_PATHS.forEach((path, pIdx) => {
        for (let k = 0; k < 3; k++) {
          const [px, py] = samplePolyline(path, t * (0.28 + pIdx * 0.03) + k / 3);
          const x = (px / 100) * w;
          const y = (py / 100) * h;
          ctx.beginPath();
          ctx.arc(x, y, 2.2, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(255, 92, 92, 0.9)';
          ctx.fill();
          ctx.beginPath();
          ctx.arc(x, y, 5.2, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(239, 68, 68, 0.24)';
          ctx.fill();
        }
      });

      // 3. Venous blue return particles
      VENOUS_PATHS.forEach((path, pIdx) => {
        for (let k = 0; k < 2; k++) {
          const [px, py] = samplePolyline(path, t * (0.22 + pIdx * 0.025) + k / 2);
          const x = (px / 100) * w;
          const y = (py / 100) * h;
          ctx.beginPath();
          ctx.arc(x, y, 2.0, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(96, 165, 250, 0.9)';
          ctx.fill();
          ctx.beginPath();
          ctx.arc(x, y, 4.8, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(59, 130, 246, 0.22)';
          ctx.fill();
        }
      });

      // 4. Golden neural action-potential sparks
      NEURAL_PATHS.forEach((path, pIdx) => {
        const [px, py] = samplePolyline(path, t * (0.48 + pIdx * 0.07));
        const x = (px / 100) * w;
        const y = (py / 100) * h;
        ctx.beginPath();
        ctx.arc(x, y, 2.0, 0, Math.PI * 2);
        ctx.fillStyle = '#fde68a';
        ctx.fill();
        ctx.beginPath();
        ctx.arc(x, y, 6.0, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(245, 166, 35, 0.28)';
        ctx.fill();
      });

      raf = requestAnimationFrame(draw);
    };

    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [livePhysio, isShowingPosterior]);

  // Deterministic UMAP scatter points (Panel D style)
  const umapPoints = useMemo(() => {
    const pts: Array<{ x: number; y: number; color: string; nodeId: string }> = [];
    HUMAN_ATLAS_NODES.forEach((node, nIdx) => {
      const count = node.kind === 'ORGAN' ? 18 : 10;
      for (let i = 0; i < count; i++) {
        const ang = pseudoRand(nIdx * 100 + i) * Math.PI * 2;
        const dist = 0.015 + pseudoRand(nIdx * 100 + i + 50) * 0.055;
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

  const matchSet = useMemo(() => new Set(filteredNodes.map((n) => n.id)), [filteredNodes]);

  // Convert yaw to visual 3D perspective angle (capped so the specimen never flattens sideways)
  const clampedTiltY = useMemo(() => {
    if (isShowingPosterior) {
      const rel = yaw > 0 ? yaw - 180 : yaw + 180;
      return Math.max(-28, Math.min(28, rel));
    }
    return Math.max(-28, Math.min(28, yaw));
  }, [yaw, isShowingPosterior]);

  return (
    <div className="space-y-2">
      {/* Search & Controls Toolbar */}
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
        <button
          type="button"
          onClick={() => setLivePhysio((v) => !v)}
          className={`ws-btn px-1.5 py-0.5 text-[9px] font-mono inline-flex items-center gap-1 ${livePhysio ? 'border-[#F5A623]/70 text-[#F5A623]' : ''}`}
          title="Toggle live blood flow, heartbeat & neural impulse animation"
        >
          <Activity className="w-3 h-3" /> Physio
        </button>
        <button
          type="button"
          onClick={() => setShowPins((v) => !v)}
          className="ws-btn p-1"
          title={showPins ? 'Hide organ/cell pins to view pure anatomy' : 'Show interactive pins'}
        >
          {showPins ? <Eye className="w-3 h-3 text-[#72dce5]" /> : <EyeOff className="w-3 h-3 text-[#788b9e]" />}
        </button>
        <button type="button" onClick={() => setAutoSway((s) => !s)} className="ws-btn p-1" title="Toggle 3D sway">
          {autoSway ? <Pause className="w-3 h-3 text-[#F5A623]" /> : <Play className="w-3 h-3 text-[#6ee0b0]" />}
        </button>
        <button type="button" onClick={() => setZoom((z) => Math.min(1.65, z + 0.15))} className="ws-btn p-1"><ZoomIn className="w-3 h-3" /></button>
        <button type="button" onClick={() => setZoom((z) => Math.max(0.85, z - 0.15))} className="ws-btn p-1"><ZoomOut className="w-3 h-3" /></button>
        <button type="button" onClick={() => { setYaw(0); setPitch(0); setZoom(1); setLayer('cutaway'); }} className="ws-btn p-1" title="Reset view">
          <RotateCcw className="w-3 h-3" />
        </button>
      </div>

      {/* Main Split: Ultra-Real 3D Anatomy Atlas | Extracted Receptors + UMAP + Bubble Plot */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-2">
        <div className="md:col-span-6 space-y-1.5">
          {/* Anatomical Layer Bar */}
          <div className="flex flex-wrap items-center justify-between gap-1">
            <div className="inline-flex border border-[#263340] bg-[#0b1016] text-[9px] font-mono">
              {ANATOMY_LAYERS.map((l) => {
                const active = layer === l.id;
                return (
                  <button
                    key={l.id}
                    type="button"
                    onClick={() => {
                      setLayer(l.id);
                      setYaw(l.id === 'posterior' ? 180 : 0);
                    }}
                    title={l.desc}
                    className={`px-2 py-0.5 transition-colors ${
                      active
                        ? 'bg-[#F5A623] text-[#101316] font-bold'
                        : 'text-[#b5c3d1] hover:text-white'
                    }`}
                  >
                    {l.label}
                  </button>
                );
              })}
            </div>
            <span className="text-[8.5px] font-mono text-[#72dce5]">
              {isShowingPosterior ? 'DORSAL 180°' : 'ANTERIOR 0°'} · DRAG TO ORBIT
            </span>
          </div>

          {/* Photorealistic 3D Viewport */}
          <div
            onPointerDown={(e) => {
              dragRef.current = { active: true, x: e.clientX, y: e.clientY };
            }}
            onPointerMove={(e) => {
              if (!dragRef.current.active) return;
              const dx = e.clientX - dragRef.current.x;
              const dy = e.clientY - dragRef.current.y;
              dragRef.current.x = e.clientX;
              dragRef.current.y = e.clientY;
              setAutoSway(false);
              setYaw((prev) => {
                let next = prev + dx * 0.7;
                if (next > 180) next -= 360;
                if (next < -180) next += 360;
                return next;
              });
              setPitch((prev) => Math.max(-16, Math.min(16, prev - dy * 0.25)));
            }}
            onPointerUp={() => { dragRef.current.active = false; }}
            onPointerLeave={() => { dragRef.current.active = false; }}
            className="relative h-[370px] w-full overflow-hidden border border-[#19515a] select-none cursor-grab active:cursor-grabbing"
            style={{
              background: 'radial-gradient(ellipse at 50% 42%, #0d464f 0%, #072a30 58%, #04181c 100%)',
              perspective: '1100px',
            }}
          >
            {/* Subtle scientific grid backdrop */}
            <div
              className="absolute inset-0 pointer-events-none opacity-15"
              style={{
                backgroundImage:
                  'linear-gradient(rgba(114,220,229,0.28) 1px, transparent 1px), linear-gradient(90deg, rgba(114,220,229,0.28) 1px, transparent 1px)',
                backgroundSize: '28px 28px',
              }}
            />

            {/* Top HUD telemetry */}
            <div className="absolute top-2 left-2 right-2 flex items-center justify-between pointer-events-none z-20">
              <div className="px-1.5 py-0.5 bg-[#04181c]/85 border border-[#19515a] text-[8.5px] font-mono text-[#e4ebf2]">
                ULTRA-REAL 3D HUMAN ATLAS · <span className="text-[#F5A623]">{activeLayerObj.label.toUpperCase()}</span>
              </div>
              <div className="px-1.5 py-0.5 bg-[#04181c]/85 border border-[#19515a] text-[8.5px] font-mono text-[#72dce5]">
                {livePhysio ? '● 72 BPM LIVE FLOW' : '○ STATIC SPECIMEN'}
              </div>
            </div>

            {/* Rotating 3D Specimen Container */}
            <div
              className="absolute inset-0 flex items-center justify-center transition-transform duration-150 ease-out"
              style={{
                transform: `scale(${zoom}) rotateY(${clampedTiltY}deg) rotateX(${pitch}deg)`,
                transformStyle: 'preserve-3d',
              }}
            >
              <div className="relative h-[96%] aspect-[3/4]">
                {/* Stacked cross-faded photorealistic renders */}
                {ANATOMY_LAYERS.map((l) => {
                  const visible = activeLayerObj.id === l.id;
                  return (
                    <img
                      key={l.id}
                      src={l.src}
                      alt={`Human 3D anatomy ${l.label} view`}
                      draggable={false}
                      className={`absolute inset-0 w-full h-full object-contain transition-opacity duration-500 ${
                        visible ? 'opacity-100' : 'opacity-0 pointer-events-none'
                      }`}
                      style={{
                        filter: 'drop-shadow(0 12px 26px rgba(0, 0, 0, 0.55))',
                      }}
                    />
                  );
                })}

                {/* Live Physiological Hemodynamic + Neural Canvas Overlay */}
                <canvas
                  ref={physioCanvasRef}
                  width={300}
                  height={400}
                  className="absolute inset-0 w-full h-full pointer-events-none z-10 mix-blend-screen"
                />

                {/* Interactive Organ & Cell Hotspots (#1–#26) */}
                {showPins && (
                  <div className="absolute inset-0 z-20">
                    {/* Right-side cell atlas lane header */}
                    <div className="absolute left-[74%] top-[18%] text-[6.5px] font-mono text-[#72dce5]/90 tracking-wider bg-[#04181c]/75 px-1 border border-[#19515a]/70 whitespace-nowrap">
                      CELLS 19–26
                    </div>

                    {HUMAN_ATLAS_NODES.map((node) => {
                      const coords = ANATOMICAL_PIN_MAP[node.id];
                      if (!coords) return null;
                      const isSel = node.id === selectedId;
                      const isMatch = matchSet.has(node.id);
                      const dimmed = !isMatch && !isSel;

                      return (
                        <button
                          key={node.id}
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedId(node.id);
                          }}
                          title={`#${node.index} ${node.name} — ${node.system}`}
                          className="absolute -translate-x-1/2 -translate-y-1/2 group focus:outline-none"
                          style={{
                            left: `${coords.x}%`,
                            top: `${coords.y}%`,
                            opacity: dimmed ? 0.2 : 1,
                          }}
                        >
                          {/* Active selection ping ring */}
                          {isSel && (
                            <span
                              className="absolute inset-0 -m-2 rounded-full border-2 border-[#F5A623] animate-ping pointer-events-none"
                              style={{ animationDuration: '1.8s' }}
                            />
                          )}
                          {/* Node badge */}
                          <span
                            className={`flex items-center justify-center rounded-full font-mono font-bold text-[7px] leading-none transition-transform ${
                              isSel
                                ? 'w-4.5 h-4.5 scale-125 ring-2 ring-[#F5A623] text-[#071016]'
                                : 'w-3.5 h-3.5 hover:scale-125 text-[#071016] border border-[#04181c]'
                            }`}
                            style={{
                              backgroundColor: node.color,
                              boxShadow: isSel
                                ? `0 0 12px ${node.color}, 0 0 4px #F5A623`
                                : `0 0 5px ${node.color}99`,
                            }}
                          >
                            {node.index}
                          </span>
                          {/* Floating active callout */}
                          {isSel && (
                            <span className="absolute left-full ml-1.5 top-1/2 -translate-y-1/2 whitespace-nowrap px-1.5 py-0.5 bg-[#04181c]/95 border border-[#F5A623] text-[#fde68a] font-mono text-[8px] font-bold shadow-lg pointer-events-none">
                              #{node.index} {node.name}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* Bottom Legend Overlay */}
            <div className="absolute bottom-1.5 left-2 right-2 flex flex-wrap items-center justify-between gap-1 pointer-events-none z-20">
              <div className="flex items-center gap-2 px-1.5 py-0.5 bg-[#04181c]/85 border border-[#19515a] text-[7.5px] font-mono text-[#b5c3d1]">
                <span className="inline-flex items-center gap-1"><i className="w-1.5 h-1.5 rounded-full bg-[#ef4444]" /> Artery</span>
                <span className="inline-flex items-center gap-1"><i className="w-1.5 h-1.5 rounded-full bg-[#3b82f6]" /> Vein</span>
                <span className="inline-flex items-center gap-1"><i className="w-1.5 h-1.5 rounded-full bg-[#F5A623]" /> Nerve</span>
                <span className="inline-flex items-center gap-1"><i className="w-1.5 h-1.5 rounded-full bg-[#22c55e]" /> Lymph</span>
              </div>
              <span className="px-1.5 py-0.5 bg-[#04181c]/85 border border-[#19515a] text-[7.5px] font-mono text-[#788b9e]">
                Yaw {Math.round(yaw)}° · Zoom {Math.round(zoom * 100)}%
              </span>
            </div>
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
