import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FlaskConical,
  Lock,
  Plus,
  Search,
  ShieldAlert,
  Trash2,
  Copy,
  FileDown,
} from 'lucide-react';
import type { ExperimentLedger } from '../../types/experiment';
import type {
  CompatAnalyticalInputs,
  CompatComponent,
  CompatComponentRole,
  CompatConditionConfig,
  CompatConditionTier,
  CompatUnit,
  Module6Study,
} from '../../types/module6';
import {
  COMPAT_LIBRARY,
  COMPAT_UNITS,
  CONDITION_TIER_PRESETS,
  compatUnitToMg,
  detectFunctionalGroups,
  normalizeMixtureComponents,
  runCompatibilityStudy,
  toLegacyCompatibilityRows,
} from './compatibilityEngine';
import {
  isSmilesQuery,
  resolveCompoundForSolubility,
  type LiveSolubilityCompoundHit,
} from '../m05-solubility/solubilityEngine';
import { exportAcademicResultPDF } from '../../utils/exporters';

interface Module6CompatibilityWorkbenchProps {
  ledger: ExperimentLedger;
  manualId?: string;
  updateLedger: (updater: (prev: ExperimentLedger) => ExperimentLedger) => void;
}

type M6Step = 'mixture' | 'condition' | 'analytical';
type M6Tab = 'score' | 'pairwise' | 'ftir' | 'dsc' | 'stats' | 'compare' | 'conclusion';

const DEFAULT_CONDITION: CompatConditionConfig = {
  tier: 'ELEVATED',
  tempC: 40,
  rhPct: 75,
  ph: 5.5,
  contactTimeDays: 30,
  shearRpm: 400,
  uvExposure: false,
  peroxideSpike: false,
  metalSpike: false,
  blankCalibrated: true,
  siteVerified: true,
};

const DEFAULT_ANALYTICAL: CompatAnalyticalInputs = {
  hplcRetentionPct: null,
  lcmsDegradantPct: null,
  pxrdObservation: '',
  ftirObservedShift: '',
  dscObservedShiftC: null,
  bioPerformanceNote: '',
};

