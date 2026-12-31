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

function downloadSvgAsPng(svgId: string, title: string, filename: string) {
  const el = document.getElementById(svgId);
  if (!el) return;
  const serialized = new XMLSerializer().serializeToString(el);
  const blob = new Blob([serialized], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const img = new Image();
  img.onload = () => {
    const scale = 2;
    const w = 780;
    const h = 340;
    const canvas = document.createElement('canvas');
    canvas.width = w * scale;
    canvas.height = (h + 26) * scale;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = '#0F172A';
      ctx.font = `bold ${13 * scale}px sans-serif`;
      ctx.fillText(title, 16 * scale, 18 * scale);
      ctx.drawImage(img, 0, 24 * scale, w * scale, h * scale);
      const a = document.createElement('a');
      a.href = canvas.toDataURL('image/png');
      a.download = filename;
      a.click();
    }
    URL.revokeObjectURL(url);
  };
  img.src = url;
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

  // Profile SVG
  const W = 760;
  const H = 315;
  const pL = 56;
  const pR = 26;
  const pT = 36;
  const pB = 44;
  const pw = W - pL - pR;
  const ph = H - pT - pB;
  const tMax = Math.max(15, ...res.corrected.map((c) => c.timeMin));
  const xF = (t: number) => pL + (t / tMax) * pw;
  const yF = (pct: number) => pT + ph - (Math.min(112, Math.max(0, pct)) / 112) * ph;
  const testPath = res.corrected.map((p, i) => `${i === 0 ? 'M' : 'L'}${xF(p.timeMin).toFixed(1)},${yF(p.testCorrPct).toFixed(1)}`).join(' ');
  const refPath = res.corrected.map((p, i) => `${i === 0 ? 'M' : 'L'}${xF(p.timeMin).toFixed(1)},${yF(p.refPct).toFixed(1)}`).join(' ');
  const fitPath = overlayModel ? overlayModel.predicted.map((p, i) => `${i === 0 ? 'M' : 'L'}${xF(p.timeMin).toFixed(1)},${yF(p.pct).toFixed(1)}`).join(' ') : '';
  const xTicks = res.corrected.map((c) => c.timeMin);

  // Residual SVG
  const RH = 165;
  const rpT = 26;
  const rpB = 34;
  const rph = RH - rpT - rpB;
  const maxAbsRes = Math.max(2, ...(overlayModel?.residuals.map((r) => Math.abs(r.res)) || [2]));
  const ryF = (v: number) => rpT + rph / 2 - (v / (maxAbsRes * 1.25)) * (rph * 0.45);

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
              Labeled numeric graphs, Residual diagnostics, Adj R², AIC, volume-replacement correction, official FDA ≤ 1 pt &gt; 85% f₂ truncation rule, and 6 OLS models (strict KP ≤ 60%).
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
          { label: 'Best Fit (Adj R²)', val: res.bestModel?.name || '—', sub: `Adj R² = ${res.bestModel?.adjR2.toFixed(4) ?? '0'}` },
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

          <div className="lg:col-span-8 space-y-3">
            <div className="rounded-xl border border-slate-300 p-4 space-y-2.5" style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold">Dissolution Profile Overlay (Numeric Values &amp; Fit)</h3>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => downloadSvgAsPng('m16-profile-svg', `${assessment.sampleName} — Dissolution Profile`, 'm16_dissolution_profile.png')}
                    className="px-2.5 py-1 rounded text-[10.5px] font-mono flex items-center gap-1 cursor-pointer"
                    style={{ backgroundColor: '#0F172A', color: '#FFFFFF' }}
                  >
                    <Download className="w-3.5 h-3.5" /> PNG
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      downloadCsv(
                        [['Time_min', 'Test_Raw_pct', 'Test_Corr_pct', 'Ref_pct', 'AbsDiff_pct'], ...res.corrected.map((p) => [p.timeMin, p.testRawPct, p.testCorrPct, p.refPct, p.absDiffPct])],
                        'M16_Dissolution_Profile.csv'
                      )
                    }
                    className="px-2.5 py-1 rounded border border-slate-300 text-[10.5px] font-mono cursor-pointer"
                    style={{ backgroundColor: '#F8FAFC', color: '#0F172A' }}
                  >
                    CSV
                  </button>
                </div>
              </div>
              <svg id="m16-profile-svg" viewBox={`0 0 ${W} ${H}`} className="w-full h-auto rounded border border-slate-200" style={{ backgroundColor: '#FFFFFF' }}>
                <rect x="0" y="0" width={W} height={H} fill="#FFFFFF" />
                <text x={pL} y="22" fontSize="12" fontWeight="700" fill="#0F172A">Test vs. Reference — {assessment.sampleName} (f₁={res.f1.toFixed(2)}, f₂={res.f2.toFixed(2)})</text>
                <rect x={pL} y={pT} width={pw} height={ph} fill="none" stroke="#CBD5E1" />
                {[0, 20, 40, 60, 80, 100].map((v) => (
                  <g key={v}>
                    <line x1={pL} y1={yF(v)} x2={W - pR} y2={yF(v)} stroke="#F1F5F9" />
                    <text x={pL - 8} y={yF(v) + 3.5} textAnchor="end" fontSize="9.5" fontFamily="monospace" fill="#334155">{v}%</text>
                  </g>
                ))}
                {xTicks.map((t) => (
                  <g key={t}>
                    <line x1={xF(t)} y1={pT} x2={xF(t)} y2={pT + ph} stroke="#F1F5F9" />
                    <text x={xF(t)} y={pT + ph + 15} textAnchor="middle" fontSize="9.5" fontFamily="monospace" fill="#334155">{t}</text>
                  </g>
                ))}
                <line x1={pL} y1={yF(85)} x2={W - pR} y2={yF(85)} stroke="#DC2626" strokeDasharray="4,3" />
                <text x={W - pR - 4} y={yF(85) - 5} textAnchor="end" fontSize="8.5" fill="#DC2626" fontWeight="700">FDA 85% cutoff</text>
                <path d={refPath} fill="none" stroke="#64748B" strokeWidth="1.8" strokeDasharray="5,3" />
                <path d={testPath} fill="none" stroke="#10B981" strokeWidth="2.4" />
                {fitPath && <path d={fitPath} fill="none" stroke="#0284C7" strokeWidth="1.6" strokeDasharray="2,2" />}
                {res.corrected.map((p) => (
                  <g key={`pt-${p.timeMin}`}>
                    <circle cx={xF(p.timeMin)} cy={yF(p.refPct)} r="3" fill="#64748B" />
                    <circle cx={xF(p.timeMin)} cy={yF(p.testCorrPct)} r="4" fill="#10B981" stroke="#FFFFFF" strokeWidth="1" />
                    <text x={xF(p.timeMin)} y={Math.max(pT + 10, yF(p.testCorrPct) - 8)} textAnchor="middle" fontSize="8.5" fontWeight="700" fontFamily="monospace" fill="#065F46">
                      {p.testCorrPct.toFixed(0)}%
                    </text>
                  </g>
                ))}
                <text x={pL + pw / 2} y={H - 8} textAnchor="middle" fontSize="10" fontWeight="600" fill="#0F172A">Time (min)</text>
                <text x={15} y={pT + ph / 2} transform={`rotate(-90,15,${pT + ph / 2})`} textAnchor="middle" fontSize="10" fontWeight="600" fill="#0F172A">Released (%)</text>
              </svg>
              <div className="flex flex-wrap gap-4 text-[10.5px]">
                <span className="inline-flex items-center gap-1.5 font-semibold" style={{ color: '#065F46' }}><span className="w-4 h-0.5 bg-emerald-500 inline-block" /> Test (Corrected)</span>
                <span className="inline-flex items-center gap-1.5 font-semibold" style={{ color: '#475569' }}><span className="w-4 border-t-2 border-dashed border-slate-500 inline-block" /> Reference</span>
                <span className="inline-flex items-center gap-1.5 font-semibold" style={{ color: '#0369A1' }}><span className="w-4 border-t-2 border-dotted border-sky-600 inline-block" /> Model Fit: {overlayModel?.name}</span>
              </div>
              <div className="text-xs" style={{ color: '#334155' }}>{res.summary}</div>
            </div>

            {/* Residual Plot */}
            {overlayModel && (
              <div className="rounded-xl border border-slate-300 p-4 space-y-1.5" style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}>
                <div className="text-xs font-bold">Model Residual Diagnostics — {overlayModel.name} (Observed − Predicted, %)</div>
                <svg id="m16-res-svg" viewBox={`0 0 ${W} ${RH}`} className="w-full h-auto rounded border border-slate-200" style={{ backgroundColor: '#FFFFFF' }}>
                  <rect x="0" y="0" width={W} height={RH} fill="#FFFFFF" />
                  <line x1={pL} y1={ryF(0)} x2={W - pR} y2={ryF(0)} stroke="#475569" strokeDasharray="3,3" strokeWidth="1" />
                  <rect x={pL} y={rpT} width={pw} height={rph} fill="none" stroke="#CBD5E1" />
                  <text x={pL - 8} y={ryF(0) + 3} textAnchor="end" fontSize="9" fontFamily="monospace" fill="#334155">0</text>
                  <text x={pL - 8} y={ryF(maxAbsRes) + 3} textAnchor="end" fontSize="8.5" fontFamily="monospace" fill="#334155">+{maxAbsRes.toFixed(1)}</text>
                  <text x={pL - 8} y={ryF(-maxAbsRes) + 3} textAnchor="end" fontSize="8.5" fontFamily="monospace" fill="#334155">−{maxAbsRes.toFixed(1)}</text>
                  {overlayModel.residuals.map((r) => (
                    <g key={`r-${r.timeMin}`}>
                      <line x1={xF(r.timeMin)} y1={ryF(0)} x2={xF(r.timeMin)} y2={ryF(r.res)} stroke={Math.abs(r.res) > 5 ? '#DC2626' : '#0284C7'} strokeWidth="2.5" />
                      <circle cx={xF(r.timeMin)} cy={ryF(r.res)} r="3.2" fill={Math.abs(r.res) > 5 ? '#DC2626' : '#0284C7'} />
                      <text x={xF(r.timeMin)} y={r.res >= 0 ? ryF(r.res) - 5 : ryF(r.res) + 11} textAnchor="middle" fontSize="8" fontFamily="monospace" fill="#0F172A">
                        {r.res > 0 ? `+${r.res}` : r.res}
                      </text>
                    </g>
                  ))}
                  <text x={pL + pw / 2} y={RH - 6} textAnchor="middle" fontSize="9.5" fontWeight="600" fill="#0F172A">Time (min) · RMSE = {overlayModel.rmse}% · AIC = {overlayModel.aic}</text>
                </svg>
              </div>
            )}
          </div>
        </div>
      )}

      {assessment.activeSection === 'kinetics' && (
        <div className="rounded-xl border border-slate-300 p-4 space-y-2.5" style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}>
          <h3 className="text-sm font-bold">6-Model Dissolution Release Kinetics (Ranked by Adj R² — Click row to overlay)</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-[11px] border-collapse">
              <thead>
                <tr style={{ backgroundColor: '#0F172A', color: '#FFFFFF' }}>
                  <th className="px-2 py-1.5 text-left">Model</th>
                  <th className="px-2 py-1.5 text-left">Equation</th>
                  <th className="px-2 py-1.5 text-right">R²</th>
                  <th className="px-2 py-1.5 text-right">Adj R²</th>
                  <th className="px-2 py-1.5 text-right">RMSE</th>
                  <th className="px-2 py-1.5 text-right">AIC</th>
                  <th className="px-2 py-1.5 text-left">Fitted Parameters</th>
                  <th className="px-2 py-1.5 text-left">Mechanism</th>
                </tr>
              </thead>
              <tbody>
                {[...res.models].sort((a, b) => b.adjR2 - a.adjR2).map((m, idx) => (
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
                    <td className="px-2 py-1.5 text-right font-mono">{m.r2.toFixed(4)}</td>
                    <td className="px-2 py-1.5 text-right font-mono font-bold">{m.adjR2.toFixed(4)}</td>
                    <td className="px-2 py-1.5 text-right font-mono">{m.rmse.toFixed(2)}</td>
                    <td className="px-2 py-1.5 text-right font-mono">{m.aic.toFixed(1)}</td>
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
            { t: 'Adjusted R² & AIC', eq: 'Adj R² = 1 − (1−R²)(n−1)/(n−k−1)  |  AIC = n·ln(SSE/n)+2k' },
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
