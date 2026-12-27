import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  ArrowRight,
  Crosshair,
  Eye,
  EyeOff,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  Search,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { TargetPanelRecord } from '../../types/module3';
import { atlasReceptorToTargetPanel, HUMAN_ATLAS_NODES, type HumanAtlasNode } from './humanAtlasData';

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
  { id: 'cutaway', label: 'Cutaway', src: '/atlas/human-anterior.webp', desc: 'Striated muscle + ivory skeleton + organs + vessels' },
  { id: 'organs', label: 'Organs', src: '/atlas/human-organs.webp', desc: 'Translucent glass shell + internal viscera' },
  { id: 'vascular', label: 'Vascular', src: '/atlas/human-vascular.webp', desc: 'Arterial, venous, neural & lymphatic tree' },
  { id: 'posterior', label: 'Posterior', src: '/atlas/human-posterior.webp', desc: 'Dorsal muscles, spine, cerebellum & kidneys' },
];

/**
 * Exact normalized coordinates (0..100% of the 3:4 anatomy render) for ALL 26 IDs
 * in humanAtlasData.ts (18 organs + 8 blood/immune cell types).
 */
const ANATOMICAL_PIN_MAP: Record<string, { x: number; y: number; side: 'anterior' | 'posterior' | 'both' }> = {
  // Organs 1–18 (exact IDs from humanAtlasData.ts)
  adipose: { x: 60.5, y: 49.5, side: 'both' },
  aorta: { x: 49.5, y: 29.0, side: 'anterior' },
  bonemarrow: { x: 42.2, y: 74.0, side: 'both' },
  brain: { x: 50.0, y: 10.6, side: 'both' },
  colon: { x: 42.5, y: 50.0, side: 'anterior' },
  heart: { x: 52.8, y: 33.8, side: 'anterior' },
  kidney: { x: 55.2, y: 47.0, side: 'posterior' },
  liver: { x: 45.2, y: 41.2, side: 'anterior' },
  lung: { x: 42.0, y: 32.0, side: 'both' },
  muscle: { x: 64.5, y: 35.5, side: 'both' },
  nerve: { x: 54.0, y: 69.5, side: 'posterior' },
  ovary: { x: 55.0, y: 57.5, side: 'anterior' },
  pancreas: { x: 49.8, y: 45.4, side: 'anterior' },
  prostate: { x: 50.0, y: 62.6, side: 'anterior' },
  skin: { x: 34.0, y: 45.0, side: 'both' },
  spleen: { x: 57.5, y: 41.5, side: 'both' },
  stomach: { x: 54.5, y: 43.2, side: 'anterior' },
  bladder: { x: 50.0, y: 59.0, side: 'anterior' },
  // Blood & immune cells 19–26 (exact IDs from humanAtlasData.ts)
  bcells: { x: 86.5, y: 22.0, side: 'both' },
  erythrocytes: { x: 86.5, y: 30.0, side: 'both' },
  macrophages: { x: 86.5, y: 38.0, side: 'both' },
  monocytes: { x: 86.5, y: 46.0, side: 'both' },
  neutrophils: { x: 86.5, y: 54.0, side: 'both' },
  platelets: { x: 86.5, y: 62.0, side: 'both' },
  tcell_cd4: { x: 86.5, y: 70.0, side: 'both' },
  tcell_cd8: { x: 86.5, y: 78.0, side: 'both' },
};

