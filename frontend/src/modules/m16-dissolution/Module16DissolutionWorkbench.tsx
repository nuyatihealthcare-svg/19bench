import React, { useMemo } from 'react';
import { Activity, BookOpen, Download, FlaskConical, Link2, Plus, Trash2 } from 'lucide-react';
import type { ExperimentLedger } from '../../types/experiment';
import type { M16Gate, M16ModelKey, M16Section, Module16Assessment } from '../../types/module16';
import {
  analyzeModule16Dissolution,
  createInitialModule16Assessment,
  pullRefFromModule15,
} from './dissolutionEngine';

interface Props {
  ledger: ExperimentLedger;
  updateLedger: (updater: (prev: ExperimentLedger) => ExperimentLedger) => void;
}

const GATE_STYLES: Record<M16Gate, { bg: string; fg: string; border: string }> = {
  EXPERIMENTAL: { bg: '#EEF2FF', fg: '#3730A3', border: '#C7D2FE' },
  COUPLED_M15: { bg: '#E0F2FE', fg: '#0369A1', border: '#7DD3FC' },
  SIMILAR_F2: { bg: '#DCFCE7', fg: '#166534', border: '#86EFAC' },
  NON_SIMILAR: { bg: '#FEE2E2', fg: '#991B1B', border: '#FCA5A5' },
  SINK_VERIFIED: { bg: '#DCFCE7', fg: '#166534', border: '#86EFAC' },
  SINK_LIMITED: { bg: '#FEF3C7', fg: '#92400E', border: '#FCD34D' },
};

function downloadCsv(rows: Array<Array<string | number>>, filename: string) {
  const csv = rows.map((r) => r.join(',')).join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  URL.revokeObjectURL(a.href);
}

