import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Crosshair,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { HUMAN_ATLAS_NODES, type HumanAtlasNode } from './humanAtlasData';
import { getSpeciesOption, SPECIES_CATALOG, type SpeciesKey } from './organProteomeService';

interface SpeciesPin {
  nodeId: string;
  label: string;
  x: number; // % left
  y: number; // % top
  z: number; // 3D parallax elevation in px
}

const ANIMAL_IMAGE_MAP: Record<Exclude<SpeciesKey, 'human'>, string> = {
  mouse: '/atlas/animals/mouse.webp',
  rat: '/atlas/animals/rat.webp',
  guinea_pig: '/atlas/animals/guinea_pig.webp',
  rabbit: '/atlas/animals/rabbit.webp',
  dog: '/atlas/animals/dog.webp',
  zebrafish: '/atlas/animals/zebrafish.webp',
};

// Anatomically aligned clickable organ hotspots with 3D parallax depth offsets
const ANIMAL_PINS: Record<Exclude<SpeciesKey, 'human'>, SpeciesPin[]> = {
  mouse: [
    { nodeId: 'brain', label: 'Brain', x: 76.5, y: 36.5, z: 24 },
    { nodeId: 'lung', label: 'Lung', x: 56.5, y: 51.5, z: 26 },
    { nodeId: 'heart', label: 'Heart', x: 60.5, y: 56.0, z: 32 },
    { nodeId: 'liver', label: 'Liver', x: 49.5, y: 52.0, z: 28 },
    { nodeId: 'kidney', label: 'Kidney', x: 44.5, y: 47.0, z: 18 },
    { nodeId: 'stomach', label: 'Stomach', x: 49.5, y: 60.5, z: 24 },
    { nodeId: 'colon', label: 'Intestine', x: 43.0, y: 56.5, z: 22 },
    { nodeId: 'spleen', label: 'Spleen', x: 38.0, y: 53.5, z: 18 },
    { nodeId: 'aorta', label: 'Aorta', x: 68.0, y: 50.0, z: 20 },
    { nodeId: 'bonemarrow', label: 'Bone Marrow', x: 31.5, y: 60.0, z: 16 },
  ],
  rat: [
    { nodeId: 'brain', label: 'Brain', x: 76.0, y: 36.5, z: 24 },
    { nodeId: 'lung', label: 'Lung', x: 55.5, y: 51.0, z: 26 },
    { nodeId: 'heart', label: 'Heart', x: 59.5, y: 55.5, z: 32 },
    { nodeId: 'liver', label: 'Liver', x: 48.0, y: 52.0, z: 28 },
    { nodeId: 'kidney', label: 'Kidney', x: 41.5, y: 47.5, z: 18 },
    { nodeId: 'stomach', label: 'Stomach', x: 49.0, y: 61.0, z: 24 },
    { nodeId: 'colon', label: 'Intestine', x: 40.5, y: 59.5, z: 22 },
    { nodeId: 'aorta', label: 'Aorta', x: 67.5, y: 50.5, z: 20 },
    { nodeId: 'bonemarrow', label: 'Bone Marrow', x: 29.0, y: 56.0, z: 16 },
  ],
  guinea_pig: [
    { nodeId: 'brain', label: 'Brain', x: 76.5, y: 34.5, z: 24 },
    { nodeId: 'lung', label: 'Lung / Trachea', x: 52.0, y: 49.5, z: 26 },
    { nodeId: 'heart', label: 'Heart', x: 55.0, y: 56.5, z: 32 },
    { nodeId: 'liver', label: 'Liver', x: 44.5, y: 48.5, z: 28 },
    { nodeId: 'kidney', label: 'Kidney', x: 33.5, y: 44.0, z: 18 },
    { nodeId: 'stomach', label: 'Stomach', x: 43.0, y: 58.5, z: 24 },
    { nodeId: 'colon', label: 'Cecum / Ileum', x: 31.5, y: 57.5, z: 22 },
    { nodeId: 'spleen', label: 'Spleen', x: 18.0, y: 63.0, z: 18 },
    { nodeId: 'aorta', label: 'Carotid / Aorta', x: 64.5, y: 51.0, z: 20 },
  ],
  rabbit: [
    { nodeId: 'brain', label: 'Brain', x: 71.0, y: 32.0, z: 24 },
    { nodeId: 'lung', label: 'Lung', x: 51.0, y: 48.5, z: 26 },
    { nodeId: 'heart', label: 'Heart', x: 56.5, y: 57.5, z: 32 },
    { nodeId: 'liver', label: 'Liver', x: 44.0, y: 50.5, z: 28 },
    { nodeId: 'kidney', label: 'Kidney', x: 29.5, y: 49.0, z: 18 },
    { nodeId: 'stomach', label: 'Stomach', x: 43.0, y: 60.0, z: 24 },
    { nodeId: 'colon', label: 'Cecum / Colon', x: 37.5, y: 54.0, z: 22 },
    { nodeId: 'bladder', label: 'Bladder', x: 24.5, y: 63.0, z: 20 },
    { nodeId: 'aorta', label: 'Aorta', x: 66.0, y: 48.5, z: 20 },
  ],
  dog: [
    { nodeId: 'brain', label: 'Brain', x: 75.5, y: 21.5, z: 24 },
    { nodeId: 'lung', label: 'Lung', x: 53.5, y: 48.0, z: 26 },
    { nodeId: 'heart', label: 'Heart (hERG)', x: 58.5, y: 55.0, z: 32 },
    { nodeId: 'liver', label: 'Liver', x: 47.0, y: 51.5, z: 28 },
    { nodeId: 'kidney', label: 'Kidney', x: 41.0, y: 46.5, z: 18 },
    { nodeId: 'stomach', label: 'Stomach', x: 45.0, y: 55.5, z: 24 },
    { nodeId: 'colon', label: 'Intestine', x: 37.0, y: 53.5, z: 22 },
    { nodeId: 'aorta', label: 'Carotid / Aorta', x: 70.5, y: 43.0, z: 20 },
    { nodeId: 'bonemarrow', label: 'Bone Marrow', x: 27.0, y: 48.0, z: 16 },
  ],
  zebrafish: [
    { nodeId: 'brain', label: 'Brain', x: 75.0, y: 36.5, z: 22 },
    { nodeId: 'lung', label: 'Gills / Swim Bl.', x: 70.5, y: 50.0, z: 26 },
    { nodeId: 'heart', label: 'Heart', x: 66.5, y: 59.5, z: 30 },
    { nodeId: 'liver', label: 'Liver', x: 61.5, y: 54.0, z: 24 },
    { nodeId: 'kidney', label: 'Kidney', x: 56.0, y: 45.5, z: 18 },
    { nodeId: 'colon', label: 'Intestine', x: 51.5, y: 55.5, z: 22 },
    { nodeId: 'aorta', label: 'Dorsal Aorta', x: 58.0, y: 42.0, z: 20 },
    { nodeId: 'muscle', label: 'Muscle / Spine', x: 37.0, y: 42.0, z: 18 },
  ],
};