// Arterial, venous, and neural flow paths (normalized 0..100%)
const ARTERIAL_PATHS: Array<Array<[number, number]>> = [
  [[51.5, 33], [50.5, 25], [49, 17], [48.5, 11]],
  [[51.5, 33], [49.5, 42], [49.5, 58], [43, 74], [42, 92]],
  [[49.5, 58], [56, 74], [57, 92]],
  [[50.5, 27], [38, 30], [28, 49], [22, 63]],
];
const VENOUS_PATHS: Array<Array<[number, number]>> = [
  [[49, 13], [49.5, 24], [48.5, 33]],
  [[58, 92], [56.5, 72], [51, 57], [49, 34]],
  [[41, 92], [42.5, 72], [51, 57]],
  [[78, 63], [70, 49], [61, 31], [50.5, 29]],
];
const NEURAL_PATHS: Array<Array<[number, number]>> = [
  [[50, 12], [50, 26], [50, 44], [50, 60]],
  [[50, 56], [54, 68], [55.5, 86]],
  [[50, 56], [44.5, 68], [43, 86]],
  [[50, 25], [37, 32], [29, 48]],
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
  const [hoveredNode, setHoveredNode] = useState<HumanAtlasNode | null>(null);
  const [query, setQuery] = useState('');
  const [kindFilter, setKindFilter] = useState<NodeFilter>('ALL');
  const [rightTab, setRightTab] = useState<AtlasTab>('receptors');
  const [layer, setLayer] = useState<AnatomyLayer>('cutaway');
  const [showPins, setShowPins] = useState(true);
  const [livePhysio, setLivePhysio] = useState(true);
  const [autoSway, setAutoSway] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [yaw, setYaw] = useState(0);
  const [pitch, setPitch] = useState(0);
  const [zoom, setZoom] = useState(1.0);
  const [focusTarget, setFocusTarget] = useState<{ x: number; y: number } | null>(null);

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

  useEffect(() => {
    if (!query.trim()) return;
    if (filteredNodes.length > 0 && !filteredNodes.some((n) => n.id === selectedId)) {
      setSelectedId(filteredNodes[0].id);
    }
  }, [query, filteredNodes, selectedId]);

  // Close theater mode on Escape
  useEffect(() => {
    if (!expanded) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setExpanded(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [expanded]);

  const isShowingPosterior = layer === 'posterior' || Math.abs(yaw) > 90;
  const activeLayerObj = useMemo(() => {
    if (isShowingPosterior) {
      return ANATOMY_LAYERS.find((l) => l.id === 'posterior')!;
    }
    return ANATOMY_LAYERS.find((l) => l.id === layer) || ANATOMY_LAYERS[0];
  }, [layer, isShowingPosterior]);

  // Smooth optional sway
  useEffect(() => {
    if (!autoSway) return;
    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      if (!dragRef.current.active) {
        const elapsed = (now - start) / 1000;
        setYaw((prev) => {
          const base = Math.abs(prev) > 90 ? (prev > 0 ? 180 : -180) : 0;
          return base + Math.sin(elapsed * 0.5) * 12;
        });
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [autoSway]);

  // Live physiological canvas overlay (72 BPM heartbeat, arterial/venous blood flow, neural sparks)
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

      // Heartbeat pulse (~72 BPM)
      const beatPhase = (t * 1.2) % 1;
      const lub = Math.exp(-Math.pow((beatPhase - 0.14) / 0.055, 2));
      const dub = 0.65 * Math.exp(-Math.pow((beatPhase - 0.28) / 0.045, 2));
      const pulse = Math.min(1, lub + dub);
      if (!isShowingPosterior) {
        const hx = w * 0.528;
        const hy = h * 0.338;
        const hr = 14 + pulse * 28;
        const hg = ctx.createRadialGradient(hx, hy, 2, hx, hy, hr);
        hg.addColorStop(0, `rgba(255, 78, 78, ${0.46 * pulse})`);
        hg.addColorStop(0.55, `rgba(255, 58, 58, ${0.15 * pulse})`);
        hg.addColorStop(1, 'rgba(255, 58, 58, 0)');
        ctx.fillStyle = hg;
        ctx.beginPath();
        ctx.arc(hx, hy, hr, 0, Math.PI * 2);
        ctx.fill();
      }

      // Arterial blood particles
      ARTERIAL_PATHS.forEach((path, pIdx) => {
        for (let k = 0; k < 3; k++) {
          const [px, py] = samplePolyline(path, t * (0.28 + pIdx * 0.03) + k / 3);
          const x = (px / 100) * w;
          const y = (py / 100) * h;
          ctx.beginPath();
          ctx.arc(x, y, 2.2, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(255, 92, 92, 0.95)';
          ctx.fill();
          ctx.beginPath();
          ctx.arc(x, y, 5.2, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(239, 68, 68, 0.26)';
          ctx.fill();
        }
      });

      // Venous blood particles
      VENOUS_PATHS.forEach((path, pIdx) => {
        for (let k = 0; k < 2; k++) {
          const [px, py] = samplePolyline(path, t * (0.22 + pIdx * 0.025) + k / 2);
          const x = (px / 100) * w;
          const y = (py / 100) * h;
          ctx.beginPath();
          ctx.arc(x, y, 2.0, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(96, 165, 250, 0.92)';
          ctx.fill();
          ctx.beginPath();
          ctx.arc(x, y, 4.8, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(59, 130, 246, 0.24)';
          ctx.fill();
        }
      });

      // Golden neural impulses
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
  }, [livePhysio, isShowingPosterior, expanded]);

  // Deterministic UMAP scatter points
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

  const clampedTiltY = useMemo(() => {
    if (isShowingPosterior) {
      const rel = yaw > 0 ? yaw - 180 : yaw + 180;
      return Math.max(-28, Math.min(28, rel));
    }
    return Math.max(-28, Math.min(28, yaw));
  }, [yaw, isShowingPosterior]);

  const handleFocusSelected = () => {
    const coords = ANATOMICAL_PIN_MAP[selectedNode.id];
    if (!coords) return;
    if (selectedNode.kind === 'CELL') {
      setFocusTarget(null);
      setZoom(1.0);
      return;
    }
    setFocusTarget({ x: coords.x, y: coords.y });
    setZoom(1.95);
    setAutoSway(false);
    if (coords.side === 'posterior') {
      setLayer('posterior');
      setYaw(180);
    } else if (layer === 'posterior') {
      setLayer('cutaway');
      setYaw(0);
    }
  };

  const handleResetView = () => {
    setYaw(0);
    setPitch(0);
    setZoom(1.0);
    setFocusTarget(null);
    setLayer('cutaway');
  };

  const handleSelectReceptorAndClose = (target: TargetPanelRecord) => {
    setExpanded(false);
    onSelectReceptor(target);
  };

  // Compute CSS translate to center on focused organ when zoomed in
  const panOffset = useMemo(() => {
    if (!focusTarget || zoom <= 1.05) return { tx: 0, ty: 0 };
    return {
      tx: (50 - focusTarget.x) * 0.72,
      ty: (50 - focusTarget.y) * 0.72,
    };
  }, [focusTarget, zoom]);

  const renderViewport = (heightClass: string) => (
    <div className="flex flex-col border border-[#19515a] bg-[#04181c] overflow-hidden">
      {/* Clean top bar ABOVE the specimen (never covers skull/shoulders) */}
      <div className="flex flex-wrap items-center justify-between gap-1.5 px-2 py-1 bg-[#061d22] border-b border-[#19515a]">
        <div className="inline-flex border border-[#263340] bg-[#0b1016] text-[9px] font-mono">
          {ANATOMY_LAYERS.map((l) => (
            <button
              key={l.id}
              type="button"
              onClick={() => {
                setLayer(l.id);
                setYaw(l.id === 'posterior' ? 180 : 0);
              }}
              title={l.desc}
              className={`px-2 py-0.5 transition-colors ${
                layer === l.id
                  ? 'bg-[#F5A623] text-[#101316] font-bold'
                  : 'text-[#b5c3d1] hover:text-white'
              }`}
            >
              {l.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={handleFocusSelected}
            className="ws-btn px-1.5 py-0.5 text-[9px] font-mono inline-flex items-center gap-1"
            title={`Zoom straight onto #${selectedNode.index} ${selectedNode.name}`}
          >
            <Crosshair className="w-3 h-3 text-[#F5A623]" /> Focus
          </button>
          <button
            type="button"
            onClick={() => setLivePhysio((v) => !v)}
            className={`ws-btn px-1.5 py-0.5 text-[9px] font-mono inline-flex items-center gap-1 ${livePhysio ? 'border-[#F5A623]/70 text-[#F5A623]' : ''}`}
            title="Toggle 72 BPM heartbeat, arterial/venous flow & neural impulses"
          >
            <Activity className="w-3 h-3" /> {livePhysio ? '72 BPM' : 'Static'}
          </button>
          <button type="button" onClick={() => setShowPins((v) => !v)} className="ws-btn p-1" title={showPins ? 'Hide pins' : 'Show pins'}>
            {showPins ? <Eye className="w-3 h-3 text-[#72dce5]" /> : <EyeOff className="w-3 h-3 text-[#788b9e]" />}
          </button>
          <button type="button" onClick={() => setAutoSway((s) => !s)} className="ws-btn p-1" title="Toggle gentle 3D sway">
            {autoSway ? <Pause className="w-3 h-3 text-[#F5A623]" /> : <Play className="w-3 h-3 text-[#6ee0b0]" />}
          </button>
          <button type="button" onClick={() => setZoom((z) => Math.min(2.4, z + 0.25))} className="ws-btn p-1" title="Zoom in">
            <ZoomIn className="w-3 h-3" />
          </button>
          <button type="button" onClick={() => setZoom((z) => Math.max(0.85, z - 0.25))} className="ws-btn p-1" title="Zoom out">
            <ZoomOut className="w-3 h-3" />
          </button>
          <button type="button" onClick={handleResetView} className="ws-btn p-1" title="Reset full body view">
            <RotateCcw className="w-3 h-3" />
          </button>
          <button
            type="button"
            onClick={() => setExpanded((e) => !e)}
            className="ws-btn-amber px-2 py-0.5 text-[9px] font-bold inline-flex items-center gap-1"
            title={expanded ? 'Exit Full-Screen Theater (Esc)' : 'Expand Full-Screen 3D Atlas Theater'}
          >
            {expanded ? <Minimize2 className="w-3 h-3" /> : <Maximize2 className="w-3 h-3" />}
            {expanded ? 'Exit' : 'Expand'}
          </button>
        </div>
      </div>

      {/* Main spacious 3D specimen canvas */}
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
        onWheel={(e) => {
          e.preventDefault();
          setZoom((z) => Math.max(0.85, Math.min(2.4, z + (e.deltaY < 0 ? 0.14 : -0.14))));
        }}
        className={`relative w-full ${heightClass} overflow-hidden select-none cursor-grab active:cursor-grabbing`}
        style={{
          background: 'radial-gradient(ellipse at 50% 42%, #0e4a54 0%, #072a30 58%, #04181c 100%)',
          perspective: '1200px',
        }}
      >
        {/* Subtle scientific grid backdrop */}
        <div
          className="absolute inset-0 pointer-events-none opacity-12"
          style={{
            backgroundImage:
              'linear-gradient(rgba(114,220,229,0.28) 1px, transparent 1px), linear-gradient(90deg, rgba(114,220,229,0.28) 1px, transparent 1px)',
            backgroundSize: '32px 32px',
          }}
        />

        {/* Rotating 3D Specimen Container */}
        <div
          className="absolute inset-0 flex items-center justify-center transition-transform duration-300 ease-out"
          style={{
            transform: `scale(${zoom}) translate(${panOffset.tx}%, ${panOffset.ty}%) rotateY(${clampedTiltY}deg) rotateX(${pitch}deg)`,
            transformStyle: 'preserve-3d',
          }}
        >
          <div className="relative h-[96%] aspect-[3/4] max-w-full">
            {ANATOMY_LAYERS.map((l) => (
              <img
                key={l.id}
                src={l.src}
                alt={`Human 3D anatomy ${l.label} view`}
                draggable={false}
                className={`absolute inset-0 w-full h-full object-contain transition-opacity duration-500 ${
                  activeLayerObj.id === l.id ? 'opacity-100' : 'opacity-0 pointer-events-none'
                }`}
                style={{ filter: 'drop-shadow(0 16px 32px rgba(0, 0, 0, 0.6))' }}
              />
            ))}

            {/* Live physiological overlay */}
            <canvas
              ref={physioCanvasRef}
              width={360}
              height={480}
              className="absolute inset-0 w-full h-full pointer-events-none z-10 mix-blend-screen"
            />

            {/* Interactive Organ & Cell Hotspots (all 26 mapped accurately!) */}
            {showPins && (
              <div className="absolute inset-0 z-20">
                <div
                  className="absolute -translate-x-1/2 text-[7px] font-mono text-[#72dce5] tracking-wider bg-[#04181c]/85 px-1.5 py-0.5 border border-[#19515a] whitespace-nowrap"
                  style={{ left: '86.5%', top: '14%' }}
                >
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
                      onMouseEnter={() => setHoveredNode(node)}
                      onMouseLeave={() => setHoveredNode((prev) => (prev?.id === node.id ? null : prev))}
                      aria-label={`#${node.index} ${node.name}`}
                      className="absolute -translate-x-1/2 -translate-y-1/2 focus:outline-none"
                      style={{
                        left: `${coords.x}%`,
                        top: `${coords.y}%`,
                        opacity: dimmed ? 0.18 : 1,
                        zIndex: isSel ? 30 : 20,
                      }}
                    >
                      {isSel && (
                        <span
                          className="absolute inset-0 -m-2 rounded-full border-2 border-[#F5A623] animate-ping pointer-events-none"
                          style={{ animationDuration: '1.8s' }}
                        />
                      )}
                      <span
                        className={`flex items-center justify-center rounded-full font-mono font-bold text-[7.5px] leading-none transition-transform ${
                          isSel
                            ? 'w-5 h-5 scale-125 ring-2 ring-[#F5A623] text-[#071016]'
                            : 'w-4 h-4 hover:scale-125 text-[#071016] border border-[#04181c]'
                        }`}
                        style={{
                          backgroundColor: node.color,
                          boxShadow: isSel
                            ? `0 0 14px ${node.color}, 0 0 5px #F5A623`
                            : `0 0 6px ${node.color}aa`,
                        }}
                      >
                        {node.index}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Crisp hover/active tooltip docked in top-left corner (never blocks organs) */}
        <div className="absolute bottom-2 left-2 px-2 py-1 bg-[#04181c]/90 border border-[#19515a] pointer-events-none z-20 max-w-[240px]">
          <div className="font-mono text-[9.5px] font-bold text-[#fde68a]">
            #{(hoveredNode || selectedNode).index} {(hoveredNode || selectedNode).name}
          </div>
          <div className="font-mono text-[8px] text-[#72dce5]">
            {(hoveredNode || selectedNode).system} · {(hoveredNode || selectedNode).receptors[0]?.gene} ({(hoveredNode || selectedNode).receptors[0]?.pdb_or_af_id})
          </div>
        </div>
      </div>

      {/* Clean legend bar BELOW the specimen (never covers the shins!) */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-1 bg-[#061d22] border-t border-[#19515a] text-[8.5px] font-mono text-[#b5c3d1]">
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1"><i className="w-2 h-2 rounded-full bg-[#ef4444]" /> Artery</span>
          <span className="inline-flex items-center gap-1"><i className="w-2 h-2 rounded-full bg-[#3b82f6]" /> Vein</span>
          <span className="inline-flex items-center gap-1"><i className="w-2 h-2 rounded-full bg-[#F5A623]" /> Nerve</span>
          <span className="inline-flex items-center gap-1"><i className="w-2 h-2 rounded-full bg-[#22c55e]" /> Lymph</span>
        </div>
        <div className="text-[#788b9e]">
          {isShowingPosterior ? 'DORSAL 180°' : 'ANTERIOR 0°'} · Yaw {Math.round(yaw)}° · Zoom {Math.round(zoom * 100)}% · Drag or Scroll
        </div>
      </div>
    </div>
  );

  const renderInspector = (tall = false) => (
    <div className={`ws-well p-2.5 flex flex-col space-y-2 ${tall ? 'h-full overflow-hidden' : ''}`}>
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
        <span className="text-[9.5px] font-mono font-bold text-[#72dce5]">
          #{selectedNode.index} {selectedNode.name}
        </span>
      </div>

      {rightTab === 'receptors' && (
        <div className="space-y-2 overflow-y-auto flex-1 pr-0.5">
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

          <div className="grid grid-cols-1 gap-1.5">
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
                  onClick={() => handleSelectReceptorAndClose(atlasReceptorToTargetPanel(selectedNode, rec))}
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
  );

  const searchAndFilterBar = (
    <div className="flex flex-wrap items-center gap-1.5">
      <div className="relative flex-1 min-w-[200px]">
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
    </div>
  );

  const quickPills = (vertical = false) => (
    <div className={vertical ? 'flex flex-col gap-1 overflow-y-auto flex-1 pr-0.5' : 'flex flex-wrap gap-1 max-h-[68px] overflow-y-auto pr-0.5'}>
      {filteredNodes.map((n) => (
        <button
          key={n.id}
          type="button"
          onClick={() => setSelectedId(n.id)}
          className={`px-2 py-1 text-[9px] font-mono border rounded-[2px] text-left flex items-center justify-between gap-1 ${
            n.id === selectedId
              ? 'bg-[#241a09] border-[#F5A623] text-[#fde68a] font-bold'
              : 'bg-[#0d141b] border-[#263340] text-[#b5c3d1] hover:border-[#F5A623]/60'
          }`}
        >
          <span className="truncate">
            <span className="inline-block w-1.5 h-1.5 rounded-full mr-1.5" style={{ backgroundColor: n.color }} />
            {n.index}. {n.name}
          </span>
          {vertical && <span className="text-[7.5px] text-[#788b9e] shrink-0">{n.receptors[0]?.gene}</span>}
        </button>
      ))}
    </div>
  );

  // Full-Screen BioDigital-Style 3D Anatomy Theater Modal
  if (expanded) {
    return (
      <div className="fixed inset-0 z-50 bg-[#041216]/98 p-3 flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-1.5 border-b border-[#19515a]">
          <div>
            <div className="font-mono text-[12px] font-bold text-[#F5A623]">
              19BENCH · ULTRA-REAL 3D HUMAN ANATOMY &amp; RECEPTOR ATLAS THEATER
            </div>
            <div className="font-mono text-[9px] text-[#72dce5]">
              Full-screen BioDigital-grade view · Click any organ/cell (1–26), orbit 360°, Focus zoom, and send receptors straight to 3Dmol.js
            </div>
          </div>
          {searchAndFilterBar}
        </div>

        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-2.5">
          {/* Left: System & Organ Tree */}
          <div className="lg:col-span-2 ws-well p-2 flex flex-col min-h-0">
            <div className="font-mono text-[9px] text-[#72dce5] uppercase tracking-wider pb-1.5 border-b border-[#263340] mb-1.5">
              Anatomical Index ({filteredNodes.length})
            </div>
            {quickPills(true)}
          </div>

          {/* Center: Massive full-height 3D human viewport */}
          <div className="lg:col-span-7 flex flex-col min-h-0">
            {renderViewport('h-[calc(100vh-148px)]')}
          </div>

          {/* Right: Receptors / UMAP / Pathways */}
          <div className="lg:col-span-3 min-h-0">
            {renderInspector(true)}
          </div>
        </div>
      </div>
    );
  }

  // Spacious stacked inline view inside Module 3 (eliminates narrow squishing!)
  return (
    <div className="space-y-2">
      {searchAndFilterBar}
      {renderViewport('h-[470px]')}
      {quickPills(false)}
      {renderInspector(false)}
    </div>
  );
};
