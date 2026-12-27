import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  ArrowRight,
  Camera,
  Crosshair,
  Layers,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Search,
  Upload,
  X,
} from 'lucide-react';
import type { TargetPanelRecord } from '../../types/module3';
import { atlasReceptorToTargetPanel, HUMAN_ATLAS_NODES, type HumanAtlasNode } from './humanAtlasData';
import {
  fetchOrganProteinsAndEnzymes,
  getSpeciesOption,
  organProteinToTargetPanel,
  SPECIES_CATALOG,
  type OrganProteinEntry,
  type ProteinCategory,
  type SpeciesKey,
} from './organProteomeService';
import {
  ThreeHumanAtlas3D,
  type AtlasSystemKey,
  type BodySex,
  type CameraPresetKey,
} from './ThreeHumanAtlas3D';
import { SpeciesAtlasView } from './SpeciesAtlasView';

interface HumanAnatomyAtlas3DProps {
  onSelectReceptor: (target: TargetPanelRecord) => void;
}

type AtlasTab = 'receptors' | 'umap' | 'pathways';
type NodeFilter = 'ALL' | 'ORGAN' | 'CELL';
type CategoryFilter = 'ALL' | ProteinCategory;

const SYSTEM_TOGGLES: Array<{ key: AtlasSystemKey; label: string; color: string }> = [
  { key: 'shell', label: 'Shell', color: '#5ed7e6' },
  { key: 'muscle', label: 'Muscle', color: '#b94a38' },
  { key: 'skeleton', label: 'Bone', color: '#dccbb0' },
  { key: 'cartilage', label: 'Cartilage', color: '#c8dfe3' },
  { key: 'organs', label: 'Organs', color: '#d88c9a' },
  { key: 'arteries', label: 'Arteries', color: '#ef4444' },
  { key: 'veins', label: 'Veins', color: '#3b82f6' },
  { key: 'nerves', label: 'Nerves', color: '#F5A623' },
  { key: 'lymph', label: 'Lymph', color: '#22c55e' },
  { key: 'cells', label: 'Cells', color: '#c084fc' },
];

const CAMERA_PRESET_BUTTONS: Array<{ key: CameraPresetKey; label: string }> = [
  { key: 'full', label: 'Full' },
  { key: 'head', label: 'Head' },
  { key: 'thorax', label: 'Thorax' },
  { key: 'abdomen', label: 'Abdomen' },
  { key: 'posterior', label: 'Back' },
];

