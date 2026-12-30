import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Download,
  FlaskConical,
  Plus,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type { ExperimentLedger } from '../../types/experiment';
import type {
  Module9Assessment,
  UvVisCalUnit,
  UvVisConcUnit,
  UvVisInputMode,
  UvVisProvenanceSource,
  UvVisSection,
} from '../../types/module9';
import {
  createInitialModule9Assessment,
  estimateMwFromSmiles,
  runPredictiveUvVis,
  runWetLabCalibration,
  UVVIS_SOLVENTS,
} from './uvvisEngine';
import { M9InfoHoverLayer } from './M9InfoHover';
import { fetchApiFromPubChem } from '../m08-nano/NanoApiLookup';
import { createInitialModule8Assessment } from '../m08-nano/nanoEngine';

interface Props {
  ledger: ExperimentLedger;
  updateLedger: (fn: (prev: ExperimentLedger) => ExperimentLedger) => void;
}

function downloadSvgAsPng(svgId: string, title: string, filename: string) {
  const el = document.getElementById(svgId) as SVGSVGElement | null;
  if (!el) return;
  const clone = el.cloneNode(true) as SVGSVGElement;
  const vb = el.viewBox.baseVal;
  const w = vb && vb.width > 0 ? vb.width : 480;
  const h = vb && vb.height > 0 ? vb.height : 270;
  const scale = 2;
  clone.setAttribute('width', String(w));
  clone.setAttribute('height', String(h));
  const svgStr = new XMLSerializer().serializeToString(clone);
  const blob = new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const img = new Image();
  img.onload = () => {
    const canvas = document.createElement('canvas');
    canvas.width = w * scale;
    canvas.height = (h + 26) * scale;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = '#0F172A';
      ctx.font = `bold ${12 * scale}px system-ui, sans-serif`;
      ctx.fillText(title, 12 * scale, 18 * scale);
      ctx.drawImage(img, 0, 26 * scale, w * scale, h * scale);
      const a = document.createElement('a');
      a.download = filename;
      a.href = canvas.toDataURL('image/png');
      a.click();
    }
    URL.revokeObjectURL(url);
  };
  img.src = url;
}

const CURCUMIN_DEMO_STDS = [
  { id: 'STD-1', conc: 2, absorbance: 0.148 },
  { id: 'STD-2', conc: 4, absorbance: 0.294 },
  { id: 'STD-3', conc: 6, absorbance: 0.441 },
  { id: 'STD-4', conc: 8, absorbance: 0.588 },
  { id: 'STD-5', conc: 10, absorbance: 0.735 },
  { id: 'STD-6', conc: 12, absorbance: 0.879 },
];