interface SpeciesAtlasViewProps {
  species: Exclude<SpeciesKey, 'human'>;
  selectedId: string;
  onSelectOrgan: (node: HumanAtlasNode) => void;
  onSwitchSpecies: (sp: SpeciesKey) => void;
  expanded: boolean;
  onToggleExpand: () => void;
  heightClass: string;
}

export const SpeciesAtlasView: React.FC<SpeciesAtlasViewProps> = ({
  species,
  selectedId,
  onSelectOrgan,
  onSwitchSpecies,
  expanded,
  onToggleExpand,
  heightClass,
}) => {
  const dragRef = useRef<{ active: boolean; x: number; y: number }>({ active: false, x: 0, y: 0 });
  const [hoveredPin, setHoveredPin] = useState<SpeciesPin | null>(null);
  const [rotY, setRotY] = useState(0); // Full 360° orbit (-180..180)
  const [rotX, setRotX] = useState(0); // Vertical tilt (-32..32)
  const [zoom, setZoom] = useState(1.0);
  const [autoRotate, setAutoRotate] = useState(true);
  const [focusTarget, setFocusTarget] = useState<{ x: number; y: number } | null>(null);

  const spMeta = getSpeciesOption(species);
  const pins = ANIMAL_PINS[species] || [];
  const imgSrc = ANIMAL_IMAGE_MAP[species];

  // Reset camera cleanly when switching species
  useEffect(() => {
    setRotY(0);
    setRotX(0);
    setZoom(1.0);
    setFocusTarget(null);
  }, [species]);

  // Smooth continuous 3D auto-rotation (pauses while dragging)
  useEffect(() => {
    if (!autoRotate) return;
    let raf = 0;
    const tick = () => {
      if (!dragRef.current.active) {
        setRotY((prev) => {
          const next = prev + 0.35;
          return next > 180 ? next - 360 : next;
        });
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [autoRotate]);

  const activeNode = HUMAN_ATLAS_NODES.find((n) => n.id === selectedId);
  const displayLabel = hoveredPin
    ? `${hoveredPin.label} (${spMeta.shortLabel})`
    : activeNode
      ? `#${activeNode.index} ${activeNode.name} (${spMeta.shortLabel})`
      : spMeta.label;

  const isBackSide = Math.abs(rotY) > 90;
  // Smooth mirrored flip so dragging 360° reveals left & right lateral anatomical views seamlessly
  const displayYaw = useMemo(() => {
    if (isBackSide) {
      return rotY > 0 ? rotY - 180 : rotY + 180;
    }
    return rotY;
  }, [rotY, isBackSide]);

  const panOffset = useMemo(() => {
    if (!focusTarget || zoom <= 1.05) return { tx: 0, ty: 0 };
    return { tx: (50 - focusTarget.x) * 0.65, ty: (50 - focusTarget.y) * 0.65 };
  }, [focusTarget, zoom]);

  const handleFocusOrgan = () => {
    const pin = pins.find((p) => p.nodeId === selectedId);
    if (!pin) return;
    setAutoRotate(false);
    setFocusTarget({ x: pin.x, y: pin.y });
    setZoom(1.85);
    setRotY(0);
    setRotX(0);
  };

  const handleReset = () => {
    setRotY(0);
    setRotX(0);
    setZoom(1.0);
    setFocusTarget(null);
  };

  return (
    <div className="flex flex-col border border-[#19515a] bg-[#041d22] overflow-hidden">
      {/* Top Bar: Species Switcher + 3D Orbit Controls */}
      <div className="flex flex-wrap items-center justify-between gap-1.5 px-2 py-1 bg-[#061d22] border-b border-[#19515a]">
        <div className="flex flex-wrap items-center gap-1 text-[9px] font-mono">
          <button
            type="button"
            onClick={() => onSwitchSpecies('human')}
            className="ws-btn px-1.5 py-0.5 inline-flex items-center gap-1 text-[#72dce5] border-[#19515a]"
            title="Return to full 147-mesh Human BodyParts3D/HuBMAP .glb 3D studio"
          >
            <ArrowLeft className="w-3 h-3" /> Human .GLB
          </button>
          {SPECIES_CATALOG.filter((s) => s.key !== 'human').map((sp) => (
            <button
              key={sp.key}
              type="button"
              onClick={() => onSwitchSpecies(sp.key)}
              className={`px-1.5 py-0.5 border rounded-[2px] ${
                sp.key === species
                  ? 'bg-[#F5A623] text-[#101316] border-[#f9c870] font-bold'
                  : 'bg-[#0b1016] text-[#9fb3c8] border-[#263340] hover:border-[#F5A623]/60'
              }`}
            >
              {sp.shortLabel}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={handleFocusOrgan}
            className="ws-btn px-1.5 py-0.5 text-[9px] font-mono inline-flex items-center gap-1"
            title="Focus zoom onto selected organ"
          >
            <Crosshair className="w-3 h-3 text-[#F5A623]" /> Focus
          </button>
          <button
            type="button"
            onClick={() => setAutoRotate((a) => !a)}
            className="ws-btn p-1"
            title={autoRotate ? 'Pause 360° 3D rotation' : 'Play 360° 3D rotation'}
          >
            {autoRotate ? <Pause className="w-3 h-3 text-[#F5A623]" /> : <Play className="w-3 h-3 text-[#6ee0b0]" />}
          </button>
          <button type="button" onClick={() => setZoom((z) => Math.min(2.2, z + 0.2))} className="ws-btn p-1" title="Zoom in">
            <ZoomIn className="w-3 h-3" />
          </button>
          <button type="button" onClick={() => setZoom((z) => Math.max(0.75, z - 0.2))} className="ws-btn p-1" title="Zoom out">
            <ZoomOut className="w-3 h-3" />
          </button>
          <button type="button" onClick={handleReset} className="ws-btn p-1" title="Reset 3D rotation & zoom">
            <RotateCcw className="w-3 h-3" />
          </button>
          <button
            type="button"
            onClick={onToggleExpand}
            className="ws-btn-amber px-2 py-0.5 text-[9px] font-bold inline-flex items-center gap-1"
            title={expanded ? 'Exit Full-Screen Theater (Esc)' : 'Expand Full-Screen Species Atlas'}
          >
            {expanded ? <Minimize2 className="w-3 h-3" /> : <Maximize2 className="w-3 h-3" />}
            {expanded ? 'Exit' : 'Expand'}
          </button>
        </div>
      </div>

      {/* Main Seamless 3D Rotating Cutaway Stage */}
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
          setAutoRotate(false);
          setRotY((prev) => {
            let next = prev + dx * 0.65;
            if (next > 180) next -= 360;
            if (next < -180) next += 360;
            return next;
          });
          setRotX((prev) => Math.max(-28, Math.min(28, prev - dy * 0.35)));
        }}
        onPointerUp={() => { dragRef.current.active = false; }}
        onPointerLeave={() => { dragRef.current.active = false; }}
        onWheel={(e) => {
          e.preventDefault();
          setZoom((z) => Math.max(0.75, Math.min(2.2, z + (e.deltaY < 0 ? 0.12 : -0.12))));
        }}
        className={`relative w-full ${heightClass} flex items-center justify-center overflow-hidden select-none cursor-grab active:cursor-grabbing`}
        style={{
          background: 'radial-gradient(ellipse at 50% 48%, #0a3c45 0%, #041d22 62%, #021216 100%)',
          perspective: '1150px',
        }}
      >
        {/* Matching 3D Polar Calibration Floor Ring */}
        <div
          className="absolute bottom-[-24px] w-[520px] h-[520px] rounded-full pointer-events-none opacity-35"
          style={{
            backgroundImage:
              'repeating-radial-gradient(circle, transparent 0, transparent 42px, rgba(30,108,120,0.65) 43px, transparent 44px), repeating-conic-gradient(from 0deg, rgba(30,108,120,0.35) 0deg 1deg, transparent 1deg 30deg)',
            transform: `rotateX(76deg) rotateZ(${rotY}deg)`,
          }}
        />

        {/* Rotating 3D Volumetric Specimen Container */}
        <div
          className="relative w-full h-full max-w-[820px] flex items-center justify-center p-2"
          style={{
            transform: `scale(${zoom}) translate(${panOffset.tx}%, ${panOffset.ty}%) rotateY(${displayYaw}deg) rotateX(${rotX}deg)`,
            transformStyle: 'preserve-3d',
            transition: dragRef.current.active ? 'none' : 'transform 120ms ease-out',
          }}
        >
          <div className="relative w-full aspect-[4/3] max-h-full" style={{ transformStyle: 'preserve-3d' }}>
            {/* Feathered edge mask + lighten blend eliminates any rectangular card edge during 3D rotation! */}
            <img
              src={imgSrc}
              alt={`${spMeta.label} (${spMeta.scientific}) 3D anatomical cutaway`}
              draggable={false}
              className="w-full h-full object-contain pointer-events-none"
              style={{
                transform: isBackSide ? 'scaleX(-1)' : 'none',
                mixBlendMode: 'lighten',
                WebkitMaskImage: 'radial-gradient(ellipse 74% 72% at 50% 50%, #000 58%, transparent 100%)',
                maskImage: 'radial-gradient(ellipse 74% 72% at 50% 50%, #000 58%, transparent 100%)',
                filter: 'drop-shadow(0 16px 30px rgba(0, 0, 0, 0.55))',
              }}
            />

            {/* Elevated 3D Parallax Organ Hotspots */}
            {pins.map((pin) => {
              const node = HUMAN_ATLAS_NODES.find((n) => n.id === pin.nodeId);
              if (!node) return null;
              const isSel = pin.nodeId === selectedId;
              const isHov = hoveredPin?.nodeId === pin.nodeId;
              const leftPct = isBackSide ? 100 - pin.x : pin.x;
              return (
                <button
                  key={`${species}-${pin.nodeId}`}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelectOrgan(node);
                  }}
                  onMouseEnter={() => setHoveredPin(pin)}
                  onMouseLeave={() => setHoveredPin(null)}
                  aria-label={`${pin.label} — ${spMeta.label}`}
                  className="absolute -translate-x-1/2 -translate-y-1/2 focus:outline-none"
                  style={{
                    left: `${leftPct}%`,
                    top: `${pin.y}%`,
                    transform: `translate(-50%, -50%) translateZ(${isSel ? pin.z + 14 : pin.z}px)`,
                    zIndex: isSel || isHov ? 30 : 20,
                  }}
                >
                  {isSel && (
                    <span
                      className="absolute inset-0 -m-2.5 rounded-full border-2 border-[#F5A623] animate-ping pointer-events-none"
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
                  {(isSel || isHov) && (
                    <span className="absolute left-full ml-1.5 top-1/2 -translate-y-1/2 whitespace-nowrap px-1.5 py-0.5 bg-[#04181c]/95 border border-[#F5A623] text-[#fde68a] font-mono text-[8px] font-bold shadow-lg pointer-events-none">
                      {pin.label}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Honest provenance badge */}
        <div className="absolute top-2 right-2 px-1.5 py-0.5 bg-[#04181c]/85 border border-[#19515a] text-[7.5px] font-mono text-[#72dce5] pointer-events-none">
          360° TURNTABLE ATLAS · {isBackSide ? 'LEFT LATERAL' : 'RIGHT LATERAL'}
        </div>

        {/* Bottom-left active organ readout */}
        <div className="absolute bottom-2 left-2 px-2 py-1 bg-[#04181c]/90 border border-[#19515a] pointer-events-none max-w-[280px]">
          <div className="font-mono text-[9.5px] font-bold text-[#fde68a]">{displayLabel}</div>
          <div className="font-mono text-[8px] text-[#72dce5]">
            {spMeta.scientific} · Taxon {spMeta.taxonId} · Drag to rotate 360°
          </div>
        </div>
      </div>

      {/* Clean bottom metadata + telemetry bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-1 bg-[#061d22] border-t border-[#19515a] text-[8px] font-mono text-[#788b9e]">
        <span>{spMeta.primaryUses}</span>
        <span>Orbit {Math.round(rotY)}° · Tilt {Math.round(rotX)}° · Zoom {Math.round(zoom * 100)}%</span>
      </div>
    </div>
  );
};
