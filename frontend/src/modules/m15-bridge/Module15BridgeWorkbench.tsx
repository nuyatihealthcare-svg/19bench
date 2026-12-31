import React, { useMemo, useState } from 'react';
import { ArrowRight, Download, Link2, Layers } from 'lucide-react';
import type { ExperimentLedger } from '../../types/experiment';
import type { M15Gate, Module15Assessment } from '../../types/module15';
import {
  createInitialModule15Assessment,
  pullM15ParamsFromUpstream,
  runM15BridgeSimulation,
} from './bridgeEngine';
import { createInitialModule16Assessment } from '../m16-dissolution/dissolutionEngine';

interface Props {
  ledger: ExperimentLedger;
  updateLedger: (updater: (prev: ExperimentLedger) => ExperimentLedger) => void;
}

const GATE_STYLES: Record<M15Gate, { bg: string; fg: string; border: string }> = {
  SIMULATED: { bg: '#EEF2FF', fg: '#3730A3', border: '#C7D2FE' },
  COUPLED_M14: { bg: '#FFF7ED', fg: '#C2410C', border: '#FDBA74' },
  COUPLED_M13: { bg: '#E0F2FE', fg: '#0369A1', border: '#7DD3FC' },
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

export const Module15BridgeWorkbench: React.FC<Props> = ({ ledger, updateLedger }) => {
  const assessment = useMemo<Module15Assessment>(
    () => ledger.module15_assessment ?? createInitialModule15Assessment(ledger),
    [ledger]
  );
  const [sentNote, setSentNote] = useState<string | null>(null);

  const commit = (next: Module15Assessment) => {
    const stamped = { ...next, updatedAt: new Date().toISOString() };
    updateLedger((prev) => ({
      ...prev,
      module15_assessment: stamped,
      m16: {
        ...prev.m16,
        doseMg: stamped.params.doseMg,
        solubilityMgMl: stamped.params.solubilityMgMl,
        volumeMl: stamped.params.mediumVolumeMl,
      },
    }));
  };

  const updateParam = (patch: Partial<Module15Assessment['params']>) =>
    commit({ ...assessment, params: { ...assessment.params, ...patch } });

  const res = useMemo(() => runM15BridgeSimulation(assessment.params), [assessment.params]);

  const sendToModule16 = () => {
    const targets = [0, 5, 10, 15, 30, 45, 60, 90, 120];
    const pts = targets.map((t) => {
      const hit = res.points.reduce((best, p) => (Math.abs(p.timeMin - t) < Math.abs(best.timeMin - t) ? p : best), res.points[0]);
      return {
        timeMin: t,
        testRawPct: Number(Math.min(100, hit.dissolvedPct).toFixed(1)),
        refPct: Number(Math.min(100, hit.dissolvedPct).toFixed(1)),
      };
    });
    updateLedger((prev) => {
      const m16Base = prev.module16_assessment ?? createInitialModule16Assessment(prev);
      return {
        ...prev,
        module16_assessment: {
          ...m16Base,
          doseMg: assessment.params.doseMg,
          solubilityMgMl: assessment.params.solubilityMgMl,
          mediumVolumeMl: assessment.params.mediumVolumeMl,
          coupledFromM15: true,
          timepoints: pts,
          updatedAt: new Date().toISOString(),
        },
      };
    });
    setSentNote(`Sent ${pts.length}-point simulated reference profile directly to Module 16.`);
  };

  // SVG chart
  const W = 740;
  const H = 290;
  const pL = 56;
  const pR = 20;
  const pT = 32;
  const pB = 40;
  const pw = W - pL - pR;
  const ph = H - pT - pB;
  const tMax = Math.max(30, assessment.params.durationMin);
  const xF = (t: number) => pL + (t / tMax) * pw;
  const yF = (pct: number) => pT + ph - (Math.min(105, Math.max(0, pct)) / 105) * ph;
  const libPath = res.points.map((p, i) => `${i === 0 ? 'M' : 'L'}${xF(p.timeMin).toFixed(1)},${yF(p.liberatedPct).toFixed(1)}`).join(' ');
  const disPath = res.points.map((p, i) => `${i === 0 ? 'M' : 'L'}${xF(p.timeMin).toFixed(1)},${yF(p.dissolvedPct).toFixed(1)}`).join(' ');

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="rounded-xl border border-slate-300 p-4 space-y-3" style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="text-[11px] font-mono font-bold uppercase tracking-wider" style={{ color: '#0284C7' }}>
              Module 15 / 19 · M14 → M15 → M16 Release Bridge
            </div>
            <h2 className="text-lg font-extrabold" style={{ color: '#0F172A' }}>
              Disintegration → Noyes–Whitney Dissolution Simulator
            </h2>
            <p className="text-xs" style={{ color: '#475569' }}>
              Couples tablet breakup (Module 14 DT) and particle surface area (Module 13 D50/SSA) into a 2-stage Noyes–Whitney dissolution curve with sink-limit checking.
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

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => commit({ ...assessment, params: pullM15ParamsFromUpstream(ledger) })}
            className="px-3 py-1.5 rounded-lg border text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            style={{ backgroundColor: '#EEF2FF', color: '#3730A3', borderColor: '#C7D2FE' }}
          >
            <Link2 className="w-3.5 h-3.5" /> Pull Live from M14 + M13
          </button>
          <button
            type="button"
            onClick={sendToModule16}
            className="px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            style={{ backgroundColor: '#0F172A', color: '#FFFFFF' }}
          >
            Send Reference Profile to Module 16 <ArrowRight className="w-3.5 h-3.5" />
          </button>
          {sentNote && <span className="text-[11px] font-semibold" style={{ color: '#166534' }}>{sentNote}</span>}
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        {[
          { label: 'Sink Ratio (Cs·V/D)', val: `${res.sinkRatio}×`, sub: res.sinkPass ? 'PASS (≥ 3×)' : 'LIMITED (< 3×)', color: res.sinkPass ? '#166534' : '#92400E' },
          { label: 'T50 / T80', val: `${res.t50Min ?? '—'} / ${res.t80Min ?? '—'}`, sub: 'minutes' },
          { label: 'Q30 / Q60', val: `${res.q30Pct}% / ${res.q60Pct}%`, sub: 'cumulative dissolved' },
          { label: 'DE% (Efficiency)', val: `${res.dePct}%`, sub: `Max: ${res.maxDissolvedPct}%` },
          { label: 'MDT', val: `${res.mdtMin} min`, sub: 'Mean Dissolution Time' },
        ].map((k) => (
          <div key={k.label} className="rounded-xl border border-slate-300 p-3" style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}>
            <div className="text-[10px] font-semibold uppercase" style={{ color: '#64748B' }}>{k.label}</div>
            <div className="text-lg font-extrabold font-mono" style={{ color: k.color || '#0F172A' }}>{k.val}</div>
            <div className="text-[10.5px] font-mono" style={{ color: '#475569' }}>{k.sub}</div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-4 rounded-xl border border-slate-300 p-4 space-y-2.5 text-xs" style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}>
          <h3 className="font-bold flex items-center gap-1.5"><Layers className="w-4 h-4 text-sky-600" /> Bridge Parameters</h3>
          {[
            { k: 'disintegrationTimeSec' as const, label: 'Disintegration Time (s) [M14]', step: 10 },
            { k: 'coatingLagMin' as const, label: 'Coating Lag Time (min)', step: 1 },
            { k: 'particleD50Um' as const, label: 'Particle D50 (µm) [M13/M14]', step: 1 },
            { k: 'doseMg' as const, label: 'Dose (mg)', step: 10 },
            { k: 'solubilityMgMl' as const, label: 'Solubility Cs (mg/mL)', step: 0.05 },
            { k: 'mediumVolumeMl' as const, label: 'Medium Volume (mL)', step: 50 },
            { k: 'diffusivityScale' as const, label: 'Agitation / Diffusivity Scale', step: 0.1 },
            { k: 'durationMin' as const, label: 'Duration (min)', step: 15 },
          ].map((f) => (
            <label key={f.k} className="block">
              <span className="text-[10.5px] font-semibold" style={{ color: '#475569' }}>{f.label}</span>
              <input
                type="number"
                step={f.step}
                className="w-full px-2 py-1 rounded border border-slate-300 font-mono"
                style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}
                value={assessment.params[f.k]}
                onChange={(e) => updateParam({ [f.k]: Number(e.target.value) })}
              />
            </label>
          ))}
        </div>

        <div className="lg:col-span-8 rounded-xl border border-slate-300 p-4 space-y-2.5" style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold">2-Stage Cascade Curve: Tablet Liberation vs. Drug Dissolved</h3>
            <button
              type="button"
              onClick={() =>
                downloadCsv(
                  [['Time_min', 'Liberated_pct', 'Dissolved_pct', 'Conc_mg_mL'], ...res.points.map((p) => [p.timeMin, p.liberatedPct, p.dissolvedPct, p.concentrationMgMl])],
                  'M15_Bridge_Dissolution_Curve.csv'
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
            <text x={pL} y="20" fontSize="11.5" fontWeight="700" fill="#0F172A">Simulated Release Cascade ({assessment.sampleName})</text>
            <rect x={pL} y={pT} width={pw} height={ph} fill="none" stroke="#CBD5E1" />
            <line x1={pL} y1={yF(85)} x2={W - pR} y2={yF(85)} stroke="#94A3B8" strokeDasharray="4,3" />
            <text x={W - pR - 4} y={yF(85) - 4} textAnchor="end" fontSize="8.5" fill="#475569">85% Q-Target</text>
            {[0, 25, 50, 75, 100].map((v) => (
              <text key={v} x={pL - 8} y={yF(v) + 3.5} textAnchor="end" fontSize="9.5" fontFamily="monospace" fill="#334155">{v}%</text>
            ))}
            <path d={libPath} fill="none" stroke="#EA580C" strokeWidth="1.6" strokeDasharray="5,3" />
            <path d={disPath} fill="none" stroke="#0284C7" strokeWidth="2.4" />
            <text x={pL + pw / 2} y={H - 8} textAnchor="middle" fontSize="10" fontWeight="600" fill="#0F172A">Time (min)</text>
            <text x={15} y={pT + ph / 2} transform={`rotate(-90,15,${pT + ph / 2})`} textAnchor="middle" fontSize="10" fontWeight="600" fill="#0F172A">Cumulative %</text>
          </svg>
          <div className="flex flex-wrap gap-4 text-[11px]">
            <span className="inline-flex items-center gap-1.5 font-semibold" style={{ color: '#C2410C' }}>
              <span className="w-4 border-t-2 border-dashed border-orange-600 inline-block" /> Stage 1: Liberated from Tablet (M14 DT)
            </span>
            <span className="inline-flex items-center gap-1.5 font-semibold" style={{ color: '#0369A1' }}>
              <span className="w-4 h-0.5 bg-sky-600 inline-block" /> Stage 2: Dissolved Drug (Noyes–Whitney + Sink)
            </span>
          </div>
          <div className="text-xs" style={{ color: '#334155' }}>{res.summary}</div>
        </div>
      </div>
    </div>
  );
};
