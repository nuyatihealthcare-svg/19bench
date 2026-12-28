import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Download,
  Eye,
  FlaskConical,
  Lock,
  Plus,
  ShieldAlert,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type { ExperimentLedger, ToxicityAlert } from '../../types/experiment';
import type {
  AdministrationRoute,
  CarrierType,
  ExcipientCategory,
  FormulationExcipient,
  NanoConfig,
  RiskLevel,
  SoloIngredientReport,
} from '../../types/module4';
import {
  buildExcipientInstance,
  CARRIER_META,
  evaluateCustomExcipient,
  evaluateModule4Toxicity,
  evaluateSoloIngredient,
  EXCIPIENT_CATALOG,
  getRouteMeta,
  MODULE4_PRESETS,
  ROUTE_CATALOG,
} from './toxicityEngine';

interface Module4ToxicityWorkbenchProps {
  ledger: ExperimentLedger;
  manualId?: string;
  updateLedger: (updater: (prev: ExperimentLedger) => ExperimentLedger) => void;
}

type LeftTab = 'api' | 'excipients' | 'nano';
type RightTab = 'overview' | 'endpoints' | 'formulation' | 'aop' | 'wetlab';

const CUSTOM_CATEGORIES: ExcipientCategory[] = [
  'API',
  'Lipid',
  'Surfactant',
  'Polymer',
  'Co-solvent',
  'Preservative',
  'Stabilizer',
  'Targeting Ligand',
  'Herbal Extract',
  'Custom',
];

const levelBadge = (level: RiskLevel) =>
  level === 'HIGH'
    ? 'border-rose-500/60 bg-rose-950/60 text-rose-300'
    : level === 'MODERATE'
      ? 'border-[#F5A623]/60 bg-[#2D1F0B]/80 text-[#F5A623]'
      : 'border-emerald-500/50 bg-emerald-950/55 text-emerald-300';

const barColor = (level: RiskLevel) =>
  level === 'HIGH' ? '#f43f5e' : level === 'MODERATE' ? '#F5A623' : '#10b981';

const GHS_COLORS = ['#dc2626', '#ea580c', '#f59e0b', '#eab308', '#84cc16', '#10b981'];

