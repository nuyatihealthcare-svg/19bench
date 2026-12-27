import React, { useState } from 'react';
import { ArrowLeft, Maximize2, Minimize2 } from 'lucide-react';
import { HUMAN_ATLAS_NODES, type HumanAtlasNode } from './humanAtlasData';
import { getSpeciesOption, SPECIES_CATALOG, type SpeciesKey } from './organProteomeService';

interface SpeciesPin {
  nodeId: string;
  label: string;
  x: number; // % left
  y: number; // % top
}

const ANIMAL_IMAGE_MAP: Record<Exclude<SpeciesKey, 'human'>, string> = {
  mouse: '/atlas/animals/mouse.webp',
  rat: '/atlas/animals/rat.webp',
  guinea_pig: '/atlas/animals/guinea_pig.webp',
  rabbit: '/atlas/animals/rabbit.webp',
  dog: '/atlas/animals/dog.webp',
  zebrafish: '/atlas/animals/zebrafish.webp',
};

// Anatomically aligned clickable organ hotspots for each 1024x768 cutaway render
const ANIMAL_PINS: Record<Exclude<SpeciesKey, 'human'>, SpeciesPin[]> = {
  mouse: [
    { nodeId: 'brain', label: 'Brain', x: 76.5, y: 36.5 },
    { nodeId: 'lung', label: 'Lung', x: 56.5, y: 51.5 },
    { nodeId: 'heart', label: 'Heart', x: 60.5, y: 56.0 },
    { nodeId: 'liver', label: 'Liver', x: 49.5, y: 52.0 },
    { nodeId: 'kidney', label: 'Kidney', x: 44.5, y: 47.0 },
    { nodeId: 'stomach', label: 'Stomach', x: 49.5, y: 60.5 },
    { nodeId: 'colon', label: 'Intestine', x: 43.0, y: 56.5 },
    { nodeId: 'spleen', label: 'Spleen', x: 38.0, y: 53.5 },
    { nodeId: 'aorta', label: 'Aorta', x: 68.0, y: 50.0 },
    { nodeId: 'bonemarrow', label: 'Bone Marrow', x: 31.5, y: 60.0 },
  ],
  rat: [
    { nodeId: 'brain', label: 'Brain', x: 76.0, y: 36.5 },
    { nodeId: 'lung', label: 'Lung', x: 55.5, y: 51.0 },
    { nodeId: 'heart', label: 'Heart', x: 59.5, y: 55.5 },
    { nodeId: 'liver', label: 'Liver', x: 48.0, y: 52.0 },
    { nodeId: 'kidney', label: 'Kidney', x: 41.5, y: 47.5 },
    { nodeId: 'stomach', label: 'Stomach', x: 49.0, y: 61.0 },
    { nodeId: 'colon', label: 'Intestine', x: 40.5, y: 59.5 },
    { nodeId: 'aorta', label: 'Aorta', x: 67.5, y: 50.5 },
    { nodeId: 'bonemarrow', label: 'Bone Marrow', x: 29.0, y: 56.0 },
  ],
  guinea_pig: [
    { nodeId: 'brain', label: 'Brain', x: 76.5, y: 34.5 },
    { nodeId: 'lung', label: 'Lung / Trachea', x: 52.0, y: 49.5 },
    { nodeId: 'heart', label: 'Heart', x: 55.0, y: 56.5 },
    { nodeId: 'liver', label: 'Liver', x: 44.5, y: 48.5 },
    { nodeId: 'kidney', label: 'Kidney', x: 33.5, y: 44.0 },
    { nodeId: 'stomach', label: 'Stomach', x: 43.0, y: 58.5 },
    { nodeId: 'colon', label: 'Cecum / Ileum', x: 31.5, y: 57.5 },
    { nodeId: 'spleen', label: 'Spleen', x: 18.0, y: 63.0 },
    { nodeId: 'aorta', label: 'Carotid / Aorta', x: 64.5, y: 51.0 },
  ],
  rabbit: [
    { nodeId: 'brain', label: 'Brain', x: 71.0, y: 32.0 },
    { nodeId: 'lung', label: 'Lung', x: 51.0, y: 48.5 },
    { nodeId: 'heart', label: 'Heart', x: 56.5, y: 57.5 },
    { nodeId: 'liver', label: 'Liver', x: 44.0, y: 50.5 },
    { nodeId: 'kidney', label: 'Kidney', x: 29.5, y: 49.0 },
    { nodeId: 'stomach', label: 'Stomach', x: 43.0, y: 60.0 },
    { nodeId: 'colon', label: 'Cecum / Colon', x: 37.5, y: 54.0 },
    { nodeId: 'bladder', label: 'Bladder', x: 24.5, y: 63.0 },
    { nodeId: 'aorta', label: 'Aorta', x: 66.0, y: 48.5 },
  ],
  dog: [
    { nodeId: 'brain', label: 'Brain', x: 75.5, y: 21.5 },
    { nodeId: 'lung', label: 'Lung', x: 53.5, y: 48.0 },
    { nodeId: 'heart', label: 'Heart (hERG)', x: 58.5, y: 55.0 },
    { nodeId: 'liver', label: 'Liver', x: 47.0, y: 51.5 },
    { nodeId: 'kidney', label: 'Kidney', x: 41.0, y: 46.5 },
    { nodeId: 'stomach', label: 'Stomach', x: 45.0, y: 55.5 },
    { nodeId: 'colon', label: 'Intestine', x: 37.0, y: 53.5 },
    { nodeId: 'aorta', label: 'Carotid / Aorta', x: 70.5, y: 43.0 },
    { nodeId: 'bonemarrow', label: 'Bone Marrow', x: 27.0, y: 48.0 },
  ],
  zebrafish: [
    { nodeId: 'brain', label: 'Brain', x: 75.0, y: 36.5 },
    { nodeId: 'lung', label: 'Gills / Swim Bl.', x: 70.5, y: 50.0 },
    { nodeId: 'heart', label: 'Heart', x: 66.5, y: 59.5 },
    { nodeId: 'liver', label: 'Liver', x: 61.5, y: 54.0 },
    { nodeId: 'kidney', label: 'Kidney', x: 56.0, y: 45.5 },
    { nodeId: 'colon', label: 'Intestine', x: 51.5, y: 55.5 },
    { nodeId: 'aorta', label: 'Dorsal Aorta', x: 58.0, y: 42.0 },
    { nodeId: 'muscle', label: 'Muscle / Spine', x: 37.0, y: 42.0 },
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
  const [hoveredPin, setHoveredPin] = useState<SpeciesPin | null>(null);
  const spMeta = getSpeciesOption(species);
  const pins = ANIMAL_PINS[species] || [];
  const imgSrc = ANIMAL_IMAGE_MAP[species];

  const activeNode = HUMAN_ATLAS_NODES.find((n) => n.id === selectedId);
  const displayLabel = hoveredPin
    ? `${hoveredPin.label} (${spMeta.shortLabel})`
    : activeNode
      ? `#${activeNode.index} ${activeNode.name} (${spMeta.shortLabel})`
      : spMeta.label;

  return (
    <div className="flex flex-col border border-[#19515a] bg-[#041d22] overflow-hidden">
      {/* Top Bar: Species Switcher + Back to Human 3D .GLB */}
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

      {/* Main Cutaway Specimen Stage */}
      <div
        className={`relative w-full ${heightClass} flex items-center justify-center overflow-hidden select-none`}
        style={{ background: 'radial-gradient(ellipse at 50% 50%, #09353d 0%, #041d22 68%, #021216 100%)' }}
      >
        <div className="relative w-full h-full max-w-[820px] flex items-center justify-center p-2">
          <div className="relative w-full aspect-[4/3] max-h-full">
            <img
              src={imgSrc}
              alt={`${spMeta.label} (${spMeta.scientific}) anatomical cutaway`}
              draggable={false}
              className="w-full h-full object-contain"
              style={{ filter: 'drop-shadow(0 12px 28px rgba(0, 0, 0, 0.5))' }}
            />

            {/* Clickable Organ Hotspots */}
            {pins.map((pin) => {
              const node = HUMAN_ATLAS_NODES.find((n) => n.id === pin.nodeId);
              if (!node) return null;
              const isSel = pin.nodeId === selectedId;
              const isHov = hoveredPin?.nodeId === pin.nodeId;
              return (
                <button
                  key={`${species}-${pin.nodeId}`}
                  type="button"
                  onClick={() => onSelectOrgan(node)}
                  onMouseEnter={() => setHoveredPin(pin)}
                  onMouseLeave={() => setHoveredPin(null)}
                  aria-label={`${pin.label} — ${spMeta.label}`}
                  className="absolute -translate-x-1/2 -translate-y-1/2 focus:outline-none group"
                  style={{ left: `${pin.x}%`, top: `${pin.y}%`, zIndex: isSel || isHov ? 25 : 15 }}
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
          SPECIES REFERENCE ATLAS · SCHEMATIC
        </div>

        {/* Bottom-left active organ readout */}
        <div className="absolute bottom-2 left-2 px-2 py-1 bg-[#04181c]/90 border border-[#19515a] pointer-events-none max-w-[280px]">
          <div className="font-mono text-[9.5px] font-bold text-[#fde68a]">{displayLabel}</div>
          <div className="font-mono text-[8px] text-[#72dce5]">
            {spMeta.scientific} · Taxon {spMeta.taxonId} · Click any organ pin to load proteins
          </div>
        </div>
      </div>

      {/* Clean bottom metadata bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-1 bg-[#061d22] border-t border-[#19515a] text-[8px] font-mono text-[#788b9e]">
        <span>{spMeta.primaryUses}</span>
        <span className="text-[#f6c465]">{spMeta.structureNote}</span>
      </div>
    </div>
  );
};
