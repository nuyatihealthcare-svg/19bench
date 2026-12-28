import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Crosshair,
  Download,
  Maximize2,
  Minimize2,
  Palette,
  Pen,
  RotateCcw,
  Sparkles,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { HUMAN_ATLAS_NODES, type HumanAtlasNode } from './humanAtlasData';
import { getSpeciesOption, SPECIES_CATALOG, type SpeciesKey } from './organProteomeService';
import {
  AtlasAnnotationCanvas,
  type AtlasAnnotationCanvasHandle,
} from './AtlasAnnotationCanvas';

export type AnimalSpeciesKey = Exclude<SpeciesKey, 'human'>;

type PlateTheme = 'studio' | 'biorender' | 'sketch' | 'art' | 'xray';

interface OrganZone {
  nodeId: string;
  label: string;
  x: number; // % left
  y: number; // % top
  r: number; // % spotlight radius
  color: string;
}

interface PlateSpec {
  src: string;
  alt: string;
  aspectClass: string;
  organs: OrganZone[];
}

const PLATE_THEMES: Array<{
  id: PlateTheme;
  label: string;
  bg: string;
  filter: string;
  isLight: boolean;
}> = [
  {
    id: 'studio',
    label: 'Studio',
    bg: 'radial-gradient(ellipse at 50% 45%, #0c1824 0%, #060c13 70%, #03060a 100%)',
    filter: 'contrast(1.06) saturate(1.08)',
    isLight: false,
  },
  {
    id: 'biorender',
    label: 'BioRender',
    bg: 'radial-gradient(ellipse at 50% 45%, #f8fafc 0%, #e2e8f0 80%)',
    filter: 'contrast(0.95) saturate(0.92) brightness(1.08)',
    isLight: true,
  },
  {
    id: 'sketch',
    label: 'Sketch',
    bg: 'radial-gradient(ellipse at 50% 45%, #faf6ec 0%, #ebe1cd 82%)',
    filter: 'grayscale(0.65) sepia(0.28) contrast(1.22) brightness(1.05)',
    isLight: true,
  },
  {
    id: 'art',
    label: 'Art Glow',
    bg: 'radial-gradient(ellipse at 50% 40%, rgba(245,166,35,0.14) 0%, #0b2429 48%, #040910 100%)',
    filter: 'contrast(1.16) saturate(1.28) brightness(1.06)',
    isLight: false,
  },
  {
    id: 'xray',
    label: 'Bio X-Ray',
    bg: 'radial-gradient(ellipse at 50% 45%, #052636 0%, #020e17 75%)',
    filter: 'hue-rotate(155deg) saturate(1.35) contrast(1.22) brightness(1.08)',
    isLight: false,
  },
];

