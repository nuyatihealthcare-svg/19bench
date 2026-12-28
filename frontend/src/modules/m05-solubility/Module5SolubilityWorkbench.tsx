import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Beaker,
  CheckCircle2,
  Download,
  FileText,
  FlaskConical,
  Lock,
  Plus,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type { ExperimentLedger, SolubilityEntry } from '../../types/experiment';
import type {
  AmountUnit,
  CalibrationMode,
  IonizableType,
  LiteratureSolubilityHit,
  Module5Assessment,
  PhysicalState,
  SampleCategory,
  SimulatorInputs,
  SolventSelection,
  WetLabProtocol,
  WetLabSampleRow,
} from '../../types/module5';
import {
  compareAllMethodsForSample,
  computeWetLabFit,
  DEFAULT_SOLVENTS,
  evaluateWetLabSample,
  getMethodEngineEvaluation,
  guessIonizationFromSmiles,
  isSmilesQuery,
  parseWetLabProtocol,
  resolveCompoundForSolubility,
  runSolubilitySimulation,
  searchLiveSolubilityLiterature,
  SOLUBILITY_METHODS,
  SOLVENT_CATALOG,
  type LiveSolubilityCompoundHit,
} from './solubilityEngine';
import { exportAcademicResultPDF } from '../../utils/exporters';

interface Module5SolubilityWorkbenchProps {
  ledger: ExperimentLedger;
  manualId?: string;
  updateLedger: (updater: (prev: ExperimentLedger) => ExperimentLedger) => void;
}

type M5Section = 'simulator' | 'wetlab' | 'compare';

const AMOUNT_UNITS: AmountUnit[] = ['mg', 'g', 'ug', 'mL', 'uL'];

const fmtNum = (n: number, dec = 3) => {
  if (!Number.isFinite(n)) return '—';
  if (n > 0 && n < 0.001) return n.toExponential(2);
  if (n >= 1000) return n.toFixed(1);
  return n.toFixed(dec);
};

