import React, { useEffect, useRef, useState } from 'react';
import { Camera, Download, Focus, Layers, Pause, Play, RotateCcw, Zap } from 'lucide-react';
import type { BindingSiteConfig, LigandRefRecord, TargetPanelRecord } from '../../types/module3';
import { fetchReceptorPdb, load3Dmol } from './threeDmolLoader';
import {
  probeNativeVinaBackend,
  runRealVinaPhysicsDocking,
  type VinaDockingRunResult,
} from './vinaPhysicsEngine';

interface RealProteinViewer3DProps {
  target: TargetPanelRecord;
  ligand?: LigandRefRecord;
  bindingSite?: BindingSiteConfig;
  isUserDefinedSite?: boolean;
  onStatusChange?: (status: 'loading' | 'ready' | 'fallback', label?: string) => void;
}

type RibbonColorScheme = 'residue' | 'spectrum' | 'chain';

/**
 * Real WebGL protein-ligand visualization via lazy-loaded 3Dmol.js paired with
 * the in-browser Flexible-Torsion AutoDock Vina (Trott & Olson 2010) 3D physics engine.
 */
export const RealProteinViewer3D: React.FC<RealProteinViewer3DProps> = ({
  target,
  ligand,
  bindingSite,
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

  // Real Vina-Physics docking state
  const [docking, setDocking] = useState(false);
  const [flexible, setFlexible] = useState(true);
  const [nativeVinaReady, setNativeVinaReady] = useState(false);
  const [vinaResult, setVinaResult] = useState<VinaDockingRunResult | null>(null);
  const [activePoseIdx, setActivePoseIdx] = useState(0);

  useEffect(() => {
    probeNativeVinaBackend().then(setNativeVinaReady);
  }, []);

  // Reset docking poses when target or ligand changes
  useEffect(() => {
    setVinaResult(null);
    setActivePoseIdx(0);
  }, [target.pdb_or_af_id, ligand?.canonical_smiles]);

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

  // Build / restyle WebGL scene whenever PDB, visual toggles, or docked pose change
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

    const cartoonColor =
      colorScheme === 'spectrum'
        ? { color: 'spectrum' }
        : colorScheme === 'chain'
          ? { colorscheme: 'chain' }
          : { colorscheme: 'amino' };

    viewer.setStyle({ resn: ['HOH', 'WAT', 'DOD'] }, {});
    viewer.setStyle({ hetflag: false }, { cartoon: { ...cartoonColor, thickness: 0.55, opacity: 1.0 } });

    // Subtle co-crystal reference ligand sticks (dimmed when a new docked pose is shown)
    viewer.setStyle(
      { hetflag: true, not: { resn: ['HOH', 'WAT', 'DOD', 'SO4', 'PO4', 'CL', 'NA', 'GOL', 'EDO'] } },
      vinaResult
        ? { stick: { color: '#64748b', radius: 0.12, opacity: 0.5 } }
        : {
            stick: { colorscheme: 'default', radius: 0.24 },
            sphere: { scale: 0.22, colorscheme: 'default' },
          }
    );

    viewer.setStyle({ resn: ['SO4', 'PO4'] }, { stick: { colorscheme: 'default', radius: 0.18 } });

    // Overlay real docked Vina-Physics pose right inside the protein pocket!
    const activePose = vinaResult?.poses[activePoseIdx];
    if (activePose) {
      const ligModel = viewer.addModel(activePose.pdb_block, 'pdb');
      ligModel.setStyle(
        {},
        {
          stick: { color: '#F5A623', radius: 0.28 },
          sphere: { scale: 0.25, colorscheme: 'Jmol' },
        }
      );

      // Draw translucent docking box around search center
      if (vinaResult) {
        const [cx, cy, cz] = vinaResult.center_xyz;
        const [bx, by, bz] = vinaResult.box_size_xyz;
        viewer.addBox({
          center: { x: cx, y: cy, z: cz },
          dimensions: { w: bx, h: by, d: bz },
          color: '#F5A623',
          wireframe: true,
          opacity: 0.55,
        });
      }
    }

    // Highlight pocket residues if labels toggled
    const resNumbers = target.default_residues
      .map((r) => {
        const m = r.match(/\d+/);
        return m ? Number(m[0]) : null;
      })
      .filter((n): n is number => n !== null);

    if (resNumbers.length > 0 && showLabels) {
      resNumbers.forEach((rn, idx) => {
        viewer.addStyle({ hetflag: false, resi: rn }, { stick: { radius: 0.14, colorscheme: 'amberCarbon' } });
        viewer.addLabel(
          target.default_residues[idx] || `${rn}`,
          {
            position: undefined,
            backgroundColor: 'rgba(9,14,20,0.85)',
            fontColor: '#F5A623',
            fontSize: 10,
            borderThickness: 1,
            borderColor: '#F5A623',
            inFront: true,
          },
          { hetflag: false, resi: rn, atom: 'CA' }
        );
      });
    }

    if (showSurface) {
      viewer.addSurface(
        (window.$3Dmol as any).SurfaceType?.VDW ?? 1,
        { opacity: 0.26, color: '#38bdf8' },
        { hetflag: false }
      );
    }

    if (activePose) {
      viewer.zoomTo({ resn: 'LIG' }, 0);
      viewer.zoom(0.55, 0);
    } else {
      viewer.zoomTo({ hetflag: false }, 0);
    }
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
  }, [status, pdbData, colorScheme, showSurface, showLabels, spinning, target.default_residues, vinaResult, activePoseIdx]);

  const handleRunVinaPhysics = async () => {
    if (!pdbData) return;
    setDocking(true);
    try {
      const center = bindingSite?.center_xyz || target.default_center_xyz;
      const boxSize = bindingSite?.box_size_xyz || target.default_box_size_xyz;
      const res = await runRealVinaPhysicsDocking({
        pdbText: pdbData,
        smiles: ligand?.canonical_smiles || 'COc1cc(/C=C/C(=O)CC(=O)/C=C/c2ccc(O)c(OC)c2)ccc1O',
        heavyAtomsHint: ligand?.heavy_atoms || 24,
        center,
        boxSize,
        seed: 42,
        exhaustiveness: 8,
        flexible,
      });
      setVinaResult(res);
      setActivePoseIdx(0);
    } finally {
      setDocking(false);
    }
  };

  const handleDownloadPosePdb = () => {
    const pose = vinaResult?.poses[activePoseIdx];
    if (!pose) return;
    const blob = new Blob([pose.pdb_block], { type: 'chemical/x-pdb' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${target.pdb_or_af_id}_mode${pose.mode}_${pose.affinity_kcal_mol}kcal.pdb`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleFocusLigand = () => {
    const v = viewerRef.current;
    if (!v) return;
    if (vinaResult) {
      v.zoomTo({ resn: 'LIG' }, 600);
      v.zoom(0.65, 600);
    } else {
      v.zoomTo({ hetflag: true, not: { resn: ['HOH', 'WAT', 'DOD', 'SO4', 'PO4', 'CL', 'NA', 'GOL', 'EDO'] } }, 600);
    }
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
    const a = document.createElement('a');
    a.href = v.pngURI();
    a.download = `${target.pdb_or_af_id}_vina_docking.png`;
    a.click();
  };

  const activePose = vinaResult?.poses[activePoseIdx];

  return (
    <div className="space-y-1.5">
      {/* Compact Real 3Dmol + Vina Physics Control Strip */}
      <div className="flex flex-wrap items-center justify-between gap-1 text-[9.5px] font-mono">
        <div className="flex flex-wrap items-center gap-1">
          <button
            type="button"
            disabled={status !== 'ready' || docking}
            onClick={handleRunVinaPhysics}
            className="ws-btn-amber px-2 py-0.5 font-bold inline-flex items-center gap-1 disabled:opacity-50"
            title="Run real Trott & Olson (2010) AutoDock Vina 3D atomic-physics docking on live PDB + PubChem 3D SDF"
          >
            <Zap className="w-3 h-3" /> {docking ? 'Docking…' : 'Run Vina Physics'}
          </button>
          <button
            type="button"
            onClick={() => setFlexible((f) => !f)}
            className={`px-1.5 py-0.5 border rounded-[2px] ${
              flexible
                ? 'bg-[#102a21] text-[#6ee0b0] border-[#266b51] font-bold'
                : 'bg-[#141c24] text-[#788b9e] border-[#263340]'
            }`}
            title="Toggle flexible-torsion Rodrigues bond rotation vs rigid-body docking"
          >
            {flexible ? 'Flex Bonds: ON' : 'Rigid Body'}
          </button>
          {nativeVinaReady && (
            <span className="px-1.5 py-0.5 text-[8px] font-mono bg-[#0B2A30] border border-[#19515a] text-[#6ee0b0]">
              NATIVE VINA READY
            </span>
          )}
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
          <button type="button" onClick={handleFocusLigand} className="ws-btn px-1.5 py-0.5 inline-flex items-center gap-1" title="Zoom to ligand">
            <Focus className="w-2.5 h-2.5 text-[#F5A623]" /> Ligand
          </button>
          <button type="button" onClick={() => setSpinning((s) => !s)} className="ws-btn p-1" title={spinning ? 'Stop spin' : 'Spin'}>
            {spinning ? <Pause className="w-2.5 h-2.5 text-[#F5A623]" /> : <Play className="w-2.5 h-2.5 text-[#6ee0b0]" />}
          </button>
          <button type="button" onClick={handleReset} className="ws-btn p-1" title="Reset view">
            <RotateCcw className="w-2.5 h-2.5" />
          </button>
          {activePose && (
            <button type="button" onClick={handleDownloadPosePdb} className="ws-btn px-1.5 py-0.5 inline-flex items-center gap-1" title="Download docked pose .PDB">
              <Download className="w-2.5 h-2.5 text-[#6ee0b0]" /> .PDB
            </button>
          )}
          <button type="button" onClick={handleExportPng} className="ws-btn px-1.5 py-0.5 inline-flex items-center gap-1" title="Save high-res PNG">
            <Camera className="w-2.5 h-2.5 text-[#72dce5]" /> PNG
          </button>
        </div>
      </div>

      {/* WebGL Viewport */}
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
        {activePose && (
          <div className="absolute bottom-1.5 right-2 z-10 px-1.5 py-0.5 text-[8.5px] font-mono bg-[#241a09]/92 border border-[#F5A623] text-[#fde68a] pointer-events-none">
            Mode {activePose.mode}: {activePose.affinity_kcal_mol.toFixed(2)} kcal/mol
          </div>
        )}
      </div>

      {/* Live AutoDock Vina Physics Results Panel (Modes 1–9 + Energy Breakdown + Real Contacts) */}
      {vinaResult && activePose && (
        <div className="ws-well p-2 space-y-2 text-[9px] font-mono">
          <div className="flex flex-wrap items-center justify-between gap-1 border-b border-[#263340] pb-1">
            <span className="text-[#F5A623] font-bold">
              {vinaResult.engine_label} · {vinaResult.mode_used === 'REAL_PDB_SDF' ? 'PDB + PubChem 3D SDF' : 'PDB + Est. Ligand'}
            </span>
            <span className="text-[#72dce5]">
              {vinaResult.receptor_pocket_atoms} pocket atoms · {vinaResult.ligand_heavy_atoms} lig heavy atoms · {vinaResult.elapsed_ms} ms
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-2">
            {/* Ranked Poses Table */}
            <div className="md:col-span-5 max-h-[120px] overflow-y-auto border border-[#263340] bg-[#0b1016]">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#121a22] text-[#788b9e] border-b border-[#263340]">
                    <th className="px-1.5 py-0.5">Mode</th>
                    <th className="px-1.5 py-0.5">ΔG (kcal)</th>
                    <th className="px-1.5 py-0.5">RMSD</th>
                    <th className="px-1.5 py-0.5">Contacts</th>
                  </tr>
                </thead>
                <tbody>
                  {vinaResult.poses.map((p, idx) => (
                    <tr
                      key={p.mode}
                      onClick={() => setActivePoseIdx(idx)}
                      className={`cursor-pointer border-b border-[#1d2630] ${
                        idx === activePoseIdx ? 'bg-[#241a09] text-[#fde68a] font-bold' : 'text-[#b5c3d1] hover:bg-[#141d27]'
                      }`}
                    >
                      <td className="px-1.5 py-0.5">{p.mode}</td>
                      <td className="px-1.5 py-0.5">{p.affinity_kcal_mol.toFixed(2)}</td>
                      <td className="px-1.5 py-0.5">{p.rmsd_lb_a.toFixed(2)} Å</td>
                      <td className="px-1.5 py-0.5">{p.contacts.length}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Energy Terms Breakdown + Real Atomic Contacts */}
            <div className="md:col-span-7 space-y-1.5">
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-1 text-center">
                {[
                  { k: 'gauss₁', v: activePose.terms.gauss1 },
                  { k: 'gauss₂', v: activePose.terms.gauss2 },
                  { k: 'repul', v: activePose.terms.repulsion },
                  { k: 'hydro', v: activePose.terms.hydrophobic },
                  { k: 'H-bond', v: activePose.terms.hbond },
                  { k: 'N_rot', v: activePose.terms.n_rot },
                ].map((t) => (
                  <div key={t.k} className="bg-[#0b1016] border border-[#263340] px-1 py-0.5">
                    <div className="text-[7.5px] text-[#788b9e]">{t.k}</div>
                    <div className="text-[9px] text-[#e4ebf2] font-bold">{t.v}</div>
                  </div>
                ))}
              </div>
              <div className="flex flex-wrap gap-1 max-h-[60px] overflow-y-auto">
                {activePose.contacts.length === 0 ? (
                  <span className="text-[#788b9e]">No contacts ≤ 4.2 Å — try adjusting binding-site box center/size.</span>
                ) : (
                  activePose.contacts.map((c, idx) => (
                    <span
                      key={idx}
                      className={`px-1.5 py-0.5 border text-[8px] ${
                        c.type === 'H_BOND'
                          ? 'bg-[#0B2A30] border-[#19515a] text-[#72dce5]'
                          : c.type === 'SALT_BRIDGE'
                            ? 'bg-[#2a1520] border-[#7a284b] text-[#f9a8d4]'
                            : 'bg-[#1a160c] border-[#52431a] text-[#fde68a]'
                      }`}
                    >
                      {c.type === 'H_BOND' ? 'H-BOND' : c.type === 'SALT_BRIDGE' ? 'SALT' : 'HYDRO'} {c.residue} ({c.distance_a} Å)
                    </span>
                  ))
                )}
              </div>
            </div>
          </div>
          <div className="text-[8px] text-[#788b9e]">
            {vinaResult.flexible_torsions
              ? `Clash-checked flexible-torsion Rodrigues bond sampling (${vinaResult.rotatable_bonds_sampled} rotatable bonds)`
              : 'Rigid-body conformer scoring'}
            {' '}· Trott &amp; Olson (2010) on real 3D atomic coordinates · HYPOTHESIS_ONLY — verify with wet-lab SPR/ITC/IC₅₀.
          </div>
        </div>
      )}
    </div>
  );
};
