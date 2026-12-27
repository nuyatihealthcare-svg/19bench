import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowRight,
  Crosshair,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  Search,
} from 'lucide-react';
import type { TargetPanelRecord } from '../../types/module3';
import { atlasReceptorToTargetPanel, HUMAN_ATLAS_NODES, type HumanAtlasNode } from './humanAtlasData';
import { ThreeHumanAtlas3D, type ThreeAtlasLayer } from './ThreeHumanAtlas3D';

interface HumanAnatomyAtlas3DProps {
  onSelectReceptor: (target: TargetPanelRecord) => void;
}

type AtlasTab = 'receptors' | 'umap' | 'pathways';
type NodeFilter = 'ALL' | 'ORGAN' | 'CELL';

const LAYERS: Array<{ id: ThreeAtlasLayer; label: string; desc: string }> = [
  { id: 'cutaway', label: 'Cutaway', desc: 'Translucent shell + skeleton + muscle + organs + vessels' },
  { id: 'organs', label: 'Organs', desc: 'Internal viscera + translucent bone & vessels' },
  { id: 'vascular', label: 'Vascular', desc: 'Arterial, venous, neural & lymphatic 3D trees' },
  { id: 'skeletal', label: 'Skeletal', desc: 'Full 3D cranium, spine, ribcage, pelvis & long bones' },
];