function pseudoRand(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

const DEFAULT_VISIBLE: Record<AtlasSystemKey, boolean> = {
  shell: true,
  muscle: false,
  skeleton: true,
  cartilage: true,
  organs: true,
  arteries: true,
  veins: true,
  nerves: true,
  lymph: true,
  cells: true,
};

export const HumanAnatomyAtlas3D: React.FC<HumanAnatomyAtlas3DProps> = ({ onSelectReceptor }) => {
  const glbInputRef = useRef<HTMLInputElement | null>(null);

  const [selectedId, setSelectedId] = useState<string>('liver');
  const [hoveredNode, setHoveredNode] = useState<HumanAtlasNode | null>(null);
  const [query, setQuery] = useState('');
  const [kindFilter, setKindFilter] = useState<NodeFilter>('ALL');
  const [rightTab, setRightTab] = useState<AtlasTab>('receptors');
  const [visibleLayers, setVisibleLayers] = useState<Record<AtlasSystemKey, boolean>>(DEFAULT_VISIBLE);
  const [peelAmount, setPeelAmount] = useState(0.15); // slight fade on outer shell for crisp internal view
  const [clipDepth, setClipDepth] = useState(1.0); // 1.0 intact -> -0.25 deep coronal slice
  const [livePhysio, setLivePhysio] = useState(true);
  const [autoRotate, setAutoRotate] = useState(false);
  const [bodySex, setBodySex] = useState<BodySex>('male');
  const [expanded, setExpanded] = useState(false);
  const [focusTrigger, setFocusTrigger] = useState(0);
  const [resetTrigger, setResetTrigger] = useState(0);
  const [cameraPreset, setCameraPreset] = useState<{ key: CameraPresetKey; seq: number }>({ key: 'full', seq: 0 });
  const [snapshotSeq, setSnapshotSeq] = useState(0);
  const [customGlbUrl, setCustomGlbUrl] = useState<string | null>(null);
  const [glbStatus, setGlbStatus] = useState<string | null>(null);
  const [telemetry, setTelemetry] = useState({ yawDeg: 0, dist: 4.9 });
  const [selectedSpecies, setSelectedSpecies] = useState<SpeciesKey>('human');
  const [liveProteinsByKey, setLiveProteinsByKey] = useState<Record<string, OrganProteinEntry[]>>({});
  const [proteomeLoading, setProteomeLoading] = useState(false);
  const [proteomeSource, setProteomeSource] = useState<string | null>(null);
  const [proteomeError, setProteomeError] = useState<string | null>(null);
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('ALL');

  const activeSpecies = useMemo(() => getSpeciesOption(selectedSpecies), [selectedSpecies]);

  const selectedNode = useMemo(
    () => HUMAN_ATLAS_NODES.find((n) => n.id === selectedId) || HUMAN_ATLAS_NODES[0],
    [selectedId]
  );

  const proteomeKey = `${selectedSpecies}:${selectedNode.id}`;

  // Reset category filter when switching organ or species
  useEffect(() => {
    setCategoryFilter('ALL');
    setProteomeError(null);
    const cachedList = liveProteinsByKey[proteomeKey];
    setProteomeSource(cachedList ? `${cachedList.length} ${activeSpecies.shortLabel} cached` : null);
  }, [proteomeKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleFetchOrganProteome = async (speciesOverride?: SpeciesKey, nodeOverride?: HumanAtlasNode) => {
    const spKey = speciesOverride || selectedSpecies;
    const sp = getSpeciesOption(spKey);
    const targetNode = nodeOverride || selectedNode;
    const key = `${spKey}:${targetNode.id}`;
    setProteomeLoading(true);
    setProteomeError(null);
    try {
      const res = await fetchOrganProteinsAndEnzymes(targetNode, 24, spKey);
      setLiveProteinsByKey((prev) => ({ ...prev, [key]: res.entries }));
      setProteomeSource(`${res.entries.length} ${sp.shortLabel} (${res.source === 'CACHE_HIT' ? 'cached' : 'live'})`);
    } catch (err) {
      setProteomeError(err instanceof Error ? err.message : 'Failed to query UniProt REST.');
    } finally {
      setProteomeLoading(false);
    }
  };

  // Merge curated Human benchmarks (only for Human) + live UniProt species proteins/enzymes
  const combinedProteins = useMemo(() => {
    const classifyCurated = (name: string, role: string): ProteinCategory => {
      const hay = `${name} ${role}`.toLowerCase();
      if (/(channel|herg|nav1)/.test(hay)) return 'CHANNEL';
      if (/(transporter|pump|sglt|atpase)/.test(hay)) return 'TRANSPORTER';
      if (/(kinase|enzyme|protease|reductase|synthase|cyp|elastase|peptidase|esterase|oxidase|tyrosinase|anhydrase)/.test(hay)) return 'ENZYME';
      return 'RECEPTOR';
    };

    const seen = new Set<string>();
    const list: Array<{
      key: string;
      gene: string;
      name: string;
      uniprot_id: string;
      pdb_or_af_id: string;
      structure_source: 'CO_CRYSTAL' | 'EXPERIMENTAL_PDB' | 'ALPHAFOLD_DB';
      resolution_a?: number;
      category: ProteinCategory;
      desc: string;
      origin: 'CURATED' | 'UNIPROT';
      onLoad: () => void;
    }> = [];

    if (selectedSpecies === 'human') {
      selectedNode.receptors.forEach((rec) => {
        seen.add(rec.uniprot_id);
        list.push({
          key: `cur-${rec.gene}-${rec.uniprot_id}`,
          gene: rec.gene,
          name: rec.name,
          uniprot_id: rec.uniprot_id,
          pdb_or_af_id: rec.pdb_or_af_id,
          structure_source: rec.structure_source,
          resolution_a: rec.resolution_a,
          category: classifyCurated(rec.name, rec.role),
          desc: rec.role,
          origin: 'CURATED',
          onLoad: () => handleSelectReceptorAndClose(atlasReceptorToTargetPanel(selectedNode, rec)),
        });
      });
    }

    (liveProteinsByKey[proteomeKey] || []).forEach((p) => {
      if (seen.has(p.uniprot_id)) return;
      seen.add(p.uniprot_id);
      list.push({
        key: `up-${selectedSpecies}-${p.uniprot_id}`,
        gene: p.gene,
        name: p.name,
        uniprot_id: p.uniprot_id,
        pdb_or_af_id: p.pdb_or_af_id,
        structure_source: p.structure_source,
        resolution_a: p.resolution_a,
        category: p.category,
        desc: p.summary,
        origin: 'UNIPROT',
        onLoad: () => handleSelectReceptorAndClose(organProteinToTargetPanel(selectedNode, p, selectedSpecies)),
      });
    });

    return list;
  }, [selectedNode, selectedSpecies, liveProteinsByKey, proteomeKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const visibleProteins = useMemo(
    () => (categoryFilter === 'ALL' ? combinedProteins : combinedProteins.filter((p) => p.category === categoryFilter)),
    [combinedProteins, categoryFilter]
  );

  const categoryCounts = useMemo(() => {
    const counts = { ALL: combinedProteins.length, RECEPTOR: 0, ENZYME: 0, CHANNEL: 0, TRANSPORTER: 0 };
    combinedProteins.forEach((p) => { counts[p.category] += 1; });
    return counts;
  }, [combinedProteins]);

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

  // Revoke object URL on change/unmount
  useEffect(() => {
    return () => {
      if (customGlbUrl) URL.revokeObjectURL(customGlbUrl);
    };
  }, [customGlbUrl]);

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

  const toggleLayer = (key: AtlasSystemKey) => {
    setVisibleLayers((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleGlbUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (customGlbUrl) URL.revokeObjectURL(customGlbUrl);
    setCustomGlbUrl(URL.createObjectURL(file));
    e.target.value = '';
  };

  const handleResetAll = () => {
    setVisibleLayers(DEFAULT_VISIBLE);
    setPeelAmount(0);
    setClipDepth(1.0);
    setResetTrigger((n) => n + 1);
  };

  const handleSelectReceptorAndClose = (target: TargetPanelRecord) => {
    setExpanded(false);
    onSelectReceptor(target);
  };

  const renderViewport = (heightClass: string) =>
    selectedSpecies !== 'human' ? (
      <SpeciesAtlasView
        species={selectedSpecies}
        selectedId={selectedId}
        onSelectOrgan={(node) => {
          setSelectedId(node.id);
          setRightTab('receptors');
          if (!liveProteinsByKey[`${selectedSpecies}:${node.id}`]) {
            handleFetchOrganProteome(selectedSpecies, node);
          }
        }}
        onSwitchSpecies={(sp) => {
          setSelectedSpecies(sp);
          if (sp !== 'human' && !liveProteinsByKey[`${sp}:${selectedNode.id}`]) {
            handleFetchOrganProteome(sp);
          }
        }}
        expanded={expanded}
        onToggleExpand={() => setExpanded((e) => !e)}
        heightClass={heightClass}
      />
    ) : (
    <div className="flex flex-col border border-[#19515a] bg-[#041d22] overflow-hidden">
      {/* Row 1: Camera Presets + Utility Actions */}
      <div className="flex flex-wrap items-center justify-between gap-1.5 px-2 py-1 bg-[#061d22] border-b border-[#19515a]">
        <div className="flex items-center gap-1.5">
          <div className="inline-flex border border-[#263340] bg-[#0b1016] text-[9px] font-mono">
            {CAMERA_PRESET_BUTTONS.map((p) => (
              <button
                key={p.key}
                type="button"
                onClick={() => {
                  setAutoRotate(false);
                  setCameraPreset((prev) => ({ key: p.key, seq: prev.seq + 1 }));
                }}
                className={`px-2 py-0.5 transition-colors ${
                  cameraPreset.key === p.key && cameraPreset.seq > 0
                    ? 'bg-[#F5A623] text-[#101316] font-bold'
                    : 'text-[#b5c3d1] hover:text-white'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
          <div className="inline-flex border border-[#263340] bg-[#0b1016] text-[9px] font-mono">
            {(['male', 'female'] as BodySex[]).map((sx) => (
              <button
                key={sx}
                type="button"
                onClick={() => { setCustomGlbUrl(null); setBodySex(sx); }}
                className={`px-1.5 py-0.5 uppercase ${
                  bodySex === sx && !customGlbUrl ? 'bg-[#72dce5] text-[#071016] font-bold' : 'text-[#788b9e] hover:text-white'
                }`}
              >
                {sx === 'male' ? 'M' : 'F'}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1">
          <button
            type="button"
            onClick={() => {
              setAutoRotate(false);
              setFocusTrigger((n) => n + 1);
            }}
            className="ws-btn px-1.5 py-0.5 text-[9px] font-mono inline-flex items-center gap-1"
            title={`Fly camera to #${selectedNode.index} ${selectedNode.name}`}
          >
            <Crosshair className="w-3 h-3 text-[#F5A623]" /> Focus
          </button>
          <button
            type="button"
            onClick={() => setLivePhysio((v) => !v)}
            className={`ws-btn px-1.5 py-0.5 text-[9px] font-mono inline-flex items-center gap-1 ${livePhysio ? 'border-[#F5A623]/70 text-[#F5A623]' : ''}`}
            title="Toggle 72 BPM heartbeat, breathing & flow particles"
          >
            <Activity className="w-3 h-3" /> {livePhysio ? '72 BPM' : 'Static'}
          </button>
          <button
            type="button"
            onClick={() => setAutoRotate((s) => !s)}
            className="ws-btn p-1"
            title={autoRotate ? 'Pause orbit' : 'Auto-orbit'}
          >
            {autoRotate ? <Pause className="w-3 h-3 text-[#F5A623]" /> : <Play className="w-3 h-3 text-[#6ee0b0]" />}
          </button>
          <button
            type="button"
            onClick={() => setSnapshotSeq((n) => n + 1)}
            className="ws-btn px-1.5 py-0.5 text-[9px] font-mono inline-flex items-center gap-1"
            title="Save PNG snapshot of current 3D view"
          >
            <Camera className="w-3 h-3 text-[#72dce5]" /> PNG
          </button>
          <input
            ref={glbInputRef}
            type="file"
            accept=".glb,.gltf"
            onChange={handleGlbUpload}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => glbInputRef.current?.click()}
            className="ws-btn px-1.5 py-0.5 text-[9px] font-mono inline-flex items-center gap-1"
            title="Load a custom Blender / Z-Anatomy / BodyParts3D .glb rig into this PBR scene"
          >
            <Upload className="w-3 h-3 text-[#6ee0b0]" /> .GLB
          </button>
          {customGlbUrl && (
            <button
              type="button"
              onClick={() => {
                setCustomGlbUrl(null);
                setVisibleLayers(DEFAULT_VISIBLE);
              }}
              className="ws-btn p-1 text-[#fca5a5]"
              title="Unload custom .GLB rig"
            >
              <X className="w-3 h-3" />
            </button>
          )}
          <button type="button" onClick={handleResetAll} className="ws-btn p-1" title="Reset camera, layers, peel & slice">
            <RotateCcw className="w-3 h-3" />
          </button>
          <button
            type="button"
            onClick={() => setExpanded((e) => !e)}
            className="ws-btn-amber px-2 py-0.5 text-[9px] font-bold inline-flex items-center gap-1"
            title={expanded ? 'Exit Full-Screen Theater (Esc)' : 'Expand Full-Screen Three.js PBR Theater'}
          >
            {expanded ? <Minimize2 className="w-3 h-3" /> : <Maximize2 className="w-3 h-3" />}
            {expanded ? 'Exit' : 'Expand'}
          </button>
        </div>
      </div>

      {/* Row 2: Independent Layer Visibility Toggles + Peel / Cutaway Sliders */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-2 py-1 bg-[#07191e] border-b border-[#19515a]">
        <div className="flex flex-wrap items-center gap-1">
          <Layers className="w-3 h-3 text-[#72dce5] mr-0.5" />
          {SYSTEM_TOGGLES.map((sys) => {
            const on = visibleLayers[sys.key];
            return (
              <button
                key={sys.key}
                type="button"
                onClick={() => toggleLayer(sys.key)}
                className={`px-1.5 py-0.5 text-[8px] font-mono border rounded-[2px] transition-opacity ${
                  on
                    ? 'bg-[#0b272e] border-[#265f6b] text-[#e4ebf2]'
                    : 'bg-[#061114] border-[#1f2933] text-[#52606d] opacity-60'
                }`}
              >
                <span
                  className="inline-block w-1.5 h-1.5 rounded-full mr-1"
                  style={{ backgroundColor: on ? sys.color : '#3e4c59' }}
                />
                {sys.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-3 text-[8.5px] font-mono text-[#b5c3d1]">
          <label className="inline-flex items-center gap-1">
            <span>Peel</span>
            <input
              type="range"
              min="0"
              max="1"
              step="0.02"
              value={peelAmount}
              onChange={(e) => setPeelAmount(Number(e.target.value))}
              className="w-16 accent-[#F5A623]"
            />
            <span className="w-7 text-right text-[#F5A623]">{Math.round(peelAmount * 100)}%</span>
          </label>
          <label className="inline-flex items-center gap-1">
            <span>Slice</span>
            <input
              type="range"
              min="-0.25"
              max="1"
              step="0.02"
              value={clipDepth}
              onChange={(e) => setClipDepth(Number(e.target.value))}
              className="w-16 accent-[#72dce5]"
            />
          </label>
        </div>
      </div>

      {/* Main Three.js PBR WebGL Stage */}
      <div className="relative">
        <ThreeHumanAtlas3D
          selectedId={selectedId}
          onSelectNode={(n) => setSelectedId(n.id)}
          onHoverNode={setHoveredNode}
          visibleLayers={visibleLayers}
          peelAmount={peelAmount}
          clipDepth={clipDepth}
          livePhysio={livePhysio}
          autoRotate={autoRotate}
          bodySex={bodySex}
          focusTrigger={focusTrigger}
          resetTrigger={resetTrigger}
          cameraPreset={cameraPreset}
          snapshotSeq={snapshotSeq}
          customGlbUrl={customGlbUrl}
          filteredIds={filteredIds}
          heightClass={heightClass}
          onTelemetry={setTelemetry}
          onGlbStatus={setGlbStatus}
        />

        <div className="absolute bottom-2 left-2 px-2 py-1 bg-[#04181c]/90 border border-[#19515a] pointer-events-none z-10 max-w-[270px]">
          <div className="font-mono text-[9.5px] font-bold text-[#fde68a]">
            #{(hoveredNode || selectedNode).index} {(hoveredNode || selectedNode).name}
          </div>
          <div className="font-mono text-[8px] text-[#72dce5]">
            {(hoveredNode || selectedNode).system} · {(hoveredNode || selectedNode).receptors[0]?.gene} ({(hoveredNode || selectedNode).receptors[0]?.pdb_or_af_id})
          </div>
        </div>

        <div className="absolute top-2 right-2 flex flex-col items-end gap-1 pointer-events-none">
          <div className="px-1.5 py-0.5 bg-[#04181c]/85 border border-[#19515a] text-[7.5px] font-mono text-[#72dce5]">
            BODYPARTS3D · HuBMAP · PMREM PBR
          </div>
          {glbStatus && (
            <div className="px-1.5 py-0.5 bg-[#241a09]/95 border border-[#F5A623] text-[7.5px] font-mono text-[#fde68a]">
              {glbStatus}
            </div>
          )}
        </div>
      </div>

      {/* Bottom Provenance & CC BY 4.0 Attribution Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-1 bg-[#061d22] border-t border-[#19515a] text-[8px] font-mono text-[#788b9e]">
        <span>Anatomy: BodyParts3D © DBCLS / HuBMAP HRA (CC BY 4.0) · open-anatomy-3d</span>
        <span>Orbit {telemetry.yawDeg}° · Dist {telemetry.dist}m · Drag / Scroll / Click Organ</span>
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

          {/* Multi-Species Experimental Animal Switcher */}
          <div className="space-y-1">
            <div className="flex flex-wrap gap-1 text-[8px] font-mono">
              {SPECIES_CATALOG.map((sp) => (
                <button
                  key={sp.key}
                  type="button"
                  onClick={() => {
                    setSelectedSpecies(sp.key);
                    if (sp.key !== 'human' && !liveProteinsByKey[`${sp.key}:${selectedNode.id}`]) {
                      handleFetchOrganProteome(sp.key);
                    }
                  }}
                  title={`${sp.scientific} (taxon ${sp.taxonId}) — ${sp.primaryUses}`}
                  className={`px-1.5 py-0.5 border rounded-[2px] ${
                    selectedSpecies === sp.key
                      ? 'bg-[#0B2A30] border-[#72dce5] text-[#72dce5] font-bold'
                      : 'bg-[#0b1016] border-[#263340] text-[#9fb3c8] hover:border-[#72dce5]/60'
                  }`}
                >
                  {sp.shortLabel}
                </button>
              ))}
            </div>
            <div className="px-2 py-1 bg-[#081b20] border border-[#19515a] text-[8.5px] font-mono text-[#b5c3d1] leading-snug">
              <strong className="text-[#72dce5]">{activeSpecies.label}</strong>{' '}
              <span className="italic text-[#788b9e]">({activeSpecies.scientific} · taxon {activeSpecies.taxonId})</span>
              {' '}— {activeSpecies.primaryUses}{' '}
              <span className="text-[#f6c465]">{activeSpecies.structureNote}</span>
            </div>
          </div>

          {/* Live UniProt REST Loader */}
          <div className="flex flex-wrap items-center justify-between gap-1.5 pt-0.5">
            <button
              type="button"
              disabled={proteomeLoading}
              onClick={() => handleFetchOrganProteome()}
              className="ws-btn px-2 py-1 text-[9px] font-mono font-bold inline-flex items-center gap-1 border-[#72dce5]/60 text-[#72dce5] hover:bg-[#0B2A30] disabled:opacity-50"
            >
              <RefreshCw className={`w-3 h-3 ${proteomeLoading ? 'animate-spin' : ''}`} />
              {proteomeLoading ? `Querying ${activeSpecies.shortLabel}…` : `Fetch All ${activeSpecies.shortLabel} Proteins & Enzymes`}
            </button>
            {proteomeSource && (
              <span className="px-1.5 py-0.5 text-[8px] font-mono ws-chip-ok">
                {proteomeSource}
              </span>
            )}
          </div>
          {proteomeError && (
            <div className="px-2 py-1 text-[8.5px] font-mono ws-chip-warn">
              {proteomeError}
            </div>
          )}

          {/* Category Filter Pills */}
          <div className="flex flex-wrap gap-1 text-[8.5px] font-mono">
            {([
              { id: 'ALL' as const, label: 'All' },
              { id: 'RECEPTOR' as const, label: 'Receptors' },
              { id: 'ENZYME' as const, label: 'Enzymes' },
              { id: 'CHANNEL' as const, label: 'Channels' },
              { id: 'TRANSPORTER' as const, label: 'Transporters' },
            ]).map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setCategoryFilter(cat.id)}
                className={`px-1.5 py-0.5 border rounded-[2px] ${
                  categoryFilter === cat.id
                    ? 'bg-[#F5A623] text-[#101316] border-[#f9c870] font-bold'
                    : 'bg-[#0b1016] text-[#9fb3c8] border-[#263340] hover:border-[#F5A623]/60'
                }`}
              >
                {cat.label} ({categoryCounts[cat.id]})
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-1.5">
            {visibleProteins.length === 0 ? (
              <div className="text-[9px] font-mono text-[#788b9e] py-2 px-1">
                No {categoryFilter.toLowerCase()} entries yet — click <strong>Fetch All Proteins &amp; Enzymes</strong> to query UniProt live.
              </div>
            ) : (
              visibleProteins.map((item) => (
                <div key={item.key} className="bg-[#0d141b] border border-[#263340] p-2 space-y-1">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-mono text-[10.5px] font-bold text-[#F5A623] truncate">
                        {item.gene} · {item.name}
                      </div>
                      <div className="font-mono text-[9px] text-[#788b9e]">
                        UniProt {item.uniprot_id} · {item.pdb_or_af_id}{item.resolution_a ? ` (${item.resolution_a} Å)` : ''}
                      </div>
                    </div>
                    <div className="flex flex-col items-end gap-0.5 shrink-0">
                      <span className={`px-1 py-0.5 text-[7.5px] font-mono ${item.structure_source === 'ALPHAFOLD_DB' ? 'ws-chip-warn' : 'ws-chip-ok'}`}>
                        {item.structure_source === 'ALPHAFOLD_DB' ? 'ALPHAFOLD' : 'PDB'}
                      </span>
                      <span className="px-1 py-0.5 text-[7px] font-mono bg-[#141c24] border border-[#2d3a48] text-[#b5c3d1]">
                        {item.category}{item.origin === 'UNIPROT' ? ' · LIVE' : ''}
                      </span>
                    </div>
                  </div>
                  <div className="text-[9.5px] text-[#d5e0eb] leading-snug">{item.desc}</div>
                  <button
                    type="button"
                    onClick={item.onLoad}
                    className="ws-btn-amber w-full py-1 text-[9.5px] font-bold inline-flex items-center justify-center gap-1"
                  >
                    Load in 3Dmol &amp; Dock <ArrowRight className="w-3 h-3" />
                  </button>
                </div>
              ))
            )}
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

  if (expanded) {
    return (
      <div className="fixed inset-0 z-50 bg-[#041216]/98 p-3 flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-1.5 border-b border-[#19515a]">
          <div>
            <div className="font-mono text-[12px] font-bold text-[#F5A623]">
              19BENCH · THREE.JS PBR 3D HUMAN ANATOMY ATLAS &amp; .GLB PIPELINE THEATER
            </div>
            <div className="font-mono text-[9px] text-[#72dce5]">
              PMREM HDRI reflections · 10 independent tissue layers · Peel &amp; Cutaway Slice · Custom .GLB Rig Ready · 1-Click 3Dmol.js Handoff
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
            {renderViewport('h-[calc(100vh-176px)]')}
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