export const Module16DissolutionWorkbench: React.FC<Props> = ({ ledger, updateLedger }) => {
  const assessment = useMemo<Module16Assessment>(
    () => ledger.module16_assessment ?? createInitialModule16Assessment(ledger),
    [ledger]
  );

  const commit = (next: Module16Assessment) => {
    const stamped = { ...next, updatedAt: new Date().toISOString() };
    updateLedger((prev) => ({
      ...prev,
      module16_assessment: stamped,
      m14: {
        ...prev.m14,
        mediumVolumeMl: stamped.mediumVolumeMl,
        sampleVolumeMl: stamped.sampleVolumeMl,
        doseMg: stamped.doseMg,
        timepoints: stamped.timepoints.map((t) => ({ timeMin: t.timeMin, testAbsOrPct: t.testRawPct, refPct: t.refPct })),
      },
    }));
  };

  const setSection = (activeSection: M16Section) => commit({ ...assessment, activeSection });
  const res = useMemo(() => analyzeModule16Dissolution(assessment), [assessment]);
  const overlayModel = res.models.find((m) => m.key === assessment.selectedModel) || res.bestModel;

  // SVG plot
  const W = 740;
  const H = 290;
  const pL = 56;
  const pR = 20;
  const pT = 32;
  const pB = 40;
  const pw = W - pL - pR;
  const ph = H - pT - pB;
  const tMax = Math.max(15, ...res.corrected.map((c) => c.timeMin));
  const xF = (t: number) => pL + (t / tMax) * pw;
  const yF = (pct: number) => pT + ph - (Math.min(110, Math.max(0, pct)) / 110) * ph;
  const testPath = res.corrected.map((p, i) => `${i === 0 ? 'M' : 'L'}${xF(p.timeMin).toFixed(1)},${yF(p.testCorrPct).toFixed(1)}`).join(' ');
  const refPath = res.corrected.map((p, i) => `${i === 0 ? 'M' : 'L'}${xF(p.timeMin).toFixed(1)},${yF(p.refPct).toFixed(1)}`).join(' ');
  const fitPath = overlayModel ? overlayModel.predicted.map((p, i) => `${i === 0 ? 'M' : 'L'}${xF(p.timeMin).toFixed(1)},${yF(p.pct).toFixed(1)}`).join(' ') : '';

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-slate-300 p-4 space-y-3" style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="text-[11px] font-mono font-bold uppercase tracking-wider" style={{ color: '#10B981' }}>
              Module 16 / 19 · Dissolution Kinetics &amp; FDA Similarity
            </div>
            <h2 className="text-lg font-extrabold" style={{ color: '#0F172A' }}>
              In-Vitro Dissolution Calculations, f₁/f₂ &amp; 6-Model Kinetics
            </h2>
            <p className="text-xs" style={{ color: '#475569' }}>
              Volume-replacement correction, official FDA ≤ 1 point &gt; 85% f₂ truncation rule, DE%, MDT, and 6 OLS models (strict Korsmeyer–Peppas Q ≤ 60%).
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5 items-center">
            {res.activeGates.map((g) => {
              const st = GATE_STYLES[g];
              return (
                <span key={g} className="px-2 py-0.5 rounded-full border text-[10px] font-mono font-bold" style={{ backgroundColor: st.bg, color: st.fg, borderColor: st.border }}>
                  {g}
                </span>
              );
            })}
            <span className="px-2 py-0.5 rounded border border-slate-300 text-[10px] font-mono" style={{ backgroundColor: '#F8FAFC', color: '#334155' }}>
              {res.provenanceHash}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: 'profile' as const, label: '1. Profile & f₁/f₂', bg: '#10B981', icon: <Activity className="w-3.5 h-3.5" /> },
            { id: 'kinetics' as const, label: '2. 6 Kinetic Models', bg: '#0284C7', icon: <FlaskConical className="w-3.5 h-3.5" /> },
            { id: 'guide' as const, label: '3. Formulas & Guide', bg: '#0F172A', icon: <BookOpen className="w-3.5 h-3.5" /> },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSection(t.id)}
              className="px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 border cursor-pointer"
              style={{
                backgroundColor: assessment.activeSection === t.id ? t.bg : '#F8FAFC',
                color: assessment.activeSection === t.id ? '#FFFFFF' : '#0F172A',
                borderColor: assessment.activeSection === t.id ? t.bg : '#CBD5E1',
              }}
            >
              {t.icon} {t.label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => commit({ ...assessment, coupledFromM15: true, timepoints: pullRefFromModule15(ledger) })}
            className="ml-auto px-3 py-1.5 rounded-lg border text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            style={{ backgroundColor: '#E0F2FE', color: '#0369A1', borderColor: '#7DD3FC' }}
          >
            <Link2 className="w-3.5 h-3.5" /> Pull Ref from M15
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        {[
          { label: 'f₁ (Difference)', val: res.f1.toFixed(2), sub: 'Target: 0–15', color: res.f1 <= 15 ? '#166534' : '#991B1B' },
          { label: 'f₂ (Similarity)', val: res.f2.toFixed(2), sub: `Target: 50–100 (${res.f2PointCount} pts)`, color: res.f2 >= 50 ? '#166534' : '#991B1B' },
          { label: 'DE% (Test / Ref)', val: `${res.deTestPct}%`, sub: `Ref: ${res.deRefPct}%` },
          { label: 'T50 / T80 / T90', val: `${res.t50Min ?? '—'} / ${res.t80Min ?? '—'}`, sub: `T90: ${res.t90Min ?? '—'} min` },
          { label: 'Best Kinetic Fit', val: res.bestModel?.name || '—', sub: `R² = ${res.bestModel?.r2.toFixed(4) ?? '0'}` },
        ].map((k) => (
          <div key={k.label} className="rounded-xl border border-slate-300 p-3" style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}>
            <div className="text-[10px] font-semibold uppercase" style={{ color: '#64748B' }}>{k.label}</div>
            <div className="text-base font-extrabold font-mono" style={{ color: k.color || '#0F172A' }}>{k.val}</div>
            <div className="text-[10.5px] font-mono" style={{ color: '#475569' }}>{k.sub}</div>
          </div>
        ))}
      </div>

      {assessment.activeSection === 'profile' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-4 rounded-xl border border-slate-300 p-4 space-y-2.5 text-xs" style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}>
            <div className="grid grid-cols-2 gap-2">
              {[
                { k: 'mediumVolumeMl' as const, label: 'Medium Vol (mL)' },
                { k: 'sampleVolumeMl' as const, label: 'Aliquot Vol (mL)' },
                { k: 'doseMg' as const, label: 'Dose (mg)' },
                { k: 'solubilityMgMl' as const, label: 'Solubility (mg/mL)' },
              ].map((f) => (
                <label key={f.k} className="block">
                  <span className="text-[10px] font-semibold" style={{ color: '#475569' }}>{f.label}</span>
                  <input
                    type="number"
                    step="any"
                    className="w-full px-2 py-1 rounded border border-slate-300 font-mono"
                    style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}
                    value={assessment[f.k]}
                    onChange={(e) => commit({ ...assessment, [f.k]: Number(e.target.value) })}
                  />
                </label>
              ))}
            </div>
            <div className="flex flex-wrap gap-3 pt-1">
              <label className="flex items-center gap-1.5 text-[11px] font-semibold">
                <input type="checkbox" checked={assessment.applyVolumeCorrection} onChange={(e) => commit({ ...assessment, applyVolumeCorrection: e.target.checked })} />
                Volume Correction
              </label>
              <label className="flex items-center gap-1.5 text-[11px] font-semibold">
                <input type="checkbox" checked={assessment.enforceFda85Rule} onChange={(e) => commit({ ...assessment, enforceFda85Rule: e.target.checked })} />
                FDA 85% Rule
              </label>
            </div>
            <div className="space-y-1 max-h-60 overflow-y-auto pt-1">
              <div className="grid grid-cols-4 gap-1 text-[10px] font-bold px-1" style={{ color: '#475569' }}>
                <span>Time</span><span>Test %</span><span>Ref %</span><span />
              </div>
              {assessment.timepoints.map((tp, idx) => (
                <div key={idx} className="grid grid-cols-4 gap-1 items-center">
                  <input
                    type="number"
                    className="px-1.5 py-0.5 rounded border border-slate-300 font-mono text-[11px]"
                    style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}
                    value={tp.timeMin}
                    onChange={(e) =>
                      commit({ ...assessment, timepoints: assessment.timepoints.map((x, i) => (i === idx ? { ...x, timeMin: Number(e.target.value) } : x)) })
                    }
                  />
                  <input
                    type="number"
                    className="px-1.5 py-0.5 rounded border border-slate-300 font-mono text-[11px]"
                    style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}
                    value={tp.testRawPct}
                    onChange={(e) =>
                      commit({ ...assessment, timepoints: assessment.timepoints.map((x, i) => (i === idx ? { ...x, testRawPct: Number(e.target.value) } : x)) })
                    }
                  />
                  <input
                    type="number"
                    className="px-1.5 py-0.5 rounded border border-slate-300 font-mono text-[11px]"
                    style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}
                    value={tp.refPct}
                    onChange={(e) =>
                      commit({ ...assessment, timepoints: assessment.timepoints.map((x, i) => (i === idx ? { ...x, refPct: Number(e.target.value) } : x)) })
                    }
                  />
                  <button
                    type="button"
                    onClick={() => commit({ ...assessment, timepoints: assessment.timepoints.filter((_, i) => i !== idx) })}
                    className="text-slate-400 hover:text-red-600 cursor-pointer flex justify-center"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
              <button
                type="button"
                onClick={() => {
                  const lastT = assessment.timepoints.length ? assessment.timepoints[assessment.timepoints.length - 1].timeMin : 0;
                  commit({ ...assessment, timepoints: [...assessment.timepoints, { timeMin: lastT + 15, testRawPct: 80, refPct: 80 }] });
                }}
                className="w-full mt-1 py-1 rounded border border-slate-300 text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer"
                style={{ backgroundColor: '#F8FAFC', color: '#0F172A' }}
              >
                <Plus className="w-3 h-3" /> Add Timepoint
              </button>
            </div>
          </div>

          <div className="lg:col-span-8 rounded-xl border border-slate-300 p-4 space-y-2.5" style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold">Dissolution Profile Overlay (Test vs. Reference vs. Fit)</h3>
              <button
                type="button"
                onClick={() =>
                  downloadCsv(
                    [['Time_min', 'Test_Raw_pct', 'Test_Corr_pct', 'Ref_pct', 'AbsDiff_pct'], ...res.corrected.map((p) => [p.timeMin, p.testRawPct, p.testCorrPct, p.refPct, p.absDiffPct])],
                    'M16_Dissolution_Profile.csv'
                  )
                }
                className="px-2.5 py-1 rounded text-[10.5px] font-mono flex items-center gap-1 cursor-pointer"
                style={{ backgroundColor: '#0F172A', color: '#FFFFFF' }}
              >
                <Download className="w-3.5 h-3.5" /> CSV
              </button>
            </div>
            <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto rounded border border-slate-200" style={{ backgroundColor: '#FFFFFF' }}>
              <rect x="0" y="0" width={W} height={H} fill="#FFFFFF" />
              <text x={pL} y="20" fontSize="11.5" fontWeight="700" fill="#0F172A">Test vs. Reference ({assessment.sampleName})</text>
              <rect x={pL} y={pT} width={pw} height={ph} fill="none" stroke="#CBD5E1" />
              <line x1={pL} y1={yF(85)} x2={W - pR} y2={yF(85)} stroke="#DC2626" strokeDasharray="4,3" />
              <text x={W - pR - 4} y={yF(85) - 4} textAnchor="end" fontSize="8.5" fill="#DC2626" fontWeight="700">FDA 85% cutoff</text>
              <path d={refPath} fill="none" stroke="#64748B" strokeWidth="1.8" strokeDasharray="5,3" />
              <path d={testPath} fill="none" stroke="#10B981" strokeWidth="2.3" />
              {fitPath && <path d={fitPath} fill="none" stroke="#0284C7" strokeWidth="1.5" strokeDasharray="2,2" />}
              <text x={pL + pw / 2} y={H - 8} textAnchor="middle" fontSize="10" fontWeight="600" fill="#0F172A">Time (min)</text>
              <text x={15} y={pT + ph / 2} transform={`rotate(-90,15,${pT + ph / 2})`} textAnchor="middle" fontSize="10" fontWeight="600" fill="#0F172A">Released (%)</text>
            </svg>
            <div className="text-xs" style={{ color: '#334155' }}>{res.summary}</div>
          </div>
        </div>
      )}

      {assessment.activeSection === 'kinetics' && (
        <div className="rounded-xl border border-slate-300 p-4 space-y-2.5" style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}>
          <h3 className="text-sm font-bold">6-Model Dissolution Release Kinetics (Click row to overlay on chart)</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-[11px] border-collapse">
              <thead>
                <tr style={{ backgroundColor: '#0F172A', color: '#FFFFFF' }}>
                  <th className="px-2 py-1.5 text-left">Model</th>
                  <th className="px-2 py-1.5 text-left">Equation</th>
                  <th className="px-2 py-1.5 text-right">R²</th>
                  <th className="px-2 py-1.5 text-right">RMSE</th>
                  <th className="px-2 py-1.5 text-left">Fitted Parameters</th>
                  <th className="px-2 py-1.5 text-left">Mechanism</th>
                </tr>
              </thead>
              <tbody>
                {[...res.models].sort((a, b) => b.r2 - a.r2).map((m, idx) => (
                  <tr
                    key={m.key}
                    onClick={() => commit({ ...assessment, selectedModel: m.key as M16ModelKey })}
                    className="cursor-pointer"
                    style={{
                      backgroundColor: assessment.selectedModel === m.key ? '#E0F2FE' : idx % 2 === 0 ? '#FFFFFF' : '#F8FAFC',
                      color: '#0F172A',
                    }}
                  >
                    <td className="px-2 py-1.5 font-bold whitespace-nowrap">{m.name}</td>
                    <td className="px-2 py-1.5 font-mono text-[10px]">{m.equation}</td>
                    <td className="px-2 py-1.5 text-right font-mono font-bold">{m.r2.toFixed(4)}</td>
                    <td className="px-2 py-1.5 text-right font-mono">{m.rmse.toFixed(2)}</td>
                    <td className="px-2 py-1.5 font-mono text-[10.5px]">{m.paramLabel}</td>
                    <td className="px-2 py-1.5 text-[10.5px]" style={{ color: '#475569' }}>{m.mechanism}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {assessment.activeSection === 'guide' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {[
            { t: 'Volume-Replacement Correction', eq: 'Q_corr,n = Q_raw,n + (V_s / V_m) · Σ_{i<n} Q_raw,i' },
            { t: 'FDA Similarity Factor (f₂)', eq: 'f₂ = 50·log₁₀({[1 + (1/n)·Σ(Rₜ − Tₜ)²]⁻⁰·⁵} × 100)' },
            { t: 'FDA Difference Factor (f₁)', eq: 'f₁ = [Σ|Rₜ − Tₜ| / ΣRₜ] × 100  [Target: 0–15]' },
            { t: 'Korsmeyer–Peppas Rule', eq: 'Fit strictly on Q ≤ 60% release window for valid exponent n.' },
          ].map((c) => (
            <div key={c.t} className="rounded-xl border border-slate-300 p-3.5" style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}>
              <div className="text-sm font-bold">{c.t}</div>
              <div className="font-mono text-xs px-2 py-1 rounded mt-1" style={{ backgroundColor: '#F1F5F9', color: '#0369A1' }}>{c.eq}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
