import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  Download,
  Lock,
  Plus,
  RefreshCw,
  Search,
  Upload,
} from 'lucide-react';
import { INTERACTION_COLORS, TAXON_META } from '../../data/module3DockingConfig';
import type { ExperimentLedger } from '../../types/experiment';
import type {
  BindingSiteMode,
  CameraKeyframe,
  LigandRefRecord,
  Module3DockingRun,
  SaltCounterionPolicy,
  TargetPanelRecord,
  TaxonKingdom,
} from '../../types/module3';
import {
  buildLigandRefsFromLedger,
  computeRunSummary,
  createInitialModule3Run,
  generateVinaConfigText,
  parseVinaLog,
} from './dockingEngine';
import { searchMultiTaxonTargets } from './targetDiscoveryService';
import { DockingViewport3D } from './DockingViewport3D';
import { TaxonBadge3D } from './TaxonBadge3D';

interface Module3DockingWorkbenchProps {
  ledger: ExperimentLedger;
  manualId: string;
  updateLedger: (updater: (prev: ExperimentLedger) => ExperimentLedger) => void;
}

type InspectorTab = 'matrix' | 'contacts' | 'mechanism' | 'vina' | 'queue';

export const Module3DockingWorkbench: React.FC<Module3DockingWorkbenchProps> = ({
  ledger,
  manualId,
  updateLedger,
}) => {
  const runs: Module3DockingRun[] = useMemo(() => {
    if (ledger.module3_runs && ledger.module3_runs.length > 0) return ledger.module3_runs;
    return [createInitialModule3Run(ledger)];
  }, [ledger]);

  const activeRunId =
    ledger.active_m3_run_id && runs.some((r) => r.run_id === ledger.active_m3_run_id)
      ? ledger.active_m3_run_id
      : runs[0].run_id;

  const activeRun = useMemo(
    () => runs.find((r) => r.run_id === activeRunId) || runs[0],
    [runs, activeRunId]
  );

  const activeTarget =
    activeRun.target_panels.find((t) => t.target_id === activeRun.active_target_id) ||
    activeRun.target_panels[0];

  const activeLigand =
    activeRun.ligand_refs.find((l) => l.ligand_id === activeRun.active_ligand_id) ||
    activeRun.ligand_refs[0];

  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('matrix');
  const [setupTab, setSetupTab] = useState<'targets' | 'ligand' | 'site'>('targets');
  const [workflowStep, setWorkflowStep] = useState<1 | 2 | 3 | 4>(1);
  const [viewportMode, setViewportMode] = useState<'atlas' | 'webgl' | 'sim'>('atlas');
  const [targetQuery, setTargetQuery] = useState('');
  const [kingdomFilter, setKingdomFilter] = useState<TaxonKingdom | 'ALL'>('ALL');
  const [searchingTargets, setSearchingTargets] = useState(false);
  const [targetSource, setTargetSource] = useState<'UNIPROT_PDB_LIVE' | 'CACHE_HIT' | 'CURATED_FALLBACK'>('CURATED_FALLBACK');
  const [searchResults, setSearchResults] = useState<TargetPanelRecord[]>([]);
  const [compareLigandId, setCompareLigandId] = useState<string>('');
  const [audioEnabled, setAudioEnabled] = useState(false);
  const [audioVolume, setAudioVolume] = useState(0.2);
  const [directLigInput, setDirectLigInput] = useState('');
  const [directLigMode, setDirectLigMode] = useState<'DIRECT_SMILES' | 'API_NAME' | 'PUBCHEM_CID' | 'PMID_LINKED'>('DIRECT_SMILES');
  const [vinaLogText, setVinaLogText] = useState('');
  const [parsedVinaPoses, setParsedVinaPoses] = useState<Array<{ mode: number; affinity: number; rmsdLb: number; rmsdUb: number }>>([]);
  const [banner, setBanner] = useState<{ kind: 'ok' | 'warn' | 'err'; text: string } | null>(null);

  const goToWorkflowStep = (step: 1 | 2 | 3 | 4) => {
    setWorkflowStep(step);
    if (step === 1) {
      setViewportMode('atlas');
      setSetupTab('targets');
    } else if (step === 2) {
      setSetupTab('ligand');
    } else if (step === 3) {
      setViewportMode('webgl');
      setSetupTab('site');
    } else if (step === 4) {
      setInspectorTab('matrix');
    }
  };

  const commitRun = (updated: Module3DockingRun, lockRunId?: string | null) => {
    const nextRuns = runs.some((r) => r.run_id === updated.run_id)
      ? runs.map((r) => (r.run_id === updated.run_id ? updated : r))
      : [...runs, updated];
    const primaryRes =
      updated.results_summary.per_target_results.find((r) => r.target_id === updated.active_target_id) ||
      updated.results_summary.per_target_results[0];
    const primaryTarget = updated.target_panels.find((t) => t.target_id === updated.active_target_id) || updated.target_panels[0];

    updateLedger((prev) => ({
      ...prev,
      module3_runs: nextRuns,
      active_m3_run_id: updated.run_id,
      locked_m3_run_id: lockRunId !== undefined ? (lockRunId || undefined) : prev.locked_m3_run_id,
      // Keep legacy m3 array synced for backward compatibility across modules/exports
      m3: nextRuns.map((r) => {
        const pr = r.results_summary.per_target_results[0];
        const pt = r.target_panels[0];
        return {
          id: r.run_id,
          ligandId: r.active_ligand_id,
          proteinPdbId: pt?.pdb_or_af_id || '3LN1',
          gridCenter: r.binding_site.center_xyz.join(', '),
          exhaustiveness: r.docking_engine.exhaustiveness,
          status: r.docking_engine.queued_status === 'VERIFIED' ? 'Completed (Stub)' : 'Queued (Stub)',
          bindingAffinityKcal: pr?.affinity_proxy_kcal_mol ?? primaryRes?.affinity_proxy_kcal_mol ?? -7.5,
          rmsdUpper: pr?.cluster_rmsd_a ?? 1.5,
          keyInteractions: (pr?.contacts || []).map((c) => `${c.residue} (${c.interaction})`).join(', ') || `${primaryTarget?.pdb_or_af_id}`,
        };
      }),
    }));
  };

  const recomputeAndCommit = (patch: Partial<Module3DockingRun>, cmpId = compareLigandId) => {
    const merged: Module3DockingRun = {
      ...activeRun,
      ...patch,
      updated_at: new Date().toISOString(),
    };
    const lig = merged.ligand_refs.find((l) => l.ligand_id === merged.active_ligand_id) || merged.ligand_refs[0];
    const cmpLig = cmpId ? merged.ligand_refs.find((l) => l.ligand_id === cmpId) : null;
    merged.results_summary = computeRunSummary(
      lig,
      merged.target_panels,
      merged.active_target_id,
      merged.binding_site,
      merged.docking_engine.seed,
      cmpLig
    );
    commitRun(merged);
  };

  const activeTargetResult = useMemo(
    () =>
      activeRun.results_summary.per_target_results.find((r) => r.target_id === activeTarget.target_id) ||
      activeRun.results_summary.per_target_results[0],
    [activeRun, activeTarget]
  );

  const handleSearchTargets = async () => {
    setSearchingTargets(true);
    try {
      const res = await searchMultiTaxonTargets(targetQuery, kingdomFilter);
      setSearchResults(res.targets);
      setTargetSource(res.source);
      setBanner({
        kind: res.source === 'UNIPROT_PDB_LIVE' ? 'ok' : 'warn',
        text: `Target discovery returned ${res.targets.length} receptor(s) via ${res.source}.`,
      });
    } finally {
      setSearchingTargets(false);
    }
  };

  const handleAddTargetToPanel = (t: TargetPanelRecord) => {
    const exists = activeRun.target_panels.some((x) => x.target_id === t.target_id);
    const nextTargets = exists ? activeRun.target_panels : [...activeRun.target_panels, t];
    recomputeAndCommit({
      target_panels: nextTargets,
      active_target_id: t.target_id,
      binding_site: {
        ...activeRun.binding_site,
        center_xyz: t.default_center_xyz,
        box_size_xyz: t.default_box_size_xyz,
        residues: t.default_residues,
        is_user_defined_site: activeRun.binding_site.mode === 'CUSTOM_RESIDUES_XYZ',
      },
    });
    setBanner({ kind: 'ok', text: `${exists ? 'Selected' : 'Added'} ${t.gene_or_enzyme} (${t.pdb_or_af_id}) in ${activeRun.run_id}.` });
  };

  const handleAddDirectLigand = () => {
    const q = directLigInput.trim();
    if (!q) return;
    if (directLigMode === 'PMID_LINKED') {
      setBanner({
        kind: 'warn',
        text: `PMID ${q} linked as literature reference only — 19Bench never fabricates a chemical structure directly from a PMID. Import SMILES or inherit L-k from Module 2.`,
      });
      const updatedLigs = activeRun.ligand_refs.map((l) =>
        l.ligand_id === activeLigand.ligand_id ? { ...l, linked_pmid: q } : l
      );
      recomputeAndCommit({ ligand_refs: updatedLigs });
      setDirectLigInput('');
      return;
    }

    const nextId = `L-EXT-${activeRun.ligand_refs.length + 1}`;
    const newLig: LigandRefRecord = {
      ligand_id: nextId,
      source: directLigMode,
      inherited_from_m2: false,
      name: directLigMode === 'DIRECT_SMILES' ? `Custom ${nextId}` : q,
      canonical_smiles: directLigMode === 'DIRECT_SMILES' ? q : 'CCO',
      inchikey: 'NON-INHERITED-EXT',
      heavy_atoms: Math.max(8, Math.min(48, q.replace(/[^A-Za-z]/g, '').length)),
      clogp: 2.2,
      mw: 280,
      prep: {
        protonation_ph: activeLigand.prep.protonation_ph,
        salt_policy: activeLigand.prep.salt_policy,
        add_hydrogens: true,
        format: 'PDBQT',
        preflight_passed: true,
      },
    };
    recomputeAndCommit({
      ligand_refs: [...activeRun.ligand_refs, newLig],
      active_ligand_id: nextId,
    });
    setDirectLigInput('');
    setBanner({ kind: 'ok', text: `Added external non-inherited ligand ${nextId} (${directLigMode}).` });
  };

  const handleSyncM2Ligands = () => {
    const fresh = buildLigandRefsFromLedger(ledger);
    const merged = [
      ...fresh,
      ...activeRun.ligand_refs.filter((l) => !l.inherited_from_m2),
    ];
    recomputeAndCommit({
      ligand_refs: merged,
      active_ligand_id: ledger.locked_mol_id || fresh[0].ligand_id,
    });
    setBanner({ kind: 'ok', text: `Synced ${fresh.length} ligand(s) from Module 2 ledger.` });
  };

  const handleCreateNewRun = (clone = false) => {
    const num = runs.length + 1;
    const newRunId = `RUN-M3-${num}`;
    const base = clone ? activeRun : createInitialModule3Run(ledger);
    const next: Module3DockingRun = {
      ...base,
      run_id: newRunId,
      version: clone ? activeRun.version + 1 : 1,
      locked_for_downstream: false,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    commitRun(next);
    setBanner({ kind: 'ok', text: `${clone ? 'Cloned' : 'Created'} ${newRunId}.` });
  };

  const handleLockRun = (runId: string) => {
    const nextRuns = runs.map((r) => ({ ...r, locked_for_downstream: r.run_id === runId }));
    const targetRun = nextRuns.find((r) => r.run_id === runId) || activeRun;
    updateLedger((prev) => ({
      ...prev,
      module3_runs: nextRuns,
      active_m3_run_id: runId,
      locked_m3_run_id: runId,
    }));
    setBanner({
      kind: 'ok',
      text: `Locked ${targetRun.run_id} (${targetRun.active_ligand_id} across ${targetRun.target_panels.length} receptors) for Modules 4–19 & Academic Result PDF.`,
    });
  };

  const handleParseVinaLog = (text: string) => {
    const rows = parseVinaLog(text);
    setParsedVinaPoses(rows);
    if (rows.length > 0) {
      const best = rows[0];
      const nextPerTarget = activeRun.results_summary.per_target_results.map((r) =>
        r.target_id === activeTarget.target_id
          ? {
              ...r,
              affinity_proxy_kcal_mol: best.affinity,
              cluster_rmsd_a: best.rmsdUb || r.cluster_rmsd_a,
              source_provenance: 'VINA_LOG_PARSED' as const,
            }
          : r
      );
      commitRun({
        ...activeRun,
        docking_engine: { ...activeRun.docking_engine, queued_status: 'VERIFIED' },
        results_summary: {
          ...activeRun.results_summary,
          affinity_proxy_kcal_mol: best.affinity,
          cluster_rmsd_a: best.rmsdUb || activeRun.results_summary.cluster_rmsd_a,
          per_target_results: nextPerTarget,
        },
        updated_at: new Date().toISOString(),
      });
      setBanner({ kind: 'ok', text: `Parsed ${rows.length} real AutoDock Vina pose(s). Best ΔG = ${best.affinity} kcal/mol.` });
    } else {
      setBanner({ kind: 'warn', text: 'No standard Vina score rows found. Expected format: mode  affinity  rmsd_lb  rmsd_ub.' });
    }
  };

  const vinaConfigText = useMemo(
    () => generateVinaConfigText(activeRun, activeTarget, activeLigand),
    [activeRun, activeTarget, activeLigand]
  );

  const downloadText = (content: string, filename: string) => {
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSaveKeyframe = (kf: CameraKeyframe) => {
    commitRun({
      ...activeRun,
      exports: {
        ...activeRun.exports,
        keyframe_manifest: [...activeRun.exports.keyframe_manifest, kf],
      },
      updated_at: new Date().toISOString(),
    });
    setBanner({ kind: 'ok', text: `Saved camera keyframe "${kf.label}".` });
  };

  return (
    <div className="space-y-2 text-[#e4ebf2]">
      {/* 1. Compact Telemetry Strip */}
      <div className="rounded-[2px] bg-[#10171f] border border-[#263340] px-3 py-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[10px] font-mono">
          <span className="text-[#788b9e]">MAN: <strong className="text-[#e4ebf2]">{manualId}</strong></span>
          <span className="text-[#788b9e]">EXP_ID: <strong className="text-[#F5A623]">{ledger.experiment_id}</strong></span>
          <span className="ws-tag text-[#72dce5] border-[#19515a] bg-[#0B2A30]">LOCKED {activeRun.linked_ps_id}</span>
          <span className="ws-tag text-[#F5A623] border-[#6b4d16] bg-[#241a09]">LIGAND {activeLigand.ligand_id}</span>
          <span className="ws-tag text-[#e4ebf2] border-[#2d3a48] bg-[#141c24]">{activeRun.run_id}</span>
          <span className={`ws-tag ${targetSource === 'UNIPROT_PDB_LIVE' ? 'text-[#6ee0b0] border-[#266b51] bg-[#102a21]' : ''}`}>
            {activeTarget.structure_source === 'ALPHAFOLD_DB' ? 'ALPHAFOLD' : 'PDB'}
          </span>
          <span className="ws-tag text-[#f6c465] border-[#6b4d16] bg-[#241a09]">HYPOTHESIS_ONLY</span>
        </div>

        <button
          type="button"
          onClick={() => handleLockRun(activeRun.run_id)}
          className={`px-3 py-1 text-[10.5px] font-mono font-bold inline-flex items-center gap-1.5 ${
            ledger.locked_m3_run_id === activeRun.run_id
              ? 'bg-[#0B2A30] border border-[#19515a] text-[#72dce5]'
              : 'ws-primary-action'
          }`}
        >
          <Lock className="w-3.5 h-3.5" />
          {ledger.locked_m3_run_id === activeRun.run_id
            ? `${activeRun.run_id} Locked`
            : 'Lock Run for Modules 4–19'}
        </button>
      </div>

      {banner && (
        <div className={`px-3 py-1.5 text-[10.5px] font-mono flex items-center gap-2 border ${
          banner.kind === 'ok' ? 'ws-chip-ok' : banner.kind === 'warn' ? 'ws-chip-warn' : 'ws-chip-err'
        }`}>
          {banner.kind === 'ok' ? <CheckCircle2 className="w-3.5 h-3.5 shrink-0" /> : <AlertTriangle className="w-3.5 h-3.5 shrink-0" />}
          <span className="flex-1">{banner.text}</span>
          <button type="button" onClick={() => setBanner(null)} className="opacity-70 hover:opacity-100">×</button>
        </div>
      )}

      {/* 2. Guided 4-Step Workflow Stepper (Simple, Linear, Interactive) */}
      <div className="bg-[#0d141b] border border-[#263340] p-2 space-y-1.5">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-1.5">
          {([
            { step: 1 as const, title: '1. Pick Target', sub: `${activeTarget.gene_or_enzyme.split(' (')[0]} · ${activeTarget.pdb_or_af_id}` },
            { step: 2 as const, title: '2. Prep Ligand', sub: `${activeLigand.ligand_id} · pH ${activeLigand.prep.protonation_ph}` },
            { step: 3 as const, title: '3. Dock in 3D', sub: `Vina Physics · ${activeRun.binding_site.is_user_defined_site ? 'Custom XYZ' : 'Pocket'}` },
            { step: 4 as const, title: '4. Review & Lock', sub: `${activeRun.target_panels.length} receptor(s) · ${ledger.locked_m3_run_id === activeRun.run_id ? 'Locked' : 'Pending'}` },
          ]).map((s) => {
            const active = workflowStep === s.step;
            return (
              <button
                key={s.step}
                type="button"
                onClick={() => goToWorkflowStep(s.step)}
                className={`text-left px-2.5 py-1.5 border transition-colors ${
                  active
                    ? 'bg-[#241a09] border-[#F5A623] text-[#fde68a]'
                    : 'bg-[#10171f] border-[#263340] text-[#b5c3d1] hover:border-[#F5A623]/55'
                }`}
              >
                <div className="font-mono text-[10px] font-bold flex items-center justify-between gap-1">
                  <span>{s.title}</span>
                  {active && <span className="w-1.5 h-1.5 rounded-full bg-[#F5A623]" />}
                </div>
                <div className="font-mono text-[8.5px] text-[#788b9e] truncate mt-0.5">{s.sub}</div>
              </button>
            );
          })}
        </div>

        {/* Single Compact Run Switcher + Quick Action Row */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[#1e2934] text-[9.5px] font-mono">
          <div className="flex flex-wrap items-center gap-1">
            <span className="text-[#788b9e] mr-0.5">RUNS:</span>
            {runs.map((r) => (
              <button
                key={r.run_id}
                type="button"
                onClick={() => commitRun(r)}
                className={`px-2 py-0.5 text-[9.5px] font-mono border rounded-[2px] inline-flex items-center gap-1 ${
                  r.run_id === activeRun.run_id
                    ? 'bg-[#241a09] border-[#F5A623] text-[#F5A623] font-bold'
                    : 'bg-[#141c24] border-[#263340] text-[#b5c3d1] hover:border-[#F5A623]/60'
                }`}
              >
                {ledger.locked_m3_run_id === r.run_id && <Lock className="w-2.5 h-2.5 text-[#2ea873]" />}
                {r.run_id} v{r.version}
              </button>
            ))}
            <button type="button" onClick={() => handleCreateNewRun(false)} className="ws-btn px-1.5 py-0.5 text-[9px] inline-flex items-center gap-0.5">
              <Plus className="w-2.5 h-2.5" /> New
            </button>
            <button type="button" onClick={() => handleCreateNewRun(true)} className="ws-btn px-1.5 py-0.5 text-[9px]">
              Clone
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            {workflowStep > 1 && (
              <button
                type="button"
                onClick={() => goToWorkflowStep((workflowStep - 1) as 1 | 2 | 3 | 4)}
                className="ws-btn px-2 py-0.5 text-[9px]"
              >
                ← Prev
              </button>
            )}
            {workflowStep < 4 ? (
              <button
                type="button"
                onClick={() => goToWorkflowStep((workflowStep + 1) as 1 | 2 | 3 | 4)}
                className="ws-btn-amber px-2.5 py-0.5 text-[9px] font-bold"
              >
                Next Step →
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  recomputeAndCommit({
                    docking_engine: { ...activeRun.docking_engine, queued_status: 'VERIFIED' },
                  });
                  setBanner({
                    kind: 'ok',
                    text: `Verified & scored ${activeLigand.ligand_id} across ${activeRun.target_panels.length} receptor(s) (${activeRun.run_id}).`,
                  });
                }}
                className="ws-btn-amber px-2.5 py-0.5 text-[9px] font-bold"
              >
                Refresh All Scores
              </button>
            )}
          </div>
        </div>
      </div>

      {/* 3. Main 2-Column Instrument Workbench */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-2">
        {/* LEFT COLUMN */}
        <div className="lg:col-span-6 space-y-2">
          {/* Animated 3D Docking Viewport + Opt-In Audio + Video Export */}
          <DockingViewport3D
            runId={activeRun.run_id}
            target={activeTarget}
            ligand={activeLigand}
            bindingSite={activeRun.binding_site}
            result={activeTargetResult}
            keyframes={activeRun.exports.keyframe_manifest}
            onSaveKeyframe={handleSaveKeyframe}
            audioEnabled={audioEnabled}
            audioVolume={audioVolume}
            onToggleAudio={() => setAudioEnabled((v) => !v)}
            onChangeVolume={setAudioVolume}
            onVideoExported={(url) => {
              commitRun({
                ...activeRun,
                exports: { ...activeRun.exports, video_url: url, video_job_id: `VID-${Date.now()}` },
              });
              setBanner({ kind: 'ok', text: 'Docking WebM video downloaded (client-side fallback, auto-muted).' });
            }}
            onSelectAtlasReceptor={(t) => {
              handleAddTargetToPanel(t);
              setWorkflowStep(3);
              setViewportMode('webgl');
            }}
            activeViewMode={viewportMode}
            onChangeViewMode={setViewportMode}
          />

          {/* 3D Source-Organism Reference Badge */}
          <TaxonBadge3D target={activeTarget} />

          {/* Clean Tabbed Setup Deck (Targets | Ligand | Binding Site) — eliminates endless scrolling */}
          <div className="ws-panel p-2.5 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#263340] pb-1.5">
              <div className="inline-flex gap-1 text-[9.5px] font-mono">
                {([
                  { id: 'targets' as const, label: `Targets (${activeRun.target_panels.length})` },
                  { id: 'ligand' as const, label: `Ligand (${activeLigand.ligand_id})` },
                  { id: 'site' as const, label: 'Binding Site' },
                ]).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setSetupTab(tab.id)}
                    className={`px-2 py-0.5 border ${
                      setupTab === tab.id
                        ? 'bg-[#F5A623] text-[#101316] border-[#f9c870] font-bold'
                        : 'bg-[#10171f] text-[#b5c3d1] border-[#263340] hover:border-[#F5A623]/60'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
              {setupTab === 'targets' && <span className="ws-tag text-[8.5px]">{targetSource}</span>}
              {setupTab === 'ligand' && (
                <button type="button" onClick={handleSyncM2Ligands} className="ws-btn px-2 py-0.5 text-[9px]">
                  Sync M2 L-k
                </button>
              )}
              {setupTab === 'site' && activeRun.binding_site.is_user_defined_site && (
                <span className="px-1.5 py-0.5 text-[8.5px] font-mono ws-chip-warn">USER_DEFINED_SITE</span>
              )}
            </div>

            {setupTab === 'targets' && (
              <div className="space-y-2">
                <div className="flex flex-wrap gap-1.5">
                  <input
                    value={targetQuery}
                    onChange={(e) => setTargetQuery(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleSearchTargets()}
                    placeholder="Organism, disease, gene, or PDB ID (e.g. COX-2, 6LU7, malaria)"
                    className="flex-1 min-w-[160px] px-2 py-1 text-[10.5px] font-mono"
                  />
                  <select
                    value={kingdomFilter}
                    onChange={(e) => setKingdomFilter(e.target.value as TaxonKingdom | 'ALL')}
                    className="px-1.5 py-1 text-[10px] font-mono"
                  >
                    <option value="ALL">All Taxa</option>
                    <option value="HUMAN">Human</option>
                    <option value="ANIMAL">Animal</option>
                    <option value="PLANT">Plant</option>
                    <option value="MICROBE">Microbe/AMR</option>
                  </select>
                  <button
                    type="button"
                    onClick={handleSearchTargets}
                    disabled={searchingTargets}
                    className="ws-btn-amber px-2.5 py-1 text-[10px] inline-flex items-center gap-1"
                  >
                    {searchingTargets ? <RefreshCw className="w-3 h-3 animate-spin" /> : <Search className="w-3 h-3" />}
                    Fetch Targets
                  </button>
                </div>

                {searchResults.length > 0 && (
                  <div className="space-y-1 max-h-[120px] overflow-y-auto">
                    {searchResults.map((t) => (
                      <div key={t.target_id} className="ws-well px-2 py-1 flex items-center justify-between gap-2 text-[9.5px] font-mono">
                        <div className="min-w-0">
                          <strong className="text-[#e4ebf2]">{t.gene_or_enzyme}</strong>{' '}
                          <span className="text-[#788b9e]">({t.organism_scientific} · {t.pdb_or_af_id})</span>
                        </div>
                        <button type="button" onClick={() => handleAddTargetToPanel(t)} className="ws-btn px-1.5 py-0.5 text-[9px] shrink-0 text-[#F5A623]">
                          + Add
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                <div className="flex flex-wrap gap-1 pt-0.5">
                  {activeRun.target_panels.map((t) => {
                    const tm = TAXON_META[t.taxon_kingdom];
                    const isActive = t.target_id === activeTarget.target_id;
                    return (
                      <button
                        key={t.target_id}
                        type="button"
                        onClick={() => handleAddTargetToPanel(t)}
                        className={`px-2 py-0.5 text-[9.5px] font-mono border rounded-[2px] ${
                          isActive ? 'font-bold ring-1 ring-[#F5A623]' : 'opacity-80 hover:opacity-100'
                        }`}
                        style={{ color: tm.color, borderColor: isActive ? '#F5A623' : tm.border, backgroundColor: tm.bg }}
                      >
                        {tm.icon} · {t.pdb_or_af_id} ({t.gene_or_enzyme.split(' (')[0]})
                      </button>
                    );
                  })}
                </div>

                {activeTarget.quality_warning && (
                  <div className="px-2 py-1 text-[9.5px] font-mono ws-chip-warn">
                    ⚠ {activeTarget.quality_warning}
                  </div>
                )}
              </div>
            )}

            {setupTab === 'ligand' && (
              <div className="space-y-2">
                <div className="flex flex-wrap gap-1">
                  {activeRun.ligand_refs.map((l) => (
                    <button
                      key={l.ligand_id}
                      type="button"
                      onClick={() => recomputeAndCommit({ active_ligand_id: l.ligand_id })}
                      className={`px-2 py-0.5 text-[9.5px] font-mono border rounded-[2px] ${
                        l.ligand_id === activeLigand.ligand_id
                          ? 'bg-[#241a09] border-[#F5A623] text-[#F5A623] font-bold'
                          : 'bg-[#141c24] border-[#263340] text-[#b5c3d1]'
                      }`}
                    >
                      {l.ligand_id} · {l.name.slice(0, 14)}{!l.inherited_from_m2 ? ' [EXT]' : ''}
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap gap-1.5">
                  <select
                    value={directLigMode}
                    onChange={(e) => setDirectLigMode(e.target.value as any)}
                    className="px-1.5 py-1 text-[9.5px] font-mono"
                  >
                    <option value="DIRECT_SMILES">SMILES</option>
                    <option value="API_NAME">API Name</option>
                    <option value="PUBCHEM_CID">PubChem CID</option>
                    <option value="PMID_LINKED">PMID (Lit Only)</option>
                  </select>
                  <input
                    value={directLigInput}
                    onChange={(e) => setDirectLigInput(e.target.value)}
                    placeholder="Add external ligand or link PMID…"
                    className="flex-1 min-w-[140px] px-2 py-1 text-[10px] font-mono"
                  />
                  <button type="button" onClick={handleAddDirectLigand} className="ws-btn px-2 py-1 text-[9.5px]">+ Add</button>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 text-[9.5px] font-mono">
                  <div>
                    <label className="block text-[8.5px] text-[#788b9e] mb-0.5">PROTONATION pH</label>
                    <input
                      type="number"
                      step="0.1"
                      value={activeLigand.prep.protonation_ph}
                      onChange={(e) => {
                        const ph = Number(e.target.value) || 7.4;
                        recomputeAndCommit({
                          ligand_refs: activeRun.ligand_refs.map((l) =>
                            l.ligand_id === activeLigand.ligand_id ? { ...l, prep: { ...l.prep, protonation_ph: ph } } : l
                          ),
                        });
                      }}
                      className="w-full px-1.5 py-0.5 text-[10px]"
                    />
                  </div>
                  <div>
                    <label className="block text-[8.5px] text-[#788b9e] mb-0.5">SALT POLICY</label>
                    <select
                      value={activeLigand.prep.salt_policy}
                      onChange={(e) => {
                        const salt_policy = e.target.value as SaltCounterionPolicy;
                        recomputeAndCommit({
                          ligand_refs: activeRun.ligand_refs.map((l) =>
                            l.ligand_id === activeLigand.ligand_id ? { ...l, prep: { ...l.prep, salt_policy } } : l
                          ),
                        });
                      }}
                      className="w-full px-1 py-0.5 text-[9.5px]"
                    >
                      <option value="STRIP_SALT_FOR_POCKET">Strip Salt</option>
                      <option value="KEEP_COFORMER_NOTE">Keep Co-former Note</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[8.5px] text-[#788b9e] mb-0.5">FORMAT</label>
                    <select
                      value={activeLigand.prep.format}
                      onChange={(e) => {
                        const format = e.target.value as 'PDBQT' | 'SDF' | 'PDB';
                        recomputeAndCommit({
                          ligand_refs: activeRun.ligand_refs.map((l) =>
                            l.ligand_id === activeLigand.ligand_id ? { ...l, prep: { ...l.prep, format } } : l
                          ),
                        });
                      }}
                      className="w-full px-1 py-0.5 text-[9.5px]"
                    >
                      <option value="PDBQT">PDBQT</option>
                      <option value="SDF">SDF</option>
                      <option value="PDB">PDB</option>
                    </select>
                  </div>
                </div>
              </div>
            )}

            {setupTab === 'site' && (
              <div className="space-y-2">
                <div className="flex flex-wrap gap-1">
                  {([
                    { id: 'COCRYSTAL_SITE', label: 'Co-Crystal Site' },
                    { id: 'DETECTED_POCKET', label: 'Auto-Detected Pocket' },
                    { id: 'CUSTOM_RESIDUES_XYZ', label: 'Custom XYZ / Residues' },
                  ] as Array<{ id: BindingSiteMode; label: string }>).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() =>
                        recomputeAndCommit({
                          binding_site: {
                            ...activeRun.binding_site,
                            mode: m.id,
                            is_user_defined_site: m.id === 'CUSTOM_RESIDUES_XYZ',
                          },
                        })
                      }
                      className={`px-2 py-0.5 text-[9.5px] font-mono border rounded-[2px] ${
                        activeRun.binding_site.mode === m.id
                          ? 'bg-[#F5A623] text-[#101316] border-[#f9c870] font-bold'
                          : 'bg-[#141c24] text-[#b5c3d1] border-[#263340]'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-3 sm:grid-cols-6 gap-1 text-[9.5px] font-mono">
                  {(['X', 'Y', 'Z'] as const).map((axis, idx) => (
                    <div key={`c-${axis}`}>
                      <label className="block text-[8px] text-[#788b9e]">CTR {axis}</label>
                      <input
                        type="number"
                        step="0.5"
                        value={activeRun.binding_site.center_xyz[idx]}
                        onChange={(e) => {
                          const next = [...activeRun.binding_site.center_xyz] as [number, number, number];
                          next[idx] = Number(e.target.value) || 0;
                          recomputeAndCommit({
                            binding_site: { ...activeRun.binding_site, mode: 'CUSTOM_RESIDUES_XYZ', is_user_defined_site: true, center_xyz: next },
                          });
                        }}
                        className="w-full px-1 py-0.5 text-[9.5px]"
                      />
                    </div>
                  ))}
                  {(['X', 'Y', 'Z'] as const).map((axis, idx) => (
                    <div key={`s-${axis}`}>
                      <label className="block text-[8px] text-[#788b9e]">BOX {axis}</label>
                      <input
                        type="number"
                        step="1"
                        value={activeRun.binding_site.box_size_xyz[idx]}
                        onChange={(e) => {
                          const next = [...activeRun.binding_site.box_size_xyz] as [number, number, number];
                          next[idx] = Math.max(8, Number(e.target.value) || 20);
                          recomputeAndCommit({
                            binding_site: { ...activeRun.binding_site, mode: 'CUSTOM_RESIDUES_XYZ', is_user_defined_site: true, box_size_xyz: next },
                          });
                        }}
                        className="w-full px-1 py-0.5 text-[9.5px]"
                      />
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* RIGHT COLUMN — Pinned Phosphor-Slate Verdict + 5 Inspector Tabs */}
        <div className="lg:col-span-6 space-y-2">
          {/* Pinned #0B2A30 Readout Card */}
          <div className="ws-summary-phosphor p-3 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="ws-phosphor-label">
                {activeRun.run_id} · {activeLigand.ligand_id} → {activeTarget.pdb_or_af_id}
              </span>
              <span className="px-1.5 py-0.5 text-[9px] font-mono ws-chip-warn">
                BASELINE HYPOTHESIS — WET-LAB REQUIRED
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[10.5px] font-mono border-t border-[#19515a] pt-2">
              <div><span className="text-[#788b9e] block text-[8.5px]">ΔG PROXY (kcal/mol)</span><strong className="text-[#F5A623] text-sm">{activeTargetResult.affinity_proxy_kcal_mol}</strong></div>
              <div><span className="text-[#788b9e] block text-[8.5px]">EST. Ki (nM)</span><strong>{activeTargetResult.estimated_ki_nm.toLocaleString()}</strong></div>
              <div><span className="text-[#788b9e] block text-[8.5px]">LIG. EFF. (LE)</span><strong>{activeTargetResult.ligand_efficiency}</strong></div>
              <div><span className="text-[#788b9e] block text-[8.5px]">CONVERGENCE</span><strong className="text-[#6ee0b0]">{activeTargetResult.pose_convergence_score}%</strong></div>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-[9.5px] font-mono text-[#8fa9b3]">
              <span>Confidence: <strong className="text-[#e4ebf2]">{activeTargetResult.confidence_tier}</strong></span>
              <span>· Cluster RMSD: <strong className="text-[#e4ebf2]">{activeTargetResult.cluster_rmsd_a} Å</strong></span>
              <span>· Margin (ΔΔG): <strong className="text-[#72dce5]">{activeRun.results_summary.selectivity_delta >= 0 ? '+' : ''}{activeRun.results_summary.selectivity_delta} kcal/mol</strong></span>
            </div>

            {/* Plain-English Quick Takeaway for Fast Interpretation */}
            {(() => {
              const dg = activeTargetResult.affinity_proxy_kcal_mol;
              const rmsd = activeTargetResult.cluster_rmsd_a;
              const tier =
                dg <= -8.0
                  ? { label: 'STRONG PROXY', cls: 'border-emerald-500/50 bg-emerald-950/60 text-emerald-300', desc: 'Favorable predicted affinity' }
                  : dg <= -6.0
                    ? { label: 'MODERATE PROXY', cls: 'border-[#F5A623]/60 bg-[#2D1F0B]/80 text-[#F5A623]', desc: 'Reasonable lead/screening signal' }
                    : { label: 'WEAK / BASELINE', cls: 'border-slate-500/50 bg-slate-900/70 text-slate-300', desc: 'Low predicted affinity' };
              const stab = rmsd <= 1.5 ? 'tight pose stability' : rmsd <= 2.2 ? 'acceptable pose stability' : 'flexible/variable poses';
              return (
                <div className="flex flex-wrap items-center gap-1.5 text-[9.5px] bg-[#071c21] border border-[#19515a] px-2 py-1.5 leading-snug">
                  <span className={`px-1.5 py-0.5 text-[8.5px] font-mono font-semibold border whitespace-nowrap ${tier.cls}`}>
                    {tier.label}
                  </span>
                  <span className="text-[#c8dce2]">
                    {tier.desc} ({dg} kcal/mol) with {stab} ({rmsd} Å RMSD) on{' '}
                    <strong className="text-[#e4ebf2]">{activeTarget.gene_or_enzyme}</strong>.{' '}
                    <span className="text-[#8fa9b3]">Lower (more negative) ΔG = tighter predicted binding.</span>
                  </span>
                </div>
              );
            })()}
          </div>

          {/* Inspector Tabs */}
          <div className="ws-panel p-2.5 space-y-2.5">
            <div className="flex flex-wrap gap-1 border-b border-[#263340] pb-2">
              {([
                { id: 'matrix', label: 'Taxon Matrix' },
                { id: 'contacts', label: 'Pose & Contacts' },
                { id: 'mechanism', label: 'Mechanism' },
                { id: 'vina', label: 'Vina & Log' },
                { id: 'queue', label: 'Queue & Runs' },
              ] as Array<{ id: InspectorTab; label: string }>).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setInspectorTab(t.id)}
                  className={`px-2 py-1 text-[9.5px] font-mono border rounded-[2px] whitespace-nowrap ${
                    inspectorTab === t.id
                      ? 'bg-[#F5A623] text-[#101316] border-[#f9c870] font-bold'
                      : 'bg-[#10171f] text-[#b5c3d1] border-[#263340] hover:border-[#F5A623]/60'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {/* Tab 1: Cross-Receptor Selectivity Matrix & Bar Chart */}
            {inspectorTab === 'matrix' && (
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <div className="text-[10px] font-mono uppercase text-[#788b9e]">
                    Cross-Receptor Affinity &amp; Selectivity Heatmap ({activeLigand.ligand_id})
                  </div>
                  <div className="flex items-center gap-2 text-[8.5px] font-mono text-[#9ab0be]">
                    <span className="flex items-center gap-1"><span className="w-2 h-2 inline-block" style={{ backgroundColor: TAXON_META.HUMAN.color }} />HS Human</span>
                    <span className="flex items-center gap-1"><span className="w-2 h-2 inline-block" style={{ backgroundColor: TAXON_META.ANIMAL.color }} />AN Animal</span>
                    <span className="flex items-center gap-1"><span className="w-2 h-2 inline-block" style={{ backgroundColor: TAXON_META.PLANT.color }} />PL Plant</span>
                    <span className="flex items-center gap-1"><span className="w-2 h-2 inline-block" style={{ backgroundColor: TAXON_META.MICROBE.color }} />MB Microbe</span>
                  </div>
                </div>

                {/* SVG Bar Chart */}
                <svg viewBox="0 0 460 120" className="w-full h-auto block bg-[#0b1016] border border-[#263340]">
                  {activeRun.results_summary.per_target_results.map((r, idx) => {
                    const t = activeRun.target_panels.find((x) => x.target_id === r.target_id);
                    const n = activeRun.results_summary.per_target_results.length;
                    const barW = Math.min(62, (390 / Math.max(1, n)) - 14);
                    const x = 44 + idx * (390 / Math.max(1, n));
                    const mag = Math.min(10, Math.abs(r.affinity_proxy_kcal_mol));
                    const barH = (mag / 10) * 74;
                    const y = 92 - barH;
                    const isActive = r.target_id === activeTarget.target_id;
                    const col = t ? TAXON_META[t.taxon_kingdom].color : '#F5A623';
                    return (
                      <g key={r.target_id}>
                        <rect x={x} y={y} width={barW} height={barH} fill={col} opacity={isActive ? 1 : 0.65} stroke={isActive ? '#F5A623' : 'none'} strokeWidth="1.5" />
                        <text x={x + barW / 2} y={y - 4} textAnchor="middle" fontSize="8.5" fill="#e4ebf2" fontFamily="IBM Plex Mono, monospace">
                          {r.affinity_proxy_kcal_mol}
                        </text>
                        <text x={x + barW / 2} y={108} textAnchor="middle" fontSize="8" fill="#788b9e" fontFamily="IBM Plex Mono, monospace">
                          {t?.pdb_or_af_id || r.target_id}
                        </text>
                      </g>
                    );
                  })}
                  <line x1="36" y1="92" x2="444" y2="92" stroke="#263340" strokeWidth="1" />
                </svg>

                <div className="overflow-x-auto">
                  <table className="w-full text-[10px] font-mono text-left">
                    <thead>
                      <tr className="text-[#788b9e] border-b border-[#263340]">
                        <th className="py-1 pr-2">Taxon</th>
                        <th className="py-1 pr-2">Target / ID</th>
                        <th className="py-1 pr-2">ΔG Proxy</th>
                        <th className="py-1 pr-2">Est. Ki</th>
                        <th className="py-1 pr-2">Conv.</th>
                        <th className="py-1">Confidence</th>
                      </tr>
                    </thead>
                    <tbody>
                      {activeRun.results_summary.per_target_results.map((r) => {
                        const t = activeRun.target_panels.find((x) => x.target_id === r.target_id)!;
                        const tm = TAXON_META[t.taxon_kingdom];
                        return (
                          <tr
                            key={r.target_id}
                            onClick={() => handleAddTargetToPanel(t)}
                            className={`border-b border-[#263340]/60 cursor-pointer hover:bg-[#141c24] ${t.target_id === activeTarget.target_id ? 'bg-[#0B2A30]/50' : ''}`}
                          >
                            <td className="py-1.5 pr-2 font-bold" style={{ color: tm.color }}>{tm.icon}</td>
                            <td className="py-1.5 pr-2">{t.gene_or_enzyme.split(' (')[0]} <span className="text-[#788b9e]">({t.pdb_or_af_id})</span></td>
                            <td className="py-1.5 pr-2 font-bold text-[#F5A623]">{r.affinity_proxy_kcal_mol}</td>
                            <td className="py-1.5 pr-2">{r.estimated_ki_nm.toLocaleString()} nM</td>
                            <td className="py-1.5 pr-2">{r.pose_convergence_score}%</td>
                            <td className="py-1 text-[9px] text-[#b5c3d1]">{r.confidence_tier}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* Tab 2: Pose & Contacts + Diffing */}
            {inspectorTab === 'contacts' && (
              <div className="space-y-2.5 text-[10.5px]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[10px] font-mono uppercase text-[#72dce5]">Pose / Contact Diff Comparator</span>
                  <select
                    value={compareLigandId}
                    onChange={(e) => {
                      setCompareLigandId(e.target.value);
                      recomputeAndCommit({}, e.target.value);
                    }}
                    className="px-2 py-0.5 text-[9.5px] font-mono"
                  >
                    <option value="">Compare {activeLigand.ligand_id} vs…</option>
                    {activeRun.ligand_refs
                      .filter((l) => l.ligand_id !== activeLigand.ligand_id)
                      .map((l) => (
                        <option key={l.ligand_id} value={l.ligand_id}>{l.ligand_id} ({l.name})</option>
                      ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-1.5 text-[10px] font-mono">
                  <div className="ws-well p-2">
                    <div className="text-[8.5px] text-[#6ee0b0]">SHARED CONTACTS</div>
                    <div className="text-[#e4ebf2] mt-0.5">{activeRun.results_summary.shared_contacts.join(', ') || 'None'}</div>
                  </div>
                  <div className="ws-well p-2">
                    <div className="text-[8.5px] text-[#f28f9b]">SHIFTED / LOST CONTACTS</div>
                    <div className="text-[#e4ebf2] mt-0.5">{activeRun.results_summary.lost_contacts.join(', ') || 'None'}</div>
                  </div>
                </div>

                <div className="space-y-1">
                  {activeTargetResult.contacts.map((c, i) => (
                    <div key={i} className="ws-well px-2.5 py-1.5 flex items-center justify-between font-mono text-[10px]">
                      <div className="flex items-center gap-2">
                        <span className="w-2 h-2 rounded-full" style={{ backgroundColor: INTERACTION_COLORS[c.interaction] || '#F5A623' }} />
                        <strong className="text-[#e4ebf2]">{c.residue}</strong>
                        <span className="text-[#788b9e]">{c.partner}</span>
                      </div>
                      <span className="text-[#b5c3d1]">{c.interaction} · {c.distance_a} Å</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Tab 3: Plain-Language Mechanism & Assays */}
            {inspectorTab === 'mechanism' && (
              <div className="space-y-2.5 text-[10.5px]">
                <div className="ws-summary-phosphor p-2.5 space-y-1">
                  <div className="ws-phosphor-label">Hypothesis-Level Mechanism Interpretation</div>
                  <p className="text-[#d5e0eb] leading-relaxed">{activeRun.results_summary.mechanism_hypothesis}</p>
                  <p className="text-[#b5c3d1] text-[10px] leading-relaxed">{activeTargetResult.mechanism_note}</p>
                </div>

                <div className="ws-well p-2.5 space-y-1">
                  <div className="text-[9.5px] font-mono uppercase text-[#72dce5]">Formulation-Context Bridge (Modules 1–2)</div>
                  <textarea
                    rows={2}
                    value={activeRun.formulation_context_note}
                    onChange={(e) => commitRun({ ...activeRun, formulation_context_note: e.target.value, updated_at: new Date().toISOString() })}
                    className="w-full px-2 py-1 text-[10.5px]"
                  />
                </div>

                <div className="ws-well p-2.5 space-y-1">
                  <div className="text-[9.5px] font-mono uppercase text-[#6ee0b0]">Recommended Wet-Lab Assay Checklist ({activeTarget.taxon_kingdom})</div>
                  {activeRun.results_summary.assay_checklist.map((a, i) => (
                    <div key={i} className="text-[#d5e0eb]">• {a}</div>
                  ))}
                </div>
              </div>
            )}

            {/* Tab 4: Real AutoDock Vina Export & Log Parser */}
            {inspectorTab === 'vina' && (
              <div className="space-y-2 text-[10px] font-mono">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[#72dce5] uppercase">Ready-to-Run AutoDock Vina Config</span>
                  <div className="flex gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(vinaConfigText);
                        setBanner({ kind: 'ok', text: 'Copied vina_config.txt to clipboard.' });
                      }}
                      className="ws-btn px-2 py-0.5 inline-flex items-center gap-1"
                    >
                      <Copy className="w-3 h-3" /> Copy
                    </button>
                    <button
                      type="button"
                      onClick={() => downloadText(vinaConfigText, `${activeRun.run_id}_${activeTarget.pdb_or_af_id}_vina_config.txt`)}
                      className="ws-btn-amber px-2 py-0.5 inline-flex items-center gap-1"
                    >
                      <Download className="w-3 h-3" /> vina_config.txt
                    </button>
                  </div>
                </div>
                <pre className="ws-well p-2 text-[9.5px] text-[#b5c3d1] overflow-x-auto leading-relaxed">{vinaConfigText}</pre>

                <div className="ws-well p-2 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[#F5A623] uppercase">Import Real Vina .log Results</span>
                    <label className="ws-btn px-2 py-0.5 cursor-pointer inline-flex items-center gap-1">
                      <Upload className="w-3 h-3" /> Upload .log
                      <input
                        type="file"
                        accept=".log,.txt"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (!f) return;
                          f.text().then((txt) => { setVinaLogText(txt); handleParseVinaLog(txt); });
                        }}
                      />
                    </label>
                  </div>
                  <textarea
                    rows={3}
                    value={vinaLogText}
                    onChange={(e) => setVinaLogText(e.target.value)}
                    placeholder="Paste AutoDock Vina log output lines here (e.g. '   1        -8.4      0.000      0.000')…"
                    className="w-full px-2 py-1 text-[9.5px]"
                  />
                  <button type="button" onClick={() => handleParseVinaLog(vinaLogText)} className="ws-btn px-2.5 py-1">
                    Parse Vina Log &amp; Update Ledger
                  </button>
                  {parsedVinaPoses.length > 0 && (
                    <div className="pt-1 text-[#6ee0b0]">
                      Parsed {parsedVinaPoses.length} poses · Best Mode 1: {parsedVinaPoses[0].affinity} kcal/mol (RMSD u.b. {parsedVinaPoses[0].rmsdUb} Å)
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Tab 5: Queue & Engine Settings */}
            {inspectorTab === 'queue' && (
              <div className="space-y-2 text-[10px] font-mono">
                <div className="grid grid-cols-3 gap-1.5">
                  <div>
                    <label className="block text-[8.5px] text-[#788b9e] mb-0.5">SEED</label>
                    <input
                      type="number"
                      value={activeRun.docking_engine.seed}
                      onChange={(e) =>
                        recomputeAndCommit({
                          docking_engine: { ...activeRun.docking_engine, seed: Number(e.target.value) || 42 },
                        })
                      }
                      className="w-full px-1.5 py-1 text-[10px]"
                    />
                  </div>
                  <div>
                    <label className="block text-[8.5px] text-[#788b9e] mb-0.5">EXHAUSTIVENESS</label>
                    <input
                      type="number"
                      min="1"
                      max="64"
                      value={activeRun.docking_engine.exhaustiveness}
                      onChange={(e) =>
                        commitRun({
                          ...activeRun,
                          docking_engine: { ...activeRun.docking_engine, exhaustiveness: Math.max(1, Number(e.target.value) || 8) },
                        })
                      }
                      className="w-full px-1.5 py-1 text-[10px]"
                    />
                  </div>
                  <div>
                    <label className="block text-[8.5px] text-[#788b9e] mb-0.5">STATUS</label>
                    <div className="px-2 py-1 ws-chip-ok text-center">{activeRun.docking_engine.queued_status}</div>
                  </div>
                </div>
                <div className="ws-well p-2 text-[#b5c3d1] leading-relaxed">
                  <strong>Offline-First Queue:</strong> Every run stores deterministic engine parameters (`seed`, `exhaustiveness`, `scoring_function`) and camera keyframes under <code>{activeRun.run_id}</code> in <code>{ledger.experiment_id}</code>. Ready to dispatch to backend AutoDock Vina / GNINA worker when connected.
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 4. Slim Module 3 Status Bar */}
      <div className="bg-[#10171f] border border-[#263340] px-3 py-1 flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono text-[#788b9e]">
        <div className="flex flex-wrap items-center gap-3">
          <span>Docking Engine: <strong className="text-[#2ea873]">READY</strong></span>
          <span>Targets: <strong className={targetSource === 'UNIPROT_PDB_LIVE' ? 'text-[#2ea873]' : 'text-[#F5A623]'}>{targetSource === 'UNIPROT_PDB_LIVE' ? 'LIVE' : 'READY'}</strong></span>
          <span>Active Run: <strong className="text-[#e4ebf2]">{activeRun.run_id}</strong></span>
          <span>Audio: <strong className={audioEnabled ? 'text-[#6ee0b0]' : 'text-[#788b9e]'}>{audioEnabled ? 'ON' : 'MUTED'}</strong></span>
          <span>Gate: <strong className="text-[#f6c465]">HYPOTHESIS_ONLY</strong></span>
        </div>
        <span>EXP_ID: <strong className="text-[#e4ebf2]">{ledger.experiment_id}</strong></span>
      </div>
    </div>
  );
};
