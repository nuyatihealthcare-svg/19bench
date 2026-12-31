import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowRight,
  Beaker,
  BookOpen,
  Download,
  ExternalLink,
  FlaskConical,
  Link2,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Save,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type { ExperimentLedger } from '../../types/experiment';
import {
  BUFFER_COLORS,
  BUFFER_IMPACTS,
  INGREDIENTS,
  PHARMACOPOEIA_GUIDELINES,
  type BufferType,
  type DosageForm,
  type M14Gate,
  type M14Section,
  type Module14Assessment,
} from '../../types/module14';
import {
  calculateDisintegrationMetrics,
  createInitialModule14Assessment,
  getM13CouplingHints,
  M14_PRESETS,
  runSensitivitySweep,
  suggestExcipientOffline,
} from './disintegrxEngine';
import { M14InfoHoverLayer } from './M14InfoHover';
import { fetchApiFromPubChem } from '../m08-nano/NanoApiLookup';
import { createInitialModule8Assessment } from '../m08-nano/nanoEngine';
import { estimateMwFromSmiles } from '../m09-uvvis/uvvisEngine';
import { createInitialModule15Assessment } from '../m15-bridge/bridgeEngine';

interface Props {
  ledger: ExperimentLedger;
  updateLedger: (updater: (prev: ExperimentLedger) => ExperimentLedger) => void;
}

const GATE_STYLES: Record<M14Gate, { bg: string; fg: string; border: string }> = {
  SIMULATED: { bg: '#EEF2FF', fg: '#3730A3', border: '#C7D2FE' },
  PASS_USP: { bg: '#DCFCE7', fg: '#166534', border: '#86EFAC' },
  FAIL_USP: { bg: '#FEE2E2', fg: '#991B1B', border: '#FCA5A5' },
  CALIBRATED: { bg: '#DBEAFE', fg: '#1E40AF', border: '#93C5FD' },
  ASSAY_REQUIRED: { bg: '#FEF3C7', fg: '#92400E', border: '#FCD34D' },
};

function fmtTime(sec: number): string {
  if (sec < 60) return `${sec} s`;
  const m = Math.floor(sec / 60);
  const s = Math.round(sec % 60);
  return s > 0 ? `${m}m ${s}s` : `${m} min`;
}