const SPECIES_PLATES: Record<AnimalSpeciesKey, PlateSpec> = {
  dog: {
    src: '/atlas/plates/dog.webp',
    alt: 'Dog anatomical cutaway atlas',
    aspectClass: 'aspect-[4/3]',
    organs: [
      { nodeId: 'brain', label: 'Brain', x: 21.5, y: 21.0, r: 9.5, color: '#facc15' },
      { nodeId: 'aorta', label: 'Trachea / Vessel', x: 28.0, y: 37.5, r: 9.0, color: '#ef4444' },
      { nodeId: 'heart', label: 'Heart (hERG)', x: 35.5, y: 53.5, r: 9.0, color: '#f43f5e' },
      { nodeId: 'lung', label: 'Lungs', x: 41.5, y: 50.0, r: 11.5, color: '#fb7185' },
      { nodeId: 'liver', label: 'Liver & Gallbl.', x: 45.5, y: 57.0, r: 9.5, color: '#f59e0b' },
      { nodeId: 'stomach', label: 'Stomach', x: 52.5, y: 52.0, r: 10.5, color: '#fb923c' },
      { nodeId: 'spleen', label: 'Spleen', x: 57.5, y: 46.5, r: 8.0, color: '#a855f7' },
      { nodeId: 'colon', label: 'Intestines', x: 61.5, y: 53.5, r: 11.0, color: '#fbbf24' },
      { nodeId: 'kidney', label: 'Kidney', x: 63.0, y: 42.5, r: 8.5, color: '#c084fc' },
      { nodeId: 'bladder', label: 'Bladder', x: 70.5, y: 46.5, r: 7.0, color: '#38bdf8' },
      { nodeId: 'bonemarrow', label: 'Femur / Pelvis', x: 72.5, y: 52.0, r: 10.5, color: '#f5a623' },
    ],
  },
  rabbit: {
    src: '/atlas/plates/rabbit.webp',
    alt: 'Rabbit anatomical cutaway atlas',
    aspectClass: 'aspect-[4/3]',
    organs: [
      { nodeId: 'brain', label: 'Brain', x: 25.0, y: 29.0, r: 9.0, color: '#facc15' },
      { nodeId: 'heart', label: 'Heart', x: 33.5, y: 60.0, r: 9.0, color: '#f43f5e' },
      { nodeId: 'lung', label: 'Lungs', x: 39.5, y: 52.0, r: 11.0, color: '#fb7185' },
      { nodeId: 'liver', label: 'Liver', x: 47.0, y: 54.0, r: 10.5, color: '#f59e0b' },
      { nodeId: 'stomach', label: 'Stomach', x: 52.5, y: 52.0, r: 9.5, color: '#fb923c' },
      { nodeId: 'colon', label: 'Cecum / Colon', x: 60.5, y: 58.0, r: 14.0, color: '#fbbf24' },
      { nodeId: 'kidney', label: 'Kidney', x: 63.0, y: 47.5, r: 8.0, color: '#c084fc' },
      { nodeId: 'spleen', label: 'Spleen', x: 65.5, y: 49.0, r: 7.5, color: '#a855f7' },
      { nodeId: 'bladder', label: 'Bladder', x: 73.5, y: 63.5, r: 7.5, color: '#38bdf8' },
      { nodeId: 'bonemarrow', label: 'Femur / Tibia', x: 69.0, y: 68.0, r: 10.5, color: '#f5a623' },
    ],
  },
  guinea_pig: {
    src: '/atlas/plates/guinea_pig.webp',
    alt: 'Guinea Pig anatomical cutaway atlas',
    aspectClass: 'aspect-[1.38/1]',
    organs: [
      { nodeId: 'brain', label: 'Brain', x: 23.0, y: 31.0, r: 9.5, color: '#facc15' },
      { nodeId: 'heart', label: 'Heart', x: 43.0, y: 62.0, r: 9.0, color: '#f43f5e' },
      { nodeId: 'lung', label: 'Lungs', x: 49.5, y: 52.5, r: 11.5, color: '#fb7185' },
      { nodeId: 'stomach', label: 'Stomach', x: 56.5, y: 52.0, r: 10.0, color: '#fb923c' },
      { nodeId: 'spleen', label: 'Spleen', x: 58.0, y: 67.0, r: 7.5, color: '#a855f7' },
      { nodeId: 'kidney', label: 'Kidney', x: 65.0, y: 52.5, r: 8.5, color: '#c084fc' },
      { nodeId: 'colon', label: 'Cecum / Colon', x: 68.0, y: 56.0, r: 14.0, color: '#fbbf24' },
      { nodeId: 'bladder', label: 'Bladder', x: 76.5, y: 49.0, r: 7.5, color: '#38bdf8' },
      { nodeId: 'bonemarrow', label: 'Femur / Pelvis', x: 79.5, y: 62.0, r: 10.5, color: '#f5a623' },
    ],
  },
  rat: {
    src: '/atlas/plates/rat.webp',
    alt: 'Rat anatomical cutaway atlas',
    aspectClass: 'aspect-[3/2]',
    organs: [
      { nodeId: 'brain', label: 'Brain', x: 22.0, y: 31.5, r: 9.0, color: '#facc15' },
      { nodeId: 'heart', label: 'Heart', x: 39.5, y: 56.0, r: 8.5, color: '#f43f5e' },
      { nodeId: 'lung', label: 'Lungs', x: 45.5, y: 49.0, r: 11.0, color: '#fb7185' },
      { nodeId: 'liver', label: 'Liver', x: 50.0, y: 54.5, r: 10.0, color: '#f59e0b' },
      { nodeId: 'stomach', label: 'Stomach', x: 54.5, y: 47.0, r: 9.5, color: '#fb923c' },
      { nodeId: 'spleen', label: 'Spleen', x: 58.5, y: 44.0, r: 7.5, color: '#a855f7' },
      { nodeId: 'kidney', label: 'Kidney', x: 62.5, y: 48.0, r: 8.5, color: '#c084fc' },
      { nodeId: 'colon', label: 'Intestine / Cecum', x: 59.0, y: 60.0, r: 13.0, color: '#fbbf24' },
      { nodeId: 'bladder', label: 'Bladder', x: 68.0, y: 43.0, r: 7.0, color: '#38bdf8' },
      { nodeId: 'bonemarrow', label: 'Femur / Marrow', x: 70.5, y: 53.0, r: 10.0, color: '#f5a623' },
    ],
  },
  mouse: {
    src: '/atlas/plates/mouse.webp',
    alt: 'Mouse anatomical cutaway atlas',
    aspectClass: 'aspect-[1.4/1]',
    organs: [
      { nodeId: 'brain', label: 'Brain', x: 21.0, y: 32.5, r: 9.0, color: '#facc15' },
      { nodeId: 'heart', label: 'Heart', x: 37.5, y: 56.5, r: 8.5, color: '#f43f5e' },
      { nodeId: 'lung', label: 'Lungs', x: 44.0, y: 49.0, r: 11.0, color: '#fb7185' },
      { nodeId: 'liver', label: 'Liver', x: 47.5, y: 55.5, r: 9.5, color: '#f59e0b' },
      { nodeId: 'stomach', label: 'Stomach', x: 52.0, y: 53.0, r: 9.5, color: '#fb923c' },
      { nodeId: 'spleen', label: 'Spleen', x: 56.5, y: 52.0, r: 7.5, color: '#a855f7' },
      { nodeId: 'kidney', label: 'Kidney', x: 61.0, y: 44.5, r: 8.5, color: '#c084fc' },
      { nodeId: 'colon', label: 'Cecum / Intestine', x: 63.0, y: 57.5, r: 12.5, color: '#fbbf24' },
      { nodeId: 'bladder', label: 'Bladder', x: 69.5, y: 47.5, r: 7.0, color: '#38bdf8' },
      { nodeId: 'bonemarrow', label: 'Femur / Marrow', x: 74.0, y: 53.5, r: 10.0, color: '#f5a623' },
    ],
  },
  zebrafish: {
    src: '/atlas/animals/zebrafish.webp',
    alt: 'Zebrafish anatomical cutaway atlas',
    aspectClass: 'aspect-[4/3]',
    organs: [
      { nodeId: 'brain', label: 'Brain', x: 75.0, y: 36.5, r: 8.5, color: '#facc15' },
      { nodeId: 'lung', label: 'Gills / Swim Bl.', x: 70.5, y: 50.0, r: 10.5, color: '#fb7185' },
      { nodeId: 'heart', label: 'Heart', x: 66.5, y: 59.5, r: 8.0, color: '#f43f5e' },
      { nodeId: 'liver', label: 'Liver', x: 61.5, y: 54.0, r: 9.0, color: '#f59e0b' },
      { nodeId: 'kidney', label: 'Kidney', x: 56.0, y: 45.5, r: 8.5, color: '#c084fc' },
      { nodeId: 'colon', label: 'Intestine', x: 51.5, y: 55.5, r: 10.5, color: '#fbbf24' },
      { nodeId: 'aorta', label: 'Dorsal Aorta', x: 58.0, y: 42.0, r: 8.5, color: '#ef4444' },
      { nodeId: 'muscle', label: 'Dorsal Muscle', x: 37.0, y: 42.0, r: 11.0, color: '#38bdf8' },
    ],
  },
};

