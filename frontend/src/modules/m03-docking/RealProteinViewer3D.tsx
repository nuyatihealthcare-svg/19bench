import React, { useEffect, useRef, useState } from 'react';
import { Camera, Focus, Layers, Pause, Play, RotateCcw } from 'lucide-react';
import type { TargetPanelRecord } from '../../types/module3';
import { fetchReceptorPdb, load3Dmol } from './threeDmolLoader';

interface RealProteinViewer3DProps {
  target: TargetPanelRecord;
  isUserDefinedSite?: boolean;
  onStatusChange?: (status: 'loading' | 'ready' | 'fallback', label?: string) => void;
}

type RibbonColorScheme = 'residue' | 'spectrum' | 'chain';

/**
 * Real WebGL protein-ligand visualization via lazy-loaded 3Dmol.js.
 * Renders multi-color cartoon ribbons (matching PyMOL/3Dmol publication style)
 * with atomistic stick bound ligands and highlighted binding-pocket residues.
 */
export const RealProteinViewer3D: React.FC<RealProteinViewer3DProps> = ({
  target,
  isUserDefinedSite,
  onStatusChange,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const viewerRef = useRef<any>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [sourceLabel, setSourceLabel] = useState<string>(target.pdb_or_af_id);
  const [colorScheme, setColorScheme] = useState<RibbonColorScheme>('residue');
  const [showSurface, setShowSurface] = useState(false);
  const [showLabels, setShowLabels] = useState(false);
  const [spinning, setSpinning] = useState(false);
  const [pdbData, setPdbData] = useState<string | null>(null);

  // Load 3Dmol + fetch live PDB/AlphaFold coordinates when target changes
  useEffect(() => {
    let active = true;
    setStatus('loading');
    onStatusChange?.('loading');

    Promise.all([
      load3Dmol(),
      fetchReceptorPdb(target.pdb_or_af_id, target.uniprot_id, target.structure_source),
    ]).then(([molOk, fetched]) => {
      if (!active) return;
      if (!molOk || !fetched) {
        setStatus('error');
        onStatusChange?.('fallback');
        return;
      }
      setSourceLabel(fetched.label);
      setPdbData(fetched.pdb);
      setStatus('ready');
      onStatusChange?.('ready', fetched.label);
    });

    return () => {
      active = false;
    };
  }, [target.pdb_or_af_id, target.uniprot_id, target.structure_source]);

  // Build / restyle WebGL scene whenever PDB or visual toggles change
  useEffect(() => {
    if (status !== 'ready' || !pdbData || !containerRef.current || !window.$3Dmol) return;

    const el = containerRef.current;
    el.innerHTML = '';

    const viewer = window.$3Dmol.createViewer(el, {
      backgroundColor: '#16383b',
      backgroundAlpha: 0.0,
      antialias: true,
    });
    viewerRef.current = viewer;

    viewer.addModel(pdbData, 'pdb');

    // Cartoon ribbon coloring matching the user's vibrant reference image
    const cartoonColor =
      colorScheme === 'spectrum'
        ? { color: 'spectrum' }
        : colorScheme === 'chain'
          ? { colorscheme: 'chain' }
          : { colorscheme: 'amino' }; // vibrant per-residue multi-color helices & loops

    // Hide waters and apply rich ribbon style on protein chains
    viewer.setStyle({ resn: ['HOH', 'WAT', 'DOD'] }, {});
    viewer.setStyle({ hetflag: false }, { cartoon: { ...cartoonColor, thickness: 0.55, opacity: 1.0 } });

    // Atomistic stick rendering for bound co-crystal ligand(s) (non-water HETATM)
    viewer.setStyle(
      { hetflag: true, not: { resn: ['HOH', 'WAT', 'DOD', 'SO4', 'PO4', 'CL', 'NA', 'GOL', 'EDO'] } },
      {
        stick: { colorscheme: 'default', radius: 0.24 },
        sphere: { scale: 0.22, colorscheme: 'default' },
      }
    );

    // Highlight sulfate/ions subtly as sticks like reference image
    viewer.setStyle(
      { resn: ['SO4', 'PO4'] },
      { stick: { colorscheme: 'default', radius: 0.18 } }
    );

    // Highlight pocket residues if present
    const resNumbers = target.default_residues
      .map((r) => {
        const m = r.match(/\d+/);
        return m ? Number(m[0]) : null;
      })
      .filter((n): n is number => n !== null);

    if (resNumbers.length > 0 && showLabels) {
      resNumbers.forEach((rn, idx) => {
        viewer.addStyle({ hetflag: false, resi: rn }, { stick: { radius: 0.14, colorscheme: 'amberCarbon' } });
        viewer.addLabel(target.default_residues[idx] || `${rn}`, {
          position: undefined,
          backgroundColor: 'rgba(9,14,20,0.85)',
          fontColor: '#F5A623',
          fontSize: 10,
          borderThickness: 1,
          borderColor: '#F5A623',
          inFront: true,
        }, { hetflag: false, resi: rn, atom: 'CA' });
      });
    }

    if (showSurface) {
      viewer.addSurface(
        (window.$3Dmol as any).SurfaceType?.VDW ?? 1,
        { opacity: 0.26, color: '#38bdf8' },
        { hetflag: false }
      );
    }

    viewer.zoomTo({ hetflag: false }, 0);
    viewer.render();

    if (spinning) {
      viewer.spin('y', 0.45);
    }

    return () => {
      try {
        viewer.clear();
      } catch {
        // ignore
      }
      viewerRef.current = null;
    };
  }, [status, pdbData, colorScheme, showSurface, showLabels, spinning, target.default_residues]);

  const handleFocusLigand = () => {
    const v = viewerRef.current;
    if (!v) return;
    v.zoomTo(
      { hetflag: true, not: { resn: ['HOH', 'WAT', 'DOD', 'SO4', 'PO4', 'CL', 'NA', 'GOL', 'EDO'] } },
      600
    );
    v.render();
  };

  const handleReset = () => {
    const v = viewerRef.current;
    if (!v) return;
    v.zoomTo({ hetflag: false }, 500);
    v.render();
  };

  const handleExportPng = () => {
    const v = viewerRef.current;
    if (!v?.pngURI) return;
    const uri = v.pngURI();
    const a = document.createElement('a');
    a.href = uri;
    a.download = `${target.pdb_or_af_id}_ribbon_docking.png`;
    a.click();
  };

  return (
    <div className="space-y-1.5">
      {/* Compact Real 3Dmol Control Strip */}
      <div className="flex flex-wrap items-center justify-between gap-1 text-[9.5px] font-mono">
        <div className="flex flex-wrap items-center gap-1">
          {([
            { id: 'residue', label: 'Multi-Color' },
            { id: 'spectrum', label: 'Rainbow' },
            { id: 'chain', label: 'By Chain' },
          ] as Array<{ id: RibbonColorScheme; label: string }>).map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setColorScheme(s.id)}
              className={`px-1.5 py-0.5 border rounded-[2px] ${
                colorScheme === s.id
                  ? 'bg-[#F5A623] text-[#101316] border-[#f9c870] font-bold'
                  : 'bg-[#141c24] text-[#b5c3d1] border-[#263340] hover:border-[#F5A623]/60'
              }`}
            >
              {s.label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setShowSurface((v) => !v)}
            className={`px-1.5 py-0.5 border rounded-[2px] inline-flex items-center gap-1 ${
              showSurface ? 'bg-[#0B2A30] text-[#72dce5] border-[#19515a]' : 'bg-[#141c24] text-[#788b9e] border-[#263340]'
            }`}
          >
            <Layers className="w-2.5 h-2.5" /> Surface
          </button>
          <button
            type="button"
            onClick={() => setShowLabels((v) => !v)}
            className={`px-1.5 py-0.5 border rounded-[2px] ${
              showLabels ? 'bg-[#241a09] text-[#F5A623] border-[#6b4d16]' : 'bg-[#141c24] text-[#788b9e] border-[#263340]'
            }`}
          >
            Pocket Labels
          </button>
        </div>

        <div className="flex items-center gap-1">
          <button type="button" onClick={handleFocusLigand} className="ws-btn px-1.5 py-0.5 inline-flex items-center gap-1" title="Zoom to bound ligand">
            <Focus className="w-2.5 h-2.5 text-[#F5A623]" /> Ligand
          </button>
          <button type="button" onClick={() => setSpinning((s) => !s)} className="ws-btn p-1" title={spinning ? 'Stop spin' : 'Spin'}>
            {spinning ? <Pause className="w-2.5 h-2.5 text-[#F5A623]" /> : <Play className="w-2.5 h-2.5 text-[#6ee0b0]" />}
          </button>
          <button type="button" onClick={handleReset} className="ws-btn p-1" title="Reset view">
            <RotateCcw className="w-2.5 h-2.5" />
          </button>
          <button type="button" onClick={handleExportPng} className="ws-btn px-1.5 py-0.5 inline-flex items-center gap-1" title="Save high-res PNG">
            <Camera className="w-2.5 h-2.5 text-[#72dce5]" /> PNG
          </button>
        </div>
      </div>

      {/* WebGL Viewport with subtle teal-slate gradient matching reference */}
      <div
        className="relative w-full h-[300px] border border-[#263340] overflow-hidden"
        style={{
          background: 'radial-gradient(circle at 28% 35%, #2a6f73 0%, #19474c 42%, #102a30 78%, #0a181c 100%)',
        }}
      >
        <div ref={containerRef} className="w-full h-full relative" />

        {status === 'loading' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#0a181c]/75 text-[#72dce5] font-mono text-[10.5px] gap-1.5">
            <span className="animate-pulse">Loading real 3D WebGL ribbon ({target.pdb_or_af_id})…</span>
            <span className="text-[9px] text-[#788b9e]">Fetching live coordinates from RCSB PDB / AlphaFold DB</span>
          </div>
        )}

        {status === 'error' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#0a181c]/90 text-[#f6c465] font-mono text-[10.5px] px-4 text-center gap-1">
            <span>Could not fetch live 3D PDB coordinates for {target.pdb_or_af_id}.</span>
            <span className="text-[9.5px] text-[#788b9e]">Switch to [ Animated Sim ] mode above to inspect the docking pathway.</span>
          </div>
        )}

        <span className="absolute top-1.5 left-2 z-10 px-1.5 py-0.5 text-[9px] font-mono bg-[#090e14]/80 border border-[#263340] text-[#e4ebf2] pointer-events-none">
          3DMOL WEBGL · {sourceLabel}
        </span>
        <span className={`absolute top-1.5 right-2 z-10 px-1.5 py-0.5 text-[9px] font-mono pointer-events-none ${
          isUserDefinedSite ? 'ws-chip-warn' : 'ws-chip-ok'
        }`}>
          {isUserDefinedSite ? 'USER_DEFINED_SITE' : target.structure_source}
        </span>
        <div className="absolute bottom-1.5 left-2 z-10 px-1.5 py-0.5 text-[8.5px] font-mono bg-[#090e14]/75 text-[#b5c3d1] pointer-events-none">
          Drag: Rotate · Scroll: Zoom · Right-Drag: Pan
        </div>
      </div>
    </div>
  );
};