export const Module9UvVisWorkbench: React.FC<Props> = ({ ledger, updateLedger }) => {
  const assessment = useMemo<Module9Assessment>(
    () => ledger.module9_assessment ?? createInitialModule9Assessment(ledger),
    [ledger]
  );

  const [lookupBusy, setLookupBusy] = useState(false);
  const [lookupMsg, setLookupMsg] = useState<string | null>(null);

  const commit = (next: Module9Assessment, syncLegacyM9 = false) => {
    const stamped: Module9Assessment = { ...next, updatedAt: new Date().toISOString() };
    updateLedger((prev) => {
      const legacyM9 = syncLegacyM9
        ? [
            ...stamped.calibration.standards.map((s) => ({
              id: s.id,
              conc: s.conc,
              absorbance: Number((s.absorbance - stamped.calibration.blankAbsorbance).toFixed(5)),
            })),
            {
              id: 'UNK-1',
              label: stamped.calibration.sampleLabel || 'Sample',
              conc: 0,
              absorbance: Number(
                (stamped.calibration.measuredAbsorbance - stamped.calibration.blankAbsorbance).toFixed(5)
              ),
              isUnknown: true,
            },
          ]
        : prev.m9;
      return {
        ...prev,
        module9_assessment: stamped,
        m9: legacyM9,
      };
    });
  };

  const setSection = (activeSection: UvVisSection) => {
    commit({ ...assessment, activeSection });
  };

  const pred = useMemo(() => runPredictiveUvVis(assessment.predictive), [assessment.predictive]);
  const cal = useMemo(() => runWetLabCalibration(assessment.calibration), [assessment.calibration]);

  const updatePred = (patch: Partial<Module9Assessment['predictive']>) => {
    commit({ ...assessment, predictive: { ...assessment.predictive, ...patch } });
  };

  const updateCal = (patch: Partial<Module9Assessment['calibration']>) => {
    commit({ ...assessment, calibration: { ...assessment.calibration, ...patch } }, true);
  };

  const inputMode: UvVisInputMode = assessment.predictive.inputMode ?? 'name';
  const setInputMode = (mode: UvVisInputMode) => updatePred({ inputMode: mode });

  const applyLocalSmilesMw = (smiles: string, prefixNote?: string) => {
    const parsed = estimateMwFromSmiles(smiles);
    if (parsed.ok) {
      updatePred({
        canonicalSmiles: smiles.trim(),
        mw: parsed.mw,
        molecularFormula: parsed.formula,
        provenanceSource: 'novel_smiles_local',
      });
      setLookupMsg(
        `${prefixNote ? `${prefixNote} ` : ''}Computed offline from SMILES: MW ${parsed.mw.toFixed(2)} g/mol (${parsed.formula}, ${parsed.heavyAtoms} heavy atoms). Running local chromophore heuristic.`
      );
      return true;
    }
    setLookupMsg('Could not parse SMILES syntax. Check brackets/rings or enter MW manually.');
    return false;
  };

  const handlePubChemLookup = async (mode: 'name' | 'smiles') => {
    const q = mode === 'name' ? assessment.predictive.sampleName : assessment.predictive.canonicalSmiles;
    if (!q.trim()) {
      setLookupMsg(`Enter a ${mode === 'name' ? 'compound name' : 'canonical SMILES string'} first.`);
      return;
    }
    setLookupBusy(true);
    setLookupMsg(null);
    try {
      const baseApi = createInitialModule8Assessment(ledger).api;
      const res = await fetchApiFromPubChem(
        q,
        {
          ...baseApi,
          name: assessment.predictive.sampleName,
          smiles: assessment.predictive.canonicalSmiles,
          mw: assessment.predictive.mw,
        },
        mode
      );
      if (res.ok && res.patch) {
        const localFormula = res.patch.smiles ? estimateMwFromSmiles(res.patch.smiles).formula : '';
        updatePred({
          sampleName: res.patch.name || (mode === 'smiles' ? assessment.predictive.sampleName || 'Novel Compound' : q),
          canonicalSmiles: res.patch.smiles || assessment.predictive.canonicalSmiles,
          mw: res.patch.mw || assessment.predictive.mw,
          molecularFormula: localFormula || assessment.predictive.molecularFormula,
          provenanceSource: 'pubchem_heuristic',
        });
        setLookupMsg(`Fetched from PubChem: ${res.patch.name || q} (MW ${res.patch.mw?.toFixed(2)} g/mol${localFormula ? `, ${localFormula}` : ''}).`);
      } else if (mode === 'smiles') {
        applyLocalSmilesMw(q, 'Not found in PubChem (novel structure).');
      } else {
        setLookupMsg(
          `${res.message || 'Name not found in PubChem.'} Switch to "By SMILES (Novel)" to analyze a novel drug offline.`
        );
      }
    } catch {
      if (mode === 'smiles') {
        applyLocalSmilesMw(q, 'PubChem unreachable.');
      } else {
        setLookupMsg('PubChem lookup failed — switch to "By SMILES (Novel)" for offline estimation.');
      }
    } finally {
      setLookupBusy(false);
    }
  };

  const m2Mols = ledger.module2_molecules || [];

  const effectiveSource: UvVisProvenanceSource =
    pred.method === 'REFERENCE_LOOKUP'
      ? 'reference'
      : assessment.predictive.provenanceSource ?? 'novel_smiles_local';

  const sourceBadge =
    effectiveSource === 'reference'
      ? { bg: '#DCFCE7', text: '#166534', label: 'Reference Library (±5–10 nm)' }
      : effectiveSource === 'pubchem_heuristic'
        ? { bg: '#E0F2FE', text: '#075985', label: 'PubChem + Chromophore Heuristic (±15–35 nm)' }
        : effectiveSource === 'm2_ligand'
          ? { bg: '#EDE9FE', text: '#5B21B6', label: 'Module 2 Ligand + Heuristic (±15–35 nm)' }
          : { bg: '#FEF3C7', text: '#92400E', label: 'Novel SMILES — Local Estimate (±15–35 nm, ±30–50% ε)' };

  const windowBadge =
    pred.beerLambertWindow === 'OPTIMAL'
      ? { bg: '#DCFCE7', text: '#166534', label: 'OPTIMAL (0.20–0.80 AU)' }
      : pred.beerLambertWindow === 'SATURATED'
        ? { bg: '#FEE2E2', text: '#991B1B', label: 'SATURATED (> 1.50 AU)' }
        : pred.beerLambertWindow === 'LOW_SIGNAL'
          ? { bg: '#FEF3C7', text: '#92400E', label: 'LOW SIGNAL (< 0.10 AU)' }
          : { bg: '#E0F2FE', text: '#075985', label: 'ACCEPTABLE' };

  const linBadge =
    cal.linearityStatus === 'PASS_ICH_Q2'
      ? { bg: '#DCFCE7', text: '#166534', label: 'PASS ICH Q2(R1) (R² ≥ 0.999)' }
      : cal.linearityStatus === 'ACCEPTABLE'
        ? { bg: '#FEF3C7', text: '#92400E', label: 'ACCEPTABLE (R² ≥ 0.995)' }
        : { bg: '#FEE2E2', text: '#991B1B', label: 'FAIL (R² < 0.995)' };

  const downloadResidualsCsv = () => {
    const header = [
      'Standard_ID',
      `Concentration_${assessment.calibration.concUnit}`,
      'Raw_Absorbance_AU',
      'Blank_Absorbance_AU',
      'Net_Absorbance_AU',
      'Predicted_Absorbance_AU',
      'Residual_AU',
      'z_Residual',
      'Outlier_Status',
    ];
    const rows = cal.residuals.map((r) => [
      r.id,
      r.conc.toFixed(4),
      r.rawAbs.toFixed(5),
      assessment.calibration.blankAbsorbance.toFixed(5),
      r.netAbs.toFixed(5),
      r.predicted.toFixed(5),
      r.residual.toFixed(6),
      r.zResidual.toFixed(3),
      Math.abs(r.zResidual) > 2.5 ? 'OUTLIER_FLAGGED' : 'OK',
    ]);
    const meta = [
      [],
      ['SUMMARY_TAG', 'CALIBRATED'],
      ['Sample_Label', `"${(assessment.calibration.sampleLabel || '').replace(/"/g, '""')}"`],
      ['Wavelength_nm', assessment.calibration.wavelengthNm],
      ['Pathlength_cm', assessment.calibration.pathlengthCm],
      ['Dilution_Factor', assessment.calibration.dilutionFactor],
      ['Slope_m', cal.slope],
      ['Intercept_c', cal.intercept],
      ['R_squared', cal.r2],
      ['Adj_R_squared', cal.adjR2],
      ['Sy_AU', cal.seY],
      ['True_Epsilon_L_mol_cm', cal.trueEpsilon],
      ['True_A1pct_1cm', cal.trueA1Pct1Cm],
      [`LOD_${assessment.calibration.concUnit}`, cal.lod],
      [`LOQ_${assessment.calibration.concUnit}`, cal.loq],
      ['Net_Sample_A_AU', cal.netAbsorbance],
      [`Raw_Conc_${assessment.calibration.concUnit}`, cal.rawConc],
      [`DF_Adjusted_Conc_${assessment.calibration.concUnit}`, cal.dfAdjustedConc],
      ['Linearity_Status', cal.linearityStatus],
    ];
    const csv = [header, ...rows, ...meta].map((line) => line.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `M9_Calibration_Residuals_${assessment.calibration.wavelengthNm}nm.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      <M9InfoHoverLayer enabled={true} />
      {/* Module Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-[#0C131A] border border-slate-800 rounded-xl px-4 py-3">
        <div className="flex items-center gap-3">
          <span className="px-2 py-0.5 rounded bg-sky-500/20 border border-sky-400/40 text-sky-300 font-mono text-xs font-bold">
            09/19
          </span>
          <div>
            <h2 className="text-sm sm:text-base font-bold text-white flex items-center gap-2">
              UV-Vis Spectrophotometry &amp; Beer–Lambert Calibration
            </h2>
            <p className="text-[11px] text-slate-400">
              Strict separation between predictive chromophore triage and wet-lab calibrated quantification · Hover any box for formulas &amp; tips
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            data-m9-info="sec1_tab"
            onClick={() => setSection('predictive')}
            className="px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer border transition-colors"
            style={
              assessment.activeSection === 'predictive'
                ? { backgroundColor: '#F59E0B', color: '#0F172A', borderColor: '#F59E0B' }
                : { backgroundColor: '#0F172A', color: '#CBD5E1', borderColor: '#334155' }
            }
          >
            1. Predictive / Triage
          </button>
          <button
            type="button"
            data-m9-info="sec2_tab"
            onClick={() => setSection('calibration')}
            className="px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer border transition-colors"
            style={
              assessment.activeSection === 'calibration'
                ? { backgroundColor: '#10B981', color: '#0F172A', borderColor: '#10B981' }
                : { backgroundColor: '#0F172A', color: '#CBD5E1', borderColor: '#334155' }
            }
          >
            2. Wet-Lab Calibration
          </button>
          <button
            type="button"
            data-m9-info="sec3_tab"
            onClick={() => setSection('guide')}
            className="px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer border transition-colors inline-flex items-center gap-1"
            style={
              assessment.activeSection === 'guide'
                ? { backgroundColor: '#38BDF8', color: '#0F172A', borderColor: '#38BDF8' }
                : { backgroundColor: '#0F172A', color: '#CBD5E1', borderColor: '#334155' }
            }
          >
            <BookOpen className="w-3.5 h-3.5" /> 3. Formula &amp; Guideline
          </button>
        </div>
      </div>

      {/* SECTION 1: PREDICTIVE / TRIAGE (ESTIMATED / SIMULATED) */}
      {assessment.activeSection === 'predictive' && (
        <div className="space-y-4">
          {/* Mandatory Provenance Tag Banner */}
          <div
            className="rounded-xl border px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
            style={{ backgroundColor: '#FFFBEB', borderColor: '#F59E0B', color: '#78350F' }}
          >
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" style={{ color: '#B45309' }} />
              <span>
                <strong>ESTIMATED / SIMULATED — Predictive Triage Only.</strong> Use these estimates to choose a cuvette, dilution factor, and solvent before benchwork. They <strong>never</strong> replace a wet-lab standard calibration curve.
              </span>
            </div>
            <span
              className="px-2 py-0.5 rounded font-mono text-[10px] font-bold shrink-0"
              style={{ backgroundColor: '#F59E0B', color: '#0F172A' }}
            >
              ESTIMATED / SIMULATED
            </span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Left: Inputs */}
            <div className="lg:col-span-5 m7-white-box rounded-xl border border-slate-300 p-4 space-y-3" style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold flex items-center gap-1.5" style={{ color: '#0F172A' }}>
                  <Sparkles className="w-4 h-4 text-amber-600" /> Section 1 Inputs
                </h3>
                <span
                  className="text-[9.5px] font-mono font-bold px-2 py-0.5 rounded"
                  style={{ backgroundColor: sourceBadge.bg, color: sourceBadge.text }}
                >
                  {sourceBadge.label}
                </span>
              </div>

              {/* 3-Mode Input Switcher: Known Drug (Name) | Novel Drug (SMILES) | From Module 2 (L1/L2) */}
              <div className="grid grid-cols-3 gap-1 p-1 rounded-lg border border-slate-300" style={{ backgroundColor: '#F1F5F9' }}>
                {([
                  { id: 'name', label: 'By Name' },
                  { id: 'smiles', label: 'By SMILES (Novel)' },
                  { id: 'm2', label: `From M2 (${m2Mols.length})` },
                ] as const).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setInputMode(m.id)}
                    className="py-1.5 px-1.5 rounded-md text-[10.5px] font-semibold cursor-pointer transition-colors"
                    style={
                      inputMode === m.id
                        ? { backgroundColor: '#0F172A', color: '#FFFFFF' }
                        : { backgroundColor: 'transparent', color: '#334155' }
                    }
                  >
                    {m.label}
                  </button>
                ))}
              </div>

              {/* Mode 1: Known Drug (Name Lookup) */}
              {inputMode === 'name' && (
                <div>
                  <label className="block text-[11px] font-semibold mb-1" style={{ color: '#334155' }}>
                    Known Drug / API Name
                  </label>
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      className="flex-1 px-2.5 py-1.5 rounded border border-slate-300 text-xs"
                      style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}
                      value={assessment.predictive.sampleName}
                      onChange={(e) => updatePred({ sampleName: e.target.value })}
                      placeholder="e.g., Curcumin, Quercetin, Ibuprofen"
                    />
                    <button
                      type="button"
                      disabled={lookupBusy}
                      onClick={() => handlePubChemLookup('name')}
                      className="px-2.5 py-1.5 rounded text-xs font-semibold flex items-center gap-1 cursor-pointer shrink-0"
                      style={{ backgroundColor: '#0F172A', color: '#FFFFFF' }}
                    >
                      <Search className="w-3.5 h-3.5" /> {lookupBusy ? '…' : 'Find'}
                    </button>
                  </div>
                  <p className="text-[10px] mt-1" style={{ color: '#64748B' }}>
                    Novel drug not in PubChem? Switch to <strong>By SMILES (Novel)</strong> to calculate offline.
                  </p>
                </div>
              )}

              {/* Mode 2: Novel Drug (SMILES First-Class + Offline MW Fallback) */}
              {inputMode === 'smiles' && (
                <div className="space-y-2">
                  <div>
                    <label className="block text-[11px] font-semibold mb-1" style={{ color: '#334155' }}>
                      Optional Sample Label / Code
                    </label>
                    <input
                      type="text"
                      className="w-full px-2.5 py-1.5 rounded border border-slate-300 text-xs"
                      style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}
                      value={assessment.predictive.sampleName}
                      onChange={(e) => updatePred({ sampleName: e.target.value })}
                      placeholder="e.g., NCE-2026-01 or Analog-A"
                    />
                  </div>
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-[11px] font-semibold" style={{ color: '#334155' }}>
                        canonical_smiles (Novel or Registered)
                      </label>
                      {assessment.predictive.molecularFormula && (
                        <span className="text-[10px] font-mono px-1.5 py-0.5 rounded" style={{ backgroundColor: '#F1F5F9', color: '#0F172A' }}>
                          {assessment.predictive.molecularFormula}
                        </span>
                      )}
                    </div>
                    <textarea
                      rows={3}
                      className="w-full px-2.5 py-1.5 rounded border border-slate-300 text-[11px] font-mono"
                      style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}
                      value={assessment.predictive.canonicalSmiles}
                      onChange={(e) => updatePred({ canonicalSmiles: e.target.value, provenanceSource: 'novel_smiles_local' })}
                      placeholder="Paste any canonical SMILES string (even brand-new molecules)…"
                    />
                  </div>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      disabled={lookupBusy}
                      onClick={() => handlePubChemLookup('smiles')}
                      className="flex-1 py-1.5 px-2.5 rounded text-xs font-semibold flex items-center justify-center gap-1 cursor-pointer"
                      style={{ backgroundColor: '#0F172A', color: '#FFFFFF' }}
                    >
                      <Search className="w-3.5 h-3.5" /> {lookupBusy ? 'Checking…' : 'Analyze SMILES (PubChem → Offline)'}
                    </button>
                    <button
                      type="button"
                      onClick={() => applyLocalSmilesMw(assessment.predictive.canonicalSmiles)}
                      className="py-1.5 px-2.5 rounded text-[10.5px] font-mono font-semibold border border-slate-300 cursor-pointer shrink-0"
                      style={{ backgroundColor: '#F8FAFC', color: '#0F172A' }}
                    >
                      Calc MW Offline
                    </button>
                  </div>
                </div>
              )}

              {/* Mode 3: From Module 2 (L1/L2) */}
              {inputMode === 'm2' && (
                <div className="space-y-1.5">
                  <label className="block text-[11px] font-semibold" style={{ color: '#334155' }}>
                    Select Saved Ligand from Module 2
                  </label>
                  {m2Mols.length > 0 ? (
                    <select
                      className="w-full text-xs rounded border border-slate-300 px-2.5 py-2"
                      style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}
                      defaultValue=""
                      onChange={(e) => {
                        const mol = m2Mols.find((m) => m.mol_id === e.target.value);
                        if (!mol) return;
                        const smiles = mol.identity?.canonical_smiles || assessment.predictive.canonicalSmiles;
                        const localParsed = estimateMwFromSmiles(smiles);
                        updatePred({
                          sampleName: mol.identity?.common_name || mol.identity?.iupac_name || mol.mol_id,
                          canonicalSmiles: smiles,
                          mw: mol.props?.mw || (localParsed.ok ? localParsed.mw : assessment.predictive.mw),
                          molecularFormula: mol.identity?.formula || (localParsed.ok ? localParsed.formula : undefined),
                          provenanceSource: 'm2_ligand',
                        });
                        setLookupMsg(`Loaded ${mol.mol_id} from Module 2 (${mol.identity?.common_name || 'Ligand'}).`);
                      }}
                    >
                      <option value="">Choose a Module 2 ligand…</option>
                      {m2Mols.map((m) => (
                        <option key={m.mol_id} value={m.mol_id}>
                          {m.mol_id} — {m.identity?.common_name || m.identity?.iupac_name || 'Ligand'} (MW {m.props?.mw?.toFixed(1) ?? '?'})
                        </option>
                      ))}
                    </select>
                  ) : (
                    <div
                      className="text-[11px] rounded border px-3 py-2"
                      style={{ backgroundColor: '#FFFBEB', borderColor: '#F59E0B', color: '#78350F' }}
                    >
                      No ligands saved in Module 2 yet. Save a molecule in Module 2 or switch to <strong>By SMILES (Novel)</strong>.
                    </div>
                  )}
                </div>
              )}

              {/* Compact active SMILES preview when not in SMILES mode */}
              {inputMode !== 'smiles' && (
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-[10.5px] font-semibold" style={{ color: '#475569' }}>canonical_smiles (active)</label>
                    <button
                      type="button"
                      onClick={() => setInputMode('smiles')}
                      className="text-[10px] font-mono underline cursor-pointer"
                      style={{ color: '#0369A1' }}
                    >
                      Edit as Novel SMILES
                    </button>
                  </div>
                  <div
                    className="w-full px-2.5 py-1.5 rounded border border-slate-200 text-[10.5px] font-mono truncate"
                    style={{ backgroundColor: '#F8FAFC', color: '#334155' }}
                    title={assessment.predictive.canonicalSmiles}
                  >
                    {assessment.predictive.canonicalSmiles || '—'}
                  </div>
                </div>
              )}

              {lookupMsg && (
                <p
                  className="text-[10.5px] rounded border px-2.5 py-1.5 font-mono"
                  style={{ backgroundColor: '#F0F9FF', borderColor: '#BAE6FD', color: '#075985' }}
                >
                  {lookupMsg}
                </p>
              )}

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-semibold mb-1" style={{ color: '#334155' }}>Solvent</label>
                  <select
                    className="w-full px-2 py-1.5 rounded border border-slate-300 text-xs"
                    style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}
                    value={assessment.predictive.solventId}
                    onChange={(e) => updatePred({ solventId: e.target.value })}
                  >
                    {UVVIS_SOLVENTS.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.label} (UV {s.uvCutoffNm} nm)
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold mb-1" style={{ color: '#334155' }}>pH</label>
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    max="14"
                    className="w-full px-2.5 py-1.5 rounded border border-slate-300 text-xs font-mono"
                    style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}
                    value={assessment.predictive.ph}
                    onChange={(e) => updatePred({ ph: Number(e.target.value) })}
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div className="col-span-2">
                  <label className="block text-[11px] font-semibold mb-1" style={{ color: '#334155' }}>Concentration</label>
                  <div className="flex gap-1">
                    <input
                      type="number"
                      step="0.1"
                      min="0"
                      className="flex-1 px-2.5 py-1.5 rounded border border-slate-300 text-xs font-mono"
                      style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}
                      value={assessment.predictive.concentration}
                      onChange={(e) => updatePred({ concentration: Number(e.target.value) })}
                    />
                    <select
                      className="w-20 px-1.5 py-1.5 rounded border border-slate-300 text-xs font-mono"
                      style={{ backgroundColor: '#F8FAFC', color: '#0F172A' }}
                      value={assessment.predictive.concUnit}
                      onChange={(e) => updatePred({ concUnit: e.target.value as UvVisConcUnit })}
                    >
                      <option value="ug/mL">µg/mL</option>
                      <option value="mg/mL">mg/mL</option>
                      <option value="uM">µM</option>
                      <option value="mM">mM</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold mb-1" style={{ color: '#334155' }}>Path b (cm)</label>
                  <input
                    type="number"
                    step="0.1"
                    min="0.01"
                    className="w-full px-2.5 py-1.5 rounded border border-slate-300 text-xs font-mono"
                    style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}
                    value={assessment.predictive.pathlengthCm}
                    onChange={(e) => updatePred({ pathlengthCm: Number(e.target.value) })}
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold mb-1" style={{ color: '#334155' }}>Molecular Weight (g/mol)</label>
                <input
                  type="number"
                  step="0.01"
                  min="1"
                  className="w-full px-2.5 py-1.5 rounded border border-slate-300 text-xs font-mono"
                  style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}
                  value={assessment.predictive.mw}
                  onChange={(e) => updatePred({ mw: Number(e.target.value) })}
                />
              </div>

              <div
                className="text-[11px] rounded-lg border px-3 py-2 space-y-1"
                style={{ backgroundColor: '#F8FAFC', borderColor: '#CBD5E1', color: '#0F172A' }}
              >
                <div><strong>Estimator Source:</strong> {pred.chromophoreSummary}</div>
                <div style={{ color: '#475569' }}>{pred.confidenceNote}</div>
              </div>

              <button
                type="button"
                onClick={() => {
                  commit({
                    ...assessment,
                    activeSection: 'calibration',
                    calibration: {
                      ...assessment.calibration,
                      wavelengthNm: pred.estimatedLambdaMaxNm,
                      mw: assessment.predictive.mw,
                      pathlengthCm: assessment.predictive.pathlengthCm,
                      sampleLabel: `${assessment.predictive.sampleName} Sample`,
                    },
                  });
                }}
                className="w-full py-2 rounded-lg text-xs font-semibold cursor-pointer"
                style={{ backgroundColor: '#10B981', color: '#0F172A' }}
              >
                Send λmax ({pred.estimatedLambdaMaxNm} nm) &amp; MW to Section 2 Wet-Lab Calibration →
              </button>
            </div>

            {/* Right: KPIs + Simulated UV-Vis Spectrum */}
            <div className="lg:col-span-7 space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {[
                  { info: 'kpi_lambda', label: 'Est. λmax', val: `${pred.estimatedLambdaMaxNm} nm`, sub: pred.phShiftNm !== 0 ? `pH shift ${pred.phShiftNm > 0 ? '+' : ''}${pred.phShiftNm} nm` : `Cutoff ${pred.solventCutoffNm} nm` },
                  { info: 'kpi_eps_est', label: 'Est. ε', val: `${pred.estimatedEpsilon.toLocaleString()}`, sub: 'L·mol⁻¹·cm⁻¹' },
                  { info: 'kpi_a1_est', label: 'Est. A¹%₁cm', val: `${pred.estimatedA1Pct1Cm}`, sub: '100 mL·g⁻¹·cm⁻¹' },
                  { info: 'kpi_a_est', label: 'Est. A_est', val: `${pred.estimatedAbsorbance.toFixed(4)}`, sub: 'ESTIMATED AU' },
                ].map((k) => (
                  <div
                    key={k.label}
                    data-m9-info={k.info}
                    className="m7-white-box rounded-xl border border-slate-300 p-3 cursor-help"
                    style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}
                  >
                    <div className="text-[10px] font-mono uppercase" style={{ color: '#64748B' }}>{k.label}</div>
                    <div className="text-lg font-bold font-mono" style={{ color: '#0F172A' }}>{k.val}</div>
                    <div className="text-[10px]" style={{ color: '#475569' }}>{k.sub}</div>
                  </div>
                ))}
              </div>

              {/* Simulated UV-Vis Spectrum SVG */}
              <div data-m9-info="pred_spectrum" className="m7-white-box rounded-xl border border-slate-300 p-4 space-y-2.5" style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold flex items-center gap-1.5" style={{ color: '#0F172A' }}>
                      <Activity className="w-4 h-4 text-amber-600" /> Simulated UV-Vis Spectrum (200–700 nm)
                    </h3>
                    <span
                      className="inline-block mt-0.5 text-[10px] font-mono font-bold px-2 py-0.5 rounded"
                      style={{ backgroundColor: windowBadge.bg, color: windowBadge.text }}
                    >
                      {windowBadge.label}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => downloadSvgAsPng('m9-pred-svg', `${assessment.predictive.sampleName} — ESTIMATED UV-Vis Spectrum`, `m9_estimated_spectrum.png`)}
                    className="px-2.5 py-1 rounded text-[10px] font-mono flex items-center gap-1 cursor-pointer"
                    style={{ backgroundColor: '#0F172A', color: '#FFFFFF' }}
                  >
                    <Download className="w-3 h-3" /> PNG
                  </button>
                </div>

                {(() => {
                  const pL = 54;
                  const pT = 28;
                  const pW = 406;
                  const pH = 186;
                  const pB = pT + pH;
                  const maxY = Math.max(1.2, Math.ceil((Math.max(...pred.spectrum.map((p) => p.absorbance), 0.9) * 1.1) * 5) / 5);
                  const xFor = (nm: number) => pL + ((nm - 200) / 500) * pW;
                  const yFor = (a: number) => pB - (Math.min(maxY, Math.max(0, a)) / maxY) * pH;
                  const d = pred.spectrum.map((p, i) => `${i === 0 ? 'M' : 'L'} ${xFor(p.nm).toFixed(1)} ${yFor(p.absorbance).toFixed(1)}`).join(' ');
                  const optTop = yFor(Math.min(0.8, maxY));
                  const optBot = yFor(0.2);

                  return (
                    <svg id="m9-pred-svg" viewBox="0 0 480 265" className="w-full h-auto block rounded border border-slate-200" style={{ backgroundColor: '#FFFFFF' }}>
                      <rect x="0" y="0" width="480" height="265" fill="#FFFFFF" />
                      <text x="257" y="17" textAnchor="middle" fontSize="10.5" fontWeight="bold" fill="#0F172A" fontFamily="system-ui, sans-serif">
                        {assessment.predictive.sampleName} — ESTIMATED / SIMULATED Spectrum
                      </text>
                      {/* Optimal Beer-Lambert band */}
                      <rect x={pL} y={optTop} width={pW} height={Math.max(0, optBot - optTop)} fill="#DCFCE7" opacity="0.55" />
                      <text x={pL + pW - 4} y={optTop + 10} textAnchor="end" fontSize="7.5" fill="#166534" fontFamily="system-ui, sans-serif">
                        Optimal 0.2–0.8 AU
                      </text>
                      {/* Solvent UV cutoff line */}
                      <line x1={xFor(Math.max(200, pred.solventCutoffNm))} y1={pT} x2={xFor(Math.max(200, pred.solventCutoffNm))} y2={pB} stroke="#DC2626" strokeWidth="1" strokeDasharray="4,3" />
                      <text x={xFor(Math.max(200, pred.solventCutoffNm)) + 3} y={pT + 10} fontSize="7.5" fill="#B91C1C" fontFamily="system-ui, sans-serif">
                        UV cutoff {pred.solventCutoffNm} nm
                      </text>

                      <rect x={pL} y={pT} width={pW} height={pH} fill="none" stroke="#0F172A" strokeWidth="1.2" />

                      {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
                        const val = maxY * frac;
                        const yy = yFor(val);
                        return (
                          <g key={frac}>
                            {frac > 0 && frac < 1 && <line x1={pL} y1={yy} x2={pL + pW} y2={yy} stroke="#E2E8F0" strokeWidth="0.8" strokeDasharray="3,3" />}
                            <text x={pL - 6} y={yy + 3} textAnchor="end" fontSize="9" fill="#0F172A" fontFamily="ui-monospace, monospace">
                              {val.toFixed(2)}
                            </text>
                          </g>
                        );
                      })}
                      {[200, 300, 400, 500, 600, 700].map((nm) => (
                        <g key={nm}>
                          <line x1={xFor(nm)} y1={pB} x2={xFor(nm)} y2={pB + 4} stroke="#0F172A" strokeWidth="1.1" />
                          <text x={xFor(nm)} y={pB + 15} textAnchor="middle" fontSize="9" fill="#0F172A" fontFamily="ui-monospace, monospace">
                            {nm}
                          </text>
                        </g>
                      ))}

                      <path d={d} fill="none" stroke="#D97706" strokeWidth="2.3" strokeLinejoin="round" />
                      {/* Peak marker */}
                      <circle cx={xFor(pred.estimatedLambdaMaxNm)} cy={yFor(pred.estimatedAbsorbance)} r="4" fill="#D97706" stroke="#FFFFFF" strokeWidth="1.3">
                        <title>Estimated λmax: {pred.estimatedLambdaMaxNm} nm, A_est ≈ {pred.estimatedAbsorbance.toFixed(4)} AU</title>
                      </circle>
                      <text x={Math.min(pL + pW - 42, Math.max(pL + 42, xFor(pred.estimatedLambdaMaxNm)))} y={Math.max(pT + 22, yFor(pred.estimatedAbsorbance) - 8)} textAnchor="middle" fontSize="8.5" fontWeight="bold" fill="#92400E" fontFamily="ui-monospace, monospace">
                        λmax≈{pred.estimatedLambdaMaxNm}nm
                      </text>

                      {/* Watermark tag */}
                      <text x={pL + pW - 6} y={pB - 6} textAnchor="end" fontSize="8" fontWeight="bold" fill="#B45309" opacity="0.8" fontFamily="ui-monospace, monospace">
                        ESTIMATED / SIMULATED
                      </text>

                      <text x={pL + pW / 2} y="250" textAnchor="middle" fontSize="10" fontWeight="bold" fill="#0F172A" fontFamily="system-ui, sans-serif">
                        Wavelength (nm)
                      </text>
                      <text transform={`translate(15 ${pT + pH / 2}) rotate(-90)`} textAnchor="middle" fontSize="10" fontWeight="bold" fill="#0F172A" fontFamily="system-ui, sans-serif">
                        Est. Absorbance (AU)
                      </text>
                    </svg>
                  );
                })()}

                <div
                  className="text-[11px] rounded-lg border px-3 py-2 space-y-1"
                  style={{ backgroundColor: '#F8FAFC', borderColor: '#CBD5E1', color: '#0F172A' }}
                >
                  <div><strong>Operating Window:</strong> {pred.windowNote}</div>
                  <div><strong>Molar Concentration (c):</strong> {(pred.molarConcM * 1e6).toFixed(3)} µM · <strong>Beer–Lambert Formula:</strong> A_est = ε × b × c = {pred.estimatedEpsilon.toLocaleString()} × {assessment.predictive.pathlengthCm} × {pred.molarConcM.toExponential(3)} = <strong>{pred.estimatedAbsorbance.toFixed(4)} AU</strong></div>
                  {pred.warnings.slice(1).map((w, i) => (
                    <div key={i} style={{ color: '#92400E' }}>• {w}</div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SECTION 2: WET-LAB CALIBRATION (CALIBRATED) */}
      {assessment.activeSection === 'calibration' && (
        <div className="space-y-4">
          {/* Mandatory Calibrated Tag Banner */}
          <div
            className="rounded-xl border px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
            style={{ backgroundColor: '#ECFDF5', borderColor: '#10B981', color: '#065F46' }}
          >
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" style={{ color: '#059669' }} />
              <span>
                <strong>CALIBRATED — Wet-Lab Beer–Lambert Assay.</strong> Uses your actual measured absorbance (<em>A</em>), blank (<em>A_blank</em>), pathlength (<em>b</em>), dilution factor (<em>DF</em>), and standard-curve points. Standards automatically sync with Module 10 Diagnostics.
              </span>
            </div>
            <span
              className="px-2 py-0.5 rounded font-mono text-[10px] font-bold shrink-0"
              style={{ backgroundColor: '#10B981', color: '#0F172A' }}
            >
              CALIBRATED
            </span>
          </div>

          {/* KPI Summary Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            {[
              { info: 'kpi_r2', label: 'R² (Linearity)', val: cal.r2.toFixed(5), sub: `Adj R² ${cal.adjR2.toFixed(5)}` },
              { info: 'kpi_eps_true', label: 'True ε', val: cal.trueEpsilon.toLocaleString(), sub: 'L·mol⁻¹·cm⁻¹' },
              { info: 'kpi_a1_true', label: 'True A¹%₁cm', val: cal.trueA1Pct1Cm.toFixed(1), sub: '100 mL·g⁻¹·cm⁻¹' },
              { info: 'kpi_lod_loq', label: 'LOD / LOQ', val: `${cal.lod.toFixed(2)} / ${cal.loq.toFixed(2)}`, sub: `${assessment.calibration.concUnit} (ICH Q2)` },
              { info: 'kpi_df_conc', label: 'DF-Adjusted Conc', val: `${cal.dfAdjustedConc.toFixed(3)}`, sub: `${assessment.calibration.concUnit} (DF ${assessment.calibration.dilutionFactor}×)` },
            ].map((k) => (
              <div
                key={k.label}
                data-m9-info={k.info}
                className="m7-white-box rounded-xl border border-slate-300 p-3 cursor-help"
                style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}
              >
                <div className="text-[10px] font-mono uppercase" style={{ color: '#64748B' }}>{k.label}</div>
                <div className="text-lg font-bold font-mono" style={{ color: '#0F172A' }}>{k.val}</div>
                <div className="text-[10px]" style={{ color: '#475569' }}>{k.sub}</div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Left: Measured Sample & Calibration Inputs */}
            <div className="lg:col-span-5 m7-white-box rounded-xl border border-slate-300 p-4 space-y-3" style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}>
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold flex items-center gap-1.5" style={{ color: '#0F172A' }}>
                  <FlaskConical className="w-4 h-4 text-emerald-600" /> Wet-Lab Assay Inputs
                </h3>
                <button
                  type="button"
                  onClick={() => updateCal({ standards: CURCUMIN_DEMO_STDS, measuredAbsorbance: 0.515, blankAbsorbance: 0.002, pathlengthCm: 1.0, dilutionFactor: 10, wavelengthNm: 425, mw: 368.38 })}
                  className="text-[10px] font-mono px-2 py-0.5 rounded border border-slate-300 cursor-pointer"
                  style={{ backgroundColor: '#F1F5F9', color: '#0F172A' }}
                >
                  Load Demo Curve
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-semibold mb-1" style={{ color: '#334155' }}>Measured A (sample)</label>
                  <input
                    type="number"
                    step="0.001"
                    className="w-full px-2.5 py-1.5 rounded border border-slate-300 text-xs font-mono"
                    style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}
                    value={assessment.calibration.measuredAbsorbance}
                    onChange={(e) => updateCal({ measuredAbsorbance: Number(e.target.value) })}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold mb-1" style={{ color: '#334155' }}>Blank A_blank</label>
                  <input
                    type="number"
                    step="0.001"
                    className="w-full px-2.5 py-1.5 rounded border border-slate-300 text-xs font-mono"
                    style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}
                    value={assessment.calibration.blankAbsorbance}
                    onChange={(e) => updateCal({ blankAbsorbance: Number(e.target.value) })}
                  />
                </div>
              </div>

              <div className="grid grid-cols-4 gap-2">
                <div>
                  <label className="block text-[10.5px] font-semibold mb-1" style={{ color: '#334155' }}>b (cm)</label>
                  <input
                    type="number"
                    step="0.1"
                    min="0.01"
                    className="w-full px-2 py-1.5 rounded border border-slate-300 text-xs font-mono"
                    style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}
                    value={assessment.calibration.pathlengthCm}
                    onChange={(e) => updateCal({ pathlengthCm: Number(e.target.value) })}
                  />
                </div>
                <div>
                  <label className="block text-[10.5px] font-semibold mb-1" style={{ color: '#334155' }}>DF (×)</label>
                  <input
                    type="number"
                    step="1"
                    min="0.01"
                    className="w-full px-2 py-1.5 rounded border border-slate-300 text-xs font-mono"
                    style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}
                    value={assessment.calibration.dilutionFactor}
                    onChange={(e) => updateCal({ dilutionFactor: Number(e.target.value) })}
                  />
                </div>
                <div>
                  <label className="block text-[10.5px] font-semibold mb-1" style={{ color: '#334155' }}>λ (nm)</label>
                  <input
                    type="number"
                    step="1"
                    className="w-full px-2 py-1.5 rounded border border-slate-300 text-xs font-mono"
                    style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}
                    value={assessment.calibration.wavelengthNm}
                    onChange={(e) => updateCal({ wavelengthNm: Number(e.target.value) })}
                  />
                </div>
                <div>
                  <label className="block text-[10.5px] font-semibold mb-1" style={{ color: '#334155' }}>Unit</label>
                  <select
                    className="w-full px-1 py-1.5 rounded border border-slate-300 text-xs font-mono"
                    style={{ backgroundColor: '#F8FAFC', color: '#0F172A' }}
                    value={assessment.calibration.concUnit}
                    onChange={(e) => updateCal({ concUnit: e.target.value as UvVisCalUnit })}
                  >
                    <option value="ug/mL">µg/mL</option>
                    <option value="mg/mL">mg/mL</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-semibold mb-1" style={{ color: '#334155' }}>Sample Label</label>
                  <input
                    type="text"
                    className="w-full px-2.5 py-1.5 rounded border border-slate-300 text-xs"
                    style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}
                    value={assessment.calibration.sampleLabel}
                    onChange={(e) => updateCal({ sampleLabel: e.target.value })}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold mb-1" style={{ color: '#334155' }}>MW (g/mol)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="1"
                    className="w-full px-2.5 py-1.5 rounded border border-slate-300 text-xs font-mono"
                    style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}
                    value={assessment.calibration.mw}
                    onChange={(e) => updateCal({ mw: Number(e.target.value) })}
                  />
                </div>
              </div>

              {/* Standard Curve Points Editor */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold" style={{ color: '#0F172A' }}>
                    Standard Curve Points ({assessment.calibration.standards.length})
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const stds = assessment.calibration.standards;
                      const last = stds[stds.length - 1];
                      const nextConc = last ? Number((last.conc + 2).toFixed(2)) : 2;
                      const nextAbs = last ? Number((last.absorbance + 0.145).toFixed(3)) : 0.148;
                      updateCal({
                        standards: [...stds, { id: `STD-${stds.length + 1}`, conc: nextConc, absorbance: nextAbs }],
                      });
                    }}
                    className="px-2 py-1 rounded text-[10.5px] font-semibold flex items-center gap-1 cursor-pointer"
                    style={{ backgroundColor: '#0F172A', color: '#FFFFFF' }}
                  >
                    <Plus className="w-3 h-3" /> Add Point
                  </button>
                </div>

                <div className="overflow-x-auto border border-slate-300 rounded">
                  <table className="w-full text-[11px] font-mono">
                    <thead style={{ backgroundColor: '#1E293B', color: '#FFFFFF' }}>
                      <tr>
                        <th className="px-2 py-1 text-left">ID</th>
                        <th className="px-2 py-1 text-right">Conc ({assessment.calibration.concUnit})</th>
                        <th className="px-2 py-1 text-right">Abs (AU)</th>
                        <th className="px-1.5 py-1 text-center">Del</th>
                      </tr>
                    </thead>
                    <tbody>
                      {assessment.calibration.standards.map((s, idx) => (
                        <tr key={s.id} className="border-t border-slate-200" style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}>
                          <td className="px-2 py-1 font-semibold">{s.id}</td>
                          <td className="px-1.5 py-0.5 text-right">
                            <input
                              type="number"
                              step="0.1"
                              className="w-20 px-1.5 py-0.5 border border-slate-300 rounded text-right text-[11px]"
                              style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}
                              value={s.conc}
                              onChange={(e) => {
                                const next = [...assessment.calibration.standards];
                                next[idx] = { ...next[idx], conc: Number(e.target.value) };
                                updateCal({ standards: next });
                              }}
                            />
                          </td>
                          <td className="px-1.5 py-0.5 text-right">
                            <input
                              type="number"
                              step="0.001"
                              className="w-20 px-1.5 py-0.5 border border-slate-300 rounded text-right text-[11px]"
                              style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}
                              value={s.absorbance}
                              onChange={(e) => {
                                const next = [...assessment.calibration.standards];
                                next[idx] = { ...next[idx], absorbance: Number(e.target.value) };
                                updateCal({ standards: next });
                              }}
                            />
                          </td>
                          <td className="px-1.5 py-1 text-center">
                            <button
                              type="button"
                              disabled={assessment.calibration.standards.length <= 2}
                              onClick={() => updateCal({ standards: assessment.calibration.standards.filter((_, i) => i !== idx) })}
                              className="text-rose-600 disabled:opacity-30 cursor-pointer"
                              aria-label="Remove standard"
                            >
                              <Trash2 className="w-3.5 h-3.5 inline" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            {/* Right: Publication-Grade Standard Curve + Conclusion */}
            <div className="lg:col-span-7 space-y-4">
              <div data-m9-info="cal_curve_svg" className="m7-white-box rounded-xl border border-slate-300 p-4 space-y-2.5" style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold flex items-center gap-1.5" style={{ color: '#0F172A' }}>
                      <Activity className="w-4 h-4 text-emerald-600" /> Beer–Lambert Calibration Curve ({assessment.calibration.wavelengthNm} nm)
                    </h3>
                    <span
                      className="inline-block mt-0.5 text-[10px] font-mono font-bold px-2 py-0.5 rounded"
                      style={{ backgroundColor: linBadge.bg, color: linBadge.text }}
                    >
                      {linBadge.label}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => downloadSvgAsPng('m9-cal-svg', `${assessment.calibration.sampleLabel} — CALIBRATED Beer-Lambert Curve`, `m9_calibrated_curve.png`)}
                    className="px-2.5 py-1 rounded text-[10px] font-mono flex items-center gap-1 cursor-pointer"
                    style={{ backgroundColor: '#0F172A', color: '#FFFFFF' }}
                  >
                    <Download className="w-3 h-3" /> PNG
                  </button>
                </div>

                {(() => {
                  const pL = 56;
                  const pT = 30;
                  const pW = 402;
                  const pH = 192;
                  const pB = pT + pH;
                  const xsAll = [...cal.residuals.map((r) => r.conc), cal.rawConc].filter((v) => Number.isFinite(v) && v >= 0);
                  const ysAll = [...cal.residuals.map((r) => r.netAbs), cal.netAbsorbance].filter((v) => Number.isFinite(v) && v >= 0);
                  const maxX = Math.max(1, (xsAll.length ? Math.max(...xsAll) : 12) * 1.1);
                  const maxY = Math.max(0.2, (ysAll.length ? Math.max(...ysAll) : 1.0) * 1.12);
                  const xFor = (x: number) => pL + (Math.max(0, Math.min(maxX, x)) / maxX) * pW;
                  const yFor = (y: number) => pB - (Math.max(0, Math.min(maxY, y)) / maxY) * pH;
                  const y0 = cal.intercept;
                  const y1 = cal.intercept + cal.slope * maxX;

                  return (
                    <svg id="m9-cal-svg" viewBox="0 0 480 278" className="w-full h-auto block rounded border border-slate-200" style={{ backgroundColor: '#FFFFFF' }}>
                      <rect x="0" y="0" width="480" height="278" fill="#FFFFFF" />
                      <text x="257" y="18" textAnchor="middle" fontSize="10.5" fontWeight="bold" fill="#0F172A" fontFamily="system-ui, sans-serif">
                        y = {cal.slope.toFixed(5)}x {cal.intercept >= 0 ? '+' : '−'} {Math.abs(cal.intercept).toFixed(5)}   |   R² = {cal.r2.toFixed(5)}
                      </text>
                      <rect x={pL} y={pT} width={pW} height={pH} fill="#FFFFFF" stroke="#0F172A" strokeWidth="1.2" />

                      {[0, 0.25, 0.5, 0.75, 1].map((f) => {
                        const yVal = maxY * f;
                        const xVal = maxX * f;
                        return (
                          <g key={f}>
                            {f > 0 && f < 1 && <line x1={pL} y1={yFor(yVal)} x2={pL + pW} y2={yFor(yVal)} stroke="#E2E8F0" strokeWidth="0.8" strokeDasharray="3,3" />}
                            <text x={pL - 6} y={yFor(yVal) + 3} textAnchor="end" fontSize="9" fill="#0F172A" fontFamily="ui-monospace, monospace">
                              {yVal.toFixed(2)}
                            </text>
                            <text x={xFor(xVal)} y={pB + 15} textAnchor="middle" fontSize="9" fill="#0F172A" fontFamily="ui-monospace, monospace">
                              {xVal.toFixed(1)}
                            </text>
                          </g>
                        );
                      })}

                      {/* OLS Regression line */}
                      <line x1={xFor(0)} y1={yFor(y0)} x2={xFor(maxX)} y2={yFor(y1)} stroke="#0F172A" strokeWidth="1.8" />

                      {/* Drop lines for unknown sample */}
                      {cal.rawConc >= 0 && cal.netAbsorbance >= 0 && (
                        <g>
                          <line x1={pL} y1={yFor(cal.netAbsorbance)} x2={xFor(cal.rawConc)} y2={yFor(cal.netAbsorbance)} stroke="#059669" strokeWidth="1.1" strokeDasharray="4,3" />
                          <line x1={xFor(cal.rawConc)} y1={yFor(cal.netAbsorbance)} x2={xFor(cal.rawConc)} y2={pB} stroke="#059669" strokeWidth="1.1" strokeDasharray="4,3" />
                          <polygon
                            points={`${xFor(cal.rawConc)},${yFor(cal.netAbsorbance) - 6} ${xFor(cal.rawConc) + 6},${yFor(cal.netAbsorbance)} ${xFor(cal.rawConc)},${yFor(cal.netAbsorbance) + 6} ${xFor(cal.rawConc) - 6},${yFor(cal.netAbsorbance)}`}
                            fill="#10B981"
                            stroke="#064E3B"
                            strokeWidth="1.2"
                          >
                            <title>Unknown sample: A_net = {cal.netAbsorbance.toFixed(4)} → C_raw = {cal.rawConc.toFixed(3)} {assessment.calibration.concUnit}</title>
                          </polygon>
                        </g>
                      )}

                      {/* Standard points */}
                      {cal.residuals.map((r) => (
                        <circle key={r.id} cx={xFor(r.conc)} cy={yFor(r.netAbs)} r="4" fill="#FFFFFF" stroke="#0284C7" strokeWidth="2">
                          <title>{r.id}: {r.conc} {assessment.calibration.concUnit} → A_net = {r.netAbs.toFixed(4)} (resid {r.residual.toFixed(4)})</title>
                        </circle>
                      ))}

                      <text x={pL + pW - 6} y={pB - 6} textAnchor="end" fontSize="8" fontWeight="bold" fill="#059669" opacity="0.85" fontFamily="ui-monospace, monospace">
                        CALIBRATED
                      </text>
                      <text x={pL + pW / 2} y="262" textAnchor="middle" fontSize="10" fontWeight="bold" fill="#0F172A" fontFamily="system-ui, sans-serif">
                        Concentration ({assessment.calibration.concUnit})
                      </text>
                      <text transform={`translate(15 ${pT + pH / 2}) rotate(-90)`} textAnchor="middle" fontSize="10" fontWeight="bold" fill="#0F172A" fontFamily="system-ui, sans-serif">
                        Blank-Corrected Absorbance (AU)
                      </text>
                    </svg>
                  );
                })()}

                <div
                  className="text-[11px] rounded-lg border px-3 py-2.5 space-y-1 leading-relaxed"
                  style={{ backgroundColor: '#F8FAFC', borderColor: '#CBD5E1', color: '#0F172A' }}
                >
                  <div>
                    <strong>Calibrated Result:</strong> Net absorbance <strong>A_net = {cal.netAbsorbance.toFixed(5)} AU</strong> (A − A_blank) gives an in-cuvette concentration of <strong>{cal.rawConc.toFixed(4)} {assessment.calibration.concUnit}</strong>. Multiplying by DF ({assessment.calibration.dilutionFactor}×) yields stock concentration <strong>{cal.dfAdjustedConc.toFixed(4)} {assessment.calibration.concUnit}</strong>.
                  </div>
                  <div><strong>Range &amp; Linearity:</strong> {cal.rangeNote} {cal.linearityNote}</div>
                  {cal.warnings.map((w, i) => (
                    <div key={i} style={{ color: '#92400E' }}>• {w}</div>
                  ))}
                </div>
              </div>
            </div>

            {/* FULL-WIDTH: Residual Diagnostics Table */}
            <div
              data-m9-info="residuals_table"
              className="lg:col-span-12 m7-white-box rounded-xl border border-slate-300 p-4 space-y-2.5"
              style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold" style={{ color: '#0F172A' }}>
                  Calibration Residuals &amp; Outlier Diagnostics (Sy = {cal.seY.toFixed(5)} AU)
                </h3>
                <button
                  type="button"
                  onClick={downloadResidualsCsv}
                  className="px-2.5 py-1 rounded text-[10.5px] font-mono font-semibold flex items-center gap-1.5 cursor-pointer"
                  style={{ backgroundColor: '#0F172A', color: '#FFFFFF' }}
                >
                  <Download className="w-3.5 h-3.5" /> Download Table (CSV)
                </button>
              </div>
              <div className="overflow-x-auto border border-slate-300 rounded">
                <table className="w-full text-[11px] font-mono">
                  <thead style={{ backgroundColor: '#1E293B', color: '#FFFFFF' }}>
                    <tr>
                      <th className="px-2.5 py-1.5 text-left">Standard</th>
                      <th className="px-2 py-1.5 text-right">Conc ({assessment.calibration.concUnit})</th>
                      <th className="px-2 py-1.5 text-right">Raw A</th>
                      <th className="px-2 py-1.5 text-right">Net A (A − A_blank)</th>
                      <th className="px-2 py-1.5 text-right">Predicted ŷ</th>
                      <th className="px-2 py-1.5 text-right">Residual (e)</th>
                      <th className="px-2 py-1.5 text-right">z-Residual</th>
                      <th className="px-2.5 py-1.5 text-center">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {cal.residuals.map((r) => {
                      const flagged = Math.abs(r.zResidual) > 2.5;
                      return (
                        <tr key={r.id} className="border-t border-slate-200" style={{ backgroundColor: flagged ? '#FEF2F2' : '#FFFFFF', color: '#0F172A' }}>
                          <td className="px-2.5 py-1 font-bold">{r.id}</td>
                          <td className="px-2 py-1 text-right">{r.conc.toFixed(2)}</td>
                          <td className="px-2 py-1 text-right">{r.rawAbs.toFixed(4)}</td>
                          <td className="px-2 py-1 text-right">{r.netAbs.toFixed(4)}</td>
                          <td className="px-2 py-1 text-right">{r.predicted.toFixed(4)}</td>
                          <td className="px-2 py-1 text-right">{r.residual >= 0 ? '+' : ''}{r.residual.toFixed(5)}</td>
                          <td className="px-2 py-1 text-right">{r.zResidual >= 0 ? '+' : ''}{r.zResidual.toFixed(2)}</td>
                          <td className="px-2.5 py-1 text-center">
                            <span
                              className="px-2 py-0.5 rounded font-semibold text-[10px]"
                              style={flagged ? { backgroundColor: '#FEE2E2', color: '#991B1B' } : { backgroundColor: '#DCFCE7', color: '#166534' }}
                            >
                              {flagged ? 'OUTLIER?' : 'OK'}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SECTION 3: FORMULA, WORKFLOW & ICH Q2(R1) GUIDELINE */}
      {assessment.activeSection === 'guide' && (
        <div className="space-y-4">
          {/* Step-by-Step Workflow Cards */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="m7-white-box rounded-xl border border-slate-300 p-4 space-y-2.5" style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}>
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold" style={{ color: '#0F172A' }}>
                  Workflow A — Section 1: Predictive / Triage
                </h3>
                <span className="text-[9.5px] font-mono font-bold px-2 py-0.5 rounded" style={{ backgroundColor: '#FEF3C7', color: '#92400E' }}>
                  ESTIMATED / SIMULATED
                </span>
              </div>
              <ol className="list-decimal list-inside space-y-1.5 text-[11.5px] leading-relaxed" style={{ color: '#1E293B' }}>
                <li><strong>Choose Input Mode:</strong> Select <em>By Name</em> (known APIs), <em>By SMILES (Novel)</em> (NCEs / modified analogs with automatic offline MW &amp; formula), or <em>From M2</em> (saved ligands).</li>
                <li><strong>Select Medium &amp; Conditions:</strong> Pick your exact solvent (verify UV cutoff ≥ 12–15 nm below λmax), buffer pH, concentration unit, and cuvette pathlength (<em>b</em> = 1.0 cm standard quartz).</li>
                <li><strong>Check Operating Window:</strong> Target estimated <strong>A_est between 0.20 and 0.80 AU</strong>. If &gt; 1.50 AU, dilute sample before going to the bench to prevent stray-light saturation.</li>
                <li><strong>Forward to Wet-Lab:</strong> Click <em>Send λmax &amp; MW to Section 2</em> to pre-populate your experimental setup. Never cite Section 1 values as final assay results.</li>
              </ol>
            </div>

            <div className="m7-white-box rounded-xl border border-slate-300 p-4 space-y-2.5" style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}>
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold" style={{ color: '#0F172A' }}>
                  Workflow B — Section 2: Wet-Lab Calibration
                </h3>
                <span className="text-[9.5px] font-mono font-bold px-2 py-0.5 rounded" style={{ backgroundColor: '#DCFCE7', color: '#166534' }}>
                  CALIBRATED
                </span>
              </div>
              <ol className="list-decimal list-inside space-y-1.5 text-[11.5px] leading-relaxed" style={{ color: '#1E293B' }}>
                <li><strong>Run Matched Blank:</strong> Zero the instrument with the exact solvent/buffer used for standards and record <em>A_blank</em>.</li>
                <li><strong>Measure ≥ 5 Standards:</strong> Prepare serial dilutions spanning 80–120% of your target assay concentration (ICH Q2(R1)) and enter raw absorbance readings.</li>
                <li><strong>Verify Linearity &amp; Residuals:</strong> Confirm <strong>R² ≥ 0.999</strong> (assay) or ≥ 0.995 (screening) and inspect standardized residuals (<em>|z| &gt; 2.5</em> flags potential outliers).</li>
                <li><strong>Measure Unknown &amp; Apply DF:</strong> Enter raw sample absorbance (<em>A</em>) and Dilution Factor (<em>DF</em>). Confirm <em>C_raw</em> falls inside the standard range and ≥ LOQ, then read <em>DF-Adjusted Stock Conc</em>.</li>
                <li><strong>Archive &amp; Export:</strong> Download the residual diagnostics CSV table, export graph PNGs, and generate your complete academic Result PDF.</li>
              </ol>
            </div>
          </div>

          {/* Core Analytical Equations Table */}
          <div className="m7-white-box rounded-xl border border-slate-300 p-4 space-y-2.5" style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}>
            <h3 className="text-sm font-bold" style={{ color: '#0F172A' }}>
              Core Beer–Lambert &amp; ICH Q2(R1) Validation Equations
            </h3>
            <div className="overflow-x-auto border border-slate-300 rounded">
              <table className="w-full text-[11px]">
                <thead style={{ backgroundColor: '#1E293B', color: '#FFFFFF' }}>
                  <tr>
                    <th className="px-2.5 py-2 text-left">Parameter</th>
                    <th className="px-2.5 py-2 text-left">Formula</th>
                    <th className="px-2.5 py-2 text-left">Units &amp; Interpretation</th>
                    <th className="px-2.5 py-2 text-left">Acceptance Guideline</th>
                  </tr>
                </thead>
                <tbody className="font-mono text-[10.5px]">
                  {[
                    ['Beer–Lambert Law', 'A = ε · b · c', 'A: AU | ε: L·mol⁻¹·cm⁻¹ | b: cm | c: mol/L', 'Linear region: 0.20–0.80 AU optimal'],
                    ['Blank Correction', 'A_net = A − A_blank', 'Removes solvent/cuvette background', 'Use identical buffer & matched quartz cell'],
                    ['Specific Absorbance', 'A¹%₁cm = (m / b) × factor', 'factor = 10,000 (µg/mL) or 10 (mg/mL)', 'Monograph constant at specified λ & solvent'],
                    ['Molar Absorptivity (ε)', 'ε = (A¹%₁cm × MW) / 10', 'L·mol⁻¹·cm⁻¹', 'Compare true ε vs. literature anchor'],
                    ['OLS Calibration', 'ŷ = m · C + c', 'm: slope (sensitivity) | c: intercept', 'Small intercept; random residual scatter'],
                    ['Determination (R²)', 'R² = 1 − (SS_res / SS_tot)', 'Fraction of variance explained (0–1)', '≥ 0.999 ICH Q2 assay | ≥ 0.995 screening'],
                    ['ICH Q2(R1) LOD', 'LOD = 3.3 × (Sy / |m|)', 'Same unit as concentration axis', 'Minimum reliably detectable conc.'],
                    ['ICH Q2(R1) LOQ', 'LOQ = 10 × (Sy / |m|)', 'Same unit as concentration axis', 'Unknown C_raw must be ≥ LOQ'],
                    ['Dilution Adjustment', 'C_stock = [(A_net − c) / m] × DF', 'Original undiluted sample conc.', 'Verify C_raw lies inside calibrated range'],
                    ['Std. Residual (z)', 'z_i = (A_net,i − ŷ_i) / Sy', 'Dimensionless deviation from line', '|z| > 2.5 flags potential outlier standard'],
                  ].map((row) => (
                    <tr key={row[0]} className="border-t border-slate-200" style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}>
                      <td className="px-2.5 py-1.5 font-sans font-semibold">{row[0]}</td>
                      <td className="px-2.5 py-1.5" style={{ color: '#0369A1' }}>{row[1]}</td>
                      <td className="px-2.5 py-1.5 font-sans">{row[2]}</td>
                      <td className="px-2.5 py-1.5 font-sans" style={{ color: '#047857' }}>{row[3]}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Solvent UV Cutoff Reference + Practical Pitfalls */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-7 m7-white-box rounded-xl border border-slate-300 p-4 space-y-2.5" style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}>
              <h3 className="text-sm font-bold" style={{ color: '#0F172A' }}>
                Solvent UV Cutoff Reference Guide
              </h3>
              <div className="overflow-x-auto border border-slate-300 rounded">
                <table className="w-full text-[11px]">
                  <thead style={{ backgroundColor: '#1E293B', color: '#FFFFFF' }}>
                    <tr>
                      <th className="px-2.5 py-1.5 text-left">Solvent</th>
                      <th className="px-2 py-1.5 text-right">UV Cutoff</th>
                      <th className="px-2 py-1.5 text-right">Polarity</th>
                      <th className="px-2.5 py-1.5 text-left">Practical Note</th>
                    </tr>
                  </thead>
                  <tbody>
                    {UVVIS_SOLVENTS.map((s) => (
                      <tr key={s.id} className="border-t border-slate-200" style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}>
                        <td className="px-2.5 py-1 font-semibold">{s.label}</td>
                        <td className="px-2 py-1 text-right font-mono">{s.uvCutoffNm} nm</td>
                        <td className="px-2 py-1 text-right font-mono">{s.polarityIndex.toFixed(1)}</td>
                        <td className="px-2.5 py-1" style={{ color: '#475569' }}>{s.note}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="lg:col-span-5 m7-white-box rounded-xl border border-slate-300 p-4 space-y-2" style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}>
              <h3 className="text-sm font-bold" style={{ color: '#0F172A' }}>
                Key Wet-Lab Pitfalls to Avoid
              </h3>
              <ul className="list-disc list-inside space-y-1.5 text-[11px] leading-relaxed" style={{ color: '#1E293B' }}>
                <li><strong>Plastic/glass cuvettes below 340 nm:</strong> Absorb UV strongly and corrupt blank subtraction — use quartz cells.</li>
                <li><strong>Extrapolation outside standards:</strong> Never trust DF-adjusted concentrations when <em>C_raw</em> sits above your highest or below your lowest standard.</li>
                <li><strong>Excipient/lipid turbidity:</strong> Nanoparticle scattering inflates UV-Vis absorbance artificially — centrifuge, filter, or use a matched blank formulation.</li>
                <li><strong>Solvent evaporation:</strong> Volatile solvents (MeOH, ACN, CHCl₃) concentrate samples over time — cap cuvettes tightly during reading.</li>
                <li><strong>Deleting outliers blindly:</strong> Investigate pipetting, bubbles, or scratches first; document every exclusion in Module 19 Notes.</li>
              </ul>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Module9UvVisWorkbench;