export const Module4ToxicityWorkbench: React.FC<Module4ToxicityWorkbenchProps> = ({
  ledger,
  manualId = 'MAN-2026-01',
  updateLedger,
}) => {
  const m2Mol = useMemo(() => {
    const list = ledger.module2_molecules || [];
    return (
      list.find((m) => m.mol_id === ledger.locked_mol_id) ||
      list.find((m) => m.mol_id === ledger.active_mol_id) ||
      list[0] ||
      null
    );
  }, [ledger.module2_molecules, ledger.locked_mol_id, ledger.active_mol_id]);

  const m3Context = useMemo(() => {
    const runs = ledger.module3_runs || [];
    const run =
      runs.find((r) => r.run_id === ledger.locked_m3_run_id) ||
      runs.find((r) => r.run_id === ledger.active_m3_run_id) ||
      runs[0] ||
      null;
    if (!run) return { runId: null, hergDg: null, bestDg: null };
    const perTarget = run.results_summary?.per_target_results || [];
    const bestDg = perTarget.length ? Math.min(...perTarget.map((r) => r.affinity_proxy_kcal_mol)) : null;
    const hergIdx = run.target_panels.findIndex((t) =>
      /herg|kcnh2|card/i.test(`${t.gene_or_enzyme} ${t.pdb_or_af_id}`)
    );
    const hergDg = hergIdx >= 0 && perTarget[hergIdx] ? perTarget[hergIdx].affinity_proxy_kcal_mol : null;
    return { runId: run.run_id, hergDg, bestDg };
  }, [ledger.module3_runs, ledger.locked_m3_run_id, ledger.active_m3_run_id]);

  const [linkedMolId, setLinkedMolId] = useState<string>(m2Mol?.mol_id || 'L-1');
  const [moleculeName, setMoleculeName] = useState<string>(
    m2Mol?.identity?.common_name || ledger.molecule_name || 'Curcumin'
  );
  const [smiles, setSmiles] = useState<string>(
    m2Mol?.identity?.canonical_smiles ||
      ledger.m2?.smiles ||
      'COc1cc(/C=C/C(=O)CC(=O)/C=C/c2ccc(O)c(OC)c2)ccc1O'
  );
  const [route, setRoute] = useState<AdministrationRoute>('ORAL');
  const [nano, setNano] = useState<NanoConfig>({
    carrierType: 'SLN',
    customCarrierName: '',
    particleSizeNm: 148,
    pdi: 0.19,
    zetaPotentialMv: -24,
    pegylated: false,
    biodegradable: true,
    dailyApiDoseMg: 250,
  });
  const [excipients, setExcipients] = useState<FormulationExcipient[]>([
    buildExcipientInstance('compritol', 4.0, 250, 'ORAL'),
    buildExcipientInstance('poloxamer188', 1.2, 250, 'ORAL'),
    buildExcipientInstance('lecithin', 1.5, 250, 'ORAL'),
  ]);
  const [addExcId, setAddExcId] = useState<string>('tween80');
  const [showCustomForm, setShowCustomForm] = useState<boolean>(false);
  const [customDraft, setCustomDraft] = useState({
    name: '',
    category: 'Surfactant' as ExcipientCategory,
    smiles: '',
    concPct: 1.0,
    dailyDoseMg: 25,
    hemolysisRisk: false,
    carpaRisk: false,
    biodegradable: true,
  });

  // Dual mode: null = Complete Formulation, 'API' or excipient.id = Solo Ingredient
  const [soloTargetId, setSoloTargetId] = useState<string | null>(null);
  const [leftTab, setLeftTab] = useState<LeftTab>('api');
  const [rightTab, setRightTab] = useState<RightTab>('overview');
  const [banner, setBanner] = useState<string | null>(null);

  const evaluatedExcipients = useMemo(
    () =>
      excipients.map((e) =>
        e.isCustom
          ? evaluateCustomExcipient(e, route, nano.dailyApiDoseMg)
          : buildExcipientInstance(e.id, e.concentrationPct, nano.dailyApiDoseMg, route)
      ),
    [excipients, nano.dailyApiDoseMg, route]
  );

  const assessment = useMemo(
    () =>
      evaluateModule4Toxicity({
        linkedMolId,
        moleculeName,
        smiles,
        route,
        nano,
        excipients: evaluatedExcipients,
        m3HergDg: m3Context.hergDg,
        m3BestDg: m3Context.bestDg,
        m3RunId: m3Context.runId,
      }),
    [linkedMolId, moleculeName, smiles, route, nano, evaluatedExcipients, m3Context]
  );

  const soloReport: SoloIngredientReport | null = useMemo(() => {
    if (!soloTargetId) return null;
    if (soloTargetId === '__API__') {
      return evaluateSoloIngredient(
        {
          type: 'api',
          name: moleculeName,
          smiles,
          dailyDoseMg: nano.dailyApiDoseMg,
          apiRiskScore: assessment.api_risk_score,
          alerts: assessment.alerts,
        },
        route
      );
    }
    const found = evaluatedExcipients.find((e) => e.id === soloTargetId);
    if (!found) return null;
    return evaluateSoloIngredient({ type: 'excipient', exc: found }, route);
  }, [soloTargetId, moleculeName, smiles, nano.dailyApiDoseMg, assessment.api_risk_score, assessment.alerts, evaluatedExcipients, route]);

  const activeRouteMeta = useMemo(() => getRouteMeta(route), [route]);
  const activeCarrierLabel =
    nano.carrierType === 'CUSTOM_CARRIER' && nano.customCarrierName?.trim()
      ? nano.customCarrierName.trim()
      : CARRIER_META[nano.carrierType].label;

  const applyPreset = (presetId: string) => {
    const p = MODULE4_PRESETS.find((x) => x.id === presetId);
    if (!p) return;
    setMoleculeName(p.name);
    setSmiles(p.smiles);
    setRoute(p.route);
    setNano({ ...p.nano });
    setExcipients(p.excipientIds.map((e) => buildExcipientInstance(e.id, e.conc, p.nano.dailyApiDoseMg, p.route)));
    setLinkedMolId(p.id === 'curcumin_sln' ? m2Mol?.mol_id || 'L-1' : 'PRESET');
    setSoloTargetId(null);
    setBanner(`Loaded scenario: ${p.label}`);
  };

  const addExcipient = () => {
    if (excipients.some((e) => e.id === addExcId)) {
      setBanner('Excipient is already in the formulation.');
      return;
    }
    setExcipients((prev) => [...prev, buildExcipientInstance(addExcId, undefined, nano.dailyApiDoseMg, route)]);
    setBanner(null);
  };

  const addCustomIngredient = () => {
    const name = customDraft.name.trim();
    if (!name) {
      setBanner('Enter a name for the custom ingredient.');
      return;
    }
    const id = `custom_${Date.now().toString().slice(-6)}`;
    const item = evaluateCustomExcipient(
      {
        id,
        name,
        category: customDraft.category,
        concentrationPct: Number(customDraft.concPct) || 0.5,
        dailyDoseMg: Number(customDraft.dailyDoseMg) || 10,
        fdaIidStatus: 'NOVEL',
        riskLevel: 'MODERATE',
        hemolysisRisk: customDraft.hemolysisRisk,
        carpaRisk: customDraft.carpaRisk,
        irritationNote: '',
        maxOralMgHint: 250,
        maxIvMgHint: 25,
        isCustom: true,
        smiles: customDraft.smiles.trim(),
        biodegradable: customDraft.biodegradable,
      },
      route,
      nano.dailyApiDoseMg
    );
    setExcipients((prev) => [...prev, item]);
    setCustomDraft({
      name: '',
      category: 'Surfactant',
      smiles: '',
      concPct: 1.0,
      dailyDoseMg: 25,
      hemolysisRisk: false,
      carpaRisk: false,
      biodegradable: true,
    });
    setShowCustomForm(false);
    setBanner(`Added custom ingredient "${name}" (flagged NOVEL for wet-lab qualification).`);
  };

  const lockToLedger = () => {
    const legacyAlerts: ToxicityAlert[] = [
      ...assessment.endpoints.slice(0, 5).map((e) => ({
        id: e.id,
        category: e.category,
        pattern: e.label,
        risk: (e.level === 'HIGH' ? 'High' : e.level === 'MODERATE' ? 'Moderate' : 'Low') as 'High' | 'Moderate' | 'Low',
        triggered: e.level !== 'LOW',
        caveat: `${e.rationale} Recommended assay: ${e.wetLabAssay}`,
      })),
      {
        id: 'nanotox-summary',
        category: 'Formulation / Nano',
        pattern: `${activeCarrierLabel} (${route}, ${nano.particleSizeNm} nm, ${nano.zetaPotentialMv} mV)`,
        risk: (assessment.nano_risk_score >= 60 ? 'High' : assessment.nano_risk_score >= 34 ? 'Moderate' : 'Low') as 'High' | 'Moderate' | 'Low',
        triggered: assessment.nano_risk_score >= 34,
        caveat: assessment.nano_factors[0]?.mitigation || 'Confirm ISO 10993-4/5 assays.',
      },
    ];
    updateLedger((prev) => ({
      ...prev,
      m4: legacyAlerts,
      updated_at: new Date().toISOString(),
    }));
    setBanner(`Locked ${assessment.assessment_id} (${assessment.composite_level} composite risk) to ledger ${ledger.experiment_id}.`);
  };

  const exportJSON = () => {
    const blob = new Blob([JSON.stringify(assessment, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `19bench_m4_${ledger.experiment_id}_${assessment.assessment_id}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const exportCSV = () => {
    const rows = [
      ['Category', 'Endpoint', 'Risk Score (0-100)', 'Level', 'Provenance', 'Wet-Lab Assay'],
      ...assessment.endpoints.map((e) => [e.category, e.label, String(e.score), e.level, e.provenance, e.wetLabAssay]),
      ...assessment.nano_factors.map((n) => ['Nanotoxicology', `${n.label} (${n.valueLabel})`, String(n.score), n.level, 'RULE_BASED', n.mitigation]),
    ];
    const csv = rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `19bench_m4_${ledger.experiment_id}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const radarData = [
    { label: 'Liver', api: assessment.organ_scores.liver.api, form: assessment.organ_scores.liver.formulated },
    { label: 'Heart', api: assessment.organ_scores.heart.api, form: assessment.organ_scores.heart.formulated },
    { label: 'Brain', api: assessment.organ_scores.brain.api, form: assessment.organ_scores.brain.formulated },
    { label: 'Kidney', api: assessment.organ_scores.kidney.api, form: assessment.organ_scores.kidney.formulated },
    { label: 'Lung', api: assessment.organ_scores.lung.api, form: assessment.organ_scores.lung.formulated },
  ];
  const rCx = 135;
  const rCy = 112;
  const rMax = 76;
  const polarPt = (i: number, val: number) => {
    const ang = -Math.PI / 2 + (i * Math.PI * 2) / radarData.length;
    const rad = (Math.max(6, Math.min(100, val)) / 100) * rMax;
    return [rCx + Math.cos(ang) * rad, rCy + Math.sin(ang) * rad];
  };
  const apiPoly = radarData.map((d, i) => polarPt(i, d.api).join(',')).join(' ');
  const formPoly = radarData.map((d, i) => polarPt(i, d.form).join(',')).join(' ');

  return (
    <div className="bench-module-surface space-y-2.5" data-module="04">
      {/* Telemetry Header Strip */}
      <div className="ws-panel px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono">
        <div className="flex flex-wrap items-center gap-2">
          <span className="px-1.5 py-0.5 bg-[#0B2A30] border border-[#19515a] text-[#72dce5] font-semibold">
            04/19 · TOX &amp; NANOTOX
          </span>
          <span className="text-[#8fa9b3]">{manualId}</span>
          <span className="text-[#e4ebf2] font-semibold">{ledger.experiment_id}</span>
          <span className="px-1.5 py-0.5 border border-[#263340] bg-[#0b1117] text-[#F5A623]">
            API: {linkedMolId} ({moleculeName})
          </span>
          {m3Context.runId && (
            <span className="px-1.5 py-0.5 border border-cyan-500/40 bg-cyan-950/40 text-cyan-200">
              M3 LINK: {m3Context.runId}
            </span>
          )}
          <span className="px-1.5 py-0.5 border border-[#263340] bg-[#0b1117] text-slate-300">
            {activeRouteMeta.label} · {activeCarrierLabel}
          </span>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          <button type="button" onClick={exportCSV} className="flex items-center gap-1 px-2 py-1 border border-[#263340] bg-[#10171f] text-[#b5c3d1] hover:border-[#F5A623] hover:text-[#F5A623]">
            <Download className="w-3 h-3" /> CSV
          </button>
          <button type="button" onClick={exportJSON} className="flex items-center gap-1 px-2 py-1 border border-[#263340] bg-[#10171f] text-[#b5c3d1] hover:border-[#F5A623] hover:text-[#F5A623]">
            <Download className="w-3 h-3" /> JSON
          </button>
          <button type="button" onClick={lockToLedger} className="flex items-center gap-1 px-2.5 py-1 bg-[#F5A623] text-[#101316] border border-[#f9c870] font-bold hover:bg-[#ffb73a]">
            <Lock className="w-3 h-3" /> Lock Safety Profile for Modules 5–19
          </button>
        </div>
      </div>

      {/* Scenario Preset Bar + Mode Indicator */}
      <div className="ws-panel px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-2 text-[9.5px] font-mono">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[#788b9e] flex items-center gap-1 mr-1">
            <Sparkles className="w-3 h-3 text-[#F5A623]" /> SCENARIOS:
          </span>
          {MODULE4_PRESETS.map((p) => (
            <button key={p.id} type="button" onClick={() => applyPreset(p.id)} className="px-2 py-0.5 border border-[#263340] bg-[#0e151d] text-[#c8d6e3] hover:border-[#F5A623] hover:text-[#F5A623]">
              {p.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setSoloTargetId(null)}
            className={`px-2 py-0.5 border text-[9px] ${
              !soloTargetId ? 'border-[#F5A623] bg-[#2D1F0B] text-[#F5A623] font-bold' : 'border-[#263340] bg-[#0b1117] text-slate-300'
            }`}
          >
            Complete Formulation
          </button>
          <button
            type="button"
            onClick={() => setSoloTargetId('__API__')}
            className={`px-2 py-0.5 border text-[9px] ${
              soloTargetId === '__API__' ? 'border-cyan-400 bg-cyan-950/60 text-cyan-200 font-bold' : 'border-[#263340] bg-[#0b1117] text-slate-300'
            }`}
          >
            API Solo
          </button>
        </div>
      </div>

      {banner && (
        <div className="px-3 py-1.5 text-[10px] font-mono border border-emerald-500/50 bg-emerald-950/50 text-emerald-200 flex items-center justify-between">
          <span>✓ {banner}</span>
          <button type="button" onClick={() => setBanner(null)} className="text-slate-400 hover:text-white">×</button>
        </div>
      )}

      {/* Main 2-Column Workbench */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-2.5">
        {/* LEFT COLUMN — 3-Layer Custom Formulation Designer */}
        <div className="lg:col-span-5 space-y-2">
          <div className="ws-panel p-2.5 space-y-2.5">
            <div className="flex flex-wrap gap-1 border-b border-[#263340] pb-2">
              {([
                { id: 'api', label: '1. API & Route' },
                { id: 'excipients', label: `2. Ingredients (${excipients.length})` },
                { id: 'nano', label: '3. Dosage & Nano' },
              ] as Array<{ id: LeftTab; label: string }>).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setLeftTab(t.id)}
                  className={`px-2 py-1 text-[9.5px] font-mono border rounded-[2px] ${
                    leftTab === t.id
                      ? 'bg-[#F5A623] text-[#101316] border-[#f9c870] font-bold'
                      : 'bg-[#10171f] text-[#b5c3d1] border-[#263340] hover:border-[#F5A623]/60'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {/* Tab 1: API & 14 Market Routes */}
            {leftTab === 'api' && (
              <div className="space-y-2.5 text-[10px] font-mono">
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-[#788b9e] block text-[8.5px] mb-1">COMPOUND / API NAME</label>
                    <input type="text" value={moleculeName} onChange={(e) => setMoleculeName(e.target.value)} className="w-full px-2 py-1.5 bg-[#0a0f14] border border-[#263340] text-[#e4ebf2] focus:border-[#F5A623] focus:outline-none" />
                  </div>
                  <div>
                    <label className="text-[#788b9e] block text-[8.5px] mb-1">DAILY API DOSE (mg)</label>
                    <input type="number" min={1} max={5000} value={nano.dailyApiDoseMg} onChange={(e) => setNano((n) => ({ ...n, dailyApiDoseMg: Math.max(1, Number(e.target.value) || 1) }))} className="w-full px-2 py-1.5 bg-[#0a0f14] border border-[#263340] text-[#e4ebf2] focus:border-[#F5A623] focus:outline-none" />
                  </div>
                </div>

                <div>
                  <label className="text-[#788b9e] block text-[8.5px] mb-1">CANONICAL SMILES (Live Structural Alert Scan)</label>
                  <textarea rows={2} value={smiles} onChange={(e) => setSmiles(e.target.value)} className="w-full px-2 py-1.5 bg-[#0a0f14] border border-[#263340] text-[#72dce5] focus:border-[#F5A623] focus:outline-none text-[10px]" />
                </div>

                <div>
                  <label className="text-[#788b9e] block text-[8.5px] mb-1">ADMINISTRATION ROUTE (14 Market Routes)</label>
                  <select
                    value={route}
                    onChange={(e) => setRoute(e.target.value as AdministrationRoute)}
                    className="w-full px-2 py-1.5 bg-[#0a0f14] border border-[#263340] text-[#F5A623] font-semibold"
                  >
                    {(['Enteral', 'Parenteral', 'Mucosal / Local'] as const).map((grp) => (
                      <optgroup key={grp} label={`── ${grp} ──`}>
                        {ROUTE_CATALOG.filter((r) => r.group === grp).map((r) => (
                          <option key={r.id} value={r.id}>{r.label}</option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                  <div className="text-[8.5px] text-[#8fa9b3] mt-1">{activeRouteMeta.note}</div>
                </div>

                <div className="border-t border-[#263340] pt-2 space-y-1">
                  <div className="flex items-center justify-between text-[9px] text-[#788b9e] uppercase">
                    <span>Structural Alerts Detected ({assessment.alerts.length})</span>
                    <button type="button" onClick={() => setSoloTargetId('__API__')} className="text-cyan-300 hover:text-[#F5A623] flex items-center gap-0.5 normal-case">
                      <Eye className="w-2.5 h-2.5" /> Inspect API Solo
                    </button>
                  </div>
                  {assessment.alerts.length === 0 ? (
                    <div className="text-[9.5px] text-emerald-300 bg-emerald-950/35 border border-emerald-500/30 px-2 py-1">
                      ✓ No major Ames / reactive electrophile structural alerts matched in SMILES.
                    </div>
                  ) : (
                    assessment.alerts.map((al) => (
                      <div key={al.id} className="px-2 py-1 border border-[#263340] bg-[#0a1016] flex items-start justify-between gap-2">
                        <div>
                          <div className="text-[#e4ebf2] font-semibold text-[9.5px]">{al.name}</div>
                          <div className="text-[#8fa9b3] text-[9px]">{al.impact}</div>
                        </div>
                        <span className={`px-1 py-0.5 text-[8px] border shrink-0 ${levelBadge(al.severity)}`}>{al.severity}</span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}

            {/* Tab 2: Built-In + Custom Ingredient Builder */}
            {leftTab === 'excipients' && (
              <div className="space-y-2 text-[10px] font-mono">
                <div className="flex gap-1.5">
                  <select value={addExcId} onChange={(e) => setAddExcId(e.target.value)} className="flex-1 px-2 py-1 bg-[#0a0f14] border border-[#263340] text-[#e4ebf2] text-[9.5px]">
                    {EXCIPIENT_CATALOG.map((p) => (
                      <option key={p.id} value={p.id}>{p.name} ({p.category} · {p.fdaIidStatus})</option>
                    ))}
                  </select>
                  <button type="button" onClick={addExcipient} className="flex items-center gap-1 px-2 py-1 bg-[#F5A623] text-[#101316] font-bold border border-[#f9c870]">
                    <Plus className="w-3 h-3" /> Add
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setShowCustomForm((v) => !v)}
                  className="w-full py-1 border border-dashed border-cyan-500/50 bg-cyan-950/25 text-cyan-200 hover:border-[#F5A623] hover:text-[#F5A623] text-[9px]"
                >
                  {showCustomForm ? '− Close Custom Ingredient Creator' : '+ Create Custom Ingredient (Any Name / Optional SMILES)'}
                </button>

                {showCustomForm && (
                  <div className="p-2 border border-cyan-500/40 bg-[#071620] space-y-1.5 text-[9px]">
                    <div className="grid grid-cols-2 gap-1.5">
                      <input type="text" placeholder="Ingredient name…" value={customDraft.name} onChange={(e) => setCustomDraft((d) => ({ ...d, name: e.target.value }))} className="px-2 py-1 bg-[#0a0f14] border border-[#263340] text-[#e4ebf2]" />
                      <select value={customDraft.category} onChange={(e) => setCustomDraft((d) => ({ ...d, category: e.target.value as ExcipientCategory }))} className="px-1.5 py-1 bg-[#0a0f14] border border-[#263340] text-[#e4ebf2]">
                        {CUSTOM_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                      </select>
                    </div>
                    <input type="text" placeholder="Optional SMILES for live alert scan…" value={customDraft.smiles} onChange={(e) => setCustomDraft((d) => ({ ...d, smiles: e.target.value }))} className="w-full px-2 py-1 bg-[#0a0f14] border border-[#263340] text-[#72dce5]" />
                    <div className="grid grid-cols-2 gap-1.5">
                      <input type="number" step="0.1" min="0" placeholder="% w/w" value={customDraft.concPct} onChange={(e) => setCustomDraft((d) => ({ ...d, concPct: Number(e.target.value) }))} className="px-2 py-1 bg-[#0a0f14] border border-[#263340] text-[#e4ebf2]" />
                      <input type="number" min="0" placeholder="Daily mg" value={customDraft.dailyDoseMg} onChange={(e) => setCustomDraft((d) => ({ ...d, dailyDoseMg: Number(e.target.value) }))} className="px-2 py-1 bg-[#0a0f14] border border-[#263340] text-[#e4ebf2]" />
                    </div>
                    <div className="flex flex-wrap gap-2 text-[8.5px] text-slate-300">
                      <label className="flex items-center gap-1"><input type="checkbox" checked={customDraft.hemolysisRisk} onChange={(e) => setCustomDraft((d) => ({ ...d, hemolysisRisk: e.target.checked }))} /> Hemolytic</label>
                      <label className="flex items-center gap-1"><input type="checkbox" checked={customDraft.carpaRisk} onChange={(e) => setCustomDraft((d) => ({ ...d, carpaRisk: e.target.checked }))} /> CARPA</label>
                      <label className="flex items-center gap-1"><input type="checkbox" checked={customDraft.biodegradable} onChange={(e) => setCustomDraft((d) => ({ ...d, biodegradable: e.target.checked }))} /> Biodegradable</label>
                    </div>
                    <button type="button" onClick={addCustomIngredient} className="w-full py-1 bg-cyan-600 text-white font-semibold hover:bg-cyan-500">
                      Add Custom Ingredient to Formulation
                    </button>
                  </div>
                )}

                <div className="space-y-1.5 max-h-[300px] overflow-y-auto pr-0.5">
                  {evaluatedExcipients.map((exc) => {
                    const isSolo = soloTargetId === exc.id;
                    return (
                      <div key={exc.id} className={`p-2 border space-y-1 ${isSolo ? 'border-cyan-400 bg-cyan-950/25' : 'border-[#263340] bg-[#0b1117]'}`}>
                        <div className="flex items-center justify-between gap-1.5">
                          <div className="min-w-0">
                            <span className="text-[#e4ebf2] font-semibold">{exc.name}</span>
                            <span className="text-[#788b9e] text-[8.5px] ml-1">{exc.category} · {exc.fdaIidStatus}</span>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => setSoloTargetId(isSolo ? null : exc.id)}
                              className={`px-1 py-0.5 text-[8px] border ${
                                isSolo ? 'border-cyan-400 bg-cyan-900 text-cyan-100' : 'border-[#2b4052] text-cyan-300 hover:border-[#F5A623]'
                              }`}
                              title="Inspect solo ingredient toxicity"
                            >
                              Solo
                            </button>
                            <span className={`px-1 py-0.5 text-[8px] border ${levelBadge(exc.riskLevel)}`}>{exc.riskLevel}</span>
                            <button type="button" onClick={() => { if (soloTargetId === exc.id) setSoloTargetId(null); setExcipients((prev) => prev.filter((x) => x.id !== exc.id)); }} className="p-0.5 text-slate-500 hover:text-rose-400">
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                        <div className="flex items-center gap-2 text-[9px]">
                          <span className="text-[#8fa9b3]">Conc:</span>
                          <input type="range" min={0.05} max={10} step={0.05} value={exc.concentrationPct} onChange={(e) => {
                            const val = Number(e.target.value);
                            setExcipients((prev) => prev.map((x) => (x.id === exc.id ? { ...x, concentrationPct: val } : x)));
                          }} className="flex-1 accent-[#F5A623] h-1" />
                          <span className="text-[#F5A623] w-12 text-right">{exc.concentrationPct.toFixed(2)}%</span>
                          <span className="text-[#788b9e] w-14 text-right">{exc.dailyDoseMg}mg</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Tab 3: Conventional + Nanotech + Custom Carrier */}
            {leftTab === 'nano' && (
              <div className="space-y-2.5 text-[10px] font-mono">
                <div>
                  <label className="text-[#788b9e] block text-[8.5px] mb-1">DOSAGE FORM / NANOCARRIER (21 Systems)</label>
                  <select
                    value={nano.carrierType}
                    onChange={(e) => {
                      const ct = e.target.value as CarrierType;
                      setNano((n) => ({ ...n, carrierType: ct, biodegradable: CARRIER_META[ct].biodegradableDefault }));
                    }}
                    className="w-full px-2 py-1.5 bg-[#0a0f14] border border-[#263340] text-[#e4ebf2]"
                  >
                    {(['Conventional', 'Nanotech', 'Custom'] as const).map((grp) => (
                      <optgroup key={grp} label={`── ${grp} ──`}>
                        {(Object.keys(CARRIER_META) as CarrierType[])
                          .filter((k) => CARRIER_META[k].group === grp)
                          .map((k) => <option key={k} value={k}>{CARRIER_META[k].label}</option>)}
                      </optgroup>
                    ))}
                  </select>
                  {nano.carrierType === 'CUSTOM_CARRIER' && (
                    <input
                      type="text"
                      placeholder="Name your custom carrier (e.g., Hybrid Cubosome-Gel)…"
                      value={nano.customCarrierName || ''}
                      onChange={(e) => setNano((n) => ({ ...n, customCarrierName: e.target.value }))}
                      className="mt-1.5 w-full px-2 py-1 bg-[#0a0f14] border border-cyan-500/50 text-cyan-200"
                    />
                  )}
                  <div className="text-[8.5px] text-[#8fa9b3] mt-1">{CARRIER_META[nano.carrierType].note}</div>
                </div>

                {CARRIER_META[nano.carrierType].isNano && (
                  <>
                    <div className="space-y-2 border-t border-[#263340] pt-2">
                      <div>
                        <div className="flex justify-between text-[9px] mb-0.5">
                          <span className="text-[#b5c3d1]">Particle Size</span>
                          <span className="text-[#F5A623] font-semibold">{nano.particleSizeNm} nm</span>
                        </div>
                        <input type="range" min={5} max={850} step={1} value={nano.particleSizeNm} onChange={(e) => setNano((n) => ({ ...n, particleSizeNm: Number(e.target.value) }))} className="w-full accent-[#F5A623] h-1" />
                      </div>
                      <div>
                        <div className="flex justify-between text-[9px] mb-0.5">
                          <span className="text-[#b5c3d1]">Zeta Potential</span>
                          <span className={nano.zetaPotentialMv > 25 ? 'text-rose-400 font-semibold' : 'text-cyan-300 font-semibold'}>
                            {nano.zetaPotentialMv >= 0 ? '+' : ''}{nano.zetaPotentialMv} mV
                          </span>
                        </div>
                        <input type="range" min={-55} max={55} step={1} value={nano.zetaPotentialMv} onChange={(e) => setNano((n) => ({ ...n, zetaPotentialMv: Number(e.target.value) }))} className="w-full accent-cyan-400 h-1" />
                      </div>
                      <div>
                        <div className="flex justify-between text-[9px] mb-0.5">
                          <span className="text-[#b5c3d1]">Polydispersity (PDI)</span>
                          <span className={nano.pdi > 0.3 ? 'text-rose-400 font-semibold' : 'text-emerald-300 font-semibold'}>{nano.pdi.toFixed(2)}</span>
                        </div>
                        <input type="range" min={0.05} max={0.65} step={0.01} value={nano.pdi} onChange={(e) => setNano((n) => ({ ...n, pdi: Number(e.target.value) }))} className="w-full accent-emerald-400 h-1" />
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2 pt-1">
                      <button type="button" onClick={() => setNano((n) => ({ ...n, pegylated: !n.pegylated }))} className={`py-1.5 border text-[9px] ${nano.pegylated ? 'border-cyan-400 bg-cyan-950/50 text-cyan-200 font-semibold' : 'border-[#263340] bg-[#0b1117] text-slate-400'}`}>
                        PEGylated: {nano.pegylated ? 'ON' : 'OFF'}
                      </button>
                      <button type="button" onClick={() => setNano((n) => ({ ...n, biodegradable: !n.biodegradable }))} className={`py-1.5 border text-[9px] ${nano.biodegradable ? 'border-emerald-500/60 bg-emerald-950/45 text-emerald-200 font-semibold' : 'border-rose-500/60 bg-rose-950/50 text-rose-300 font-semibold'}`}>
                        Biodegradable: {nano.biodegradable ? 'YES' : 'NO'}
                      </button>
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
        </div>

        {/* RIGHT COLUMN — Solo Report OR Complete Formulation Verdict + 5 Tabs */}
        <div className="lg:col-span-7 space-y-2">
          {soloReport ? (
            <div className="ws-summary-phosphor p-3 space-y-2.5 border-l-4 border-l-cyan-400">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-[9px] font-mono text-cyan-300 uppercase">SINGLE-INGREDIENT SOLO AUDIT</div>
                  <div className="text-sm font-mono font-bold text-[#e4ebf2]">{soloReport.name}</div>
                </div>
                <button type="button" onClick={() => setSoloTargetId(null)} className="px-2 py-1 text-[9px] font-mono border border-[#F5A623] bg-[#2D1F0B] text-[#F5A623] hover:bg-[#3e2a0f]">
                  ← Back to Complete Formulation
                </button>
              </div>
              <div className="grid grid-cols-3 gap-2 text-[10px] font-mono border-t border-[#19515a] pt-2">
                <div><span className="text-[#788b9e] block text-[8.5px]">SOLO RISK SCORE</span><strong className="text-sm text-[#F5A623]">{soloReport.soloRiskScore}/100</strong></div>
                <div><span className="text-[#788b9e] block text-[8.5px]">STATUS</span><span className={`inline-block mt-0.5 px-1.5 py-0.5 text-[9px] font-bold border ${levelBadge(soloReport.soloLevel)}`}>{soloReport.soloLevel}</span></div>
                <div><span className="text-[#788b9e] block text-[8.5px]">REGULATORY</span><strong className="text-cyan-200">{soloReport.fdaIidStatus}</strong></div>
              </div>
              <div className="flex flex-wrap gap-1">
                {soloReport.flags.map((f) => (
                  <span key={f} className="px-1.5 py-0.5 text-[8.5px] font-mono border border-[#2b5660] bg-[#071d24] text-cyan-200">{f}</span>
                ))}
              </div>
              <div className="text-[9.5px] text-[#c8dce2] bg-[#071c21] border border-[#19515a] p-2 leading-snug">
                <strong>Route &amp; Safety Note:</strong> {soloReport.routeNote}
                <div className="text-[#F5A623] mt-1">↳ Recommended Assay: {soloReport.recommendedAssay}</div>
              </div>
            </div>
          ) : (
            <div className="ws-summary-phosphor p-3 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="ws-phosphor-label">{assessment.assessment_id} · {moleculeName} ({activeRouteMeta.label})</span>
                <span className="px-1.5 py-0.5 text-[8.5px] font-mono ws-chip-warn">IN-SILICO RULE-BASED SCREENING — WET-LAB REQUIRED</span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[10px] font-mono border-t border-[#19515a] pt-2">
                <div><span className="text-[#788b9e] block text-[8.5px]">API RISK</span><strong className="text-sm text-[#e4ebf2]">{assessment.api_risk_score}/100</strong></div>
                <div><span className="text-[#788b9e] block text-[8.5px]">EXCIPIENT RISK</span><strong className="text-sm text-cyan-300">{assessment.formulation_risk_score}/100</strong></div>
                <div><span className="text-[#788b9e] block text-[8.5px]">NANO-BIO RISK</span><strong className="text-sm text-[#F5A623]">{assessment.nano_risk_score}/100</strong></div>
                <div><span className="text-[#788b9e] block text-[8.5px]">COMPOSITE</span><span className={`inline-block mt-0.5 px-1.5 py-0.5 text-[9.5px] font-bold border ${levelBadge(assessment.composite_level)}`}>{assessment.composite_level} ({assessment.composite_risk_score})</span></div>
              </div>

              {/* Risk Contributor Breakdown Bar */}
              <div className="space-y-1">
                <div className="flex justify-between text-[8.5px] font-mono text-[#a6bcc4]">
                  <span>RISK CONTRIBUTOR BREAKDOWN</span>
                  <span>
                    <span className="text-sky-300">API {assessment.risk_contributors.apiPct}%</span> ·{' '}
                    <span className="text-purple-300">Excipients {assessment.risk_contributors.excipientsPct}%</span> ·{' '}
                    <span className="text-[#F5A623]">Carrier/Nano {assessment.risk_contributors.nanoPct}%</span>
                  </span>
                </div>
                <div className="h-2.5 flex overflow-hidden border border-[#19515a] bg-[#071c21]">
                  <div style={{ width: `${assessment.risk_contributors.apiPct}%` }} className="bg-sky-400 transition-all" />
                  <div style={{ width: `${assessment.risk_contributors.excipientsPct}%` }} className="bg-purple-400 transition-all" />
                  <div style={{ width: `${assessment.risk_contributors.nanoPct}%` }} className="bg-[#F5A623] transition-all" />
                </div>
              </div>

              {/* GHS Class I–VI Gauge */}
              <div className="space-y-1">
                <div className="flex justify-between text-[9px] font-mono text-[#a6bcc4]">
                  <span>EST. ACUTE ORAL GHS CLASS: <strong className="text-[#F5A623]">CLASS {assessment.ghs_class}</strong></span>
                  <span>Est. LD₅₀ Band: <strong className="text-[#e4ebf2]">{assessment.estimated_ld50_range_mg_kg}</strong></span>
                </div>
                <div className="grid grid-cols-6 gap-1">
                  {([1, 2, 3, 4, 5, 6] as const).map((cls) => (
                    <div key={cls} className={`h-2 rounded-[1px] ${cls === assessment.ghs_class ? 'ring-1 ring-white opacity-100' : 'opacity-30'}`} style={{ backgroundColor: GHS_COLORS[cls - 1] }} />
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Inspector Tabs */}
          <div className="ws-panel p-2.5 space-y-2.5">
            <div className="flex flex-wrap gap-1 border-b border-[#263340] pb-2">
              {([
                { id: 'overview', label: 'Overview & Radar' },
                { id: 'endpoints', label: `API Endpoints (${assessment.endpoints.length})` },
                { id: 'formulation', label: 'Formulation & Nano' },
                { id: 'aop', label: 'AOP Network' },
                { id: 'wetlab', label: `Wet-Lab Plan (${assessment.wet_lab_checklist.length})` },
              ] as Array<{ id: RightTab; label: string }>).map((t) => (
                <button key={t.id} type="button" onClick={() => setRightTab(t.id)} className={`px-2 py-1 text-[9.5px] font-mono border rounded-[2px] whitespace-nowrap ${rightTab === t.id ? 'bg-[#F5A623] text-[#101316] border-[#f9c870] font-bold' : 'bg-[#10171f] text-[#b5c3d1] border-[#263340] hover:border-[#F5A623]/60'}`}>
                  {t.label}
                </button>
              ))}
            </div>

            {rightTab === 'overview' && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 items-center">
                <div className="bg-[#0a1016] border border-[#263340] p-2">
                  <div className="text-[9px] font-mono text-[#788b9e] uppercase mb-1 flex justify-between">
                    <span>API vs. Formulated Radar</span>
                    <span><span className="text-cyan-300 mr-2">● API</span><span className="text-[#F5A623]">● Form</span></span>
                  </div>
                  <svg viewBox="0 0 270 225" className="w-full h-auto block">
                    {[25, 50, 75, 100].map((lvl) => (
                      <polygon key={lvl} points={radarData.map((_, i) => polarPt(i, lvl).join(',')).join(' ')} fill="none" stroke="#223240" strokeWidth="1" />
                    ))}
                    {radarData.map((d, i) => {
                      const [lx, ly] = polarPt(i, 118);
                      const [ox, oy] = polarPt(i, 100);
                      return (
                        <g key={d.label}>
                          <line x1={rCx} y1={rCy} x2={ox} y2={oy} stroke="#1d2b38" strokeWidth="1" />
                          <text x={lx} y={ly + 3} textAnchor="middle" fontSize="9.5" fill="#b5c3d1" fontFamily="IBM Plex Mono, monospace">{d.label}</text>
                        </g>
                      );
                    })}
                    <polygon points={apiPoly} fill="rgba(56,189,248,0.18)" stroke="#38bdf8" strokeWidth="1.5" strokeDasharray="4 2" />
                    <polygon points={formPoly} fill="rgba(245,166,35,0.22)" stroke="#F5A623" strokeWidth="2" />
                  </svg>
                </div>

                <div className="space-y-2">
                  <div className="text-[9.5px] font-mono uppercase text-[#788b9e]">Organ Risk Shift (API → Formulated)</div>
                  {radarData.map((d) => {
                    const delta = d.form - d.api;
                    const lvl = d.form >= 60 ? 'HIGH' : d.form >= 34 ? 'MODERATE' : 'LOW';
                    return (
                      <div key={d.label} className="space-y-0.5 text-[9.5px] font-mono">
                        <div className="flex justify-between">
                          <span className="text-[#e4ebf2]">{d.label}</span>
                          <span>
                            <span className="text-cyan-300">{d.api}</span> →{' '}
                            <strong className={lvl === 'HIGH' ? 'text-rose-400' : lvl === 'MODERATE' ? 'text-[#F5A623]' : 'text-emerald-300'}>{d.form}</strong>
                            <span className="text-[#788b9e] text-[8.5px] ml-1">({delta >= 0 ? `+${delta}` : delta})</span>
                          </span>
                        </div>
                        <div className="h-2 bg-[#131d27] overflow-hidden border border-[#223240]">
                          <div className="h-full transition-all duration-300" style={{ width: `${d.form}%`, backgroundColor: barColor(lvl) }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {rightTab === 'endpoints' && (
              <div className="overflow-x-auto max-h-[360px] overflow-y-auto">
                <table className="w-full text-[9.5px] font-mono text-left">
                  <thead className="sticky top-0 bg-[#0d141c] text-[#788b9e] border-b border-[#263340]">
                    <tr>
                      <th className="py-1.5 pr-2">Layer</th>
                      <th className="py-1.5 pr-2">Endpoint</th>
                      <th className="py-1.5 pr-2">Score</th>
                      <th className="py-1.5 pr-2">Status</th>
                      <th className="py-1.5">Source / Basis</th>
                    </tr>
                  </thead>
                  <tbody>
                    {assessment.endpoints.map((ep) => (
                      <tr key={ep.id} className="border-b border-[#1b2733] hover:bg-[#101821]">
                        <td className="py-1.5 pr-2 text-[#788b9e]">{ep.category}</td>
                        <td className="py-1.5 pr-2 text-[#e4ebf2]">{ep.label}</td>
                        <td className="py-1.5 pr-2">{ep.score}</td>
                        <td className="py-1.5 pr-2"><span className={`px-1 py-0.5 text-[8px] border ${levelBadge(ep.level)}`}>{ep.level}</span></td>
                        <td className="py-1.5 text-[#8fa9b3] text-[8.5px]">{ep.rationale}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {rightTab === 'formulation' && (
              <div className="space-y-2.5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {assessment.nano_factors.map((nf) => (
                    <div key={nf.id} className="p-2 border border-[#263340] bg-[#0b1117] space-y-1 text-[9.5px] font-mono">
                      <div className="flex justify-between items-center">
                        <span className="text-[#e4ebf2] font-semibold">{nf.label}</span>
                        <span className={`px-1 py-0.5 text-[8px] border ${levelBadge(nf.level)}`}>{nf.valueLabel}</span>
                      </div>
                      <div className="text-[8.5px] text-[#9bb0be] leading-snug">{nf.mechanism}</div>
                      <div className="text-[8.5px] text-[#F5A623]">↳ {nf.mitigation}</div>
                    </div>
                  ))}
                </div>
                {evaluatedExcipients.length > 0 && (
                  <div className="border border-[#263340] bg-[#0b1117] p-2">
                    <div className="text-[9px] font-mono uppercase text-[#788b9e] mb-1.5">Ingredient Audit ({activeRouteMeta.label}) — Click Solo to Inspect</div>
                    <div className="space-y-1 text-[9px] font-mono">
                      {evaluatedExcipients.map((e) => (
                        <div key={e.id} className="flex items-center justify-between gap-2 border-b border-[#182430] pb-1">
                          <span className="text-[#e4ebf2]">{e.name} ({e.concentrationPct.toFixed(2)}%) {e.isCustom && <span className="text-cyan-300">[NOVEL]</span>}</span>
                          <span className="text-[#8fa9b3]">{e.dailyDoseMg} mg/d</span>
                          <div className="flex items-center gap-1">
                            <button type="button" onClick={() => setSoloTargetId(e.id)} className="px-1 py-0.5 text-[8px] border border-[#2b4052] text-cyan-300 hover:border-[#F5A623]">Solo</button>
                            <span className={`px-1 py-0.5 text-[8px] border ${levelBadge(e.riskLevel)}`}>{e.riskLevel}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {rightTab === 'aop' && (
              <div className="bg-[#0a1016] border border-[#263340] p-2">
                <div className="text-[9px] font-mono text-[#788b9e] uppercase mb-2 flex items-center gap-1">
                  <Activity className="w-3 h-3 text-[#F5A623]" />
                  Adverse Outcome Pathway (API + Excipients + Carrier → Organ Risk)
                </div>
                <svg viewBox="0 0 540 210" className="w-full h-auto block font-mono">
                  {[[118,42,210,52],[118,105,210,105],[118,168,210,158],[320,52,415,42],[320,105,415,105],[320,158,415,168],[320,105,415,42],[320,158,415,105]].map(([x1,y1,x2,y2], idx) => (
                    <line key={idx} x1={x1} y1={y1} x2={x2} y2={y2} stroke="#2a4152" strokeWidth="1.5" strokeDasharray="3 2" />
                  ))}
                  {[
                    { y: 24, t: `API: ${moleculeName.slice(0, 12)}`, sub: `${assessment.risk_contributors.apiPct}% share`, col: '#38bdf8' },
                    { y: 87, t: `Ingredients (${excipients.length})`, sub: `${assessment.risk_contributors.excipientsPct}% share`, col: '#a855f7' },
                    { y: 150, t: activeCarrierLabel.slice(0, 16), sub: `${assessment.risk_contributors.nanoPct}% share`, col: '#F5A623' },
                  ].map((n) => (
                    <g key={n.t}>
                      <rect x="8" y={n.y} width="110" height="36" fill="#0d1822" stroke={n.col} strokeWidth="1.2" rx="2" />
                      <text x="63" y={n.y + 15} textAnchor="middle" fill="#e4ebf2" fontSize="8.5" fontWeight="bold">{n.t}</text>
                      <text x="63" y={n.y + 28} textAnchor="middle" fill={n.col} fontSize="8">{n.sub}</text>
                    </g>
                  ))}
                  {[
                    { y: 34, t: 'Reactive / hERG', sub: 'DNA / QT Trigger' },
                    { y: 87, t: 'CARPA / Hemolysis', sub: 'Membrane Stress' },
                    { y: 140, t: 'ROS / RES Uptake', sub: 'Nano-Bio Event' },
                  ].map((n) => (
                    <g key={n.t}>
                      <rect x="210" y={n.y} width="110" height="36" fill="#0b2a30" stroke="#19515a" strokeWidth="1.2" rx="2" />
                      <text x="265" y={n.y + 15} textAnchor="middle" fill="#72dce5" fontSize="8.5" fontWeight="bold">{n.t}</text>
                      <text x="265" y={n.y + 28} textAnchor="middle" fill="#9eb9c2" fontSize="7.5">{n.sub}</text>
                    </g>
                  ))}
                  {[
                    { y: 24, t: 'Liver / Heart', val: Math.max(assessment.organ_scores.liver.formulated, assessment.organ_scores.heart.formulated) },
                    { y: 87, t: 'Brain / Kidney', val: Math.max(assessment.organ_scores.brain.formulated, assessment.organ_scores.kidney.formulated) },
                    { y: 150, t: 'Lung / Systemic', val: assessment.organ_scores.lung.formulated },
                  ].map((n) => {
                    const col = n.val >= 60 ? '#f43f5e' : n.val >= 34 ? '#F5A623' : '#10b981';
                    return (
                      <g key={n.t}>
                        <rect x="415" y={n.y} width="115" height="36" fill="#0d1822" stroke={col} strokeWidth="1.4" rx="2" />
                        <text x="472" y={n.y + 15} textAnchor="middle" fill="#e4ebf2" fontSize="8.5" fontWeight="bold">{n.t}</text>
                        <text x="472" y={n.y + 28} textAnchor="middle" fill={col} fontSize="8">Score: {n.val}/100</text>
                      </g>
                    );
                  })}
                </svg>
              </div>
            )}

            {rightTab === 'wetlab' && (
              <div className="space-y-1.5">
                {assessment.wet_lab_checklist.map((item) => (
                  <div key={item.assay} className="p-2 border border-[#263340] bg-[#0b1117] flex items-start justify-between gap-2 text-[9.5px] font-mono">
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-1.5 text-[#e4ebf2] font-semibold">
                        <FlaskConical className="w-3 h-3 text-[#F5A623]" />
                        {item.assay}
                        <span className="text-cyan-300 text-[8.5px]">({item.standard})</span>
                      </div>
                      <div className="text-[8.5px] text-[#8fa9b3]">{item.reason}</div>
                    </div>
                    <span className={`px-1.5 py-0.5 text-[8px] border shrink-0 ${levelBadge(item.priority)}`}>{item.priority}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Slim Bottom Status Footer */}
      <div className="ws-panel px-3 py-1 flex flex-wrap items-center justify-between gap-2 text-[9px] font-mono text-[#788b9e]">
        <div className="flex items-center gap-2">
          <span className="flex items-center gap-1 text-emerald-300"><CheckCircle2 className="w-3 h-3" /> Engine: 19Bench Local</span>
          <span>| 14 Routes</span>
          <span>| 21 Carriers</span>
          <span>| Solo &amp; Full Formulation Mode</span>
        </div>
        <div className="flex items-center gap-1 text-amber-300">
          {assessment.composite_level === 'HIGH' ? <ShieldAlert className="w-3 h-3 text-rose-400" /> : <AlertTriangle className="w-3 h-3" />}
          Gate: WET-LAB / OECD VALIDATION REQUIRED · EXP_ID: {ledger.experiment_id}
        </div>
      </div>
    </div>
  );
};