interface SpeciesAtlasViewProps {
  species: AnimalSpeciesKey;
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
  const spMeta = getSpeciesOption(species);
  const plate = SPECIES_PLATES[species];
  const stageRef = useRef<HTMLDivElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const annotationRef = useRef<AtlasAnnotationCanvasHandle | null>(null);

  const [theme, setTheme] = useState<PlateTheme>('studio');
  const [showThemes, setShowThemes] = useState<boolean>(false);
  const [drawMode, setDrawMode] = useState<boolean>(false);
  const [spotlightOn, setSpotlightOn] = useState<boolean>(true);
  const [zoom, setZoom] = useState<number>(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const dragRef = useRef<{ sx: number; sy: number; px: number; py: number } | null>(null);

  const themeMeta = useMemo(
    () => PLATE_THEMES.find((t) => t.id === theme) || PLATE_THEMES[0],
    [theme]
  );

  const activeZone = useMemo(
    () => plate.organs.find((o) => o.nodeId === selectedId) || null,
    [plate.organs, selectedId]
  );

  const selectedNode = useMemo(
    () => HUMAN_ATLAS_NODES.find((n) => n.id === selectedId) || HUMAN_ATLAS_NODES[0],
    [selectedId]
  );

  const handleOrganPick = (nodeId: string, focus = false) => {
    const found = HUMAN_ATLAS_NODES.find((n) => n.id === nodeId);
    if (found) onSelectOrgan(found);
    if (focus) {
      const z = plate.organs.find((o) => o.nodeId === nodeId);
      if (z) {
        setZoom(1.75);
        setPan({ x: (50 - z.x) * 1.15, y: (50 - z.y) * 0.95 });
      }
    }
  };

  const resetView = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (drawMode || zoom <= 1.02) return;
    dragRef.current = { sx: e.clientX, sy: e.clientY, px: pan.x, py: pan.y };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current) return;
    const dx = ((e.clientX - dragRef.current.sx) / Math.max(1, stageRef.current?.clientWidth || 600)) * 100;
    const dy = ((e.clientY - dragRef.current.sy) / Math.max(1, stageRef.current?.clientHeight || 400)) * 100;
    setPan({
      x: Math.max(-45, Math.min(45, dragRef.current.px + dx)),
      y: Math.max(-40, Math.min(40, dragRef.current.py + dy)),
    });
  };

  const onPointerUp = () => {
    dragRef.current = null;
  };

  const onWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (drawMode) return;
    e.preventDefault();
    setZoom((z) => Math.max(0.9, Math.min(2.6, Number((z + (e.deltaY < 0 ? 0.14 : -0.14)).toFixed(2)))));
  };

  const exportFigurePNG = () => {
    const img = imgRef.current;
    if (!img || !img.naturalWidth) return;

    const out = document.createElement('canvas');
    out.width = img.naturalWidth;
    out.height = img.naturalHeight;
    const ctx = out.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = themeMeta.isLight ? '#eef2f6' : '#060c13';
    ctx.fillRect(0, 0, out.width, out.height);
    ctx.filter = themeMeta.filter;
    ctx.drawImage(img, 0, 0, out.width, out.height);
    ctx.filter = 'none';

    // Draw illuminated spotlight halo onto exported figure if an organ is selected
    if (spotlightOn && activeZone) {
      const cx = (activeZone.x / 100) * out.width;
      const cy = (activeZone.y / 100) * out.height;
      const rad = (activeZone.r / 100) * out.width * 1.45;
      const dim = ctx.createRadialGradient(cx, cy, rad * 0.45, cx, cy, Math.max(out.width, out.height) * 0.85);
      dim.addColorStop(0, 'rgba(0,0,0,0)');
      dim.addColorStop(0.28, 'rgba(3,8,16,0.38)');
      dim.addColorStop(1, 'rgba(3,8,16,0.62)');
      ctx.fillStyle = dim;
      ctx.fillRect(0, 0, out.width, out.height);

      const glow = ctx.createRadialGradient(cx, cy, 4, cx, cy, rad);
      glow.addColorStop(0, `${activeZone.color}55`);
      glow.addColorStop(0.6, `${activeZone.color}22`);
      glow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(cx, cy, rad, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = activeZone.color;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(cx, cy, rad * 0.62, 0, Math.PI * 2);
      ctx.stroke();
    }

    const ann = annotationRef.current?.getCanvas();
    if (ann && ann.width > 0 && ann.height > 0) {
      ctx.drawImage(ann, 0, 0, out.width, out.height);
    }

    ctx.font = '600 18px "IBM Plex Mono", monospace';
    ctx.fillStyle = themeMeta.isLight ? '#0f172a' : '#f5a623';
    ctx.fillText(
      `19BENCH · ${spMeta.shortLabel.toUpperCase()} (${spMeta.scientific}) · ${activeZone ? activeZone.label.toUpperCase() : selectedNode.name.toUpperCase()}`,
      22,
      out.height - 20
    );

    const a = document.createElement('a');
    a.href = out.toDataURL('image/png');
    a.download = `19bench_${species}_${selectedId}_${theme}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  return (
    <div
      ref={stageRef}
      onWheel={onWheel}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      className={`relative w-full overflow-hidden border border-[#1E2E3F] flex items-center justify-center select-none ${heightClass} ${
        expanded ? 'min-h-[600px]' : ''
      } ${zoom > 1.02 && !drawMode ? 'cursor-grab active:cursor-grabbing' : ''}`}
      style={{ backgroundImage: themeMeta.bg }}
    >
      {/* Interactive Anatomical Plate + Organ Illumination Spotlight */}
      <div
        className={`relative w-full max-w-[96%] max-h-[82%] ${plate.aspectClass} flex items-center justify-center transition-transform duration-300 ease-out`}
        style={{
          transform: `scale(${zoom}) translate(${pan.x}%, ${pan.y}%)`,
        }}
      >
        <img
          ref={imgRef}
          src={plate.src}
          alt={plate.alt}
          draggable={false}
          className="w-full h-full object-contain rounded-sm transition-[filter] duration-300"
          style={{ filter: themeMeta.filter }}
        />

        {/* Soft Spotlight Dim Layer — Leaves Selected Organ Brightly Illuminated */}
        {spotlightOn && activeZone && (
          <>
            <div
              className="pointer-events-none absolute inset-0 transition-all duration-300"
              style={{
                background: `radial-gradient(circle at ${activeZone.x}% ${activeZone.y}%, rgba(0,0,0,0) 0%, rgba(0,0,0,0) ${activeZone.r * 0.85}%, rgba(3,8,16,0.48) ${activeZone.r * 1.95}%, rgba(3,8,16,0.68) 100%)`,
              }}
            />
            {/* Warm Luminous Organ Glow Halo */}
            <div
              className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded-full transition-all duration-300"
              style={{
                left: `${activeZone.x}%`,
                top: `${activeZone.y}%`,
                width: `${activeZone.r * 2.3}%`,
                aspectRatio: '1 / 1',
                background: `radial-gradient(circle, ${activeZone.color}52 0%, ${activeZone.color}22 46%, rgba(0,0,0,0) 74%)`,
                boxShadow: `0 0 28px ${activeZone.color}44, inset 0 0 18px ${activeZone.color}30`,
                border: `1.5px solid ${activeZone.color}aa`,
              }}
            />
            {/* Animated Breathing Pulse Ring */}
            <div
              className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded-full animate-ping"
              style={{
                left: `${activeZone.x}%`,
                top: `${activeZone.y}%`,
                width: `${activeZone.r * 1.75}%`,
                aspectRatio: '1 / 1',
                border: `1.5px solid ${activeZone.color}99`,
                animationDuration: '2.2s',
              }}
            />
            {/* Active Organ Illuminated Pill */}
            <div
              className="pointer-events-none absolute -translate-x-1/2 px-2 py-0.5 text-[9.5px] font-mono font-semibold bg-[#05111B]/95 border whitespace-nowrap shadow-lg"
              style={{
                left: `${activeZone.x}%`,
                top: `${Math.min(88, activeZone.y + activeZone.r + 3.2)}%`,
                borderColor: activeZone.color,
                color: activeZone.color,
              }}
            >
              ● {activeZone.label.toUpperCase()}
            </div>
          </>
        )}

        {/* Clickable Invisible Hotspots on Every Organ */}
        {!drawMode &&
          plate.organs.map((org) => {
            const active = org.nodeId === selectedId;
            return (
              <button
                key={org.nodeId}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handleOrganPick(org.nodeId, false);
                }}
                title={`Highlight ${org.label} & load ${spMeta.shortLabel} proteins`}
                className="absolute -translate-x-1/2 -translate-y-1/2 rounded-full cursor-pointer transition-all hover:scale-110 focus:outline-none"
                style={{
                  left: `${org.x}%`,
                  top: `${org.y}%`,
                  width: `${org.r * 1.65}%`,
                  aspectRatio: '1 / 1',
                  border: active ? 'none' : '1px dashed rgba(245,166,35,0.22)',
                }}
              />
            );
          })}
      </div>

      {/* Sketch & Paint 2D Annotation Overlay */}
      <AtlasAnnotationCanvas ref={annotationRef} active={drawMode} isLightTheme={themeMeta.isLight} />

      {/* Unified Non-Overlapping Top Header Toolbar */}
      <div className="pointer-events-none absolute top-2 left-2.5 right-2.5 z-20 flex items-center justify-between gap-1.5 flex-wrap">
        <div className="pointer-events-auto flex items-center gap-1.5 flex-wrap">
          <button
            type="button"
            onClick={() => onSwitchSpecies('human')}
            className="flex items-center gap-1 px-2 py-1 text-[10px] font-mono border border-[#2C4558] bg-[#071520]/92 text-cyan-200 hover:border-[#F5A623] hover:text-[#F5A623] whitespace-nowrap"
          >
            <ArrowLeft className="w-3 h-3" />
            Human 3D
          </button>
          <div className="px-2 py-1 bg-[#071520]/92 border border-[#1F3545] text-[10px] font-mono whitespace-nowrap">
            <span className="text-[#F5A623] font-semibold">{spMeta.shortLabel.toUpperCase()}</span>
            <span className="text-slate-400 italic ml-1.5 hidden sm:inline">{spMeta.scientific}</span>
          </div>
        </div>

        <div className="pointer-events-auto flex items-center gap-1 flex-wrap justify-end">
          <button
            type="button"
            onClick={() => setSpotlightOn((s) => !s)}
            className={`flex items-center gap-1 px-2 py-1 text-[10px] font-mono border whitespace-nowrap ${
              spotlightOn
                ? 'border-[#F5A623] bg-[#2D1F0B]/95 text-[#F5A623]'
                : 'border-[#253B4B] bg-[#071520]/92 text-slate-300'
            }`}
            title="Toggle organ spotlight glow when selecting organs"
          >
            <Sparkles className="w-3 h-3" />
            Glow
          </button>
          <button
            type="button"
            onClick={() => setShowThemes((v) => !v)}
            className={`flex items-center gap-1 px-2 py-1 text-[10px] font-mono border whitespace-nowrap ${
              showThemes
                ? 'border-[#F5A623] bg-[#2D1F0B]/95 text-[#F5A623]'
                : 'border-[#253B4B] bg-[#071520]/92 text-slate-200 hover:border-[#F5A623]'
            }`}
            title="Switch Studio, BioRender, Sketch, Art Glow or Bio X-Ray view"
          >
            <Palette className="w-3 h-3" />
            Theme
          </button>
          <button
            type="button"
            onClick={() => setDrawMode((d) => !d)}
            className={`flex items-center gap-1 px-2 py-1 text-[10px] font-mono border whitespace-nowrap ${
              drawMode
                ? 'border-[#F5A623] bg-[#2D1F0B]/95 text-[#F5A623]'
                : 'border-[#253B4B] bg-[#071520]/92 text-slate-200 hover:border-[#F5A623]'
            }`}
            title="Sketch, paint, arrows & text labels over the atlas"
          >
            <Pen className="w-3 h-3" />
            Draw
          </button>
          <button
            type="button"
            onClick={exportFigurePNG}
            className="flex items-center gap-1 px-2 py-1 text-[10px] font-mono border border-emerald-500/50 bg-emerald-950/75 text-emerald-200 hover:border-[#F5A623] hover:text-[#F5A623] whitespace-nowrap"
            title="Export publication figure PNG with organ glow & annotations"
          >
            <Download className="w-3 h-3" />
            PNG
          </button>
          {activeZone && (
            <button
              type="button"
              onClick={() => handleOrganPick(activeZone.nodeId, true)}
              className="flex items-center gap-1 px-1.5 py-1 text-[9.5px] font-mono border border-[#F5A623]/60 bg-[#2A1D0A]/90 text-[#F5A623] whitespace-nowrap"
              title={`Zoom into ${activeZone.label}`}
            >
              <Crosshair className="w-3 h-3" />
              Focus
            </button>
          )}
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(2.6, Number((z + 0.2).toFixed(2))))}
            className="p-1 border border-[#253B4B] bg-[#071520]/92 text-slate-300 hover:border-[#F5A623]"
            title="Zoom in"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.9, Number((z - 0.2).toFixed(2))))}
            className="p-1 border border-[#253B4B] bg-[#071520]/92 text-slate-300 hover:border-[#F5A623]"
            title="Zoom out"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={resetView}
            className="p-1 border border-[#253B4B] bg-[#071520]/92 text-slate-300 hover:border-[#F5A623]"
            title="Reset zoom & pan"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onToggleExpand}
            className="flex items-center gap-1 px-2 py-1 text-[10px] font-mono border border-[#253B4B] bg-[#071520]/92 text-slate-200 hover:border-[#F5A623] whitespace-nowrap"
          >
            {expanded ? <Minimize2 className="w-3 h-3" /> : <Maximize2 className="w-3 h-3" />}
            {expanded ? 'Shrink' : 'Expand'}
          </button>
        </div>
      </div>

      {/* Compact Theme Drawer */}
      {showThemes && (
        <div className="absolute top-12 left-2.5 z-20 flex items-center gap-1 flex-wrap bg-[#06121C]/95 border border-[#23394A] px-2 py-1.5 shadow-xl">
          {PLATE_THEMES.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTheme(t.id)}
              className={`px-2 py-0.5 text-[9.5px] font-mono border ${
                theme === t.id
                  ? 'border-[#F5A623] bg-[#2D1F0B] text-[#F5A623] font-semibold'
                  : 'border-[#23394A] bg-[#0A1A26] text-slate-300 hover:border-cyan-400'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      )}

      {/* Bottom Interactive Organ Chips + Species Switcher */}
      <div className="absolute bottom-2 left-2.5 right-2.5 z-20 flex flex-col gap-1.5 pointer-events-none">
        <div className="flex items-center gap-1 flex-wrap pointer-events-auto">
          {plate.organs.map((org) => {
            const active = org.nodeId === selectedId;
            return (
              <button
                key={org.nodeId}
                type="button"
                onClick={() => handleOrganPick(org.nodeId, false)}
                className={`px-1.5 py-0.5 text-[9.5px] font-mono border transition-colors ${
                  active
                    ? 'border-[#F5A623] bg-[#2E1F0A] text-[#F5A623] font-semibold shadow'
                    : 'border-[#1E3342] bg-[#06131E]/90 text-slate-300 hover:border-cyan-400 hover:text-cyan-200'
                }`}
              >
                {org.label}
              </button>
            );
          })}
        </div>
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="pointer-events-auto flex items-center gap-1 flex-wrap">
            {SPECIES_CATALOG.filter((s) => s.key !== 'human').map((s) => (
              <button
                key={s.key}
                type="button"
                onClick={() => {
                  resetView();
                  onSwitchSpecies(s.key);
                }}
                className={`px-1.5 py-0.5 text-[9px] font-mono border ${
                  s.key === species
                    ? 'border-[#F5A623] bg-[#2A1C0A] text-[#F5A623]'
                    : 'border-[#1D303F] bg-[#06131E]/85 text-slate-400 hover:text-slate-200'
                }`}
              >
                {s.shortLabel}
              </button>
            ))}
          </div>
          <div className="px-2 py-0.5 text-[9px] font-mono bg-[#06131E]/90 border border-[#1B2F3D] text-cyan-300">
            HD ANATOMICAL PLATE ·{' '}
            <span className="text-[#F5A623]">
              {activeZone ? `${activeZone.label.toUpperCase()} LIT` : 'CLICK ANY ORGAN'}
            </span>{' '}
            · {themeMeta.label.toUpperCase()}
          </div>
        </div>
      </div>
    </div>
  );
};