export const Module6CompatibilityWorkbench: React.FC<Module6CompatibilityWorkbenchProps> = ({
  ledger,
  manualId = 'MAN-2026-01',
  updateLedger,
}) => {
  const m2List = ledger.module2_molecules || [];
  const savedM6 = ledger.module6_assessment || null;

  const initialComponents = useMemo<CompatComponent[]>(() => {
    const primaryM2 =
      m2List.find((m) => m.mol_id === ledger.locked_mol_id) ||
      m2List.find((m) => m.mol_id === ledger.active_mol_id) ||
      m2List[0];
    const apiName = primaryM2?.identity?.common_name || ledger.molecule_name || 'Curcumin';
    const apiSmiles = primaryM2?.identity?.canonical_smiles || ledger.m2?.smiles || '';
    const apiMw = Number(primaryM2?.props?.mw || ledger.m5?.mw || 368.38);
    const apiLogP = Number(primaryM2?.props?.clogp ?? 3.2);
    const raw: CompatComponent[] = [
      {
        id: 'cmp-api',
        name: apiName,
        role: 'API',
        source: primaryM2 ? 'MODULE_2' : 'MANUAL',
        sourceId: primaryM2?.mol_id,
        smiles: apiSmiles,
        amount: 100,
        unit: 'mg',
        massMg: 100,
        wtPct: 0,
        molesMmol: 0,
        mw: apiMw,
        clogp: apiLogP,
        meltingPointC: 183,
        ph: 6.5,
        densityGml: 1.25,
        functionalGroups: detectFunctionalGroups(apiName, apiSmiles),
      },
      {
        id: 'cmp-lib-tween80',
        name: 'Tween 80 (Polysorbate 80)',
        role: 'EXCIPIENT',
        source: 'LIBRARY',
        sourceId: 'tween80',
        smiles: COMPAT_LIBRARY[5].smiles,
        amount: 50,
        unit: 'mg',
        massMg: 50,
        wtPct: 0,
        molesMmol: 0,
        mw: COMPAT_LIBRARY[5].mw,
        clogp: COMPAT_LIBRARY[5].clogp,
        meltingPointC: COMPAT_LIBRARY[5].meltingPointC,
        ph: COMPAT_LIBRARY[5].ph,
        densityGml: COMPAT_LIBRARY[5].densityGml,
        functionalGroups: [...COMPAT_LIBRARY[5].tags],
      },
      {
        id: 'cmp-lib-lactose',
        name: 'Lactose Monohydrate',
        role: 'EXCIPIENT',
        source: 'LIBRARY',
        sourceId: 'lactose',
        smiles: COMPAT_LIBRARY[0].smiles,
        amount: 150,
        unit: 'mg',
        massMg: 150,
        wtPct: 0,
        molesMmol: 0,
        mw: COMPAT_LIBRARY[0].mw,
        clogp: COMPAT_LIBRARY[0].clogp,
        meltingPointC: COMPAT_LIBRARY[0].meltingPointC,
        ph: COMPAT_LIBRARY[0].ph,
        densityGml: COMPAT_LIBRARY[0].densityGml,
        functionalGroups: [...COMPAT_LIBRARY[0].tags],
      },
    ];
    return normalizeMixtureComponents(raw);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const [studies, setStudies] = useState<Module6Study[]>(() => {
    if (savedM6?.studies?.length) return savedM6.studies;
    const init = runCompatibilityStudy({
      cs_id: 'CS-1',
      label: 'Baseline Screening Mixture',
      components: initialComponents,
      condition: DEFAULT_CONDITION,
      analytical: DEFAULT_ANALYTICAL,
    });
    return [init];
  });
  const [activeCsId, setActiveCsId] = useState<string>(savedM6?.active_cs_id || studies[0]?.cs_id || 'CS-1');
  const [lockedCsId, setLockedCsId] = useState<string | undefined>(savedM6?.locked_cs_id);

  const activeStudy = useMemo(
    () => studies.find((s) => s.cs_id === activeCsId) || studies[0],
    [studies, activeCsId]
  );

  // Draft builder state synced to active study
  const [studyLabel, setStudyLabel] = useState(activeStudy?.label || 'Mixture Study');
  const [components, setComponents] = useState<CompatComponent[]>(activeStudy?.components || initialComponents);
  const [condition, setCondition] = useState<CompatConditionConfig>(activeStudy?.condition || DEFAULT_CONDITION);
  const [analytical, setAnalytical] = useState<CompatAnalyticalInputs>(activeStudy?.analytical || DEFAULT_ANALYTICAL);

  const [step, setStep] = useState<M6Step>('mixture');
  const [tab, setTab] = useState<M6Tab>('score');
  const [banner, setBanner] = useState<string | null>(null);

  // Add component controls
  const [query, setQuery] = useState('');
  const [newRole, setNewRole] = useState<CompatComponentRole>('EXCIPIENT');
  const [newAmount, setNewAmount] = useState<number>(100);
  const [newUnit, setNewUnit] = useState<CompatUnit>('mg');
  const [searching, setSearching] = useState(false);
  const [hits, setHits] = useState<LiveSolubilityCompoundHit[]>([]);
  const [libPickId, setLibPickId] = useState(COMPAT_LIBRARY[1].id);

  const normalizedDraft = useMemo(() => normalizeMixtureComponents(components), [components]);

  const persistStudies = (nextStudies: Module6Study[], nextActive: string, nextLocked?: string) => {
    const chosen = nextStudies.find((s) => s.cs_id === nextActive) || nextStudies[0];
    setStudies(nextStudies);
    setActiveCsId(nextActive);
    if (nextLocked !== undefined) setLockedCsId(nextLocked);
    updateLedger((prev) => ({
      ...prev,
      m6: chosen ? toLegacyCompatibilityRows(chosen) : prev.m6,
      module6_assessment: {
        studies: nextStudies,
        active_cs_id: nextActive,
        locked_cs_id: nextLocked !== undefined ? nextLocked : prev.module6_assessment?.locked_cs_id,
      },
      updated_at: new Date().toISOString(),
    }));
  };

  const loadStudyIntoEditor = (s: Module6Study) => {
    setActiveCsId(s.cs_id);
    setStudyLabel(s.label);
    setComponents(s.components);
    setCondition(s.condition);
    setAnalytical(s.analytical);
    setBanner(`Loaded ${s.cs_id} — ${s.label} (${s.components.length} components, ${s.verdict}).`);
  };

  const handleRunAndSave = (asNew = false) => {
    let targetId = activeCsId;
    if (asNew) {
      const nums = studies.map((s) => Number(s.cs_id.replace('CS-', '')) || 0);
      targetId = `CS-${Math.max(0, ...nums) + 1}`;
    }
    const result = runCompatibilityStudy({
      cs_id: targetId,
      label: studyLabel.trim() || `Study ${targetId}`,
      components,
      condition,
      analytical,
      locked: targetId === lockedCsId,
    });
    const exists = studies.some((s) => s.cs_id === targetId);
    const nextStudies = exists ? studies.map((s) => (s.cs_id === targetId ? result : s)) : [...studies, result];
    persistStudies(nextStudies, targetId);
    setBanner(
      result.verdict === 'INVALID_OUT_OF_SCOPE'
        ? `${targetId} blocked by Safety/Refusal Gate (${result.refusalReasons.length} issue(s)).`
        : `Saved ${targetId}: Compatibility Index ${result.compatibilityScore}/100 (${result.verdict}).`
    );
    setTab('score');
  };

  const handleLock = () => {
    if (!activeStudy) return;
    if (activeStudy.verdict === 'INVALID_OUT_OF_SCOPE') {
      setBanner('Cannot lock an Out-of-Scope / Invalid study. Fix validation issues and re-run first.');
      return;
    }
    const next = studies.map((s) => ({ ...s, locked_for_downstream: s.cs_id === activeStudy.cs_id }));
    persistStudies(next, activeStudy.cs_id, activeStudy.cs_id);
    setBanner(`Locked ${activeStudy.cs_id} for downstream Modules 7–19.`);
  };

  const handleClone = () => {
    const nums = studies.map((s) => Number(s.cs_id.replace('CS-', '')) || 0);
    const nextId = `CS-${Math.max(0, ...nums) + 1}`;
    const clone = runCompatibilityStudy({
      cs_id: nextId,
      label: `${studyLabel} (Clone)`,
      components,
      condition,
      analytical,
    });
    persistStudies([...studies, clone], nextId);
    setStudyLabel(clone.label);
    setBanner(`Cloned current mixture as ${nextId}.`);
  };

  const handleSearchAdd = async () => {
    const q = query.trim();
    if (!q) return;
    // Check M2 ID directly first
    const m2Hit = m2List.find((m) => m.mol_id.toLowerCase() === q.toLowerCase());
    if (m2Hit) {
      addM2Component(m2Hit);
      setQuery('');
      return;
    }
    setSearching(true);
    setHits([]);
    try {
      const res = await resolveCompoundForSolubility(q);
      if (res.length === 0) {
        setBanner(`No live PubChem/ChEMBL match for "${q}" — pick from the library or paste a SMILES string.`);
        return;
      }
      setHits(res);
    } finally {
      setSearching(false);
    }
  };

  const addLiveHit = (h: LiveSolubilityCompoundHit) => {
    const cmp: CompatComponent = {
      id: `cmp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
      name: h.name,
      role: newRole,
      source: h.source,
      sourceId: h.sourceId,
      smiles: h.smiles,
      amount: newAmount,
      unit: newUnit,
      massMg: compatUnitToMg(newAmount, newUnit, 1.0),
      wtPct: 0,
      molesMmol: 0,
      mw: h.mw || 200,
      clogp: h.logP ?? 1.5,
      meltingPointC: 150,
      ph: h.ionizableGuess === 'WEAK_ACID' ? 4.5 : h.ionizableGuess === 'WEAK_BASE' ? 8.2 : 7.0,
      densityGml: 1.15,
      functionalGroups: detectFunctionalGroups(h.name, h.smiles),
    };
    setComponents((prev) => [...prev, cmp]);
    setHits([]);
    setQuery('');
    setBanner(`Added "${h.name}" (${newAmount} ${newUnit}, ${h.source}) to mixture.`);
  };

  const addM2Component = (m: (typeof m2List)[number]) => {
    const name = m.identity?.common_name || m.identity?.iupac_name || m.mol_id;
    const smi = m.identity?.canonical_smiles || '';
    const cmp: CompatComponent = {
      id: `cmp-m2-${m.mol_id}-${Date.now().toString(36).slice(-3)}`,
      name,
      role: m.role_classification === 'EXCIPIENT' ? 'EXCIPIENT' : m.role_classification === 'COFORMER' ? 'COFORMER' : 'API',
      source: 'MODULE_2',
      sourceId: m.mol_id,
      smiles: smi,
      amount: newAmount,
      unit: newUnit,
      massMg: compatUnitToMg(newAmount, newUnit, 1.2),
      wtPct: 0,
      molesMmol: 0,
      mw: m.props?.mw || 250,
      clogp: m.props?.clogp ?? 1.5,
      meltingPointC: 170,
      ph: 6.5,
      densityGml: 1.2,
      functionalGroups: detectFunctionalGroups(name, smi),
    };
    setComponents((prev) => [...prev, cmp]);
    setBanner(`Added Module 2 ligand "${name}" (${m.mol_id}) to mixture.`);
  };

  const addLibraryComponent = () => {
    const item = COMPAT_LIBRARY.find((x) => x.id === libPickId) || COMPAT_LIBRARY[0];
    const cmp: CompatComponent = {
      id: `cmp-lib-${item.id}-${Date.now().toString(36).slice(-3)}`,
      name: item.name,
      role: item.role,
      source: 'LIBRARY',
      sourceId: item.id,
      smiles: item.smiles,
      amount: newAmount,
      unit: newUnit,
      massMg: compatUnitToMg(newAmount, newUnit, item.densityGml),
      wtPct: 0,
      molesMmol: 0,
      mw: item.mw,
      clogp: item.clogp,
      meltingPointC: item.meltingPointC,
      ph: item.ph,
      densityGml: item.densityGml,
      functionalGroups: [...item.tags],
    };
    setComponents((prev) => [...prev, cmp]);
    setBanner(`Added "${item.name}" (${newAmount} ${newUnit}) to mixture.`);
  };

  const applyTierPreset = (tier: CompatConditionTier) => {
    const d = CONDITION_TIER_PRESETS[tier].defaults;
    setCondition((prev) => ({
      ...prev,
      tier,
      tempC: d.tempC !== undefined ? d.tempC : prev.tempC,
      rhPct: d.rhPct !== undefined ? d.rhPct : prev.rhPct,
      ph: d.ph !== undefined ? d.ph : prev.ph,
      contactTimeDays: d.contactTimeDays !== undefined ? d.contactTimeDays : prev.contactTimeDays,
      shearRpm: d.shearRpm !== undefined ? d.shearRpm : prev.shearRpm,
      uvExposure: d.uvExposure ?? prev.uvExposure,
      peroxideSpike: d.peroxideSpike ?? prev.peroxideSpike,
      metalSpike: d.metalSpike ?? prev.metalSpike,
      blankCalibrated: d.blankCalibrated ?? prev.blankCalibrated,
      siteVerified: d.siteVerified ?? prev.siteVerified,
    }));
  };

  const handleExportPdf = () => {
    persistStudies(studies, activeCsId);
    exportAcademicResultPDF(ledger);
  };

  const verdictColor =
    activeStudy.verdict === 'COMPATIBLE'
      ? 'text-emerald-300 border-emerald-500/50 bg-emerald-950/30'
      : activeStudy.verdict === 'CAUTION'
      ? 'text-amber-300 border-amber-500/50 bg-amber-950/30'
      : 'text-rose-300 border-rose-500/50 bg-rose-950/30';

  const domains: Array<{ label: string; value: number }> = [
    { label: 'Physicochem.', value: activeStudy.domainScores.physicochemical },
    { label: 'Mol. Chem.', value: activeStudy.domainScores.molecularChemistry },
    { label: 'Thermo/DSC', value: activeStudy.domainScores.thermodynamics },
    { label: 'Process/Env', value: activeStudy.domainScores.processEnvironment },
    { label: 'Analytical', value: activeStudy.domainScores.analyticalScreening },
    { label: 'Bio-Perf.', value: activeStudy.domainScores.biologicalPerformance },
  ];

  return (
    <div className="bench-module-surface text-[#e4ebf2] text-[10px] space-y-2" data-module="06">
      {/* Telemetry Strip */}
      <div className="ws-panel px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-2 font-mono text-[9px]">
        <div className="flex flex-wrap items-center gap-2">
          <span className="px-1.5 py-0.5 border border-[#F5A623]/60 text-[#F5A623] font-bold">06/19</span>
          <span className="text-[#e4ebf2] font-semibold">COMPATIBILITY STUDIES WORKBENCH</span>
          <span className="text-[#788b9e]">{manualId} · {ledger.experiment_id}</span>
          <span className="px-1.5 py-0.5 border border-[#2a3b4c] text-cyan-300">ACTIVE: {activeStudy.cs_id}</span>
          <span className="px-1.5 py-0.5 border border-[#2a3b4c] text-[#b4c4d4]">{activeStudy.condition.tier}</span>
          <span className="px-1.5 py-0.5 border border-amber-500/40 text-amber-300 text-[8px]">{activeStudy.provenance}</span>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleExportPdf}
            title="Export complete academic Result PDF including Module 6 compatibility, FTIR & DSC"
            className="px-2 py-1 border border-[#2d4052] bg-[#0e1620] hover:border-[#F5A623] text-[#c7d4e2] flex items-center gap-1 text-[8.5px]"
          >
            <FileDown className="w-3 h-3" /> Result PDF
          </button>
          <button
            type="button"
            onClick={handleLock}
            title="Lock the active CS-k study for downstream Modules 7–19"
            className="px-2.5 py-1 bg-[#F5A623] text-[#101316] font-bold border border-[#f9c870] flex items-center gap-1 text-[8.5px]"
          >
            <Lock className="w-3 h-3" /> {lockedCsId === activeStudy.cs_id ? `Locked ${activeStudy.cs_id}` : `Lock ${activeStudy.cs_id}`}
          </button>
        </div>
      </div>

      {/* Saved CS-k Strip */}
      <div className="ws-panel px-2.5 py-1.5 flex flex-wrap items-center gap-1.5 font-mono text-[8.5px]">
        <span className="text-[#788b9e] mr-1 uppercase">Saved Studies:</span>
        {studies.map((s) => (
          <button
            key={s.cs_id}
            type="button"
            onClick={() => loadStudyIntoEditor(s)}
            className={`px-2 py-0.5 border flex items-center gap-1 ${
              s.cs_id === activeCsId
                ? 'border-[#F5A623] bg-[#F5A623]/15 text-[#F5A623] font-bold'
                : 'border-[#263340] bg-[#0a1016] text-[#c7d4e2] hover:border-[#F5A623]/60'
            }`}
          >
            <span>{s.cs_id}</span>
            <span className="opacity-70">({s.verdict === 'INVALID_OUT_OF_SCOPE' ? 'INV' : s.compatibilityScore})</span>
            {lockedCsId === s.cs_id && <Lock className="w-2.5 h-2.5 text-emerald-300" />}
          </button>
        ))}
        <button
          type="button"
          onClick={() => handleRunAndSave(true)}
          title="Run current mixture and save as a new CS-k study"
          className="px-2 py-0.5 border border-cyan-500/50 text-cyan-300 hover:bg-cyan-950/30 flex items-center gap-1"
        >
          <Plus className="w-2.5 h-2.5" /> Save New CS-k
        </button>
        <button
          type="button"
          onClick={handleClone}
          title="Clone active study into a new CS-k snapshot"
          className="px-2 py-0.5 border border-[#2d4052] text-[#b4c4d4] hover:border-[#F5A623] flex items-center gap-1"
        >
          <Copy className="w-2.5 h-2.5" /> Clone
        </button>
      </div>

      {banner && (
        <div className="px-2.5 py-1.5 border border-[#F5A623]/40 bg-[#0B2A30] text-[#d6edf2] font-mono text-[8.5px] flex items-center justify-between gap-2">
          <span>{banner}</span>
          <button type="button" onClick={() => setBanner(null)} className="text-[#788b9e] hover:text-white">×</button>
        </div>
      )}

      {/* Main 2-Column Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-2.5">
        {/* LEFT: 3-Step Guided Builder */}
        <div className="lg:col-span-5 space-y-2 font-mono">
          {/* Stepper Pills */}
          <div className="grid grid-cols-3 gap-1">
            {(
              [
                ['mixture', `1. Mixture (${normalizedDraft.length})`],
                ['condition', `2. Condition`],
                ['analytical', `3. Analytical & Run`],
              ] as Array<[M6Step, string]>
            ).map(([id, lbl]) => (
              <button
                key={id}
                type="button"
                onClick={() => setStep(id)}
                className={`px-1.5 py-1.5 text-[8.5px] border font-semibold ${
                  step === id
                    ? 'border-[#F5A623] bg-[#F5A623] text-[#101316]'
                    : 'border-[#263340] bg-[#0b131b] text-[#b4c4d4] hover:border-[#F5A623]/60'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>

          <div className="ws-panel p-2.5 space-y-2.5">
            <div>
              <label className="text-[8px] text-[#788b9e] block mb-0.5">STUDY LABEL ({activeCsId})</label>
              <input
                type="text"
                value={studyLabel}
                onChange={(e) => setStudyLabel(e.target.value)}
                className="w-full px-2 py-1 bg-[#0a0f14] border border-[#263340] text-[#e4ebf2] text-[9px] focus:border-[#F5A623] focus:outline-none"
              />
            </div>

            {step === 'mixture' && (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[8.5px] text-[#F5A623] font-bold uppercase">Add Samples to Mixture</span>
                  {isSmilesQuery(query) && (
                    <span className="px-1 py-0.5 text-[7px] border border-[#F5A623]/60 text-[#F5A623]">SMILES DETECTED</span>
                  )}
                </div>

                {/* Amount + Unit + Role */}
                <div className="grid grid-cols-3 gap-1">
                  <div>
                    <label className="text-[7.5px] text-[#788b9e] block">AMOUNT</label>
                    <input
                      type="number"
                      min={0}
                      step="any"
                      value={newAmount}
                      onChange={(e) => setNewAmount(Number(e.target.value))}
                      className="w-full px-1.5 py-1 bg-[#0a0f14] border border-[#263340] text-[#e4ebf2] text-[9px]"
                    />
                  </div>
                  <div>
                    <label className="text-[7.5px] text-[#788b9e] block">UNIT</label>
                    <select
                      value={newUnit}
                      onChange={(e) => setNewUnit(e.target.value as CompatUnit)}
                      className="w-full px-1 py-1 bg-[#0a0f14] border border-[#263340] text-[#F5A623] text-[9px]"
                    >
                      {COMPAT_UNITS.map((u) => <option key={u} value={u}>{u}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="text-[7.5px] text-[#788b9e] block">ROLE</label>
                    <select
                      value={newRole}
                      onChange={(e) => setNewRole(e.target.value as CompatComponentRole)}
                      className="w-full px-1 py-1 bg-[#0a0f14] border border-[#263340] text-[#e4ebf2] text-[9px]"
                    >
                      {(['API', 'EXCIPIENT', 'SOLVENT', 'SOLUTE', 'NANOCARRIER', 'COFORMER', 'BUFFER'] as CompatComponentRole[]).map((r) => (
                        <option key={r} value={r}>{r}</option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Live Search / Paste SMILES */}
                <div className="flex gap-1">
                  <input
                    type="text"
                    placeholder="API name, paste SMILES, or L-1…"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleSearchAdd()}
                    className="flex-1 min-w-0 px-2 py-1 bg-[#0a0f14] border border-[#263340] text-[#e4ebf2] text-[9px] focus:border-[#F5A623] focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={searching}
                    onClick={handleSearchAdd}
                    className="px-2 py-1 bg-[#F5A623] text-[#101316] font-bold text-[8.5px] flex items-center gap-1 disabled:opacity-50"
                  >
                    <Search className="w-3 h-3" /> {searching ? '…' : 'Find'}
                  </button>
                </div>

                {hits.length > 0 && (
                  <div className="max-h-[110px] overflow-y-auto border border-cyan-500/35 bg-[#070e14] p-1 space-y-1">
                    {hits.map((h) => (
                      <button
                        key={h.id}
                        type="button"
                        onClick={() => addLiveHit(h)}
                        className="w-full text-left px-1.5 py-1 border border-[#223240] hover:border-[#F5A623] flex items-center justify-between text-[8px]"
                      >
                        <span className="truncate">{h.name} · MW {h.mw}</span>
                        <span className="px-1 border border-emerald-500/40 text-emerald-300 text-[7px] shrink-0">{h.source}</span>
                      </button>
                    ))}
                  </div>
                )}

                {/* Quick Add from Module 2 */}
                {m2List.length > 0 && (
                  <div className="space-y-1">
                    <div className="text-[7.5px] text-[#788b9e] uppercase">1-Click Import from Module 2</div>
                    <div className="flex flex-wrap gap-1">
                      {m2List.map((m) => (
                        <button
                          key={m.mol_id}
                          type="button"
                          onClick={() => addM2Component(m)}
                          className="px-1.5 py-0.5 border border-[#2d4052] bg-[#0b131b] hover:border-[#F5A623] text-[7.5px] text-[#c7d4e2]"
                        >
                          + {m.mol_id} {m.identity?.common_name?.slice(0, 14) || ''}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Excipient / Solvent Quick Library */}
                <div className="flex gap-1">
                  <select
                    value={libPickId}
                    onChange={(e) => setLibPickId(e.target.value)}
                    className="flex-1 min-w-0 px-1.5 py-1 bg-[#0a0f14] border border-[#263340] text-[#e4ebf2] text-[8.5px]"
                  >
                    {COMPAT_LIBRARY.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.name} ({item.role})
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={addLibraryComponent}
                    className="px-2 py-1 border border-cyan-500/50 text-cyan-300 hover:bg-cyan-950/30 text-[8.5px] shrink-0"
                  >
                    + Add
                  </button>
                </div>

                {/* Mixture Table */}
                <div className="border border-[#223240] bg-[#070e14] max-h-[210px] overflow-y-auto">
                  <table className="w-full text-left text-[8px]">
                    <thead className="bg-[#0e1620] text-[#788b9e] sticky top-0">
                      <tr>
                        <th className="p-1">Component</th>
                        <th className="p-1">Role</th>
                        <th className="p-1 text-right">Amt</th>
                        <th className="p-1 text-right">w/w%</th>
                        <th className="p-1 text-right">mmol</th>
                        <th className="p-1"></th>
                      </tr>
                    </thead>
                    <tbody>
                      {normalizedDraft.map((c) => (
                        <tr key={c.id} className="border-t border-[#1b2733]">
                          <td className="p-1 text-[#e4ebf2] truncate max-w-[110px]" title={`${c.name}\nGroups: ${c.functionalGroups.join(', ') || 'none'}`}>
                            {c.name}
                          </td>
                          <td className="p-1 text-cyan-300 text-[7px]">{c.role}</td>
                          <td className="p-1 text-right">{c.amount}{c.unit}</td>
                          <td className="p-1 text-right text-[#F5A623]">{c.wtPct.toFixed(1)}%</td>
                          <td className="p-1 text-right text-[#9eb0c2]">{c.molesMmol.toFixed(3)}</td>
                          <td className="p-1 text-right">
                            <button
                              type="button"
                              onClick={() => setComponents((prev) => prev.filter((x) => x.id !== c.id))}
                              className="text-[#788b9e] hover:text-rose-400"
                              title="Remove component"
                            >
                              <Trash2 className="w-2.5 h-2.5" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => setStep('condition')}
                    className="px-2.5 py-1 bg-[#F5A623] text-[#101316] font-bold text-[8.5px]"
                  >
                    Next: Condition Tier →
                  </button>
                </div>
              </div>
            )}

            {step === 'condition' && (
              <div className="space-y-2">
                <div className="text-[8.5px] text-[#F5A623] font-bold uppercase">Select Condition Tier</div>
                <div className="space-y-1">
                  {(['NOMINAL', 'ELEVATED', 'ACCELERATED', 'OUT_OF_SCOPE'] as CompatConditionTier[]).map((t) => {
                    const p = CONDITION_TIER_PRESETS[t];
                    const active = condition.tier === t;
                    return (
                      <button
                        key={t}
                        type="button"
                        onClick={() => applyTierPreset(t)}
                        className={`w-full text-left p-1.5 border text-[8px] ${
                          active
                            ? t === 'OUT_OF_SCOPE'
                              ? 'border-rose-500 bg-rose-950/35 text-rose-200'
                              : 'border-[#F5A623] bg-[#F5A623]/12 text-[#e4ebf2]'
                            : 'border-[#263340] bg-[#0a1016] text-[#9eb0c2] hover:border-[#F5A623]/60'
                        }`}
                      >
                        <div className="flex items-center justify-between font-bold">
                          <span>{p.label}</span>
                          <span className="text-[7px] opacity-80">{p.badge}</span>
                        </div>
                        <div className="text-[7.5px] opacity-75 mt-0.5">{p.desc}</div>
                      </button>
                    );
                  })}
                </div>

                <div className="grid grid-cols-2 gap-1.5">
                  <div>
                    <label className="text-[7.5px] text-[#788b9e] block">TEMP (°C)</label>
                    <input
                      type="number"
                      value={condition.tempC ?? ''}
                      placeholder="Missing = Refusal"
                      onChange={(e) => setCondition((p) => ({ ...p, tempC: e.target.value === '' ? null : Number(e.target.value) }))}
                      className="w-full px-1.5 py-1 bg-[#0a0f14] border border-[#263340] text-[#e4ebf2] text-[9px]"
                    />
                  </div>
                  <div>
                    <label className="text-[7.5px] text-[#788b9e] block">RH (%)</label>
                    <input
                      type="number"
                      value={condition.rhPct ?? ''}
                      onChange={(e) => setCondition((p) => ({ ...p, rhPct: e.target.value === '' ? null : Number(e.target.value) }))}
                      className="w-full px-1.5 py-1 bg-[#0a0f14] border border-[#263340] text-[#e4ebf2] text-[9px]"
                    />
                  </div>
                  <div>
                    <label className="text-[7.5px] text-[#788b9e] block">MEDIUM pH</label>
                    <input
                      type="number"
                      step="0.1"
                      value={condition.ph ?? ''}
                      onChange={(e) => setCondition((p) => ({ ...p, ph: e.target.value === '' ? null : Number(e.target.value) }))}
                      className="w-full px-1.5 py-1 bg-[#0a0f14] border border-[#263340] text-[#e4ebf2] text-[9px]"
                    />
                  </div>
                  <div>
                    <label className="text-[7.5px] text-[#788b9e] block">CONTACT TIME (days)</label>
                    <input
                      type="number"
                      value={condition.contactTimeDays}
                      onChange={(e) => setCondition((p) => ({ ...p, contactTimeDays: Number(e.target.value) }))}
                      className="w-full px-1.5 py-1 bg-[#0a0f14] border border-[#263340] text-[#e4ebf2] text-[9px]"
                    />
                  </div>
                  <div className="col-span-2">
                    <label className="text-[7.5px] text-[#788b9e] block">SHEAR / MIXING (RPM)</label>
                    <input
                      type="number"
                      value={condition.shearRpm}
                      onChange={(e) => setCondition((p) => ({ ...p, shearRpm: Number(e.target.value) }))}
                      className="w-full px-1.5 py-1 bg-[#0a0f14] border border-[#263340] text-[#e4ebf2] text-[9px]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-1 text-[8px]">
                  {[
                    ['uvExposure', 'UV / Photostress'],
                    ['peroxideSpike', 'Peroxide Spike'],
                    ['metalSpike', 'Metal Ion Spike'],
                    ['blankCalibrated', 'Blank Calibrated'],
                    ['siteVerified', 'Metadata Verified'],
                  ].map(([key, label]) => (
                    <label key={key} className="flex items-center gap-1.5 px-1.5 py-1 border border-[#223240] bg-[#0a1016] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(condition[key as keyof CompatConditionConfig])}
                        onChange={(e) => setCondition((p) => ({ ...p, [key]: e.target.checked }))}
                      />
                      <span>{label}</span>
                    </label>
                  ))}
                </div>

                <div className="flex justify-between">
                  <button type="button" onClick={() => setStep('mixture')} className="px-2 py-1 border border-[#263340] text-[#b4c4d4] text-[8.5px]">← Prev</button>
                  <button type="button" onClick={() => setStep('analytical')} className="px-2.5 py-1 bg-[#F5A623] text-[#101316] font-bold text-[8.5px]">Next: Analytical →</button>
                </div>
              </div>
            )}

            {step === 'analytical' && (
              <div className="space-y-2">
                <div className="text-[8.5px] text-[#F5A623] font-bold uppercase">Optional Wet-Lab Inputs &amp; Run</div>
                <div className="grid grid-cols-2 gap-1.5">
                  <div>
                    <label className="text-[7.5px] text-[#788b9e] block">HPLC RETENTION (%)</label>
                    <input
                      type="number"
                      step="0.1"
                      placeholder="Auto if blank"
                      value={analytical.hplcRetentionPct ?? ''}
                      onChange={(e) => setAnalytical((p) => ({ ...p, hplcRetentionPct: e.target.value === '' ? null : Number(e.target.value) }))}
                      className="w-full px-1.5 py-1 bg-[#0a0f14] border border-[#263340] text-[#e4ebf2] text-[9px]"
                    />
                  </div>
                  <div>
                    <label className="text-[7.5px] text-[#788b9e] block">LC-MS DEGRADANT (%)</label>
                    <input
                      type="number"
                      step="0.1"
                      placeholder="Optional"
                      value={analytical.lcmsDegradantPct ?? ''}
                      onChange={(e) => setAnalytical((p) => ({ ...p, lcmsDegradantPct: e.target.value === '' ? null : Number(e.target.value) }))}
                      className="w-full px-1.5 py-1 bg-[#0a0f14] border border-[#263340] text-[#e4ebf2] text-[9px]"
                    />
                  </div>
                  <div>
                    <label className="text-[7.5px] text-[#788b9e] block">DSC ΔTm OBSERVED (°C)</label>
                    <input
                      type="number"
                      step="0.5"
                      placeholder="Auto if blank"
                      value={analytical.dscObservedShiftC ?? ''}
                      onChange={(e) => setAnalytical((p) => ({ ...p, dscObservedShiftC: e.target.value === '' ? null : Number(e.target.value) }))}
                      className="w-full px-1.5 py-1 bg-[#0a0f14] border border-[#263340] text-[#e4ebf2] text-[9px]"
                    />
                  </div>
                  <div>
                    <label className="text-[7.5px] text-[#788b9e] block">PXRD OBSERVATION</label>
                    <input
                      type="text"
                      placeholder="e.g. peaks retained"
                      value={analytical.pxrdObservation}
                      onChange={(e) => setAnalytical((p) => ({ ...p, pxrdObservation: e.target.value }))}
                      className="w-full px-1.5 py-1 bg-[#0a0f14] border border-[#263340] text-[#e4ebf2] text-[9px]"
                    />
                  </div>
                </div>
                <div>
                  <label className="text-[7.5px] text-[#788b9e] block">FTIR / BIO-PERFORMANCE NOTE</label>
                  <textarea
                    rows={2}
                    placeholder="Optional observed band shift or biological assay note…"
                    value={analytical.bioPerformanceNote}
                    onChange={(e) => setAnalytical((p) => ({ ...p, bioPerformanceNote: e.target.value }))}
                    className="w-full px-1.5 py-1 bg-[#0a0f14] border border-[#263340] text-[#e4ebf2] text-[8.5px]"
                  />
                </div>
                <div className="flex items-center justify-between gap-1.5 pt-1">
                  <button type="button" onClick={() => setStep('condition')} className="px-2 py-1 border border-[#263340] text-[#b4c4d4] text-[8.5px]">← Prev</button>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleRunAndSave(false)}
                      className="px-2.5 py-1.5 bg-[#F5A623] text-[#101316] font-bold text-[8.5px] flex items-center gap-1"
                    >
                      <FlaskConical className="w-3 h-3" /> Start &amp; Update {activeCsId}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRunAndSave(true)}
                      className="px-2 py-1.5 border border-cyan-500/50 text-cyan-300 text-[8.5px]"
                    >
                      + Save New CS-k
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* RIGHT: Phosphor-Slate Summary + 7-Tab Inspector */}
        <div className="lg:col-span-7 space-y-2 font-mono">
          {/* Pinned #0B2A30 Summary Readout */}
          <div className="p-2.5 border border-[#1d545e] bg-[#0B2A30] grid grid-cols-2 sm:grid-cols-4 gap-2">
            <div>
              <div className="text-[7.5px] text-[#83bcc6]">COMPATIBILITY INDEX</div>
              <div className="text-[16px] font-bold text-[#F5A623] leading-tight">
                {activeStudy.verdict === 'INVALID_OUT_OF_SCOPE'
                  ? 'HALT'
                  : `${activeStudy.compatibilityScore} ± ${activeStudy.scoreUncertainty}/100`}
              </div>
              <span className={`inline-block mt-0.5 px-1.5 py-0.5 text-[7px] border font-bold ${verdictColor}`}>
                {activeStudy.verdict}
              </span>
            </div>
            <div>
              <div className="text-[7.5px] text-[#83bcc6]">PAIRS / HIGH RISK</div>
              <div className="text-[14px] font-bold text-[#e4ebf2]">{activeStudy.pairwise.length} pairs</div>
              <div className="text-[7.5px] text-rose-300">
                {activeStudy.pairwise.filter((p) => p.severity === 'INCOMPATIBLE' || p.severity === 'SEVERE').length} flagged
              </div>
            </div>
            <div>
              <div className="text-[7.5px] text-[#83bcc6]">EST. ASSAY / t₉₀ (25 °C)</div>
              <div className="text-[14px] font-bold text-cyan-300">{activeStudy.stats.predictedAssayRetentionPct}%</div>
              <div className="text-[7px] text-[#9ecdd6]">
                t₉₀ {activeStudy.stats.shelfLife25CLowDays}–{activeStudy.stats.shelfLife25CHighDays} d ({activeStudy.stats.arrheniusMode === 'MEASURED_OLS' ? 'OLS' : 'proxy'})
              </div>
            </div>
            <div>
              <div className="text-[7.5px] text-[#83bcc6]">CONFIDENCE TIER</div>
              <div className={`text-[10px] font-bold mt-0.5 ${
                activeStudy.confidenceTier === 'CALIBRATED' ? 'text-emerald-300' :
                activeStudy.confidenceTier === 'MODERATE' ? 'text-cyan-300' : 'text-amber-300'
              }`}>
                {activeStudy.confidenceTier}
              </div>
              <div className="text-[7px] text-[#9ecdd6]">SvL ΔTm: {activeStudy.eutecticDeltaTmC} °C</div>
            </div>
          </div>

          {activeStudy.verdict === 'INVALID_OUT_OF_SCOPE' && (
            <div className="p-2.5 border border-rose-500/60 bg-rose-950/35 text-rose-200 space-y-1 text-[8.5px]">
              <div className="flex items-center gap-1.5 font-bold">
                <ShieldAlert className="w-4 h-4" /> REFUSAL / OUT-OF-SCOPE SAFETY GATE TRIGGERED
              </div>
              <ul className="list-disc pl-4 space-y-0.5">
                {activeStudy.refusalReasons.map((r, i) => <li key={i}>{r}</li>)}
              </ul>
            </div>
          )}

          {/* 7-Tab Switcher */}
          <div className="flex flex-wrap gap-1">
            {(
              [
                ['score', 'Score & Web'],
                ['pairwise', 'Pairwise Matrix'],
                ['ftir', 'FTIR & Table'],
                ['dsc', 'DSC & Table'],
                ['stats', 'Stats & Linearity'],
                ['compare', `Compare (${studies.length})`],
                ['conclusion', 'Conclusion'],
              ] as Array<[M6Tab, string]>
            ).map(([id, lbl]) => (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`px-2 py-1 text-[8.5px] border ${
                  tab === id
                    ? 'border-[#F5A623] bg-[#F5A623]/15 text-[#F5A623] font-bold'
                    : 'border-[#263340] bg-[#0a1016] text-[#9eb0c2] hover:border-[#F5A623]/60'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>

          {/* TAB 1: Score & Radar/Web Diagram */}
          {tab === 'score' && (
            <div className="ws-panel p-2.5 grid grid-cols-1 md:grid-cols-2 gap-3 items-center">
              <svg viewBox="0 0 260 220" className="w-full max-w-[260px] mx-auto bg-[#0a1016] border border-[#223240]">
                {(() => {
                  const cx = 130;
                  const cy = 110;
                  const R = 74;
                  const n = domains.length;
                  const pt = (i: number, frac: number) => {
                    const ang = (-Math.PI / 2) + (i * 2 * Math.PI) / n;
                    return [cx + Math.cos(ang) * R * frac, cy + Math.sin(ang) * R * frac];
                  };
                  const poly = (vals: number[]) =>
                    vals.map((v, i) => pt(i, Math.max(0.05, v / 100)).map((x) => x.toFixed(1)).join(',')).join(' ');
                  return (
                    <>
                      {[0.25, 0.5, 0.75, 1.0].map((lvl) => (
                        <polygon key={lvl} points={poly(domains.map(() => lvl * 100))} fill="none" stroke="#1f2f3d" strokeWidth="0.8" />
                      ))}
                      {domains.map((d, i) => {
                        const [x, y] = pt(i, 1.0);
                        const [lx, ly] = pt(i, 1.24);
                        return (
                          <g key={d.label}>
                            <line x1={cx} y1={cy} x2={x} y2={y} stroke="#233444" strokeWidth="0.8" />
                            <text x={lx} y={ly + 3} fontSize="7.5" fill="#9eb0c2" textAnchor="middle">{d.label}</text>
                          </g>
                        );
                      })}
                      <polygon
                        points={poly(domains.map((d) => d.value))}
                        fill="rgba(245,166,35,0.22)"
                        stroke="#F5A623"
                        strokeWidth="1.8"
                      />
                      {domains.map((d, i) => {
                        const [x, y] = pt(i, Math.max(0.05, d.value / 100));
                        return <circle key={d.label} cx={x} cy={y} r="3" fill="#38bdf8" />;
                      })}
                    </>
                  );
                })()}
              </svg>

              <div className="space-y-1.5">
                <div className="text-[9px] text-[#F5A623] font-bold uppercase">Multi-Domain Compatibility Breakdown</div>
                {domains.map((d) => (
                  <div key={d.label} className="space-y-0.5">
                    <div className="flex justify-between text-[8px]">
                      <span className="text-[#c7d4e2]">{d.label}</span>
                      <span className={d.value >= 75 ? 'text-emerald-300' : d.value >= 50 ? 'text-amber-300' : 'text-rose-300'}>{d.value}/100</span>
                    </div>
                    <div className="h-2 bg-[#0a1016] border border-[#223240]">
                      <div
                        className={`h-full ${d.value >= 75 ? 'bg-emerald-500/80' : d.value >= 50 ? 'bg-[#F5A623]' : 'bg-rose-500/85'}`}
                        style={{ width: `${Math.max(2, d.value)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB 2: Pairwise Matrix */}
          {tab === 'pairwise' && (
            <div className="ws-panel p-2.5 space-y-2">
              <div className="text-[9px] text-[#F5A623] font-bold uppercase">Pairwise Reactive Interaction Matrix</div>
              <div className="space-y-1.5 max-h-[280px] overflow-y-auto">
                {activeStudy.pairwise.map((p) => (
                  <div key={`${p.aId}_${p.bId}`} className="p-2 border border-[#223240] bg-[#0a1016] space-y-1 text-[8px]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-[#e4ebf2]">{p.aName} ↔ {p.bName}</span>
                      <div className="flex items-center gap-1.5">
                        <span className="text-[#788b9e]">w={p.stoichWeight}</span>
                        <span className={`px-1.5 py-0.5 border text-[7px] font-bold ${
                          p.severity === 'SAFE' ? 'border-emerald-500/50 text-emerald-300' :
                          p.severity === 'MODERATE' ? 'border-amber-500/50 text-amber-300' :
                          'border-rose-500/50 text-rose-300'
                        }`}>
                          {p.severity} ({p.compatScore}/100)
                        </span>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {p.rulesTriggered.map((r) => (
                        <span key={r} className="px-1 py-0.5 bg-[#0e1620] border border-[#263340] text-cyan-300 text-[7px]">{r}</span>
                      ))}
                    </div>
                    <div className="text-[#b4c4d4]">{p.mechanism}</div>
                    <div className="text-emerald-300/90">Mitigation: {p.mitigation}</div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB 3: FTIR Spectrum + Wavenumber Table */}
          {tab === 'ftir' && (
            <div className="ws-panel p-2.5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[9px] text-[#F5A623] font-bold uppercase">Simulated ATR-FTIR Spectrum (4000 → 400 cm⁻¹)</span>
                <span className="text-[7px] px-1.5 py-0.5 border border-amber-500/40 text-amber-300">ESTIMATED / SIMULATED</span>
              </div>
              {activeStudy.ftirCurve.length > 0 && (
                <svg viewBox="0 0 500 140" className="w-full h-auto bg-[#0a1016] border border-[#223240]">
                  {(() => {
                    const xOf = (wn: number) => 38 + ((4000 - wn) / 3600) * 444;
                    const yOf = (t: number) => 112 - ((t - 0) / 105) * 96;
                    const idealPts = activeStudy.ftirCurve.map((p) => `${xOf(p.wavenumber).toFixed(1)},${yOf(p.idealT).toFixed(1)}`).join(' ');
                    const mixPts = activeStudy.ftirCurve.map((p) => `${xOf(p.wavenumber).toFixed(1)},${yOf(p.mixtureT).toFixed(1)}`).join(' ');
                    return (
                      <>
                        {[4000, 3500, 3000, 2500, 2000, 1500, 1000, 500].map((wn) => (
                          <g key={wn}>
                            <line x1={xOf(wn)} y1={14} x2={xOf(wn)} y2={112} stroke="#1a2632" strokeDasharray="2,2" />
                            <text x={xOf(wn)} y={125} fontSize="7.5" fill="#788b9e" textAnchor="middle">{wn}</text>
                          </g>
                        ))}
                        <polyline fill="none" stroke="#38bdf8" strokeWidth="1.2" strokeDasharray="3,2" points={idealPts} />
                        <polyline fill="none" stroke="#F5A623" strokeWidth="1.8" points={mixPts} />
                        <text x={482} y={24} fontSize="7" fill="#F5A623" textAnchor="end">— Mixture</text>
                        <text x={430} y={24} fontSize="7" fill="#38bdf8" textAnchor="end">-- Ideal</text>
                        <text x={32} y={20} fontSize="7" fill="#788b9e" textAnchor="end">100%T</text>
                        <text x={32} y={112} fontSize="7" fill="#788b9e" textAnchor="end">0%T</text>
                      </>
                    );
                  })()}
                </svg>
              )}
              <div className="max-h-[160px] overflow-y-auto border border-[#223240]">
                <table className="w-full text-left text-[7.5px]">
                  <thead className="bg-[#0e1620] text-[#788b9e] sticky top-0">
                    <tr>
                      <th className="p-1">cm⁻¹ (Ref→Mix)</th>
                      <th className="p-1">Component</th>
                      <th className="p-1">Bond / Group</th>
                      <th className="p-1">Status</th>
                      <th className="p-1">Interpretation</th>
                    </tr>
                  </thead>
                  <tbody>
                    {activeStudy.ftirTable.map((r, i) => (
                      <tr key={i} className="border-t border-[#1b2733]">
                        <td className="p-1 font-bold text-cyan-300">{r.wavenumberCm1 || '—'} → {r.shiftedWavenumberCm1}</td>
                        <td className="p-1 truncate max-w-[90px]">{r.componentName}</td>
                        <td className="p-1">{r.bondGroup}</td>
                        <td className={`p-1 font-bold ${r.status === 'UNCHANGED' ? 'text-emerald-300' : r.status === 'NEW_BAND' ? 'text-rose-300' : 'text-amber-300'}`}>{r.status}</td>
                        <td className="p-1 text-[#9eb0c2]">{r.interpretation}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 4: DSC Thermogram + Temperature Table */}
          {tab === 'dsc' && (
            <div className="ws-panel p-2.5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[9px] text-[#F5A623] font-bold uppercase">Simulated DSC Thermogram (25 → 300 °C · Endotherm ↓)</span>
                <span className="text-[7px] px-1.5 py-0.5 border border-amber-500/40 text-amber-300">ESTIMATED / SIMULATED</span>
              </div>
              {activeStudy.dscCurve.length > 0 && (
                <svg viewBox="0 0 500 140" className="w-full h-auto bg-[#0a1016] border border-[#223240]">
                  {(() => {
                    const vals = activeStudy.dscCurve.flatMap((p) => [p.idealHeatFlow, p.mixtureHeatFlow]);
                    const minV = Math.min(-4, ...vals);
                    const maxV = Math.max(2, ...vals);
                    const rng = Math.max(1, maxV - minV);
                    const xOf = (t: number) => 38 + ((t - 25) / 275) * 444;
                    const yOf = (v: number) => 112 - ((v - minV) / rng) * 94;
                    const idealPts = activeStudy.dscCurve.map((p) => `${xOf(p.tempC).toFixed(1)},${yOf(p.idealHeatFlow).toFixed(1)}`).join(' ');
                    const mixPts = activeStudy.dscCurve.map((p) => `${xOf(p.tempC).toFixed(1)},${yOf(p.mixtureHeatFlow).toFixed(1)}`).join(' ');
                    return (
                      <>
                        <line x1={38} y1={yOf(0)} x2={482} y2={yOf(0)} stroke="#283848" strokeDasharray="3,2" />
                        {[50, 100, 150, 200, 250, 300].map((t) => (
                          <g key={t}>
                            <line x1={xOf(t)} y1={14} x2={xOf(t)} y2={112} stroke="#1a2632" strokeDasharray="2,2" />
                            <text x={xOf(t)} y={125} fontSize="7.5" fill="#788b9e" textAnchor="middle">{t}°C</text>
                          </g>
                        ))}
                        <polyline fill="none" stroke="#38bdf8" strokeWidth="1.2" strokeDasharray="3,2" points={idealPts} />
                        <polyline fill="none" stroke="#F5A623" strokeWidth="1.8" points={mixPts} />
                        <text x={482} y={24} fontSize="7" fill="#F5A623" textAnchor="end">— Mixture</text>
                        <text x={430} y={24} fontSize="7" fill="#38bdf8" textAnchor="end">-- Ideal</text>
                        <text x={32} y={24} fontSize="7" fill="#788b9e" textAnchor="end">{maxV.toFixed(1)}</text>
                        <text x={32} y={110} fontSize="7" fill="#788b9e" textAnchor="end">{minV.toFixed(1)}</text>
                      </>
                    );
                  })()}
                </svg>
              )}
              <div className="max-h-[160px] overflow-y-auto border border-[#223240]">
                <table className="w-full text-left text-[7.5px]">
                  <thead className="bg-[#0e1620] text-[#788b9e] sticky top-0">
                    <tr>
                      <th className="p-1">Temp (°C)</th>
                      <th className="p-1 text-right">Ideal (mW)</th>
                      <th className="p-1 text-right">Mix (mW)</th>
                      <th className="p-1 text-right">Δ mW</th>
                      <th className="p-1">Event</th>
                      <th className="p-1">Interpretation</th>
                    </tr>
                  </thead>
                  <tbody>
                    {activeStudy.dscTable.map((r) => (
                      <tr key={r.tempC} className="border-t border-[#1b2733]">
                        <td className="p-1 font-bold text-cyan-300">{r.tempC} °C</td>
                        <td className="p-1 text-right">{r.idealMw.toFixed(2)}</td>
                        <td className="p-1 text-right">{r.mixtureMw.toFixed(2)}</td>
                        <td className="p-1 text-right text-[#F5A623]">{r.deltaMw >= 0 ? `+${r.deltaMw.toFixed(2)}` : r.deltaMw.toFixed(2)}</td>
                        <td className={`p-1 font-bold ${r.event === 'Baseline' ? 'text-[#9eb0c2]' : r.event.includes('Exotherm') ? 'text-rose-300' : 'text-amber-300'}`}>{r.event}</td>
                        <td className="p-1 text-[#9eb0c2]">{r.interpretation}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 5: Applied Biostatistics, Multi-T Arrhenius & Linearity */}
          {tab === 'stats' && (
            <div className="ws-panel p-2.5 space-y-2.5">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 text-[8px]">
                <div className="p-1.5 border border-[#223240] bg-[#0a1016]">
                  <div className="text-[#788b9e] text-[7px]">PAIR MEAN ± SD</div>
                  <div className="font-bold text-[#e4ebf2]">{activeStudy.stats.meanScore} ± {activeStudy.stats.sdScore}</div>
                  <div className="text-[7px] text-[#788b9e]">95% CI: {activeStudy.stats.ci95Low}–{activeStudy.stats.ci95High}</div>
                </div>
                <div className="p-1.5 border border-[#223240] bg-[#0a1016]">
                  <div className="text-[#788b9e] text-[7px]">DEGRAD. LINEARITY R²</div>
                  <div className="font-bold text-cyan-300">{activeStudy.stats.linearityR2}</div>
                  <div className="text-[7px] text-[#788b9e]">slope={activeStudy.stats.linearitySlope}</div>
                </div>
                <div className="p-1.5 border border-[#223240] bg-[#0a1016]">
                  <div className="text-[#788b9e] text-[7px]">
                    ARRHENIUS Eₐ ({activeStudy.stats.arrheniusMode === 'MEASURED_OLS' ? 'OLS' : 'PROXY'})
                  </div>
                  <div className="font-bold text-[#F5A623]">{activeStudy.stats.activationEnergyKjMol} kJ/mol</div>
                  <div className="text-[7px] text-[#788b9e]">
                    {activeStudy.stats.arrheniusR2 != null ? `Arr R²=${activeStudy.stats.arrheniusR2}` : 'Add ≥2 T points'}
                  </div>
                </div>
                <div className="p-1.5 border border-[#223240] bg-[#0a1016]">
                  <div className="text-[#788b9e] text-[7px]">t₉₀ @ 25 °C (UNC. BAND)</div>
                  <div className="font-bold text-emerald-300">{activeStudy.stats.projectedShelfLifeDays} d</div>
                  <div className="text-[7px] text-[#788b9e]">{activeStudy.stats.shelfLife25CLowDays}–{activeStudy.stats.shelfLife25CHighDays} d</div>
                </div>
              </div>

              {/* Dual Plots: Retention vs Time & Arrhenius ln(k) vs 1000/T */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                {activeStudy.stats.stressSeries.length > 0 && (
                  <svg viewBox="0 0 260 120" className="w-full h-auto bg-[#0a1016] border border-[#223240]">
                    {(() => {
                      const maxD = Math.max(1, ...activeStudy.stats.stressSeries.map((p) => p.day));
                      const xOf = (d: number) => 34 + (d / maxD) * 212;
                      const yOf = (r: number) => 96 - ((r - 0) / 105) * 74;
                      const pts = activeStudy.stats.stressSeries.map((p) => `${xOf(p.day).toFixed(1)},${yOf(p.retentionPct).toFixed(1)}`).join(' ');
                      return (
                        <>
                          <text x={130} y={12} fontSize="7.2" fill="#F5A623" textAnchor="middle">Assay Retention vs Time</text>
                          <line x1={34} y1={yOf(90)} x2={246} y2={yOf(90)} stroke="#f43f5e" strokeDasharray="3,2" />
                          <polyline fill="none" stroke="#F5A623" strokeWidth="1.8" points={pts} />
                          {activeStudy.stats.stressSeries.map((p) => (
                            <g key={p.day}>
                              <circle cx={xOf(p.day)} cy={yOf(p.retentionPct)} r="2.6" fill="#38bdf8" />
                              <text x={xOf(p.day)} y={110} fontSize="6.8" fill="#788b9e" textAnchor="middle">{p.day}d</text>
                            </g>
                          ))}
                          <text x={30} y={26} fontSize="6.8" fill="#788b9e" textAnchor="end">100%</text>
                          <text x={30} y={96} fontSize="6.8" fill="#788b9e" textAnchor="end">0%</text>
                        </>
                      );
                    })()}
                  </svg>
                )}

                {activeStudy.stats.arrheniusPlot.length > 0 && (
                  <svg viewBox="0 0 260 120" className="w-full h-auto bg-[#0a1016] border border-[#223240]">
                    {(() => {
                      const ap = activeStudy.stats.arrheniusPlot;
                      const xs = ap.map((p) => p.invTKx1000);
                      const ys = ap.map((p) => p.lnK);
                      const minX = Math.min(...xs) - 0.05;
                      const maxX = Math.max(...xs) + 0.05;
                      const minY = Math.min(...ys) - 0.5;
                      const maxY = Math.max(...ys) + 0.5;
                      const xOf = (v: number) => 38 + ((v - minX) / Math.max(0.05, maxX - minX)) * 208;
                      const yOf = (v: number) => 96 - ((v - minY) / Math.max(0.5, maxY - minY)) * 74;
                      const pts = ap.map((p) => `${xOf(p.invTKx1000).toFixed(1)},${yOf(p.lnK).toFixed(1)}`).join(' ');
                      return (
                        <>
                          <text x={130} y={12} fontSize="7.2" fill="#38bdf8" textAnchor="middle">
                            Arrhenius ln(k) vs 1000/T ({activeStudy.stats.arrheniusMode === 'MEASURED_OLS' ? 'Measured' : 'Proxy'})
                          </text>
                          <polyline fill="none" stroke="#38bdf8" strokeWidth="1.6" strokeDasharray={activeStudy.stats.arrheniusMode === 'MEASURED_OLS' ? undefined : '3,2'} points={pts} />
                          {ap.map((p, idx) => (
                            <g key={idx}>
                              <circle cx={xOf(p.invTKx1000)} cy={yOf(p.lnK)} r="2.8" fill="#F5A623" />
                              <text x={xOf(p.invTKx1000)} y={yOf(p.lnK) - 5} fontSize="6.4" fill="#c7d4e2" textAnchor="middle">{p.tempC}°C</text>
                            </g>
                          ))}
                          <text x={140} y={112} fontSize="6.8" fill="#788b9e" textAnchor="middle">1000 / T (K⁻¹)</text>
                        </>
                      );
                    })()}
                  </svg>
                )}
              </div>

              {/* Interactive Multi-Temperature Arrhenius Calibration Table */}
              <div className="border border-[#223240] bg-[#070e14] p-2 space-y-1.5">
                <div className="flex items-center justify-between text-[8px]">
                  <span className="text-[#F5A623] font-bold uppercase">Multi-Temperature Arrhenius Calibration Points (Optional Real HPLC)</span>
                  <button
                    type="button"
                    onClick={() => {
                      const cur = analytical.arrheniusPoints || [];
                      const nextT = cur.length === 0 ? 25 : cur.length === 1 ? 40 : 60;
                      setAnalytical((p) => ({
                        ...p,
                        arrheniusPoints: [
                          ...(p.arrheniusPoints || []),
                          { id: `arr-${Date.now().toString(36)}`, tempC: nextT, timeDays: 30, retentionPct: nextT >= 60 ? 84 : nextT >= 40 ? 94 : 98.5 },
                        ],
                      }));
                    }}
                    className="px-1.5 py-0.5 border border-cyan-500/50 text-cyan-300 text-[7.5px]"
                  >
                    + Add Temp Point
                  </button>
                </div>
                {(analytical.arrheniusPoints || []).length > 0 && (
                  <div className="space-y-1">
                    {(analytical.arrheniusPoints || []).map((pt) => (
                      <div key={pt.id} className="grid grid-cols-4 gap-1 items-center text-[8px]">
                        <input
                          type="number"
                          value={pt.tempC}
                          onChange={(e) => setAnalytical((p) => ({ ...p, arrheniusPoints: (p.arrheniusPoints || []).map((x) => x.id === pt.id ? { ...x, tempC: Number(e.target.value) } : x) }))}
                          className="px-1 py-0.5 bg-[#0a0f14] border border-[#263340]"
                          title="Temperature (°C)"
                        />
                        <input
                          type="number"
                          value={pt.timeDays}
                          onChange={(e) => setAnalytical((p) => ({ ...p, arrheniusPoints: (p.arrheniusPoints || []).map((x) => x.id === pt.id ? { ...x, timeDays: Number(e.target.value) } : x) }))}
                          className="px-1 py-0.5 bg-[#0a0f14] border border-[#263340]"
                          title="Time (days)"
                        />
                        <input
                          type="number"
                          step="0.1"
                          value={pt.retentionPct}
                          onChange={(e) => setAnalytical((p) => ({ ...p, arrheniusPoints: (p.arrheniusPoints || []).map((x) => x.id === pt.id ? { ...x, retentionPct: Number(e.target.value) } : x) }))}
                          className="px-1 py-0.5 bg-[#0a0f14] border border-[#263340]"
                          title="Measured Assay Retention (%)"
                        />
                        <button
                          type="button"
                          onClick={() => setAnalytical((p) => ({ ...p, arrheniusPoints: (p.arrheniusPoints || []).filter((x) => x.id !== pt.id) }))}
                          className="text-[#788b9e] hover:text-rose-400 text-[7.5px]"
                        >
                          Remove
                        </button>
                      </div>
                    ))}
                    <div className="flex justify-between items-center pt-1 text-[7.5px] text-[#788b9e]">
                      <span>Columns: Temp (°C) · Time (d) · Measured HPLC Retention (%)</span>
                      <button
                        type="button"
                        onClick={() => handleRunAndSave(false)}
                        className="px-2 py-0.5 bg-[#F5A623] text-[#101316] font-bold"
                      >
                        Fit Arrhenius &amp; Update {activeCsId}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 6: Compare CS-1, CS-2, ... */}
          {tab === 'compare' && (
            <div className="ws-panel p-2.5 space-y-2 overflow-x-auto">
              <div className="text-[9px] text-[#F5A623] font-bold uppercase">Side-by-Side Comparison (CS-k Studies)</div>
              <table className="w-full text-left text-[8px]">
                <thead className="bg-[#0e1620] text-[#788b9e]">
                  <tr>
                    <th className="p-1.5">Study</th>
                    <th className="p-1.5">Components</th>
                    <th className="p-1.5">Tier</th>
                    <th className="p-1.5 text-right">Score</th>
                    <th className="p-1.5 text-right">Ret. %</th>
                    <th className="p-1.5 text-right">t₉₀ (d)</th>
                    <th className="p-1.5">Verdict</th>
                  </tr>
                </thead>
                <tbody>
                  {studies.map((s) => (
                    <tr key={s.cs_id} className="border-t border-[#1b2733]">
                      <td className="p-1.5 font-bold text-[#F5A623]">{s.cs_id} · {s.label}</td>
                      <td className="p-1.5">{s.components.length}</td>
                      <td className="p-1.5">{s.condition.tier}</td>
                      <td className="p-1.5 text-right font-bold">{s.verdict === 'INVALID_OUT_OF_SCOPE' ? '—' : s.compatibilityScore}</td>
                      <td className="p-1.5 text-right">{s.stats.predictedAssayRetentionPct}%</td>
                      <td className="p-1.5 text-right">{s.stats.projectedShelfLifeDays}</td>
                      <td className="p-1.5">{s.verdict}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* TAB 7: Final Conclusion & Wet-Lab Checklist */}
          {tab === 'conclusion' && (
            <div className="ws-panel p-2.5 space-y-2 text-[8.5px]">
              <div className={`p-2 border font-semibold flex items-start gap-2 ${verdictColor}`}>
                {activeStudy.verdict === 'COMPATIBLE' ? <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" /> : <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />}
                <div>{activeStudy.conclusionSummary}</div>
              </div>
              <div>
                <div className="text-[8.5px] text-[#F5A623] font-bold uppercase mb-1">Recommended Actions</div>
                <ul className="list-disc pl-4 space-y-0.5 text-[#c7d4e2]">
                  {activeStudy.recommendations.map((r, i) => <li key={i}>{r}</li>)}
                </ul>
              </div>
              <div>
                <div className="text-[8.5px] text-cyan-300 font-bold uppercase mb-1">Required Wet-Lab Confirmation Checklist</div>
                <ul className="list-disc pl-4 space-y-0.5 text-[#9eb0c2]">
                  {activeStudy.wetLabChecklist.map((r, i) => <li key={i}>{r}</li>)}
                </ul>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Status Footer */}
      <div className="ws-panel px-2.5 py-1 flex flex-wrap items-center justify-between text-[8px] font-mono text-[#788b9e]">
        <span>Compat Engine: READY | Rule Matrix: 20 Pharmaceutical Failure Modes | Arrhenius OLS + SvL DSC</span>
        <span>Active: {activeStudy.cs_id} | Gate: {activeStudy.verdict} | EXP_ID: {ledger.experiment_id}</span>
      </div>
    </div>
  );
};