function downloadCsv(rows: Array<Array<string | number>>, filename: string) {
  const esc = (v: string | number) => {
    const s = String(v ?? '');
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const csv = rows.map((r) => r.map(esc).join(',')).join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  URL.revokeObjectURL(a.href);
}

function SensitivitySvg({
  title,
  xLabel,
  points,
  uspLimit,
}: {
  title: string;
  xLabel: string;
  points: Array<{ x: number; dt: number; ratio: number }>;
  uspLimit: number;
}) {
  const W = 680;
  const H = 240;
  const pL = 58;
  const pR = 20;
  const pT = 30;
  const pB = 38;
  const pw = W - pL - pR;
  const ph = H - pT - pB;
  const xs = points.map((p) => p.x);
  const xMin = xs.length ? Math.min(...xs) : 0;
  const xMax = xs.length ? Math.max(...xs) : 1;
  const yMax = Math.max(60, uspLimit * 0.25, ...points.map((p) => p.dt)) * 1.15;
  const xF = (x: number) => pL + ((x - xMin) / Math.max(1e-4, xMax - xMin)) * pw;
  const yF = (y: number) => pT + ph - (Math.min(yMax, y) / yMax) * ph;
  const pathD = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${xF(p.x).toFixed(1)},${yF(p.dt).toFixed(1)}`).join(' ');

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto rounded border border-slate-200" style={{ backgroundColor: '#FFFFFF' }}>
      <rect x="0" y="0" width={W} height={H} fill="#FFFFFF" />
      <text x={pL} y="19" fontSize="11.5" fontWeight="700" fill="#0F172A">{title}</text>
      <rect x={pL} y={pT} width={pw} height={ph} fill="none" stroke="#CBD5E1" />
      {uspLimit <= yMax && (
        <>
          <line x1={pL} y1={yF(uspLimit)} x2={W - pR} y2={yF(uspLimit)} stroke="#DC2626" strokeDasharray="4,3" />
          <text x={W - pR - 4} y={yF(uspLimit) - 4} textAnchor="end" fontSize="8.5" fill="#DC2626" fontWeight="700">
            USP Limit ({fmtTime(uspLimit)})
          </text>
        </>
      )}
      <path d={pathD} fill="none" stroke="#EA580C" strokeWidth="2.2" />
      {points.map((p) => (
        <circle key={p.x} cx={xF(p.x)} cy={yF(p.dt)} r="3.5" fill="#0F172A" />
      ))}
      <text x={pL + pw / 2} y={H - 8} textAnchor="middle" fontSize="10" fontWeight="600" fill="#0F172A">{xLabel}</text>
      <text x={15} y={pT + ph / 2} transform={`rotate(-90,15,${pT + ph / 2})`} textAnchor="middle" fontSize="10" fontWeight="600" fill="#0F172A">Predicted DT (s)</text>
    </svg>
  );
}

export const Module14DisintegRxWorkbench: React.FC<Props> = ({ ledger, updateLedger }) => {
  const assessment = useMemo<Module14Assessment>(
    () => ledger.module14_assessment ?? createInitialModule14Assessment(ledger),
    [ledger]
  );
  const [addIngId, setAddIngId] = useState('ssg');
  const [sweepParam, setSweepParam] = useState<'porosity' | 'bondStrength' | 'disintegrant'>('porosity');
  const [suggestion, setSuggestion] = useState<{ ingredientId: string; rationale: string } | null>(null);
  const [apiQuery, setApiQuery] = useState(ledger.molecule_name || 'Curcumin');
  const [apiSmiles, setApiSmiles] = useState(ledger.m2?.smiles || '');
  const [apiConc, setApiConc] = useState(25);
  const [apiBusy, setApiBusy] = useState(false);
  const [apiMsg, setApiMsg] = useState<string | null>(null);
  const [sentM15Msg, setSentM15Msg] = useState<string | null>(null);

  // Virtual Apparatus Timer State
  const [running, setRunning] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [speedMult, setSpeedMult] = useState(10);

  const commit = (next: Module14Assessment) => {
    const stamped = { ...next, updatedAt: new Date().toISOString() };
    updateLedger((prev) => ({
      ...prev,
      module14_assessment: stamped,
      m15: {
        ...prev.m15,
        porosityPct: stamped.formulation.porosity,
        coatingThicknessUm: stamped.formulation.coatingThickness || 0,
      },
    }));
  };

  const setSection = (activeSection: M14Section) => commit({ ...assessment, activeSection });
  const updateForm = (patch: Partial<Module14Assessment['formulation']>) =>
    commit({ ...assessment, formulation: { ...assessment.formulation, ...patch } });

  const sim = useMemo(
    () =>
      calculateDisintegrationMetrics(assessment.formulation, {
        actualDT: assessment.actualDT,
        assayConfirmed: assessment.assayConfirmed,
      }),
    [assessment.formulation, assessment.actualDT, assessment.assayConfirmed]
  );

  const sweepPts = useMemo(
    () => runSensitivitySweep(assessment.formulation, sweepParam, 12),
    [assessment.formulation, sweepParam]
  );

  const m13Hints = useMemo(() => getM13CouplingHints(ledger), [ledger]);

  // Animated basket-rack timer
  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      setElapsedSec((prev) => {
        const next = prev + 0.1 * speedMult;
        if (next >= Math.max(10, sim.predictedDT)) {
          setRunning(false);
          return sim.predictedDT;
        }
        return next;
      });
    }, 100);
    return () => window.clearInterval(id);
  }, [running, speedMult, sim.predictedDT]);

  const progress = sim.predictedDT > 0 ? Math.min(1, elapsedSec / sim.predictedDT) : 0;
  const basketOffset = running ? Math.sin(elapsedSec * Math.PI) * 14 : 0;
  const mediaColor = BUFFER_COLORS[assessment.formulation.bufferType] || '#BAE6FD';

  const addCustomApiOrSample = async (mode: 'name' | 'smiles') => {
    const q = mode === 'name' ? apiQuery.trim() : apiSmiles.trim();
    if (!q) return;
    setApiBusy(true);
    setApiMsg(null);
    let resolvedName = apiQuery.trim() || 'Custom API';
    let resolvedSmiles = apiSmiles.trim();
    let resolvedMw = 0;
    try {
      const baseApi = createInitialModule8Assessment(ledger).api;
      const res = await fetchApiFromPubChem(q, { ...baseApi, name: resolvedName, smiles: resolvedSmiles }, mode);
      if (res.ok && res.patch) {
        resolvedName = res.patch.name || resolvedName;
        resolvedSmiles = res.patch.smiles || resolvedSmiles;
        resolvedMw = res.patch.mw || 0;
        setApiMsg(`Fetched ${resolvedName}${resolvedMw ? ` (MW ${resolvedMw.toFixed(1)})` : ''}.`);
      } else {
        setApiMsg('Added locally (no PubChem hit — offline SMILES mode).');
      }
    } catch {
      const est = resolvedSmiles ? estimateMwFromSmiles(resolvedSmiles) : null;
      if (est && est.mw > 0) resolvedMw = est.mw;
      setApiMsg(`Added offline${resolvedMw ? ` (est. MW ${resolvedMw.toFixed(1)})` : ''}.`);
    } finally {
      setApiBusy(false);
    }
    const id = `api_${Date.now()}`;
    updateForm({
      ingredients: [
        { ingredientId: id, concentration: Math.max(0.1, apiConc || 10), customName: resolvedName, smiles: resolvedSmiles, mw: resolvedMw || undefined, role: 'api' },
        ...assessment.formulation.ingredients,
      ],
    });
  };

  const sendToModule15 = () => {
    const apiEntry = assessment.formulation.ingredients.find((i) => i.role === 'api' || i.ingredientId.startsWith('api_'));
    const coatLag =
      assessment.formulation.dosageForm === 'enteric-coated'
        ? Math.round((assessment.formulation.coatingThickness || 50) * 0.12)
        : assessment.formulation.dosageForm === 'sugar-coated'
        ? 8
        : 0;
    updateLedger((prev) => {
      const m15Base = prev.module15_assessment ?? createInitialModule15Assessment(prev);
      return {
        ...prev,
        module15_assessment: {
          ...m15Base,
          sampleName: apiEntry?.customName || assessment.formulation.name,
          params: {
            ...m15Base.params,
            apiName: apiEntry?.customName || assessment.formulation.name,
            canonicalSmiles: apiEntry?.smiles || m15Base.params.canonicalSmiles || '',
            disintegrationTimeSec: sim.predictedDT,
            coatingLagMin: coatLag,
            particleD50Um: assessment.formulation.particleSize || 45,
            coupledFromM14: true,
          },
          updatedAt: new Date().toISOString(),
        },
      };
    });
    setSentM15Msg(`Sent ${assessment.formulation.name} (DT=${sim.predictedDT}s) to Module 15 Bridge.`);
  };

  const saveToHistory = () => {
    const item = {
      id: `RUN-${Date.now()}`,
      name: assessment.formulation.name,
      dosageForm: assessment.formulation.dosageForm,
      bufferType: assessment.formulation.bufferType,
      predictedDT: sim.predictedDT,
      uspLimitSec: sim.uspLimitSec,
      uspPass: sim.uspPass,
      bondStrengthRatio: sim.bondStrengthRatio,
      provenanceHash: sim.provenanceHash,
      timestamp: Date.now(),
    };
    commit({ ...assessment, history: [item, ...assessment.history].slice(0, 20) });
  };

  return (
    <div className="space-y-4">
      <M14InfoHoverLayer />

      {/* Header */}
      <div className="rounded-xl border border-slate-300 p-4 space-y-3" style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="text-[11px] font-mono font-bold uppercase tracking-wider" style={{ color: '#EA580C' }}>
              Module 14 / 19 · DisintegRx Virtual Disintegration Lab
            </div>
            <h2 className="text-lg font-extrabold" style={{ color: '#0F172A' }}>
              Bonded-Particle Disintegration, USP ⟨701⟩ Apparatus &amp; Analytics
            </h2>
            <p className="text-xs" style={{ color: '#475569' }}>
              40+ pharmaceutical excipients, swelling-stress vs. bond-strength physics, live basket-rack simulator, Module 13 particle coupling, and provenance-hashed audit trail.
            </p>
          </div>
          <div data-m14-info="gates" className="flex flex-wrap items-center gap-1.5">
            {sim.activeGates.map((g) => {
              const st = GATE_STYLES[g];
              return (
                <span key={g} className="px-2 py-0.5 rounded-full border text-[10px] font-mono font-bold" style={{ backgroundColor: st.bg, color: st.fg, borderColor: st.border }}>
                  {g}
                </span>
              );
            })}
            <span className="px-2 py-0.5 rounded border border-slate-300 text-[10px] font-mono" style={{ backgroundColor: '#F8FAFC', color: '#334155' }}>
              {sim.provenanceHash} · {sim.executionTier}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: 'formulation' as const, label: '1. Formulation & Run', bg: '#EA580C', icon: <FlaskConical className="w-3.5 h-3.5" /> },
            { id: 'apparatus' as const, label: '2. Virtual Apparatus', bg: '#0284C7', icon: <Beaker className="w-3.5 h-3.5" />, info: 'apparatus' },
            { id: 'analytics' as const, label: '3. Analytics & Sweep', bg: '#10B981', icon: <Activity className="w-3.5 h-3.5" /> },
            { id: 'guide' as const, label: '4. Pharmacopoeia Guide', bg: '#0F172A', icon: <BookOpen className="w-3.5 h-3.5" /> },
          ].map((t) => {
            const active = assessment.activeSection === t.id;
            return (
              <button
                key={t.id}
                type="button"
                data-m14-info={t.info}
                onClick={() => setSection(t.id)}
                className="px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 border cursor-pointer"
                style={{
                  backgroundColor: active ? t.bg : '#F8FAFC',
                  color: active ? '#FFFFFF' : '#0F172A',
                  borderColor: active ? t.bg : '#CBD5E1',
                }}
              >
                {t.icon} {t.label}
              </button>
            );
          })}
          <div className="flex items-center gap-1 ml-auto">
            <span className="text-[10px] font-semibold mr-1" style={{ color: '#64748B' }}>Presets:</span>
            {(['ir', 'odt', 'enteric'] as const).map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => {
                  setElapsedSec(0);
                  setRunning(false);
                  commit({ ...assessment, formulation: { ...M14_PRESETS[k], id: `M14-${k.toUpperCase()}` } });
                }}
                className="px-2 py-1 rounded border border-slate-300 text-[10px] font-semibold cursor-pointer"
                style={{ backgroundColor: '#FFFFFF', color: '#334155' }}
              >
                {k === 'ir' ? 'IR Tablet' : k === 'odt' ? 'ODT Rapid' : 'Enteric Acid'}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        {[
          { label: 'Predicted DT', val: fmtTime(sim.predictedDT), sub: `Limit: ≤ ${fmtTime(sim.uspLimitSec)}`, color: sim.uspPass ? '#166534' : '#991B1B' },
          { label: 'Bond Stress Ratio', val: sim.bondStrengthRatio.toFixed(2), sub: `${sim.swellingStress} / ${assessment.formulation.bondStrength} MPa`, info: 'bpm_ratio' },
          { label: 'Pore Stability Index', val: sim.poreStabilityIndex.toFixed(2), sub: `Porosity: ${assessment.formulation.porosity}%` },
          { label: 'Superdisintegrant', val: `${sim.superdisintegrantPct}%`, sub: `Total: ${sim.totalConcentration}%` },
          { label: 'Aging Drift / Actual Err', val: `+${fmtTime(sim.agingDrift)}`, sub: sim.actualErrorPct != null ? `Lab err: ${sim.actualErrorPct}%` : 'Enter lab DT below' },
        ].map((k) => (
          <div key={k.label} data-m14-info={k.info} className="rounded-xl border border-slate-300 p-3" style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}>
            <div className="text-[10px] font-semibold uppercase" style={{ color: '#64748B' }}>{k.label}</div>
            <div className="text-lg font-extrabold font-mono" style={{ color: k.color || '#0F172A' }}>{k.val}</div>
            <div className="text-[10.5px] font-mono" style={{ color: '#475569' }}>{k.sub}</div>
          </div>
        ))}
      </div>

      {/* TAB 1: FORMULATION & RUN */}
      {assessment.activeSection === 'formulation' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-5 rounded-xl border border-slate-300 p-4 space-y-3 text-xs" style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-bold">Dosage Form &amp; Excipient Matrix</h3>
              {(m13Hints.particleSizeUm || m13Hints.porosityPct) && (
                <button
                  type="button"
                  onClick={() =>
                    updateForm({
                      ...(m13Hints.particleSizeUm ? { particleSize: m13Hints.particleSizeUm } : {}),
                      ...(m13Hints.porosityPct ? { porosity: m13Hints.porosityPct } : {}),
                    })
                  }
                  className="px-2 py-1 rounded border text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                  style={{ backgroundColor: '#EEF2FF', color: '#3730A3', borderColor: '#C7D2FE' }}
                >
                  <Link2 className="w-3 h-3" /> Pull from M13
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <label className="block">
                <span className="text-[10px] font-semibold" style={{ color: '#475569' }}>Dosage Form</span>
                <select
                  value={assessment.formulation.dosageForm}
                  onChange={(e) => updateForm({ dosageForm: e.target.value as DosageForm })}
                  className="w-full px-2 py-1.5 rounded border border-slate-300 text-xs"
                  style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}
                >
                  {Object.entries(PHARMACOPOEIA_GUIDELINES).map(([k, v]) => (
                    <option key={k} value={k}>{v.label}</option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="text-[10px] font-semibold" style={{ color: '#475569' }}>Buffer Medium</span>
                <select
                  value={assessment.formulation.bufferType}
                  onChange={(e) => updateForm({ bufferType: e.target.value as BufferType })}
                  className="w-full px-2 py-1.5 rounded border border-slate-300 text-xs"
                  style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}
                >
                  {Object.keys(BUFFER_IMPACTS).map((b) => (
                    <option key={b} value={b}>{b}</option>
                  ))}
                </select>
              </label>
            </div>

            <div className="rounded border px-2.5 py-1.5 text-[10.5px]" style={{ backgroundColor: '#F0F9FF', borderColor: '#BAE6FD', color: '#0C4A6E' }}>
              <strong>{PHARMACOPOEIA_GUIDELINES[assessment.formulation.dosageForm].label} Tip:</strong>{' '}
              {PHARMACOPOEIA_GUIDELINES[assessment.formulation.dosageForm].tip}
            </div>

            {/* Add API or Custom Sample by PubChem Name or SMILES */}
            <div className="rounded-lg border border-slate-200 p-2.5 space-y-1.5" style={{ backgroundColor: '#FFF7ED' }}>
              <div className="text-[10.5px] font-bold" style={{ color: '#9A3412' }}>
                Add API / Active Sample (Search Name or Paste SMILES)
              </div>
              <div className="flex gap-1">
                <input
                  className="flex-1 min-w-0 px-2 py-1 rounded border border-slate-300 text-[11px]"
                  style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}
                  placeholder="API name (e.g., Ibuprofen)"
                  value={apiQuery}
                  onChange={(e) => setApiQuery(e.target.value)}
                />
                <input
                  type="number"
                  step="0.5"
                  className="w-14 px-1.5 py-1 rounded border border-slate-300 text-[11px] font-mono text-right"
                  style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}
                  value={apiConc}
                  onChange={(e) => setApiConc(Number(e.target.value) || 0)}
                  title="Concentration (%)"
                />
                <button
                  type="button"
                  disabled={apiBusy}
                  onClick={() => addCustomApiOrSample('name')}
                  className="px-2 py-1 rounded text-[10.5px] font-bold flex items-center gap-1 cursor-pointer"
                  style={{ backgroundColor: '#EA580C', color: '#FFFFFF' }}
                >
                  <Search className="w-3 h-3" /> {apiBusy ? '…' : 'Add'}
                </button>
              </div>
              <div className="flex gap-1">
                <input
                  className="flex-1 min-w-0 px-2 py-1 rounded border border-slate-300 text-[10px] font-mono"
                  style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}
                  placeholder="Or paste canonical SMILES…"
                  value={apiSmiles}
                  onChange={(e) => setApiSmiles(e.target.value)}
                />
                <button
                  type="button"
                  disabled={apiBusy}
                  onClick={() => addCustomApiOrSample('smiles')}
                  className="px-2 py-1 rounded border border-orange-300 text-[10px] font-bold cursor-pointer"
                  style={{ backgroundColor: '#FFFFFF', color: '#C2410C' }}
                >
                  + SMILES
                </button>
              </div>
              {apiMsg && <div className="text-[10px]" style={{ color: '#7C2D12' }}>{apiMsg}</div>}
            </div>

            <div className="flex gap-1.5">
              <select
                value={addIngId}
                onChange={(e) => setAddIngId(e.target.value)}
                className="flex-1 px-2 py-1 rounded border border-slate-300 text-[11px]"
                style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}
              >
                {INGREDIENTS.map((ing) => (
                  <option key={ing.id} value={ing.id}>[{ing.category}] {ing.name}</option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => {
                  const exists = assessment.formulation.ingredients.some((i) => i.ingredientId === addIngId);
                  if (!exists) {
                    updateForm({ ingredients: [...assessment.formulation.ingredients, { ingredientId: addIngId, concentration: 2 }] });
                  }
                }}
                className="px-2.5 py-1 rounded text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                style={{ backgroundColor: '#0F172A', color: '#FFFFFF' }}
              >
                <Plus className="w-3.5 h-3.5" /> Add
              </button>
            </div>

            <div className="space-y-1.5 max-h-60 overflow-y-auto pr-1">
              {assessment.formulation.ingredients.map((item) => {
                const ing = INGREDIENTS.find((i) => i.id === item.ingredientId);
                const isApi = item.role === 'api' || item.ingredientId.startsWith('api_');
                return (
                  <div key={item.ingredientId} className="flex items-center gap-2 rounded border border-slate-200 px-2 py-1" style={{ backgroundColor: isApi ? '#FFF7ED' : '#F8FAFC' }}>
                    <div className="flex-1 min-w-0">
                      <div className="text-[11px] font-semibold truncate">{item.customName || ing?.name || item.ingredientId}</div>
                      <div className="text-[9.5px] uppercase font-mono" style={{ color: isApi ? '#C2410C' : '#64748B' }}>
                        {isApi ? `API${item.mw ? ` · MW ${item.mw.toFixed(1)}` : ''}` : ing?.category || item.role || 'custom'}
                      </div>
                    </div>
                    <input
                      type="number"
                      step="0.5"
                      min={0}
                      max={100}
                      className="w-16 px-1.5 py-0.5 rounded border border-slate-300 text-right font-mono text-[11px]"
                      style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}
                      value={item.concentration}
                      onChange={(e) =>
                        updateForm({
                          ingredients: assessment.formulation.ingredients.map((x) =>
                            x.ingredientId === item.ingredientId ? { ...x, concentration: Number(e.target.value) || 0 } : x
                          ),
                        })
                      }
                    />
                    <span className="text-[10px] font-mono">%</span>
                    <button
                      type="button"
                      onClick={() =>
                        updateForm({
                          ingredients: assessment.formulation.ingredients.filter((x) => x.ingredientId !== item.ingredientId),
                        })
                      }
                      className="text-slate-400 hover:text-red-600 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => setSuggestion(suggestExcipientOffline(assessment.formulation))}
              className="w-full py-1.5 rounded border text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
              style={{ backgroundColor: '#FFF7ED', color: '#C2410C', borderColor: '#FDBA74' }}
            >
              <Sparkles className="w-3.5 h-3.5" /> Smart Excipient Suggestion (Offline)
            </button>
            {suggestion && (
              <div className="rounded border p-2 text-[10.5px]" style={{ backgroundColor: '#FFFBEB', borderColor: '#FCD34D', color: '#78350F' }}>
                <strong>Recommended: {INGREDIENTS.find((i) => i.id === suggestion.ingredientId)?.name}</strong> — {suggestion.rationale}
              </div>
            )}
          </div>

          <div className="lg:col-span-7 space-y-3">
            <div className="rounded-xl border border-slate-300 p-4 space-y-3" style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}>
              <h3 className="text-sm font-bold">Physical, Compression &amp; Bonded-Particle Parameters</h3>
              <div className="grid grid-cols-2 md:grid-cols-3 gap-2.5 text-xs">
                {[
                  { key: 'porosity' as const, label: 'Porosity (%)', min: 2, max: 60, step: 1 },
                  { key: 'particleSize' as const, label: 'Particle D50 (µm)', min: 0.1, max: 500, step: 1 },
                  { key: 'tensileStrength' as const, label: 'Tensile Strength (MPa)', min: 0.2, max: 8, step: 0.1 },
                  { key: 'bondStrength' as const, label: 'Bond Strength (MPa)', min: 0.1, max: 6, step: 0.1 },
                  { key: 'poreClosureFactor' as const, label: 'Pore Closure (0–1)', min: 0, max: 1, step: 0.05 },
                  { key: 'lubricantFilmFactor' as const, label: 'Lubricant Film (0–1)', min: 0, max: 1, step: 0.05 },
                ].map((f) => (
                  <label key={f.key} className="block">
                    <span className="text-[10.5px] font-semibold" style={{ color: '#475569' }}>{f.label}</span>
                    <input
                      type="number"
                      step={f.step}
                      min={f.min}
                      max={f.max}
                      className="w-full px-2 py-1 rounded border border-slate-300 font-mono"
                      style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}
                      value={assessment.formulation[f.key] ?? 0}
                      onChange={(e) => updateForm({ [f.key]: Number(e.target.value) })}
                    />
                  </label>
                ))}
              </div>
              {(assessment.formulation.dosageForm === 'film-coated' || assessment.formulation.dosageForm === 'enteric-coated') && (
                <label className="block text-xs">
                  <span className="text-[10.5px] font-semibold" style={{ color: '#475569' }}>Coating Thickness (µm)</span>
                  <input
                    type="number"
                    className="w-full px-2 py-1 rounded border border-slate-300 font-mono"
                    style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}
                    value={assessment.formulation.coatingThickness ?? 50}
                    onChange={(e) => updateForm({ coatingThickness: Number(e.target.value) || 0 })}
                  />
                </label>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 pt-2 border-t border-slate-200 text-xs">
                <label className="block">
                  <span className="text-[10.5px] font-semibold" style={{ color: '#475569' }}>Actual Lab DT (s) — unlocks CALIBRATED gate</span>
                  <input
                    type="number"
                    placeholder="e.g., 145"
                    className="w-full px-2 py-1 rounded border border-slate-300 font-mono"
                    style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}
                    value={assessment.actualDT ?? ''}
                    onChange={(e) => commit({ ...assessment, actualDT: e.target.value ? Number(e.target.value) : undefined })}
                  />
                </label>
                <div className="flex items-end gap-2">
                  <label className="flex items-center gap-1.5 text-[11px] font-semibold pb-1.5">
                    <input
                      type="checkbox"
                      checked={assessment.assayConfirmed}
                      onChange={(e) => commit({ ...assessment, assayConfirmed: e.target.checked })}
                    />
                    Assay Confirmed
                  </label>
                  <button
                    type="button"
                    onClick={sendToModule15}
                    className="ml-auto px-2.5 py-1.5 rounded text-xs font-bold flex items-center gap-1 cursor-pointer"
                    style={{ backgroundColor: '#0284C7', color: '#FFFFFF' }}
                  >
                    Send → M15 <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={saveToHistory}
                    className="px-3 py-1.5 rounded text-xs font-bold flex items-center gap-1 cursor-pointer"
                    style={{ backgroundColor: '#0F172A', color: '#FFFFFF' }}
                  >
                    <Save className="w-3.5 h-3.5" /> Save Run
                  </button>
                </div>
              </div>
              {sentM15Msg && <div className="text-[10.5px] font-semibold" style={{ color: '#0369A1' }}>{sentM15Msg}</div>}
            </div>

            <div className="rounded-xl border border-slate-300 p-4 space-y-1.5" style={{ backgroundColor: sim.uspPass ? '#F0FDF4' : '#FEF2F2', borderColor: sim.uspPass ? '#86EFAC' : '#FCA5A5', color: sim.uspPass ? '#166534' : '#991B1B' }}>
              <div className="text-sm font-bold">{sim.uspPass ? '✓ Meets USP ⟨701⟩ Disintegration Target' : '⚠ Exceeds USP ⟨701⟩ Limit / Parameter Warning'}</div>
              <div className="text-xs leading-relaxed">{sim.conclusion}</div>
              <div className="text-[11px] opacity-85">{sim.scientificStudy}</div>
              <a href={sim.scholarUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[11px] font-bold underline pt-1">
                Google Scholar Literature <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: VIRTUAL APPARATUS (ANIMATED USP <701> BASKET-RACK) */}
      {assessment.activeSection === 'apparatus' && (
        <div className="rounded-xl border border-slate-300 p-4 space-y-3" style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold">Live USP ⟨701⟩ Basket-Rack Simulator — {assessment.formulation.bufferType}</h3>
              <div className="text-xs font-mono" style={{ color: '#475569' }}>
                Temp: 37.0 °C · Stroke: 30 cycles/min · Progress: {(progress * 100).toFixed(0)}% ({fmtTime(Math.round(elapsedSec))} / {fmtTime(sim.predictedDT)})
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <select
                value={speedMult}
                onChange={(e) => setSpeedMult(Number(e.target.value))}
                className="px-2 py-1 rounded border border-slate-300 text-xs font-mono"
                style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}
              >
                <option value={1}>1×</option>
                <option value={10}>10×</option>
                <option value={30}>30×</option>
                <option value={100}>100×</option>
              </select>
              <button
                type="button"
                onClick={() => setRunning((r) => !r)}
                className="px-3 py-1.5 rounded text-xs font-bold flex items-center gap-1 cursor-pointer"
                style={{ backgroundColor: running ? '#DC2626' : '#10B981', color: '#FFFFFF' }}
              >
                {running ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                {running ? 'Pause' : 'Start Test'}
              </button>
              <button
                type="button"
                onClick={() => { setRunning(false); setElapsedSec(0); }}
                className="px-2.5 py-1.5 rounded border border-slate-300 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                style={{ backgroundColor: '#F8FAFC', color: '#0F172A' }}
              >
                <RotateCcw className="w-3.5 h-3.5" /> Reset
              </button>
            </div>
          </div>

          <svg viewBox="0 0 680 280" className="w-full h-auto rounded border border-slate-200" style={{ backgroundColor: '#FFFFFF' }}>
            <rect x="0" y="0" width="680" height="280" fill="#FFFFFF" />
            {/* Beaker */}
            <rect x="190" y="50" width="300" height="205" rx="8" fill="#F8FAFC" stroke="#475569" strokeWidth="2" />
            {/* Liquid Medium */}
            <rect x="194" y="92" width="292" height="159" rx="4" fill={mediaColor} opacity="0.65" />
            {/* Oscillating Basket Rack */}
            <g transform={`translate(0, ${basketOffset})`}>
              <line x1="340" y1="15" x2="340" y2="85" stroke="#334155" strokeWidth="4" />
              <rect x="240" y="85" width="200" height="10" rx="2" fill="#0F172A" />
              <rect x="240" y="185" width="200" height="8" rx="2" fill="#0F172A" />
              {[255, 315, 375].map((x, idx) => (
                <g key={x}>
                  <rect x={x} y="95" width="46" height="90" fill="none" stroke="#334155" strokeWidth="1.5" />
                  {/* Tablet shrinking over time */}
                  {progress < 0.99 && (
                    <rect
                      x={x + 23 - 14 * (1 - progress * 0.85)}
                      y={178 - 14 * (1 - progress * 0.8)}
                      width={28 * (1 - progress * 0.85)}
                      height={12 * (1 - progress * 0.8)}
                      rx="4"
                      fill="#EA580C"
                      opacity={Math.max(0.15, 1 - progress * 0.85)}
                    />
                  )}
                  {/* Dispersed particles */}
                  {progress > 0.08 &&
                    Array.from({ length: Math.min(12, Math.round(progress * 12)) }).map((_, k) => (
                      <circle
                        key={k}
                        cx={x + 8 + ((k * 17 + idx * 9) % 30)}
                        cy={186 + ((k * 13 + Math.round(elapsedSec * 7)) % 56)}
                        r={1.8}
                        fill="#C2410C"
                        opacity="0.7"
                      />
                    ))}
                </g>
              ))}
            </g>
            {/* Mesh screen bottom label */}
            <text x="512" y="110" fontSize="11" fontWeight="700" fill="#0F172A">Status:</text>
            <text x="512" y="130" fontSize="12" fontWeight="800" fill={progress >= 1 ? '#16A34A' : running ? '#0284C7' : '#475569'}>
              {progress >= 1 ? 'COMPLETE' : running ? 'RUNNING…' : 'READY'}
            </text>
            <text x="512" y="158" fontSize="11" fontWeight="700" fill="#0F172A">Medium:</text>
            <text x="512" y="175" fontSize="10.5" fill="#334155">{assessment.formulation.bufferType.slice(0, 22)}</text>
            <text x="512" y="205" fontSize="11" fontWeight="700" fill="#0F172A">USP Limit:</text>
            <text x="512" y="222" fontSize="11" fontFamily="monospace" fill={sim.uspPass ? '#166534' : '#991B1B'}>
              ≤ {fmtTime(sim.uspLimitSec)} ({sim.uspPass ? 'PASS' : 'FAIL'})
            </text>
          </svg>
        </div>
      )}

      {/* TAB 3: ANALYTICS & SENSITIVITY SWEEP */}
      {assessment.activeSection === 'analytics' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-slate-300 p-4 space-y-2.5" style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold">Parameter Sensitivity Sweep (Live Engine)</h3>
              <div className="flex gap-1.5">
                {(['porosity', 'bondStrength', 'disintegrant'] as const).map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setSweepParam(p)}
                    className="px-2.5 py-1 rounded border text-[11px] font-bold cursor-pointer"
                    style={{
                      backgroundColor: sweepParam === p ? '#0F172A' : '#F8FAFC',
                      color: sweepParam === p ? '#FFFFFF' : '#334155',
                      borderColor: sweepParam === p ? '#0F172A' : '#CBD5E1',
                    }}
                  >
                    {p === 'porosity' ? 'Porosity %' : p === 'bondStrength' ? 'Bond Strength' : 'Disintegrant %'}
                  </button>
                ))}
              </div>
            </div>
            <SensitivitySvg
              title={`Predicted Disintegration Time vs ${sweepParam === 'porosity' ? 'Porosity (%)' : sweepParam === 'bondStrength' ? 'Bond Strength (MPa)' : 'Disintegrant (%)'}`}
              xLabel={sweepParam === 'porosity' ? 'Porosity (%)' : sweepParam === 'bondStrength' ? 'Bond Strength (MPa)' : 'Disintegrant (%)'}
              points={sweepPts}
              uspLimit={sim.uspLimitSec}
            />
          </div>

          <div className="rounded-xl border border-slate-300 p-4 space-y-2" style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold">Saved Simulation History ({assessment.history.length})</h3>
              {assessment.history.length > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    downloadCsv(
                      [
                        ['Name', 'DosageForm', 'Buffer', 'PredictedDT_s', 'USPLimit_s', 'Pass', 'BondRatio', 'Hash'],
                        ...assessment.history.map((h) => [h.name, h.dosageForm, h.bufferType, h.predictedDT, h.uspLimitSec, h.uspPass ? 'PASS' : 'FAIL', h.bondStrengthRatio, h.provenanceHash]),
                      ],
                      'M14_DisintegRx_History.csv'
                    )
                  }
                  className="px-2.5 py-1 rounded text-[10.5px] font-mono flex items-center gap-1 cursor-pointer"
                  style={{ backgroundColor: '#0F172A', color: '#FFFFFF' }}
                >
                  <Download className="w-3.5 h-3.5" /> CSV
                </button>
              )}
            </div>
            {assessment.history.length === 0 ? (
              <div className="text-xs py-4 text-center" style={{ color: '#64748B' }}>Click <strong>Save Run</strong> in Tab 1 to compare multiple formulations side-by-side.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-[11px] border-collapse">
                  <thead>
                    <tr style={{ backgroundColor: '#0F172A', color: '#FFFFFF' }}>
                      <th className="px-2 py-1.5 text-left">Formulation</th>
                      <th className="px-2 py-1.5 text-left">Form</th>
                      <th className="px-2 py-1.5 text-left">Buffer</th>
                      <th className="px-2 py-1.5 text-right">DT (s)</th>
                      <th className="px-2 py-1.5 text-right">Ratio</th>
                      <th className="px-2 py-1.5 text-center">USP</th>
                      <th className="px-2 py-1.5 text-left">Hash</th>
                    </tr>
                  </thead>
                  <tbody>
                    {assessment.history.map((h, i) => (
                      <tr key={h.id} style={{ backgroundColor: i % 2 === 0 ? '#FFFFFF' : '#F8FAFC', color: '#0F172A' }}>
                        <td className="px-2 py-1 font-semibold">{h.name}</td>
                        <td className="px-2 py-1">{h.dosageForm}</td>
                        <td className="px-2 py-1">{h.bufferType}</td>
                        <td className="px-2 py-1 text-right font-mono font-bold">{h.predictedDT}</td>
                        <td className="px-2 py-1 text-right font-mono">{h.bondStrengthRatio}</td>
                        <td className="px-2 py-1 text-center font-bold" style={{ color: h.uspPass ? '#166534' : '#991B1B' }}>{h.uspPass ? 'PASS' : 'FAIL'}</td>
                        <td className="px-2 py-1 font-mono text-[10px]">{h.provenanceHash}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: PHARMACOPOEIA & GUIDE */}
      {assessment.activeSection === 'guide' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-xl border border-slate-300 p-4 space-y-2" style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}>
            <h3 className="text-sm font-bold">USP / Ph. Eur. ⟨701⟩ Disintegration Limits</h3>
            <table className="w-full text-[11px] border-collapse">
              <thead>
                <tr style={{ backgroundColor: '#0F172A', color: '#FFFFFF' }}>
                  <th className="px-2 py-1 text-left">Dosage Form</th>
                  <th className="px-2 py-1 text-right">Max Time</th>
                  <th className="px-2 py-1 text-left">Medium</th>
                </tr>
              </thead>
              <tbody>
                {Object.entries(PHARMACOPOEIA_GUIDELINES).map(([k, v], i) => (
                  <tr key={k} style={{ backgroundColor: i % 2 === 0 ? '#FFFFFF' : '#F8FAFC' }}>
                    <td className="px-2 py-1 font-semibold">{v.label}</td>
                    <td className="px-2 py-1 text-right font-mono">{fmtTime(v.limit)}</td>
                    <td className="px-2 py-1">{v.media}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="rounded-xl border border-slate-300 p-4 space-y-2" style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}>
            <h3 className="text-sm font-bold">Key DisintegRx Physics Equations</h3>
            {[
              { t: 'Capillary Wicking', eq: 'W = (ε · w_f) / ((1 + L_f·H) · (1 + P_c·k_s·0.5))' },
              { t: 'Swelling Stress (BPM)', eq: 'σ_swell = C_super · w_s · P_d · B_eff · (1 − ε/100)' },
              { t: 'Rupture Threshold', eq: 'Ratio = σ_swell / (σ_bond + 0.1)  [≥ 1.0 → fast rupture]' },
              { t: 'Hygroscopic Aging Drift', eq: 'ΔDT_aging = round(DT · M_sens · 0.7)' },
            ].map((c) => (
              <div key={c.t} className="rounded border border-slate-200 p-2" style={{ backgroundColor: '#F8FAFC' }}>
                <div className="text-[11px] font-bold">{c.t}</div>
                <div className="font-mono text-[10.5px]" style={{ color: '#C2410C' }}>{c.eq}</div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