function pseudoRand(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

export const HumanAnatomyAtlas3D: React.FC<HumanAnatomyAtlas3DProps> = ({ onSelectReceptor }) => {
  const [selectedId, setSelectedId] = useState<string>('liver');
  const [hoveredNode, setHoveredNode] = useState<HumanAtlasNode | null>(null);
  const [query, setQuery] = useState('');
  const [kindFilter, setKindFilter] = useState<NodeFilter>('ALL');
  const [rightTab, setRightTab] = useState<AtlasTab>('receptors');
  const [layer, setLayer] = useState<ThreeAtlasLayer>('cutaway');
  const [livePhysio, setLivePhysio] = useState(true);
  const [autoRotate, setAutoRotate] = useState(true);
  const [expanded, setExpanded] = useState(false);
  const [focusTrigger, setFocusTrigger] = useState(0);
  const [resetTrigger, setResetTrigger] = useState(0);
  const [telemetry, setTelemetry] = useState({ yawDeg: 0, dist: 4.9 });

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

  const filteredIds = useMemo(() => new Set(filteredNodes.map((n) => n.id)), [filteredNodes]);

  useEffect(() => {
    if (!query.trim()) return;
    if (filteredNodes.length > 0 && !filteredNodes.some((n) => n.id === selectedId)) {
      setSelectedId(filteredNodes[0].id);
    }
  }, [query, filteredNodes, selectedId]);

  useEffect(() => {
    if (!expanded) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setExpanded(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [expanded]);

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

  const handleSelectReceptorAndClose = (target: TargetPanelRecord) => {
    setExpanded(false);
    onSelectReceptor(target);
  };

  const renderViewport = (heightClass: string) => (
    <div className="flex flex-col border border-[#19515a] bg-[#052126] overflow-hidden">
      {/* Top Controls (never overlaps 3D anatomy) */}
      <div className="flex flex-wrap items-center justify-between gap-1.5 px-2 py-1 bg-[#061d22] border-b border-[#19515a]">
        <div className="inline-flex border border-[#263340] bg-[#0b1016] text-[9px] font-mono">
          {LAYERS.map((l) => (
            <button
              key={l.id}
              type="button"
              onClick={() => setLayer(l.id)}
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
            onClick={() => {
              setAutoRotate(false);
              setFocusTrigger((n) => n + 1);
            }}
            className="ws-btn px-1.5 py-0.5 text-[9px] font-mono inline-flex items-center gap-1"
            title={`Fly camera directly to #${selectedNode.index} ${selectedNode.name}`}
          >
            <Crosshair className="w-3 h-3 text-[#F5A623]" /> Focus
          </button>
          <button
            type="button"
            onClick={() => setLivePhysio((v) => !v)}
            className={`ws-btn px-1.5 py-0.5 text-[9px] font-mono inline-flex items-center gap-1 ${livePhysio ? 'border-[#F5A623]/70 text-[#F5A623]' : ''}`}
            title="Toggle beating heart, breathing lungs & live blood/neural flow"
          >
            <Activity className="w-3 h-3" /> {livePhysio ? '72 BPM' : 'Static'}
          </button>
          <button
            type="button"
            onClick={() => setAutoRotate((s) => !s)}
            className="ws-btn p-1"
            title={autoRotate ? 'Pause 360° auto-orbit' : 'Resume 360° auto-orbit'}
          >
            {autoRotate ? <Pause className="w-3 h-3 text-[#F5A623]" /> : <Play className="w-3 h-3 text-[#6ee0b0]" />}
          </button>
          <button
            type="button"
            onClick={() => setResetTrigger((n) => n + 1)}
            className="ws-btn p-1"
            title="Reset 3D camera"
          >
            <RotateCcw className="w-3 h-3" />
          </button>
          <button
            type="button"
            onClick={() => setExpanded((e) => !e)}
            className="ws-btn-amber px-2 py-0.5 text-[9px] font-bold inline-flex items-center gap-1"
            title={expanded ? 'Exit Full-Screen Theater (Esc)' : 'Expand Full-Screen Three.js 3D Atlas Theater'}
          >
            {expanded ? <Minimize2 className="w-3 h-3" /> : <Maximize2 className="w-3 h-3" />}
            {expanded ? 'Exit' : 'Expand'}
          </button>
        </div>
      </div>

      {/* True WebGL Three.js 360° Anatomy Stage */}
      <div className="relative">
        <ThreeHumanAtlas3D
          selectedId={selectedId}
          onSelectNode={(n) => setSelectedId(n.id)}
          onHoverNode={setHoveredNode}
          layer={layer}
          livePhysio={livePhysio}
          autoRotate={autoRotate}
          focusTrigger={focusTrigger}
          resetTrigger={resetTrigger}
          filteredIds={filteredIds}
          heightClass={heightClass}
          onTelemetry={setTelemetry}
        />

        {/* Crisp corner hover/selection readout */}
        <div className="absolute bottom-2 left-2 px-2 py-1 bg-[#04181c]/90 border border-[#19515a] pointer-events-none z-10 max-w-[260px]">
          <div className="font-mono text-[9.5px] font-bold text-[#fde68a]">
            #{(hoveredNode || selectedNode).index} {(hoveredNode || selectedNode).name}
          </div>
          <div className="font-mono text-[8px] text-[#72dce5]">
            {(hoveredNode || selectedNode).system} · {(hoveredNode || selectedNode).receptors[0]?.gene} ({(hoveredNode || selectedNode).receptors[0]?.pdb_or_af_id})
          </div>
        </div>
        <div className="absolute top-2 right-2 px-1.5 py-0.5 bg-[#04181c]/80 border border-[#19515a] text-[7.5px] font-mono text-[#72dce5] pointer-events-none">
          THREE.JS WEBGL · 360° ORBIT
        </div>
      </div>

      {/* Clean legend bar BELOW the specimen */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-1 bg-[#061d22] border-t border-[#19515a] text-[8.5px] font-mono text-[#b5c3d1]">
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1"><i className="w-2 h-2 rounded-full bg-[#ef4444]" /> Artery</span>
          <span className="inline-flex items-center gap-1"><i className="w-2 h-2 rounded-full bg-[#3b82f6]" /> Vein</span>
          <span className="inline-flex items-center gap-1"><i className="w-2 h-2 rounded-full bg-[#F5A623]" /> Nerve</span>
          <span className="inline-flex items-center gap-1"><i className="w-2 h-2 rounded-full bg-[#22c55e]" /> Lymph</span>
          <span className="inline-flex items-center gap-1"><i className="w-2 h-2 rounded-full bg-[#dccbb0]" /> Skeleton</span>
        </div>
        <div className="text-[#788b9e]">
          Orbit {telemetry.yawDeg}° · Dist {telemetry.dist}m · Drag / Scroll / Click Organ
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
          onClick={() => {
            setSelectedId(n.id);
          }}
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

  if (expanded) {
    return (
      <div className="fixed inset-0 z-50 bg-[#041216]/98 p-3 flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-1.5 border-b border-[#19515a]">
          <div>
            <div className="font-mono text-[12px] font-bold text-[#F5A623]">
              19BENCH · THREE.JS 3D HUMAN ANATOMY &amp; RECEPTOR ATLAS THEATER
            </div>
            <div className="font-mono text-[9px] text-[#72dce5]">
              True 360° WebGL sculpted anatomy · Click any organ/cell (1–26), orbit freely, Focus zoom, and send receptors straight to 3Dmol.js
            </div>
          </div>
          {searchAndFilterBar}
        </div>

        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-2.5">
          <div className="lg:col-span-2 ws-well p-2 flex flex-col min-h-0">
            <div className="font-mono text-[9px] text-[#72dce5] uppercase tracking-wider pb-1.5 border-b border-[#263340] mb-1.5">
              Anatomical Index ({filteredNodes.length})
            </div>
            {quickPills(true)}
          </div>

          <div className="lg:col-span-7 flex flex-col min-h-0">
            {renderViewport('h-[calc(100vh-148px)]')}
          </div>

          <div className="lg:col-span-3 min-h-0">
            {renderInspector(true)}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {searchAndFilterBar}
      {renderViewport('h-[470px]')}
      {quickPills(false)}
      {renderInspector(false)}
    </div>
  );
};