export const Module5SolubilityWorkbench: React.FC<Module5SolubilityWorkbenchProps> = ({
  ledger,
  manualId = 'MAN-2026-01',
  updateLedger,
}) => {
  const m2List = ledger.module2_molecules || [];
  const m2Mol = useMemo(
    () =>
      m2List.find((m) => m.mol_id === ledger.locked_mol_id) ||
      m2List.find((m) => m.mol_id === ledger.active_mol_id) ||
      m2List[0] ||
      null,
    [m2List, ledger.locked_mol_id, ledger.active_mol_id]
  );
  const m4 = ledger.module4_assessment || null;
  const saved = ledger.module5_assessment || null;

  const [section, setSection] = useState<M5Section>('simulator');
  const [simStep, setSimStep] = useState<'method' | 'sample' | 'metrics' | 'solvents'>('method');
  const [showAllMetrics, setShowAllMetrics] = useState<boolean>(false);
  const [banner, setBanner] = useState<string | null>(null);
  const [searchingLit, setSearchingLit] = useState(false);
  const [litHits, setLitHits] = useState<LiteratureSolubilityHit[]>(saved?.literature_hits || []);
  const [resolvingSample, setResolvingSample] = useState(false);
  const [compoundHits, setCompoundHits] = useState<LiveSolubilityCompoundHit[]>([]);

  const [inputs, setInputs] = useState<SimulatorInputs>(
    saved?.sim_inputs || {
      method: 'SHAKE_FLASK',
      sampleCategory: m4?.nano?.carrierType && m4.nano.carrierType !== 'NONE_FREE_API' ? 'NANO_FORMULA' : 'API',
      sampleName: m2Mol?.identity?.common_name || m4?.molecule_name || ledger.molecule_name || 'Curcumin',
      smiles: m2Mol?.identity?.canonical_smiles || m4?.smiles || ledger.m2?.smiles || '',
      physicalState: 'SOLID',
      sampleAmount: 100,
      sampleAmountUnit: 'mg',
      mw: Number(ledger.m5?.mw || m2Mol?.props?.mw || 368.38),
      logP: Number(m2Mol?.props?.clogp ?? 3.2),
      meltingPointC: 183,
      pka1: 8.4,
      pka2: 9.9,
      ionizableType: 'WEAK_ACID',
      tempC: 37,
      pressureAtm: 1,
      contactTimeH: 24,
      doseMg: Number(m4?.nano?.dailyApiDoseMg || 100),
      porosityPct: 35,
      densityGcm3: 1.25,
      enthalpyKjMol: 20,
      nanoParticleSizeNm: Number(m4?.nano?.particleSizeNm || 150),
      carrierName: m4?.nano?.customCarrierName || m4?.nano?.carrierType || 'SLN',
      solvents: DEFAULT_SOLVENTS,
    }
  );

  const [addSolventId, setAddSolventId] = useState<string>('fassif');
  const [customSolvent, setCustomSolvent] = useState({ name: '', ph: 6.8, sigma: 0.5, volumeMl: 100 });
  const [showCustomSolvent, setShowCustomSolvent] = useState(false);

  const [protocol, setProtocol] = useState<WetLabProtocol>(
    saved?.wet_lab_protocol || {
      method: 'SHAKE_FLASK',
      rawDescription: '',
      calibrationMode: 'CURVE_OLS',
      wavelengthNm: 425,
      pathLengthCm: 1.0,
      molarAbsorptivity: 55000,
      specificA1Pct: 1490,
      equilibrationTimeH: 24,
      shakingRpm: 150,
      tempC: 37,
      separation: '0.45 µm syringe filter',
      filterUm: 0.45,
      defaultBlankAbs: 0.012,
      defaultDilutionFactor: 50,
      standards: [
        { id: 'st1', concMgMl: 0.002, abs: 0.148 },
        { id: 'st2', concMgMl: 0.004, abs: 0.296 },
        { id: 'st3', concMgMl: 0.006, abs: 0.441 },
        { id: 'st4', concMgMl: 0.008, abs: 0.592 },
        { id: 'st5', concMgMl: 0.01, abs: 0.734 },
      ],
    }
  );

  const [rawSamples, setRawSamples] = useState<
    Array<Omit<WetLabSampleRow, 'measuredMgMl' | 'satMgMl' | 'satUgMl' | 'satMM' | 'pctWv' | 'ppm' | 'uspClass' | 'outsideLinearRange' | 'errorPct'>>
  >(
    saved?.wet_lab_samples?.length
      ? saved.wet_lab_samples.map((s) => ({
          id: s.id,
          solventName: s.solventName,
          phInitial: s.phInitial,
          phFinal: s.phFinal,
          tempC: s.tempC,
          solventVolMl: s.solventVolMl,
          soluteAmount: s.soluteAmount,
          soluteUnit: s.soluteUnit,
          rawAbs: s.rawAbs,
          blankAbs: s.blankAbs,
          dilutionFactor: s.dilutionFactor,
          simMgMl: s.simMgMl,
        }))
      : [
          {
            id: 'wl1',
            solventName: 'PBS / SIF (pH 6.8)',
            phInitial: 6.8,
            phFinal: 6.78,
            tempC: 37,
            solventVolMl: 10,
            soluteAmount: 50,
            soluteUnit: 'mg',
            rawAbs: 0.412,
            blankAbs: 0.012,
            dilutionFactor: 5,
          },
          {
            id: 'wl2',
            solventName: 'Ethanol (99.5%)',
            phInitial: 7.0,
            phFinal: 7.0,
            tempC: 25,
            solventVolMl: 10,
            soluteAmount: 200,
            soluteUnit: 'mg',
            rawAbs: 0.625,
            blankAbs: 0.01,
            dilutionFactor: 100,
          },
        ]
  );

  const [compareRefSolventId, setCompareRefSolventId] = useState<string>('');
  const sim = useMemo(() => runSolubilitySimulation(inputs), [inputs]);
  const fit = useMemo(() => computeWetLabFit(protocol), [protocol]);
  const methodComparison = useMemo(
    () => compareAllMethodsForSample(inputs, compareRefSolventId || undefined),
    [inputs, compareRefSolventId]
  );
  const wetLabMethodEval = useMemo(
    () => getMethodEngineEvaluation({ ...inputs, method: protocol.method, contactTimeH: protocol.equilibrationTimeH }),
    [inputs, protocol.method, protocol.equilibrationTimeH]
  );

  const evaluatedSamples: WetLabSampleRow[] = useMemo(() => {
    return rawSamples.map((rs) => {
      const matchSim = sim.results.find(
        (sr) => sr.name.toLowerCase().includes(rs.solventName.toLowerCase().split(' ')[0]) || rs.solventName.toLowerCase().includes(sr.name.toLowerCase().split(' ')[0])
      );
      return evaluateWetLabSample({ ...rs, simMgMl: rs.simMgMl ?? matchSim?.predMgMl }, protocol, fit, inputs.mw);
    });
  }, [rawSamples, sim.results, protocol, fit, inputs.mw]);

  const handleAddSolvent = () => {
    const preset = SOLVENT_CATALOG.find((s) => s.id === addSolventId);
    if (!preset) return;
    if (inputs.solvents.some((s) => s.id === preset.id)) {
      setBanner(`"${preset.name}" is already in your solvent panel.`);
      return;
    }
    setInputs((prev) => ({
      ...prev,
      solvents: [...prev.solvents, { ...preset, volumeMl: preset.category === 'Aqueous Buffer' ? 250 : 25 }],
    }));
    setBanner(`Added solvent "${preset.name}".`);
  };

  const handleAddCustomSolvent = () => {
    const nm = customSolvent.name.trim();
    if (!nm) return;
    const item: SolventSelection = {
      id: `custom_sol_${Date.now().toString().slice(-5)}`,
      name: nm,
      category: 'Custom',
      ph: Number(customSolvent.ph) || 7.0,
      sigmaCosolvent: Number(customSolvent.sigma) || 0,
      dielectric: 50,
      densityGml: 1.0,
      isBuffer: true,
      volumeMl: Math.max(1, Number(customSolvent.volumeMl) || 100),
    };
    setInputs((prev) => ({ ...prev, solvents: [...prev.solvents, item] }));
    setCustomSolvent({ name: '', ph: 6.8, sigma: 0.5, volumeMl: 100 });
    setShowCustomSolvent(false);
    setBanner(`Added custom solvent "${nm}".`);
  };

  const handleParseProtocol = () => {
    const parsed = parseWetLabProtocol(protocol.rawDescription);
    setProtocol((prev) => ({
      ...prev,
      method: parsed.method ?? prev.method,
      tempC: parsed.tempC ?? prev.tempC,
      equilibrationTimeH: parsed.equilibrationTimeH ?? prev.equilibrationTimeH,
      shakingRpm: parsed.shakingRpm ?? prev.shakingRpm,
      defaultDilutionFactor: parsed.defaultDilutionFactor ?? prev.defaultDilutionFactor,
      wavelengthNm: parsed.wavelengthNm ?? prev.wavelengthNm,
      filterUm: parsed.filterUm ?? prev.filterUm,
      separation: parsed.separation ?? prev.separation,
    }));
    const bits: string[] = [];
    if (parsed.method) bits.push(`method=${parsed.method}`);
    if (parsed.detectedPh != null) bits.push(`pH=${parsed.detectedPh}`);
    if (parsed.tempC != null) bits.push(`T=${parsed.tempC}°C`);
    if (parsed.equilibrationTimeH != null) bits.push(`time=${parsed.equilibrationTimeH}h`);
    if (parsed.defaultDilutionFactor != null) bits.push(`DF=${parsed.defaultDilutionFactor}×`);
    if (parsed.wavelengthNm != null) bits.push(`λ=${parsed.wavelengthNm}nm`);
    if (parsed.separation) bits.push(`sep=${parsed.separation}`);
    setBanner(bits.length ? `Parsed protocol: ${bits.join(' · ')}` : 'No structured parameters detected — adjust fields manually.');
  };

  const handleLitSearch = async () => {
    if (!inputs.sampleName.trim()) return;
    setSearchingLit(true);
    setBanner(null);
    const hits = await searchLiveSolubilityLiterature(inputs.sampleName);
    setLitHits(hits);
    setSearchingLit(false);
    setBanner(hits.length ? `Fetched ${hits.length} live solubility references from Europe PMC.` : 'No live solubility references found.');
  };

  const applyCompoundHit = (hit: LiveSolubilityCompoundHit) => {
    setInputs((prev) => ({
      ...prev,
      sampleName: hit.name,
      smiles: hit.smiles || prev.smiles,
      mw: hit.mw,
      logP: hit.logP != null ? hit.logP : prev.logP,
      ionizableType: hit.ionizableGuess,
      pka1: hit.pka1Guess,
      pka2: hit.pka2Guess,
    }));
    const srcLabel =
      hit.source === 'SMILES_LOCAL'
        ? 'Local SMILES Estimator'
        : hit.source === 'MODULE_2'
        ? `Module 2 (${hit.sourceId})`
        : hit.source === 'MODULE_1'
        ? `Module 1 (${hit.sourceId})`
        : `${hit.source}:${hit.sourceId}`;
    setBanner(
      `Auto-filled "${hit.name}" (${srcLabel}): MW ${hit.mw}, cLogP ${hit.logP != null ? hit.logP : 'unchanged'}, Ionization ${hit.ionizableGuess}. Verify experimental Tm & pKa.`
    );
  };

  const priorModuleEntities = useMemo(() => {
    const items: Array<{
      id: string;
      badge: string;
      name: string;
      source: 'MODULE_1' | 'MODULE_2';
      role?: string;
      smiles?: string;
      mw?: number;
      logP?: number | null;
      formula?: string;
    }> = [];

    for (const m of m2List) {
      const name = m.identity?.common_name || m.identity?.iupac_name || m.mol_id;
      const roleShort =
        m.role_classification === 'EXCIPIENT'
          ? 'EXC'
          : m.role_classification === 'COFORMER'
          ? 'COF'
          : m.role_classification === 'BOTANICAL_MARKER'
          ? 'BOT'
          : m.role_classification === 'INTERMEDIATE'
          ? 'INT'
          : 'API';
      items.push({
        id: m.mol_id,
        badge: m.identity?.salt_form ? `${m.mol_id} · SALT` : `${m.mol_id} · ${roleShort}`,
        name,
        source: 'MODULE_2',
        role: m.role_classification,
        smiles: m.identity?.canonical_smiles || '',
        mw: m.props?.mw,
        logP: m.props?.clogp ?? null,
        formula: m.identity?.formula || '—',
      });
    }

    const m1Candidates = ledger.module_1_scope?.candidates || [];
    for (const c of m1Candidates) {
      const apiName = (c.fields?.api_or_extract || '').trim();
      if (!apiName) continue;
      // Avoid duplicating if the exact same name is already in Module 2
      if (items.some((x) => x.name.toLowerCase() === apiName.toLowerCase())) continue;
      items.push({
        id: c.ps_id,
        badge: `M1 · ${c.ps_id}`,
        name: apiName,
        source: 'MODULE_1',
        role: 'API_DRUG',
      });
    }

    return items;
  }, [m2List, ledger.module_1_scope]);

  const handleImportPriorEntity = async (item: (typeof priorModuleEntities)[number]) => {
    setCompoundHits([]);
    if (item.source === 'MODULE_2' && item.mw && Number.isFinite(item.mw)) {
      const ion = guessIonizationFromSmiles(item.smiles || '');
      const cat: SampleCategory = item.role === 'EXCIPIENT' ? 'EXCIPIENT' : 'API';
      setInputs((prev) => ({
        ...prev,
        sampleCategory: cat,
        sampleName: item.name,
        smiles: item.smiles || '',
        mw: Number(item.mw),
        logP: item.logP != null && Number.isFinite(item.logP) ? Number(item.logP) : prev.logP,
        ionizableType: ion.type,
        pka1: ion.pka1,
        pka2: ion.pka2,
      }));
      setBanner(
        `Imported "${item.name}" from Module 2 (${item.id}): MW ${item.mw}, cLogP ${item.logP ?? '—'}, Ionization ${ion.type}.`
      );
      return;
    }
    // Module 1 entry (name only) -> resolve live via PubChem/ChEMBL
    setInputs((prev) => ({ ...prev, sampleName: item.name }));
    setResolvingSample(true);
    try {
      const hits = await resolveCompoundForSolubility(item.name);
      if (hits.length > 0) {
        applyCompoundHit(hits[0]);
      } else {
        setBanner(`Imported "${item.name}" from Module 1 (${item.id}). No live PubChem/ChEMBL match — enter MW, cLogP & Tm manually.`);
      }
    } finally {
      setResolvingSample(false);
    }
  };

  const handleFindAndAutoFill = async () => {
    const q = inputs.sampleName.trim();
    if (!q) return;

    // 1. Direct match against Module 2 ligand IDs (L-1, L-2) or Module 1 PS-k IDs
    const priorMatch = priorModuleEntities.find(
      (e) => e.id.toLowerCase() === q.toLowerCase()
    );
    if (priorMatch) {
      await handleImportPriorEntity(priorMatch);
      return;
    }

    // 2. Live PubChem / ChEMBL lookup (supports compound names AND raw pasted SMILES with local fallback)
    setResolvingSample(true);
    setBanner(null);
    setCompoundHits([]);
    try {
      const hits = await resolveCompoundForSolubility(q);
      if (hits.length === 0) {
        setBanner(
          isSmilesQuery(q)
            ? `Could not parse SMILES "${q.slice(0, 32)}" — check brackets/ring closures or enter MW, cLogP, and Tm manually.`
            : `No live compound match found for "${q}" in PubChem or ChEMBL — try pasting its SMILES or enter MW, cLogP, and Tm manually.`
        );
        return;
      }
      setCompoundHits(hits);
      applyCompoundHit(hits[0]);
    } finally {
      setResolvingSample(false);
    }
  };

  const buildAssessment = (locked = false): Module5Assessment => ({
    assessment_id: saved?.assessment_id || `SOL-M5-${Date.now().toString().slice(-5)}`,
    timestamp: new Date().toISOString(),
    linked_mol_id: m2Mol?.mol_id || ledger.locked_mol_id || 'LIVE',
    sim_inputs: inputs,
    intrinsic_aqueous_mg_ml: sim.intrinsicMgMl,
    bcs_solubility_class: sim.bcsClass,
    bcs_worst_do: sim.bcsWorstDo,
    nano_boost_factor: sim.nanoBoostFactor,
    sim_results: sim.results,
    ph_curve: sim.phCurve,
    wet_lab_protocol: protocol,
    wet_lab_fit: fit,
    wet_lab_samples: evaluatedSamples,
    literature_hits: litHits,
    locked_for_downstream: locked,
  });

  const buildUpdatedLedger = (locked = true): ExperimentLedger => {
    const assessment = buildAssessment(locked);
    const legacyEntries: SolubilityEntry[] = (
      evaluatedSamples.length > 0
        ? evaluatedSamples.map((s) => ({
            id: s.id,
            medium: `${s.solventName} [Wet-Lab]`,
            rawConc: Number(s.satMgMl.toFixed(4)),
            unit: 'mg/mL' as const,
            mw: inputs.mw,
            ph: s.phFinal,
            tempC: s.tempC,
          }))
        : sim.results.map((r) => ({
            id: r.solventId,
            medium: `${r.name} [Simulated]`,
            rawConc: Number(r.predMgMl.toFixed(4)),
            unit: 'mg/mL' as const,
            mw: inputs.mw,
            ph: r.ph,
            tempC: r.tempC,
          }))
    );
    return {
      ...ledger,
      m5: {
        mw: inputs.mw,
        baselineMgMl: sim.intrinsicMgMl,
        entries: legacyEntries,
      },
      module5_assessment: assessment,
      updated_at: new Date().toISOString(),
    };
  };

  const lockToLedger = () => {
    const next = buildUpdatedLedger(true);
    updateLedger(() => next);
    setBanner(`Locked Module 5 (${sim.bcsClass}) & synced ${next.m5.entries.length} entries to ${ledger.experiment_id} for Modules 6–14.`);
  };

  const handleExportPDF = () => {
    const next = buildUpdatedLedger(true);
    updateLedger(() => next);
    exportAcademicResultPDF(next);
    setBanner(`Generated Result PDF with complete Module 5 solubility graphs, BCS Do & calibration R² tables.`);
  };

  const exportCSV = () => {
    const rows = [
      ['Source', 'Solvent / Medium', 'pH', 'Temp C', 'mg/mL', 'ug/mL', 'mM', '% w/v', 'ppm', 'USP Class', 'Do / Error %'],
      ...sim.results.map((r) => ['Simulated (GSE/HH)', r.name, String(r.ph), String(r.tempC), r.predMgMl.toFixed(4), r.predUgMl.toFixed(2), r.predMM.toFixed(4), r.pctWv.toFixed(4), r.ppm.toFixed(1), r.uspClass, `Do=${r.doseNumberDo.toFixed(2)}`]),
      ...evaluatedSamples.map((s) => ['Wet-Lab Measured', s.solventName, String(s.phFinal), String(s.tempC), s.satMgMl.toFixed(4), s.satUgMl.toFixed(2), s.satMM.toFixed(4), s.pctWv.toFixed(4), s.ppm.toFixed(1), s.uspClass, s.errorPct != null ? `${s.errorPct.toFixed(1)}%` : '—']),
    ];
    const csv = rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `19bench_m5_${ledger.experiment_id}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportJSON = () => {
    const blob = new Blob([JSON.stringify(buildAssessment(false), null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `19bench_m5_${ledger.experiment_id}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Chart calculations: Multi-solvent log10 bar chart
  const maxLogSol = Math.max(1, ...sim.results.map((r) => Math.log10(Math.max(1e-4, r.predMgMl)) + 4));
  // Calibration curve SVG coordinates
  const calPts = protocol.standards.filter((s) => Number.isFinite(s.concMgMl) && Number.isFinite(s.abs));
  const maxConc = Math.max(0.01, ...calPts.map((p) => p.concMgMl), ...evaluatedSamples.map((s) => s.measuredMgMl));
  const maxAbs = Math.max(0.5, ...calPts.map((p) => p.abs), ...evaluatedSamples.map((s) => Math.min(1.5, s.rawAbs)));

  return (
    <div className="bench-module-surface space-y-2.5" data-module="05">
      {/* Top Telemetry Strip */}
      <div className="ws-panel px-2.5 py-2 flex flex-wrap items-center justify-between gap-2 text-[9.5px] font-mono">
        <div className="flex flex-wrap items-center gap-2">
          <span className="px-1.5 py-0.5 border border-[#F5A623]/60 bg-[#2A1D0A] text-[#F5A623] font-bold" title="Active module index (05 of 19): Solubility, BCS & Units Workbench">05/19</span>
          <span className="text-[#e4ebf2] font-semibold" title="Pre-experimental solubility simulator + wet-lab Beer–Lambert & calibration analyzer">Solubility, BCS &amp; Units Workbench</span>
          <span className="text-[#788b9e]">|</span>
          <span className="text-cyan-300" title="Active Lab Manual ID">{manualId}</span>
          <span className="text-[#788b9e]">·</span>
          <span className="text-[#e4ebf2]" title="Active Experiment Ledger ID">{ledger.experiment_id}</span>
          <span
            className={`px-1.5 py-0.5 border text-[8.5px] font-bold ${sim.bcsClass.startsWith('HIGH') ? 'border-emerald-500/50 bg-emerald-950/60 text-emerald-300' : 'border-rose-500/50 bg-rose-950/60 text-rose-300'}`}
            title="FDA/USP BCS solubility classification based on worst-case Dose Number Do across pH 1.2–6.8 (Do ≤ 1 = HIGH, Do > 1 = LOW)"
          >
            BCS: {sim.bcsClass}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <button type="button" onClick={handleExportPDF} className="flex items-center gap-1 px-2 py-1 border border-emerald-500/50 bg-emerald-950/60 text-emerald-200 hover:border-[#F5A623] hover:text-[#F5A623]" title="Save Module 5 and export Academic Result PDF with all 3 solubility & calibration charts">
            <FileText className="w-3 h-3" /> Result PDF
          </button>
          <button type="button" onClick={exportCSV} className="flex items-center gap-1 px-2 py-1 border border-[#263340] bg-[#10171f] text-[#b5c3d1] hover:border-[#F5A623]" title="Download simulated and wet-lab solubility matrix as CSV">
            <Download className="w-3 h-3" /> CSV
          </button>
          <button type="button" onClick={exportJSON} className="flex items-center gap-1 px-2 py-1 border border-[#263340] bg-[#10171f] text-[#b5c3d1] hover:border-[#F5A623]" title="Download full Module 5 JSON snapshot">
            <Download className="w-3 h-3" /> JSON
          </button>
          <button type="button" onClick={lockToLedger} className="flex items-center gap-1 px-2.5 py-1 bg-[#F5A623] text-[#101316] border border-[#f9c870] font-bold hover:bg-[#ffb73a]" title="Lock Module 5 assessment and sync entries into m5.entries for Modules 6–14 and PDF">
            <Lock className="w-3 h-3" /> Lock &amp; Sync m5
          </button>
        </div>
      </div>

      {/* Section Switcher Bar */}
      <div className="ws-panel px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-2 text-[9.5px] font-mono">
        <div className="flex flex-wrap gap-1.5">
          {([
            { id: 'simulator' as M5Section, label: 'Section 1 · In-Silico Simulator (GSE / pH / BCS / Sink)', tip: 'Simulate solubility across n solvents using Yalkowsky GSE, Henderson–Hasselbalch pH curves, cosolvent σ, temperature, and nano boost' },
            { id: 'wetlab' as M5Section, label: `Section 2 · Wet-Lab Analyzer (Abs / Calibration / R²)`, tip: 'Enter real lab absorbance, calibration standards, molar ε or A(1%,1cm), dilution factor DF, and protocol text to compute R² & saturated solubility' },
            { id: 'compare' as M5Section, label: 'Compare · Simulated vs. Wet-Lab', tip: 'Compare Section 1 simulated predictions side-by-side against Section 2 wet-lab measurements and inspect % deviation' },
          ]).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSection(t.id)}
              title={t.tip}
              className={`px-2.5 py-1 border flex items-center gap-1.5 ${
                section === t.id
                  ? 'bg-[#F5A623] text-[#101316] border-[#f9c870] font-bold'
                  : 'bg-[#10171f] text-[#b5c3d1] border-[#263340] hover:border-[#F5A623]/60'
              }`}
            >
              {t.id === 'simulator' ? <Beaker className="w-3 h-3" /> : t.id === 'wetlab' ? <FlaskConical className="w-3 h-3" /> : <Sparkles className="w-3 h-3" />}
              {t.label}
            </button>
          ))}
        </div>
        <span className="text-[8.5px] text-[#8fa9b3]" title="Live count of configured solvents in Section 1 and wet-lab sample rows in Section 2">
          Solvents: <strong className="text-[#F5A623]">{inputs.solvents.length}</strong> · Wet-Lab Samples: <strong className="text-cyan-300">{rawSamples.length}</strong>
        </span>
      </div>

      {banner && (
        <div className="px-2.5 py-1.5 border border-[#F5A623]/40 bg-[#2A1D0A]/70 text-[#F5A623] text-[9.5px] font-mono flex items-center justify-between gap-2">
          <span>{banner}</span>
          <button type="button" onClick={() => setBanner(null)} className="text-xs px-1 hover:text-white">×</button>
        </div>
      )}

      {/* SECTION 1: IN-SILICO SIMULATOR */}
      {section === 'simulator' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-2.5">
          {/* LEFT INPUTS — Clean 4-Step Guided Wizard */}
          <div className="lg:col-span-5 space-y-2">
            {/* Stepper Pills */}
            <div className="ws-panel p-1.5 grid grid-cols-4 gap-1 font-mono text-[8.5px]">
              {([
                { id: 'method' as const, label: '1. Method', ok: Boolean(inputs.method) },
                { id: 'sample' as const, label: '2. Sample', ok: Boolean(inputs.sampleName.trim()) },
                { id: 'metrics' as const, label: '3. Metrics', ok: inputs.mw > 0 },
                { id: 'solvents' as const, label: `4. Solvents (${inputs.solvents.length})`, ok: inputs.solvents.length > 0 },
              ]).map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setSimStep(st.id)}
                  className={`px-1 py-1.5 border text-center truncate ${
                    simStep === st.id
                      ? 'bg-[#F5A623] text-[#101316] border-[#f9c870] font-bold'
                      : st.ok
                        ? 'bg-emerald-950/35 text-emerald-300 border-emerald-500/40'
                        : 'bg-[#0b1117] text-[#8fa9b3] border-[#263340]'
                  }`}
                >
                  {st.label} {st.ok && simStep !== st.id ? '✓' : ''}
                </button>
              ))}
            </div>

            <div className="ws-panel p-3 space-y-2.5 text-[9.5px] font-mono">
              {/* STEP 1: CHOOSE METHOD (Switches the Simulation Engine!) */}
              {simStep === 'method' && (
                <>
                  <div className="text-[#F5A623] font-semibold uppercase border-b border-[#263340] pb-1">
                    Step 1 · Choose Solubility Method (Switches Engine)
                  </div>
                  <div className="space-y-1.5">
                    {SOLUBILITY_METHODS.map((m) => {
                      const active = inputs.method === m.id;
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => setInputs((p) => ({ ...p, method: m.id }))}
                          className={`w-full text-left p-2 border transition-colors ${
                            active
                              ? 'border-[#F5A623] bg-[#2A1D0A]/80 text-[#e4ebf2]'
                              : 'border-[#223240] bg-[#0b1117] text-[#b5c3d1] hover:border-cyan-500/40'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className={`font-semibold text-[9px] ${active ? 'text-[#F5A623]' : 'text-[#e4ebf2]'}`}>
                              {active ? '● ' : '○ '}{m.label}
                            </span>
                          </div>
                          <div className="text-[7.5px] text-[#8fa9b3] mt-0.5 leading-snug">{m.note}</div>
                        </button>
                      );
                    })}
                  </div>
                </>
              )}

              {/* STEP 2: SAMPLE & LIVE AUTO-FILL */}
              {simStep === 'sample' && (
                <>
                  <div className="text-[#F5A623] font-semibold uppercase border-b border-[#263340] pb-1">
                    Step 2 · Select Sample &amp; Auto-Fill Properties
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <div>
                      <label className="text-[#788b9e] block text-[8.5px] mb-0.5">SAMPLE TYPE</label>
                      <select
                        title="Choose whether you are studying a pure API, an excipient, or a nanocarrier formulation (enables Ostwald–Freundlich boost)"
                        value={inputs.sampleCategory}
                        onChange={(e) => setInputs((p) => ({ ...p, sampleCategory: e.target.value as SampleCategory }))}
                        className="w-full px-1.5 py-1.5 bg-[#0a0f14] border border-[#263340] text-[#e4ebf2]"
                      >
                        <option value="API">API / Drug</option>
                        <option value="EXCIPIENT">Excipient</option>
                        <option value="NANO_FORMULA">Nano Formula (Carrier + API)</option>
                      </select>
                    </div>
                    <div>
                      <label className="text-[#788b9e] block text-[8.5px] mb-0.5">PHYSICAL STATE</label>
                      <select
                        title="Physical state of the test material (solids/semisolids include equilibration kinetics; liquids equilibrate immediately)"
                        value={inputs.physicalState}
                        onChange={(e) => setInputs((p) => ({ ...p, physicalState: e.target.value as PhysicalState }))}
                        className="w-full px-1.5 py-1.5 bg-[#0a0f14] border border-[#263340] text-[#e4ebf2]"
                      >
                        <option value="SOLID">Solid / Powder</option>
                        <option value="SEMISOLID">Semisolid / Gel</option>
                        <option value="LIQUID">Liquid / Solution</option>
                      </select>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <label className="text-[#788b9e] block text-[8.5px]">SAMPLE NAME, SMILES, OR M1/M2 LIGAND</label>
                      {isSmilesQuery(inputs.sampleName) && (
                        <span className="px-1.5 py-0.5 text-[7px] border border-[#F5A623]/60 text-[#F5A623] bg-[#F5A623]/10 font-bold">
                          SMILES DETECTED
                        </span>
                      )}
                    </div>
                    <div className="flex gap-1.5">
                      <input
                        title="Type a compound name (e.g. beta-sitosterol), paste a SMILES string (e.g. CC(=O)Oc1ccccc1C(=O)O), or type a Module 2 ID (e.g. L-1) and click Find"
                        type="text"
                        placeholder="Name, paste SMILES, or L-1…"
                        value={inputs.sampleName}
                        onChange={(e) => setInputs((p) => ({ ...p, sampleName: e.target.value }))}
                        onKeyDown={(e) => e.key === 'Enter' && handleFindAndAutoFill()}
                        className="flex-1 min-w-0 px-2 py-1.5 bg-[#0a0f14] border border-[#263340] text-[#e4ebf2] focus:border-[#F5A623] focus:outline-none"
                      />
                      <button
                        type="button"
                        disabled={resolvingSample}
                        onClick={handleFindAndAutoFill}
                        title="Resolve compound name via PubChem/ChEMBL, resolve pasted SMILES (with local calculator fallback), or load M1/M2 ID"
                        className="px-2.5 py-1 bg-[#F5A623] text-[#101316] font-bold border border-[#f9c870] text-[8.5px] shrink-0 flex items-center gap-1 disabled:opacity-50"
                      >
                        <Search className="w-3 h-3" /> {resolvingSample ? 'Live…' : 'Find'}
                      </button>
                    </div>

                    {priorModuleEntities.length > 0 && (
                      <div className="space-y-1 pt-0.5">
                        <div className="text-[7.5px] text-[#788b9e] uppercase tracking-wider">
                          From Earlier Modules (M1 / M2)
                        </div>
                        <div className="flex flex-wrap gap-1">
                          {priorModuleEntities.map((item) => {
                            const isActive =
                              inputs.sampleName.toLowerCase() === item.name.toLowerCase() ||
                              (Boolean(item.smiles) && inputs.smiles === item.smiles);
                            return (
                              <button
                                key={`${item.source}_${item.id}`}
                                type="button"
                                disabled={resolvingSample}
                                onClick={() => handleImportPriorEntity(item)}
                                title={`1-click load "${item.name}" from ${item.source === 'MODULE_2' ? `Module 2 (${item.id})` : `Module 1 (${item.id})`}${item.mw ? ` · MW ${item.mw}` : ''}${item.logP != null ? ` · cLogP ${item.logP}` : ''}`}
                                className={`px-1.5 py-0.5 text-[7.5px] border transition-colors flex items-center gap-1 max-w-full ${
                                  isActive
                                    ? 'border-[#F5A623] bg-[#F5A623]/15 text-[#F5A623] font-semibold'
                                    : item.source === 'MODULE_2'
                                    ? 'border-[#2d4052] bg-[#0b131b] text-[#c7d4e2] hover:border-[#F5A623]'
                                    : 'border-violet-500/35 bg-violet-950/20 text-violet-200 hover:border-violet-400'
                                }`}
                              >
                                <span className="font-bold opacity-80 shrink-0">{item.badge}</span>
                                <span className="truncate max-w-[110px]">{item.name}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {inputs.smiles && (
                      <div className="flex items-center justify-between gap-1.5 px-1.5 py-1 bg-[#070e14] border border-[#223240] text-[7.5px]">
                        <div className="min-w-0 truncate">
                          <span className="text-[#788b9e] mr-1">SMILES:</span>
                          <span className="text-cyan-300 font-mono">{inputs.smiles}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setInputs((p) => ({ ...p, smiles: '' }))}
                          title="Clear attached SMILES"
                          className="text-[#788b9e] hover:text-rose-300 shrink-0 px-1"
                        >
                          ×
                        </button>
                      </div>
                    )}

                    {compoundHits.length > 0 && (
                      <div className="max-h-[125px] overflow-y-auto border border-cyan-500/35 bg-[#070e14] p-1 space-y-1">
                        {compoundHits.map((hit) => (
                          <button
                            key={hit.id}
                            type="button"
                            onClick={() => {
                              applyCompoundHit(hit);
                              setCompoundHits([]);
                            }}
                            className="w-full text-left px-1.5 py-1 border border-[#223240] bg-[#0b131b] hover:border-[#F5A623] flex items-center justify-between gap-2 text-[8.5px]"
                          >
                            <div className="min-w-0 truncate">
                              <span className="text-[#e4ebf2] font-semibold">{hit.name}</span>
                              <span className="text-[#788b9e] ml-1.5">MW {hit.mw} {hit.logP != null ? `· cLogP ${hit.logP}` : ''} · {hit.ionizableGuess}</span>
                            </div>
                            <span className={`px-1 py-0.5 text-[7px] border shrink-0 ${
                              hit.source === 'PUBCHEM'
                                ? 'border-emerald-500/50 text-emerald-300'
                                : hit.source === 'CHEMBL'
                                ? 'border-cyan-500/50 text-cyan-300'
                                : hit.source === 'SMILES_LOCAL'
                                ? 'border-[#F5A623]/60 text-[#F5A623]'
                                : 'border-violet-500/50 text-violet-300'
                            }`}>
                              {hit.source === 'SMILES_LOCAL' ? 'LOCAL SMILES' : hit.source}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-1.5">
                    <div>
                      <label className="text-[#788b9e] block text-[8.5px] mb-0.5">SAMPLE AMOUNT</label>
                      <div className="flex gap-1">
                        <input title="Amount of sample added to the solubility vial" type="number" min={0} step="any" value={inputs.sampleAmount} onChange={(e) => setInputs((p) => ({ ...p, sampleAmount: Number(e.target.value) }))} className="w-full px-1.5 py-1 bg-[#0a0f14] border border-[#263340] text-[#e4ebf2]" />
                        <select title="Unit of sample amount (mg, g, µg, mL, µL)" value={inputs.sampleAmountUnit} onChange={(e) => setInputs((p) => ({ ...p, sampleAmountUnit: e.target.value as AmountUnit }))} className="px-1 py-1 bg-[#0a0f14] border border-[#263340] text-[#F5A623]">
                          {AMOUNT_UNITS.map((u) => <option key={u} value={u}>{u}</option>)}
                        </select>
                      </div>
                    </div>
                    <div title="Highest single therapeutic dose (mg) used to compute BCS Dose Number Do = (Dose/250 mL) ÷ Cs and Sink volume">
                      <label className="text-[#788b9e] block text-[8.5px] mb-0.5">TARGET DOSE (mg)</label>
                      <input type="number" min={1} value={inputs.doseMg} onChange={(e) => setInputs((p) => ({ ...p, doseMg: Number(e.target.value) }))} className="w-full px-2 py-1 bg-[#0a0f14] border border-[#263340] text-[#F5A623]" />
                    </div>
                  </div>
                </>
              )}

              {/* STEP 3: DYNAMIC METHOD-SPECIFIC METRICS */}
              {simStep === 'metrics' && (() => {
                const m = inputs.method;
                const need = {
                  ion: showAllMetrics || ['SHAKE_FLASK', 'HPLC_EQUILIBRIUM', 'UV_SPECTRO', 'POTENTIOMETRIC', 'MICRO_DISSOLUTION', 'CUSTOM'].includes(m),
                  time: showAllMetrics || ['SHAKE_FLASK', 'HPLC_EQUILIBRIUM', 'MICRO_DISSOLUTION', 'NANO_DIALYSIS', 'CUSTOM'].includes(m),
                  porosity: showAllMetrics || ['SHAKE_FLASK', 'CUSTOM'].includes(m),
                  enthalpy: showAllMetrics || ['SHAKE_FLASK', 'UV_SPECTRO', 'CUSTOM'].includes(m),
                  nano: showAllMetrics || m === 'NANO_DIALYSIS' || inputs.sampleCategory === 'NANO_FORMULA',
                  kineticNote: m === 'TURBIDIMETRIC',
                };
                return (
                  <>
                    <div className="flex items-center justify-between border-b border-[#263340] pb-1">
                      <span className="text-[#F5A623] font-semibold uppercase">Step 3 · {sim.methodEval.shortLabel} Metrics</span>
                      <button
                        type="button"
                        onClick={() => setShowAllMetrics((v) => !v)}
                        className="text-[8px] text-cyan-300 hover:text-[#F5A623]"
                      >
                        {showAllMetrics ? 'Method-Only View' : 'Show All Params'}
                      </button>
                    </div>
                    <div className="text-[8px] text-[#8fa9b3] leading-snug">
                      Showing the exact metrics that drive <strong className="text-cyan-200">{sim.methodEval.label}</strong> ({sim.methodEval.regime}).
                    </div>

                    {/* Core Molecular Properties (always shown) */}
                    <div className="grid grid-cols-3 gap-1.5">
                      <div title="Molecular weight (g/mol) used to convert mol/L ↔ mg/mL ↔ µg/mL ↔ mM"><label className="text-[#788b9e] block text-[8px]">MW (g/mol)</label><input type="number" step="0.01" value={inputs.mw} onChange={(e) => setInputs((p) => ({ ...p, mw: Number(e.target.value) }))} className="w-full px-1.5 py-1 bg-[#0a0f14] border border-[#263340] text-[#e4ebf2]" /></div>
                      <div title="Octanol–water partition coefficient (cLogP). Each +1 cLogP drops water solubility ~10× in Yalkowsky GSE"><label className="text-[#788b9e] block text-[8px]">cLogP</label><input type="number" step="0.1" value={inputs.logP} onChange={(e) => setInputs((p) => ({ ...p, logP: Number(e.target.value) }))} className="w-full px-1.5 py-1 bg-[#0a0f14] border border-[#263340] text-[#e4ebf2]" /></div>
                      <div title="Melting point Tm (°C). Higher Tm means stronger crystal lattice energy and lower aqueous solubility"><label className="text-[#788b9e] block text-[8px]">Tm (°C)</label><input type="number" value={inputs.meltingPointC} onChange={(e) => setInputs((p) => ({ ...p, meltingPointC: Number(e.target.value) }))} className="w-full px-1.5 py-1 bg-[#0a0f14] border border-[#263340] text-[#e4ebf2]" /></div>
                    </div>

                    {need.ion && (
                      <div className="grid grid-cols-3 gap-1.5">
                        <div title="Ionization class controlling Henderson–Hasselbalch pH-solubility profile">
                          <label className="text-[#788b9e] block text-[8px]">IONIZATION</label>
                          <select value={inputs.ionizableType} onChange={(e) => setInputs((p) => ({ ...p, ionizableType: e.target.value as IonizableType }))} className="w-full px-1 py-1 bg-[#0a0f14] border border-[#263340] text-[#e4ebf2]">
                            <option value="NEUTRAL">Neutral</option>
                            <option value="WEAK_ACID">Weak Acid</option>
                            <option value="WEAK_BASE">Weak Base</option>
                            <option value="AMPHOLYTE">Ampholyte</option>
                          </select>
                        </div>
                        <div title="Primary dissociation constant pKa1"><label className="text-[#788b9e] block text-[8px]">pKa1</label><input type="number" step="0.1" value={inputs.pka1} onChange={(e) => setInputs((p) => ({ ...p, pka1: Number(e.target.value) }))} className="w-full px-1.5 py-1 bg-[#0a0f14] border border-[#263340] text-[#e4ebf2]" /></div>
                        {inputs.ionizableType === 'AMPHOLYTE' ? (
                          <div title="Secondary dissociation constant pKa2 for ampholytes"><label className="text-[#788b9e] block text-[8px]">pKa2</label><input type="number" step="0.1" value={inputs.pka2} onChange={(e) => setInputs((p) => ({ ...p, pka2: Number(e.target.value) }))} className="w-full px-1.5 py-1 bg-[#0a0f14] border border-[#263340] text-[#e4ebf2]" /></div>
                        ) : (
                          <div title="Test temperature (°C) scaled via van ’t Hoff equation"><label className="text-[#788b9e] block text-[8px]">Temp °C</label><input type="number" value={inputs.tempC} onChange={(e) => setInputs((p) => ({ ...p, tempC: Number(e.target.value) }))} className="w-full px-1.5 py-1 bg-[#0a0f14] border border-[#263340] text-[#e4ebf2]" /></div>
                        )}
                      </div>
                    )}

                    <div className="grid grid-cols-2 gap-1.5">
                      {!need.ion && (
                        <div title="Test temperature (°C) scaled via van ’t Hoff equation"><label className="text-[#788b9e] block text-[8px]">Temp °C</label><input type="number" value={inputs.tempC} onChange={(e) => setInputs((p) => ({ ...p, tempC: Number(e.target.value) }))} className="w-full px-1.5 py-1 bg-[#0a0f14] border border-[#263340] text-[#e4ebf2]" /></div>
                      )}
                      {need.time && (
                        <div title="Equilibration contact time in hours (OECD 105 shake-flask target ≥ 24 h)"><label className="text-[#788b9e] block text-[8px]">Contact Time (h)</label><input type="number" min={0.5} step="0.5" value={inputs.contactTimeH} onChange={(e) => setInputs((p) => ({ ...p, contactTimeH: Number(e.target.value) }))} className="w-full px-1.5 py-1 bg-[#0a0f14] border border-[#263340] text-[#e4ebf2]" /></div>
                      )}
                      {need.porosity && (
                        <div title="Estimated powder porosity (%)"><label className="text-[#788b9e] block text-[8px]">Porosity %</label><input type="number" min={5} max={95} value={inputs.porosityPct} onChange={(e) => setInputs((p) => ({ ...p, porosityPct: Number(e.target.value) }))} className="w-full px-1.5 py-1 bg-[#0a0f14] border border-[#263340] text-[#e4ebf2]" /></div>
                      )}
                      {need.enthalpy && (
                        <div title="Enthalpy of solution ΔH (kJ/mol) for van ’t Hoff scaling"><label className="text-[#788b9e] block text-[8px]">ΔH (kJ/mol)</label><input type="number" value={inputs.enthalpyKjMol} onChange={(e) => setInputs((p) => ({ ...p, enthalpyKjMol: Number(e.target.value) }))} className="w-full px-1.5 py-1 bg-[#0a0f14] border border-[#263340] text-[#e4ebf2]" /></div>
                      )}
                    </div>

                    {need.kineticNote && (
                      <div className="p-2 border border-rose-500/40 bg-rose-950/30 text-[8px] text-rose-200">
                        Turbidimetric kinetic screening bypasses solid equilibration lag — <strong>cLogP</strong> and <strong>Tm (°C)</strong> directly drive the supersaturation factor ({sim.methodEval.factor}×).
                      </div>
                    )}

                    {need.nano && (
                      <div className="p-2 border border-cyan-500/40 bg-[#071c21] space-y-1.5">
                        <div className="text-[8.5px] text-cyan-200 font-semibold">Particle Size &amp; Ostwald–Freundlich Boost</div>
                        <div className="flex items-center gap-2">
                          <input type="range" min={15} max={800} value={inputs.nanoParticleSizeNm} onChange={(e) => setInputs((p) => ({ ...p, nanoParticleSizeNm: Number(e.target.value) }))} className="flex-1 accent-cyan-400 h-1.5" />
                          <span className="text-cyan-300 font-bold w-24 text-right">{inputs.nanoParticleSizeNm} nm ({sim.nanoBoostFactor}×)</span>
                        </div>
                      </div>
                    )}
                  </>
                );
              })()}

              {/* STEP 4: n SOLVENTS & LITERATURE VERIFY */}
              {simStep === 'solvents' && (
                <>
                  <div className="text-[#F5A623] font-semibold uppercase border-b border-[#263340] pb-1">
                    Step 4 · Solvent &amp; Buffer Panel (n = {inputs.solvents.length})
                  </div>
                  <div className="flex gap-1.5">
                    <select value={addSolventId} onChange={(e) => setAddSolventId(e.target.value)} className="flex-1 px-2 py-1 bg-[#0a0f14] border border-[#263340] text-[#e4ebf2] text-[9px]">
                      {SOLVENT_CATALOG.map((s) => <option key={s.id} value={s.id}>{s.name} (pH {s.ph})</option>)}
                    </select>
                    <button type="button" onClick={handleAddSolvent} className="px-2 py-1 bg-[#F5A623] text-[#101316] font-bold flex items-center gap-0.5"><Plus className="w-3 h-3" /> Add</button>
                  </div>
                  <button type="button" onClick={() => setShowCustomSolvent((v) => !v)} className="w-full py-1 border border-dashed border-cyan-500/40 text-cyan-200 text-[8.5px]">
                    {showCustomSolvent ? '− Close Custom Solvent' : '+ Add Custom Solvent / Buffer'}
                  </button>
                  {showCustomSolvent && (
                    <div className="p-2 border border-cyan-500/30 bg-[#071620] grid grid-cols-2 gap-1.5 text-[8.5px]">
                      <input type="text" placeholder="Solvent name…" value={customSolvent.name} onChange={(e) => setCustomSolvent((c) => ({ ...c, name: e.target.value }))} className="col-span-2 px-1.5 py-1 bg-[#0a0f14] border border-[#263340] text-[#e4ebf2]" />
                      <input type="number" step="0.1" placeholder="pH" value={customSolvent.ph} onChange={(e) => setCustomSolvent((c) => ({ ...c, ph: Number(e.target.value) }))} className="px-1.5 py-1 bg-[#0a0f14] border border-[#263340] text-[#e4ebf2]" />
                      <input type="number" step="0.1" placeholder="σ cosolvent" value={customSolvent.sigma} onChange={(e) => setCustomSolvent((c) => ({ ...c, sigma: Number(e.target.value) }))} className="px-1.5 py-1 bg-[#0a0f14] border border-[#263340] text-[#e4ebf2]" />
                      <button type="button" onClick={handleAddCustomSolvent} className="col-span-2 py-1 bg-cyan-600 text-white font-semibold">Add Custom Solvent</button>
                    </div>
                  )}
                  <div className="max-h-[190px] overflow-y-auto space-y-1">
                    {inputs.solvents.map((s) => (
                      <div key={s.id} className="px-2 py-1 border border-[#223240] bg-[#0b1117] flex items-center justify-between gap-2 text-[8.5px]">
                        <div className="min-w-0 truncate">
                          <span className="text-[#e4ebf2] font-semibold">{s.name}</span>
                          <span className="text-[#788b9e] ml-1">pH {s.ph}</span>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <input type="number" min={1} value={s.volumeMl} onChange={(e) => setInputs((p) => ({ ...p, solvents: p.solvents.map((x) => x.id === s.id ? { ...x, volumeMl: Number(e.target.value) } : x) }))} className="w-12 px-1 py-0.5 bg-[#0a0f14] border border-[#263340] text-[#F5A623] text-right" />
                          <span className="text-[#788b9e]">mL</span>
                          <button type="button" onClick={() => setInputs((p) => ({ ...p, solvents: p.solvents.filter((x) => x.id !== s.id) }))} className="text-slate-500 hover:text-rose-400"><Trash2 className="w-3 h-3" /></button>
                        </div>
                      </div>
                    ))}
                  </div>
                  <button type="button" onClick={handleLitSearch} disabled={searchingLit} className="w-full py-1.5 border border-cyan-500/50 bg-cyan-950/40 text-cyan-200 hover:border-[#F5A623] hover:text-[#F5A623] flex items-center justify-center gap-1.5">
                    <Search className="w-3 h-3" /> {searchingLit ? 'Searching Europe PMC…' : 'Cross-Verify Reported Solubility (Europe PMC)'}
                  </button>
                  {litHits.length > 0 && (
                    <div className="max-h-[110px] overflow-y-auto border border-[#19515a] bg-[#07161a] p-1.5 space-y-1 text-[8px]">
                      {litHits.map((h, i) => (
                        <div key={i} className="border-b border-[#14333b] pb-1">
                          <span className="text-[#F5A623]">[{h.year}]</span> <span className="text-[#e4ebf2]">{h.title}</span>
                          {h.extractedMgMl && <span className="ml-1 px-1 bg-emerald-950/60 border border-emerald-500/40 text-emerald-300">{h.extractedMgMl}</span>}
                        </div>
                      ))}
                    </div>
                  )}
                </>
              )}

              {/* Prev / Next Wizard Footer */}
              <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#263340]">
                <button
                  type="button"
                  disabled={simStep === 'method'}
                  onClick={() => {
                    const order: Array<'method' | 'sample' | 'metrics' | 'solvents'> = ['method', 'sample', 'metrics', 'solvents'];
                    setSimStep(order[Math.max(0, order.indexOf(simStep) - 1)]);
                  }}
                  className="px-2.5 py-1 border border-[#263340] bg-[#10171f] text-[#b5c3d1] disabled:opacity-35 hover:border-[#F5A623]"
                >
                  ← Prev
                </button>
                {simStep !== 'solvents' ? (
                  <button
                    type="button"
                    onClick={() => {
                      const order: Array<'method' | 'sample' | 'metrics' | 'solvents'> = ['method', 'sample', 'metrics', 'solvents'];
                      setSimStep(order[Math.min(3, order.indexOf(simStep) + 1)]);
                    }}
                    className="px-3 py-1 bg-[#F5A623] text-[#101316] font-bold border border-[#f9c870]"
                  >
                    Next →
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setSection('compare')}
                    className="px-2.5 py-1 bg-cyan-600 text-white font-bold hover:bg-cyan-500"
                  >
                    Compare All 7 Methods →
                  </button>
                )}
              </div>
            </div>

            {/* Compact Live Setup Summary */}
            <div className="ws-panel p-2.5 text-[8.5px] font-mono grid grid-cols-2 gap-x-2 gap-y-1">
              <div className="text-[#788b9e]">Method:</div>
              <div className="text-[#F5A623] font-semibold text-right truncate">{sim.methodEval.shortLabel} ({sim.methodEval.factor}×)</div>
              <div className="text-[#788b9e]">Sample:</div>
              <div className="text-[#e4ebf2] text-right truncate">{inputs.sampleName || '—'} ({inputs.sampleCategory})</div>
              <div className="text-[#788b9e]">MW / cLogP / Tm:</div>
              <div className="text-cyan-200 text-right">{inputs.mw} · {inputs.logP} · {inputs.meltingPointC}°C</div>
              <div className="text-[#788b9e]">Dose / T°C / t:</div>
              <div className="text-[#e4ebf2] text-right">{inputs.doseMg} mg · {inputs.tempC}°C · {inputs.contactTimeH} h</div>
            </div>
          </div>

          {/* RIGHT READOUT & GRAPHS */}
          <div className="lg:col-span-7 space-y-2.5">
            {/* Live Method-Specific Engine & Warnings Banner */}
            <div
              className={`p-2.5 border font-mono text-[9px] space-y-1 ${
                sim.methodEval.severity === 'ALERT'
                  ? 'border-rose-500/60 bg-rose-950/45 text-rose-100'
                  : sim.methodEval.severity === 'WARN'
                    ? 'border-[#F5A623]/60 bg-[#2A1D0A]/75 text-[#fde6b8]'
                    : 'border-emerald-500/45 bg-emerald-950/35 text-emerald-100'
              }`}
              title="Active solubility equation switches dynamically when you change the Solubility Method dropdown in 1A"
            >
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <span className="font-bold uppercase tracking-wide flex items-center gap-1">
                  {sim.methodEval.severity === 'OK' ? <CheckCircle2 className="w-3 h-3 text-emerald-400" /> : <AlertTriangle className="w-3 h-3 text-[#F5A623]" />}
                  ACTIVE ENGINE: {sim.methodEval.label} [{sim.methodEval.regime}]
                </span>
                <span className="px-1.5 py-0.5 bg-[#0a0f14] border border-[#263340] text-cyan-300 text-[8px]">
                  {sim.methodEval.equationLabel}
                </span>
              </div>
              <div className="text-[8.5px] opacity-90">{sim.methodEval.interpretation}</div>
              {sim.methodEval.warnings.length > 0 && (
                <ul className="list-disc list-inside text-[8.5px] space-y-0.5 pt-0.5">
                  {sim.methodEval.warnings.map((w, i) => (
                    <li key={i}>{w}</li>
                  ))}
                </ul>
              )}
            </div>

            {/* Phosphor Summary */}
            <div className="ws-summary-phosphor p-3 grid grid-cols-2 sm:grid-cols-4 gap-2 text-[9.5px] font-mono">
              <div title="Intrinsic aqueous solubility S₀ estimated via Yalkowsky GSE at 25 °C: log₁₀ S (mol/L) = 0.5 − 0.01·(Tm − 25) − cLogP">
                <div className="text-[#8fb2bc] text-[8px]">INTRINSIC S₀ (GSE, 25°C)</div>
                <div className="text-sm font-bold text-[#e4ebf2]">{fmtNum(sim.intrinsicMgMl, 4)} <span className="text-[9px] text-cyan-300">mg/mL</span></div>
                <div className="text-[8px] text-[#8fa9b3]">{fmtNum(sim.intrinsicMgMl * 1000, 1)} µg/mL</div>
              </div>
              <div title="Worst-case FDA/USP BCS Dose Number across GI pH 1.2–6.8: Do = (Dose / 250 mL) ÷ Solubility. ≤ 1 = HIGH solubility">
                <div className="text-[#8fb2bc] text-[8px]">WORST BCS Do (pH 1.2–6.8)</div>
                <div className={`text-sm font-bold ${sim.bcsWorstDo <= 1 ? 'text-emerald-300' : 'text-rose-300'}`}>{fmtNum(sim.bcsWorstDo, 2)}</div>
                <div className="text-[8px] text-[#8fa9b3]">{sim.bcsClass}</div>
              </div>
              <div title="Combined Ostwald–Freundlich nano apparent solubility multiplier, temperature, and equilibration time factor">
                <div className="text-[#8fb2bc] text-[8px]">NANO / TEMP FACTOR</div>
                <div className="text-sm font-bold text-[#F5A623]">{sim.nanoBoostFactor.toFixed(2)}×</div>
                <div className="text-[8px] text-[#8fa9b3]">T={inputs.tempC}°C · t={inputs.contactTimeH}h</div>
              </div>
              <div title="Honest scientific provenance gate — solid-state porosity, polymorphism & hydrates require wet-lab confirmation">
                <div className="text-[#8fb2bc] text-[8px]">SCIENTIFIC GATE</div>
                <div className="text-[10px] font-bold text-[#F5A623] mt-0.5">ESTIMATED</div>
                <div className="text-[8px] text-[#8fa9b3]">Porosity/polymorph: wet-lab</div>
              </div>
            </div>

            {/* Multi-Solvent Bar Chart (Log10 Scale) */}
            <div className="ws-panel p-2.5 space-y-1.5 font-mono" title="Log₁₀ comparison of simulated solubility across all n selected solvents and buffers. Green = Sink condition met (≤33.3% sat)">
              <div className="text-[9px] text-[#F5A623] uppercase font-semibold">Multi-Solvent Solubility Profile (mg/mL · Log Scale)</div>
              <div className="space-y-1">
                {sim.results.map((r) => {
                  const pct = Math.max(4, Math.min(100, ((Math.log10(Math.max(1e-4, r.predMgMl)) + 4) / maxLogSol) * 100));
                  return (
                    <div key={r.solventId} className="flex items-center gap-2 text-[8.5px]">
                      <span className="w-40 truncate text-[#c8d6e3]">{r.name}</span>
                      <div className="flex-1 h-3 bg-[#101922] border border-[#223240] overflow-hidden">
                        <div style={{ width: `${pct}%`, background: r.sinkOk ? '#10b981' : '#F5A623' }} className="h-full" />
                      </div>
                      <span className="w-20 text-right text-[#e4ebf2] font-semibold">{fmtNum(r.predMgMl, 3)} mg/mL</span>
                      <span className={`w-12 text-center text-[7.5px] border ${r.sinkOk ? 'border-emerald-500/40 text-emerald-300' : 'border-[#F5A623]/40 text-[#F5A623]'}`}>
                        {r.sinkOk ? 'SINK' : 'NO SINK'}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Henderson-Hasselbalch pH-Solubility Curve SVG */}
            <div className="ws-panel p-2.5 font-mono" title="Exact Henderson–Hasselbalch pH-solubility curve across pH 1.0–10.0 with physiological markers (1.2, 4.5, 6.8, 7.4) and red BCS Do=1 threshold">
              <div className="text-[9px] text-[#F5A623] uppercase font-semibold mb-1">Henderson–Hasselbalch pH–Solubility Curve (pH 1.0 → 10.0 · {inputs.ionizableType})</div>
              <svg viewBox="0 0 500 138" className="w-full h-auto bg-[#0a1016] border border-[#223240]">
                {(() => {
                  const logs = sim.phCurve.map((p) => Math.log10(Math.max(1e-5, p.mgMl)));
                  const minL = Math.min(...logs, -4);
                  const maxL = Math.max(...logs, 1);
                  const range = Math.max(1, maxL - minL);
                  const pts = sim.phCurve
                    .map((p, i) => {
                      const x = 44 + ((p.ph - 1) / 9) * 432;
                      const y = 108 - ((logs[i] - minL) / range) * 86;
                      return `${x.toFixed(1)},${y.toFixed(1)}`;
                    })
                    .join(' ');
                  const bcsY = 108 - ((Math.log10(Math.max(1e-5, inputs.doseMg / 250)) - minL) / range) * 86;
                  const bcsLabel = `BCS Do=1 Threshold (${(inputs.doseMg / 250).toFixed(2)} mg/mL)`;
                  const bcsLabelWidth = Math.min(200, bcsLabel.length * 4.55 + 10);
                  const bcsLabelAbove = bcsY >= 30;
                  const bcsPillY = bcsLabelAbove ? bcsY - 14 : bcsY + 3;
                  return (
                    <>
                      {[1.2, 4.5, 6.8, 7.4].map((ph) => {
                        const x = 44 + ((ph - 1) / 9) * 432;
                        const labelX = ph === 6.8 ? x - 3 : ph === 7.4 ? x + 3 : x;
                        const anchor = ph === 6.8 ? 'end' : ph === 7.4 ? 'start' : 'middle';
                        return (
                          <g key={ph}>
                            <line x1={x} y1={16} x2={x} y2={111} stroke="#1c2a36" strokeDasharray="3,2" />
                            <line x1={x} y1={108} x2={x} y2={113} stroke="#385066" strokeWidth="1" />
                            <text x={labelX} y={124} fontSize="7.8" fill="#788b9e" textAnchor={anchor}>pH {ph}</text>
                          </g>
                        );
                      })}
                      {bcsY >= 16 && bcsY <= 108 && (
                        <line x1={44} y1={bcsY} x2={476} y2={bcsY} stroke="#f43f5e" strokeWidth="1" strokeDasharray="4,2" />
                      )}
                      <polyline fill="none" stroke="#F5A623" strokeWidth="2.2" points={pts} />
                      {sim.phCurve.map((p, i) => {
                        const x = 44 + ((p.ph - 1) / 9) * 432;
                        const y = 108 - ((logs[i] - minL) / range) * 86;
                        return <circle key={p.ph} cx={x} cy={y} r="2.8" fill="#38bdf8" />;
                      })}
                      {bcsY >= 16 && bcsY <= 108 && (
                        <g>
                          <rect
                            x={474 - bcsLabelWidth}
                            y={bcsPillY}
                            width={bcsLabelWidth}
                            height={11.5}
                            rx={2}
                            fill="#0a1016"
                            fillOpacity="0.94"
                            stroke="#f43f5e"
                            strokeOpacity="0.45"
                            strokeWidth="0.6"
                          />
                          <text x={470} y={bcsPillY + 8.3} fontSize="7.2" fill="#fb7185" textAnchor="end">{bcsLabel}</text>
                        </g>
                      )}
                      <text x={40} y={24} fontSize="7.5" fill="#788b9e" textAnchor="end">10^{maxL.toFixed(0)}</text>
                      <text x={40} y={108} fontSize="7.5" fill="#788b9e" textAnchor="end">10^{minL.toFixed(0)}</text>
                    </>
                  );
                })()}
              </svg>
            </div>

            {/* Simulated Units & Sink Condition Table */}
            <div className="ws-panel p-2.5 overflow-x-auto font-mono">
              <div className="text-[9px] text-[#F5A623] uppercase font-semibold mb-1.5">Simulated Unit Conversion &amp; Sink Condition Matrix</div>
              <table className="w-full text-left text-[8.5px]">
                <thead className="bg-[#0e1620] text-[#788b9e] border-b border-[#263340]">
                  <tr>
                    <th className="p-1.5">Solvent / Buffer</th>
                    <th className="p-1.5">pH</th>
                    <th className="p-1.5">mg/mL</th>
                    <th className="p-1.5">µg/mL</th>
                    <th className="p-1.5">mM</th>
                    <th className="p-1.5">Do</th>
                    <th className="p-1.5">Sink Vol</th>
                    <th className="p-1.5">USP Term</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1a2632]">
                  {sim.results.map((r) => (
                    <tr key={r.solventId} className="hover:bg-[#0f1822]">
                      <td className="p-1.5 text-[#e4ebf2] font-semibold">{r.name}</td>
                      <td className="p-1.5 text-cyan-300">{r.ph}</td>
                      <td className="p-1.5 text-[#F5A623] font-bold">{fmtNum(r.predMgMl, 4)}</td>
                      <td className="p-1.5 text-[#c8d6e3]">{fmtNum(r.predUgMl, 1)}</td>
                      <td className="p-1.5 text-[#c8d6e3]">{fmtNum(r.predMM, 3)}</td>
                      <td className={`p-1.5 font-semibold ${r.doseNumberDo <= 1 ? 'text-emerald-300' : 'text-rose-300'}`}>{fmtNum(r.doseNumberDo, 2)}</td>
                      <td className="p-1.5 text-[#c8d6e3]">{r.sinkVolumeMl > 9999 ? '>10 L' : `${Math.round(r.sinkVolumeMl)} mL`}</td>
                      <td className="p-1.5 text-[#8fa9b3]">{r.uspClass}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="mt-2 p-1.5 border border-[#263340] bg-[#091118] text-[8px] text-[#8fa9b3]">
                <strong className="text-[#F5A623]">Honest Scientific Guardrail:</strong> GSE/HH/van ’t Hoff/cosolvent models are deterministic <em>pre-experimental estimates</em>. Crystal polymorphism, exact solid porosity, hydrates/solvates, and atmospheric pressure ({inputs.pressureAtm} atm) are flagged <code>WET_LAB_REQUIRED</code> — confirm in Section 2.
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SECTION 2: WET-LAB ANALYZER */}
      {section === 'wetlab' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-2.5">
          {/* LEFT: Protocol Parser + Calibration */}
          <div className="lg:col-span-5 space-y-2">
            <div className="ws-panel p-3 space-y-2 text-[9.5px] font-mono">
              <div className="text-[#F5A623] font-semibold uppercase border-b border-[#263340] pb-1">
                2A · Wet-Lab Protocol &amp; Auto-Parser
              </div>
              <textarea
                rows={2}
                placeholder='Describe your wet-lab method (e.g., "Shake flask in pH 6.8 PBS at 37 °C for 24 h, 150 rpm, 0.45 µm filter, 1:50 dilution, UV 425 nm")…'
                value={protocol.rawDescription}
                onChange={(e) => setProtocol((p) => ({ ...p, rawDescription: e.target.value }))}
                className="w-full px-2 py-1.5 bg-[#0a0f14] border border-[#263340] text-[#e4ebf2] text-[9px]"
              />
              <button type="button" onClick={handleParseProtocol} className="w-full py-1 border border-cyan-500/50 bg-cyan-950/40 text-cyan-200 hover:border-[#F5A623]">
                Parse Protocol Parameters Automatically
              </button>

              <div className="grid grid-cols-3 gap-1.5 pt-1">
                <div><label className="text-[#788b9e] block text-[8px]">λmax (nm)</label><input type="number" value={protocol.wavelengthNm} onChange={(e) => setProtocol((p) => ({ ...p, wavelengthNm: Number(e.target.value) }))} className="w-full px-1.5 py-1 bg-[#0a0f14] border border-[#263340] text-[#e4ebf2]" /></div>
                <div><label className="text-[#788b9e] block text-[8px]">Path b (cm)</label><input type="number" step="0.1" value={protocol.pathLengthCm} onChange={(e) => setProtocol((p) => ({ ...p, pathLengthCm: Number(e.target.value) }))} className="w-full px-1.5 py-1 bg-[#0a0f14] border border-[#263340] text-[#e4ebf2]" /></div>
                <div><label className="text-[#788b9e] block text-[8px]">Time (h)</label><input type="number" value={protocol.equilibrationTimeH} onChange={(e) => setProtocol((p) => ({ ...p, equilibrationTimeH: Number(e.target.value) }))} className="w-full px-1.5 py-1 bg-[#0a0f14] border border-[#263340] text-[#e4ebf2]" /></div>
              </div>

              <div>
                <label className="text-[#788b9e] block text-[8.5px] mb-1">BEER–LAMBERT QUANTIFICATION MODE</label>
                <div className="grid grid-cols-3 gap-1">
                  {([
                    { id: 'CURVE_OLS' as CalibrationMode, label: 'Curve (R²)' },
                    { id: 'MOLAR_EPS' as CalibrationMode, label: 'Molar ε' },
                    { id: 'SPECIFIC_A1PCT' as CalibrationMode, label: 'A(1%,1cm)' },
                  ]).map((m) => (
                    <button key={m.id} type="button" onClick={() => setProtocol((p) => ({ ...p, calibrationMode: m.id }))} className={`py-1 border text-[8.5px] ${protocol.calibrationMode === m.id ? 'bg-[#F5A623] text-[#101316] border-[#f9c870] font-bold' : 'bg-[#0b1117] text-[#b5c3d1] border-[#263340]'}`}>
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>

              {protocol.calibrationMode === 'MOLAR_EPS' && (
                <div><label className="text-[#788b9e] block text-[8px]">Molar Absorptivity ε (L·mol⁻¹·cm⁻¹)</label><input type="number" value={protocol.molarAbsorptivity} onChange={(e) => setProtocol((p) => ({ ...p, molarAbsorptivity: Number(e.target.value) }))} className="w-full px-2 py-1 bg-[#0a0f14] border border-[#263340] text-cyan-300" /></div>
              )}
              {protocol.calibrationMode === 'SPECIFIC_A1PCT' && (
                <div><label className="text-[#788b9e] block text-[8px]">Specific Absorptivity A(1%, 1 cm)</label><input type="number" value={protocol.specificA1Pct} onChange={(e) => setProtocol((p) => ({ ...p, specificA1Pct: Number(e.target.value) }))} className="w-full px-2 py-1 bg-[#0a0f14] border border-[#263340] text-cyan-300" /></div>
              )}

              {protocol.calibrationMode === 'CURVE_OLS' && (
                <div className="space-y-1.5 border-t border-[#263340] pt-2">
                  <div className="flex items-center justify-between text-[8.5px]">
                    <span className="text-cyan-200 font-semibold">Calibration Standards (Conc mg/mL vs Abs)</span>
                    <button type="button" onClick={() => setProtocol((p) => ({ ...p, standards: [...p.standards, { id: `st_${Date.now()}`, concMgMl: 0.012, abs: 0.88 }] }))} className="px-1.5 py-0.5 bg-cyan-700 text-white text-[8px]">+ Point</button>
                  </div>
                  <div className="space-y-1 max-h-[150px] overflow-y-auto">
                    {protocol.standards.map((st) => (
                      <div key={st.id} className="flex items-center gap-1.5">
                        <input type="number" step="0.001" value={st.concMgMl} onChange={(e) => setProtocol((p) => ({ ...p, standards: p.standards.map((x) => x.id === st.id ? { ...x, concMgMl: Number(e.target.value) } : x) }))} className="flex-1 px-1.5 py-0.5 bg-[#0a0f14] border border-[#263340] text-[#e4ebf2]" />
                        <input type="number" step="0.001" value={st.abs} onChange={(e) => setProtocol((p) => ({ ...p, standards: p.standards.map((x) => x.id === st.id ? { ...x, abs: Number(e.target.value) } : x) }))} className="flex-1 px-1.5 py-0.5 bg-[#0a0f14] border border-[#263340] text-[#F5A623]" />
                        <button type="button" onClick={() => setProtocol((p) => ({ ...p, standards: p.standards.filter((x) => x.id !== st.id) }))} className="text-slate-500 hover:text-rose-400"><Trash2 className="w-3 h-3" /></button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* RIGHT: Calibration Curve + Wet-Lab Samples Table */}
          <div className="lg:col-span-7 space-y-2.5 font-mono">
            {/* Live Wet-Lab Method & Equilibrium Warning Banner */}
            <div
              className={`p-2 border text-[8.5px] space-y-0.5 ${
                wetLabMethodEval.severity === 'ALERT'
                  ? 'border-rose-500/60 bg-rose-950/45 text-rose-100'
                  : wetLabMethodEval.severity === 'WARN'
                    ? 'border-[#F5A623]/60 bg-[#2A1D0A]/75 text-[#fde6b8]'
                    : 'border-emerald-500/45 bg-emerald-950/35 text-emerald-100'
              }`}
              title="Reacts live to your parsed/selected wet-lab method, equilibration time, and filter protocol"
            >
              <div className="flex flex-wrap items-center justify-between gap-1 font-bold uppercase">
                <span>WET-LAB PROTOCOL CHECK: {wetLabMethodEval.shortLabel} ({protocol.equilibrationTimeH} h · {protocol.separation})</span>
                <span className="text-cyan-300 text-[8px]">{wetLabMethodEval.regime}</span>
              </div>
              <div className="opacity-90">{wetLabMethodEval.interpretation}</div>
              {wetLabMethodEval.warnings.length > 0 && (
                <ul className="list-disc list-inside opacity-95">
                  {wetLabMethodEval.warnings.map((w, i) => <li key={i}>{w}</li>)}
                </ul>
              )}
            </div>

            {fit && (
              <div className="ws-panel p-2.5 space-y-2" title="Ordinary least-squares (OLS) calibration regression validated against the ICH Q2(R1) R² ≥ 0.995 linearity gate">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[9px]">
                  <span className="text-[#F5A623] font-semibold uppercase">OLS Linearity &amp; Regression (ICH Q2(R1))</span>
                  <span className={`px-1.5 py-0.5 border text-[8px] font-bold flex items-center gap-1 ${fit.ichQ2Pass ? 'border-emerald-500/50 bg-emerald-950/60 text-emerald-300' : 'border-rose-500/50 bg-rose-950/60 text-rose-300'}`}>
                    {fit.ichQ2Pass ? <CheckCircle2 className="w-3 h-3" /> : <AlertTriangle className="w-3 h-3" />}
                    R² = {fit.r2.toFixed(5)} ({fit.ichQ2Pass ? 'PASS ≥ 0.995' : 'REVIEW < 0.995'})
                  </span>
                </div>
                <div className="grid grid-cols-4 gap-2 text-[8.5px] bg-[#0a1016] border border-[#223240] p-1.5">
                  <div title="Linear calibration equation: Absorbance = slope × Concentration + intercept"><span className="text-[#788b9e] block">EQUATION</span><strong className="text-cyan-200">A = {fit.slope.toFixed(2)}C {fit.intercept >= 0 ? '+' : ''}{fit.intercept.toFixed(4)}</strong></div>
                  <div title="Adjusted coefficient of determination penalizing degrees of freedom"><span className="text-[#788b9e] block">ADJ R²</span><strong className="text-[#e4ebf2]">{fit.adjR2.toFixed(5)}</strong></div>
                  <div title="Limit of Detection (3.3 × SE / slope)"><span className="text-[#788b9e] block">LOD (mg/mL)</span><strong className="text-[#F5A623]">{fmtNum(fit.lod, 5)}</strong></div>
                  <div title="Limit of Quantification (10 × SE / slope)"><span className="text-[#788b9e] block">LOQ (mg/mL)</span><strong className="text-[#F5A623]">{fmtNum(fit.loq, 5)}</strong></div>
                </div>
                <svg viewBox="0 0 480 140" className="w-full h-auto bg-[#0a1016] border border-[#223240]">
                  <line x1={42} y1={115} x2={460} y2={115} stroke="#334155" />
                  <line x1={42} y1={15} x2={42} y2={115} stroke="#334155" />
                  <line
                    x1={42}
                    y1={115 - (Math.max(0, fit.intercept) / maxAbs) * 95}
                    x2={460}
                    y2={115 - (Math.min(maxAbs, fit.slope * maxConc + fit.intercept) / maxAbs) * 95}
                    stroke="#F5A623"
                    strokeWidth="2"
                  />
                  {calPts.map((p) => {
                    const x = 42 + (p.concMgMl / maxConc) * 418;
                    const y = 115 - (p.abs / maxAbs) * 95;
                    return <circle key={p.id} cx={x} cy={y} r="3.5" fill="#38bdf8" stroke="#0f172a" strokeWidth="1" />;
                  })}
                  <text x={250} y={132} fontSize="8" fill="#788b9e" textAnchor="middle">Concentration (mg/mL)</text>
                  <text x={14} y={66} fontSize="8" fill="#788b9e" transform="rotate(-90 14 66)" textAnchor="middle">Absorbance</text>
                </svg>
              </div>
            )}

            <div className="ws-panel p-2.5 space-y-2 overflow-x-auto">
              <div className="flex items-center justify-between">
                <span className="text-[9px] text-[#F5A623] uppercase font-semibold">Wet-Lab Measured Solubility Samples (with Dilution Factor DF)</span>
                <button
                  type="button"
                  onClick={() => setRawSamples((p) => [...p, { id: `wl_${Date.now()}`, solventName: 'Water (pH 7.0)', phInitial: 7.0, phFinal: 7.0, tempC: protocol.tempC, solventVolMl: 10, soluteAmount: 50, soluteUnit: 'mg', rawAbs: 0.35, blankAbs: protocol.defaultBlankAbs, dilutionFactor: protocol.defaultDilutionFactor }])}
                  className="px-2 py-0.5 bg-[#F5A623] text-[#101316] font-bold text-[8.5px]"
                >
                  + Add Wet-Lab Row
                </button>
              </div>
              <table className="w-full text-left text-[8.5px]">
                <thead className="bg-[#0e1620] text-[#788b9e] border-b border-[#263340]">
                  <tr>
                    <th className="p-1">Solvent</th>
                    <th className="p-1">pH Out</th>
                    <th className="p-1">Abs</th>
                    <th className="p-1">Blank</th>
                    <th className="p-1">DF</th>
                    <th className="p-1">Sat mg/mL</th>
                    <th className="p-1">µg/mL</th>
                    <th className="p-1">mM</th>
                    <th className="p-1"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1a2632]">
                  {evaluatedSamples.map((s) => (
                    <tr key={s.id} className={s.outsideLinearRange ? 'bg-rose-950/30' : ''}>
                      <td className="p-1"><input value={s.solventName} onChange={(e) => setRawSamples((p) => p.map((x) => x.id === s.id ? { ...x, solventName: e.target.value } : x))} className="w-32 px-1 py-0.5 bg-[#0a0f14] border border-[#263340] text-[#e4ebf2]" /></td>
                      <td className="p-1"><input type="number" step="0.1" value={s.phFinal} onChange={(e) => setRawSamples((p) => p.map((x) => x.id === s.id ? { ...x, phFinal: Number(e.target.value) } : x))} className="w-12 px-1 py-0.5 bg-[#0a0f14] border border-[#263340] text-cyan-300" /></td>
                      <td className="p-1"><input type="number" step="0.001" value={s.rawAbs} onChange={(e) => setRawSamples((p) => p.map((x) => x.id === s.id ? { ...x, rawAbs: Number(e.target.value) } : x))} className={`w-14 px-1 py-0.5 bg-[#0a0f14] border ${s.outsideLinearRange ? 'border-rose-500 text-rose-300' : 'border-[#263340] text-[#F5A623]'}`} /></td>
                      <td className="p-1"><input type="number" step="0.001" value={s.blankAbs} onChange={(e) => setRawSamples((p) => p.map((x) => x.id === s.id ? { ...x, blankAbs: Number(e.target.value) } : x))} className="w-12 px-1 py-0.5 bg-[#0a0f14] border border-[#263340] text-[#c8d6e3]" /></td>
                      <td className="p-1"><input type="number" min={1} value={s.dilutionFactor} onChange={(e) => setRawSamples((p) => p.map((x) => x.id === s.id ? { ...x, dilutionFactor: Number(e.target.value) } : x))} className="w-12 px-1 py-0.5 bg-[#0a0f14] border border-[#263340] text-[#e4ebf2]" /></td>
                      <td className="p-1 text-emerald-300 font-bold">{fmtNum(s.satMgMl, 4)}</td>
                      <td className="p-1 text-[#c8d6e3]">{fmtNum(s.satUgMl, 1)}</td>
                      <td className="p-1 text-[#c8d6e3]">{fmtNum(s.satMM, 3)}</td>
                      <td className="p-1"><button type="button" onClick={() => setRawSamples((p) => p.filter((x) => x.id !== s.id))} className="text-slate-500 hover:text-rose-400"><Trash2 className="w-3 h-3" /></button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {evaluatedSamples.some((s) => s.outsideLinearRange) && (
                <div className="p-1.5 border border-rose-500/50 bg-rose-950/40 text-rose-200 text-[8.5px]">
                  ⚠ One or more samples have <strong>Abs &gt; 1.2</strong> (outside linear Beer–Lambert range). Dilute supernatant and increase DF!
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* COMPARE: CROSS-METHOD TREND + SIMULATED VS WET-LAB */}
      {section === 'compare' && (
        <div className="space-y-2.5 font-mono text-[9px]">
          <div className="ws-panel p-3 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#263340] pb-1.5">
              <div>
                <div className="text-[#F5A623] font-semibold uppercase">Cross-Method Solubility Trend — {inputs.sampleName || 'Active Sample'}</div>
                <div className="text-[8px] text-[#8fa9b3]">Compares the exact same sample across all 7 solubility engine equations at the selected reference solvent.</div>
              </div>
              <div className="flex items-center gap-1.5 text-[8.5px]">
                <span className="text-[#788b9e]">Reference Solvent:</span>
                <select
                  value={compareRefSolventId}
                  onChange={(e) => setCompareRefSolventId(e.target.value)}
                  className="px-2 py-1 bg-[#0a0f14] border border-[#263340] text-cyan-200"
                  title="Choose which solvent/buffer to compare across all 7 solubility methods"
                >
                  <option value="">Auto ({methodComparison.referenceSolvent})</option>
                  {inputs.solvents.map((s) => (
                    <option key={s.id} value={s.id}>{s.name} (pH {s.ph})</option>
                  ))}
                </select>
              </div>
            </div>

            {/* Cross-Method Bar Chart */}
            <div className="space-y-1.5 bg-[#0a1016] border border-[#223240] p-2.5">
              {(() => {
                const maxVal = Math.max(1e-6, ...methodComparison.rows.map((r) => r.mgMl));
                return methodComparison.rows.map((r) => {
                  const pct = Math.max(4, Math.min(100, (r.mgMl / maxVal) * 100));
                  const isActive = inputs.method === r.method;
                  const barCol = r.severity === 'ALERT' ? '#f43f5e' : r.severity === 'WARN' ? '#F5A623' : '#10b981';
                  return (
                    <div key={r.method} className="flex items-center gap-2 text-[8.5px]">
                      <span className={`w-28 truncate ${isActive ? 'text-[#F5A623] font-bold' : 'text-[#c8d6e3]'}`}>
                        {r.shortLabel}{isActive ? ' ★' : ''}
                      </span>
                      <div className="flex-1 h-3 bg-[#101922] border border-[#223240] overflow-hidden">
                        <div style={{ width: `${pct}%`, background: barCol }} className="h-full" />
                      </div>
                      <span className="w-20 text-right text-[#e4ebf2] font-semibold">{fmtNum(r.mgMl, 4)} mg/mL</span>
                      <span className="w-12 text-right text-cyan-300">{r.ratioVsShakeFlask.toFixed(2)}×</span>
                    </div>
                  );
                });
              })()}
            </div>

            {/* Cross-Method Table */}
            <div className="overflow-x-auto">
              <table className="w-full text-left text-[8.5px]">
                <thead className="bg-[#0e1620] text-[#788b9e] border-b border-[#263340]">
                  <tr>
                    <th className="p-1.5">Method</th>
                    <th className="p-1.5">Regime</th>
                    <th className="p-1.5">Active Equation</th>
                    <th className="p-1.5">mg/mL</th>
                    <th className="p-1.5">µg/mL</th>
                    <th className="p-1.5">Do</th>
                    <th className="p-1.5">vs. Shake-Flask</th>
                    <th className="p-1.5">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1a2632]">
                  {methodComparison.rows.map((r) => {
                    const isActive = inputs.method === r.method;
                    return (
                      <tr key={r.method} className={isActive ? 'bg-[#2A1D0A]/45' : 'hover:bg-[#0f1822]'}>
                        <td className="p-1.5 text-[#e4ebf2] font-semibold">{r.shortLabel}</td>
                        <td className="p-1.5 text-cyan-300">{r.regime}</td>
                        <td className="p-1.5 text-[#8fa9b3] text-[8px]">{r.equationLabel}</td>
                        <td className="p-1.5 text-[#F5A623] font-bold">{fmtNum(r.mgMl, 4)}</td>
                        <td className="p-1.5 text-[#c8d6e3]">{fmtNum(r.ugMl, 1)}</td>
                        <td className={`p-1.5 font-semibold ${r.doseNumberDo <= 1 ? 'text-emerald-300' : 'text-rose-300'}`}>{fmtNum(r.doseNumberDo, 2)}</td>
                        <td className="p-1.5 text-cyan-200">{r.ratioVsShakeFlask.toFixed(2)}×</td>
                        <td className="p-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setInputs((p) => ({ ...p, method: r.method }));
                              setSection('simulator');
                              setBanner(`Switched active solubility engine to ${r.label} (${r.equationLabel}).`);
                            }}
                            className={`px-1.5 py-0.5 text-[7.5px] border ${isActive ? 'border-[#F5A623] bg-[#F5A623] text-[#101316] font-bold' : 'border-[#2b4052] text-cyan-200 hover:border-[#F5A623]'}`}
                          >
                            {isActive ? 'Active' : 'Use'}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <div className="ws-panel p-3 space-y-2.5">
            <div className="text-[#F5A623] font-semibold uppercase border-b border-[#263340] pb-1">
              Section 1 (Simulated {sim.methodEval.shortLabel}) vs. Section 2 (Wet-Lab Measured) Parity Check
            </div>
            <table className="w-full text-left text-[9px]">
              <thead className="bg-[#0e1620] text-[#788b9e] border-b border-[#263340]">
                <tr>
                  <th className="p-1.5">Solvent / Medium</th>
                  <th className="p-1.5">Simulated (mg/mL)</th>
                  <th className="p-1.5">Wet-Lab (mg/mL)</th>
                  <th className="p-1.5">Wet-Lab USP Class</th>
                  <th className="p-1.5">% Deviation</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1a2632]">
                {evaluatedSamples.map((s) => (
                  <tr key={s.id}>
                    <td className="p-1.5 text-[#e4ebf2] font-semibold">{s.solventName}</td>
                    <td className="p-1.5 text-cyan-300">{s.simMgMl != null ? fmtNum(s.simMgMl, 4) : '—'}</td>
                    <td className="p-1.5 text-emerald-300 font-bold">{fmtNum(s.satMgMl, 4)}</td>
                    <td className="p-1.5 text-[#c8d6e3]">{s.uspClass}</td>
                    <td className={`p-1.5 font-bold ${s.errorPct != null && Math.abs(s.errorPct) > 50 ? 'text-rose-300' : 'text-[#F5A623]'}`}>
                      {s.errorPct != null ? `${s.errorPct >= 0 ? '+' : ''}${s.errorPct.toFixed(1)}%` : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
