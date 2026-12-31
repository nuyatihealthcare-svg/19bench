import React, { useMemo, useState } from 'react';
import { ArrowRight, Download, Layers, Link2, Plus, Search, Trash2 } from 'lucide-react';
import type { ExperimentLedger } from '../../types/experiment';
import {
  M15_MEDIA_DEFAULTS,
  type M15Batch,
  type M15Gate,
  type M15MediumType,
  type Module15Assessment,
} from '../../types/module15';
import {
  createInitialModule15Assessment,
  M15_BATCH_COLORS,
  pullM15ParamsFromUpstream,
  runM15BridgeSimulation,
} from './bridgeEngine';
import { createInitialModule16Assessment } from '../m16-dissolution/dissolutionEngine';
import { fetchApiFromPubChem } from '../m08-nano/NanoApiLookup';
import { createInitialModule8Assessment } from '../m08-nano/nanoEngine';
import { estimateMwFromSmiles } from '../m09-uvvis/uvvisEngine';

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
  const [fetchBusy, setFetchBusy] = useState(false);
  const [fetchMsg, setFetchMsg] = useState<string | null>(null);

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
  const batches = assessment.batches || [];

  const handleFetchApi = async (mode: 'name' | 'smiles') => {
    const q = mode === 'name' ? (assessment.params.apiName || assessment.sampleName) : (assessment.params.canonicalSmiles || '');
    if (!q.trim()) return;
    setFetchBusy(true);
    setFetchMsg(null);
    try {
      const baseApi = createInitialModule8Assessment(ledger).api;
      const out = await fetchApiFromPubChem(
        q,
        { ...baseApi, name: assessment.params.apiName || assessment.sampleName, smiles: assessment.params.canonicalSmiles || '' },
        mode
      );
      if (out.ok && out.patch) {
        commit({
          ...assessment,
          sampleName: out.patch.name || assessment.sampleName,
          params: {
            ...assessment.params,
            apiName: out.patch.name || assessment.params.apiName,
            canonicalSmiles: out.patch.smiles || assessment.params.canonicalSmiles,
            mw: out.patch.mw || assessment.params.mw,
          },
        });
        setFetchMsg(`Loaded ${out.patch.name || q}${out.patch.mw ? ` (MW ${out.patch.mw.toFixed(1)})` : ''}.`);
      } else {
        setFetchMsg('No PubChem hit — offline SMILES mode active.');
      }
    } catch {
      const est = assessment.params.canonicalSmiles ? estimateMwFromSmiles(assessment.params.canonicalSmiles) : null;
      if (est && est.mw > 0) updateParam({ mw: est.mw });
      setFetchMsg('Offline fallback applied.');
    } finally {
      setFetchBusy(false);
    }
  };

  const saveAsBatch = () => {
    const nextNum = batches.length + 1;
    const batchId = `DIS-${nextNum}`;
    const med = assessment.params.mediumType || 'Phosphate Buffer (pH 6.8)';
    const batch: M15Batch = {
      batchId,
      apiName: assessment.params.apiName || assessment.sampleName,
      mediumType: med,
      mediumPh: assessment.params.mediumPh ?? M15_MEDIA_DEFAULTS[med].ph,
      dtSec: assessment.params.disintegrationTimeSec,
      sinkRatio: res.sinkRatio,
      t50Min: res.t50Min,
      t80Min: res.t80Min,
      dePct: res.dePct,
      mdtMin: res.mdtMin,
      color: M15_BATCH_COLORS[(nextNum - 1) % M15_BATCH_COLORS.length],
      provenanceHash: res.provenanceHash,
      points: res.points,
      timestamp: Date.now(),
    };
    commit({ ...assessment, batches: [...batches, batch] });
    setSentNote(`Saved ${batchId} (${batch.apiName} @ pH ${batch.mediumPh.toFixed(1)}).`);
  };

  const sendProfileToM16 = (ptsSource = res.points, label = assessment.params.apiName || assessment.sampleName) => {
    const targets = [0, 5, 10, 15, 30, 45, 60, 90, 120];
    const pts = targets.map((t) => {
      const hit = ptsSource.reduce((best, p) => (Math.abs(p.timeMin - t) < Math.abs(best.timeMin - t) ? p : best), ptsSource[0]);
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
          sampleName: label,
          doseMg: assessment.params.doseMg,
          solubilityMgMl: res.effectiveSolubilityMgMl,
          mediumVolumeMl: assessment.params.mediumVolumeMl,
          coupledFromM15: true,
          timepoints: pts,
          updatedAt: new Date().toISOString(),
        },
      };
    });
    setSentNote(`Sent ${label} (${pts.length}-point curve) directly to Module 16.`);
  };

  const W = 740;
  const H = 300;
  const pL = 58;
  const pR = 22;
  const pT = 34;
  const pB = 42;
  const pw = W - pL - pR;
  const ph = H - pT - pB;
  const tMax = Math.max(30, assessment.params.durationMin);
  const xF = (t: number) => pL + (t / tMax) * pw;
  const yF = (pct: number) => pT + ph - (Math.min(105, Math.max(0, pct)) / 105) * ph;
  const libPath = res.points.map((p, i) => `${i === 0 ? 'M' : 'L'}${xF(p.timeMin).toFixed(1)},${yF(p.liberatedPct).toFixed(1)}`).join(' ');
  const disPath = res.points.map((p, i) => `${i === 0 ? 'M' : 'L'}${xF(p.timeMin).toFixed(1)},${yF(p.dissolvedPct).toFixed(1)}`).join(' ');
  const xTicks = [0, 15, 30, 45, 60, 90, 120, 180, 240, 360].filter((t) => t <= tMax);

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
              Real-world API search/SMILES, medium &amp; pH adjustment, saved batch comparison (`DIS-1`, `DIS-2`, …), and live handoff to Module 16.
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
            onClick={saveAsBatch}
            className="px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            style={{ backgroundColor: '#EA580C', color: '#FFFFFF' }}
          >
            <Plus className="w-3.5 h-3.5" /> Save Batch (DIS-{batches.length + 1})
          </button>
          <button
            type="button"
            onClick={() => sendProfileToM16()}
            className="px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            style={{ backgroundColor: '#0F172A', color: '#FFFFFF' }}
          >
            Send Current → M16 <ArrowRight className="w-3.5 h-3.5" />
          </button>
          {sentNote && <span className="text-[11px] font-semibold" style={{ color: '#166534' }}>{sentNote}</span>}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        {[
          { label: 'Effective Cs (pH)', val: `${res.effectiveSolubilityMgMl}`, sub: `mg/mL @ pH ${(assessment.params.mediumPh ?? 6.8).toFixed(1)}` },
          { label: 'Sink Ratio', val: `${res.sinkRatio}×`, sub: res.sinkPass ? 'PASS (≥ 3×)' : 'LIMITED (< 3×)', color: res.sinkPass ? '#166534' : '#92400E' },
          { label: 'T50 / T80', val: `${res.t50Min ?? '—'} / ${res.t80Min ?? '—'}`, sub: 'minutes' },
          { label: 'Q30 / Q60', val: `${res.q30Pct}% / ${res.q60Pct}%`, sub: 'cumulative dissolved' },
          { label: 'DE% / MDT', val: `${res.dePct}%`, sub: `MDT: ${res.mdtMin} min` },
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
          <h3 className="font-bold flex items-center gap-1.5"><Layers className="w-4 h-4 text-sky-600" /> API, Medium &amp; pH</h3>

          <div className="space-y-1.5 rounded-lg border border-slate-200 p-2.5" style={{ backgroundColor: '#F8FAFC' }}>
            <div className="flex gap-1">
              <input
                className="flex-1 min-w-0 px-2 py-1 rounded border border-slate-300 text-[11px]"
                style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}
                placeholder="API name (PubChem)"
                value={assessment.params.apiName || ''}
                onChange={(e) => updateParam({ apiName: e.target.value })}
              />
              <button
                type="button"
                disabled={fetchBusy}
                onClick={() => handleFetchApi('name')}
                className="px-2 py-1 rounded text-[10.5px] font-bold flex items-center gap-1 cursor-pointer"
                style={{ backgroundColor: '#0F172A', color: '#FFFFFF' }}
              >
                <Search className="w-3 h-3" /> {fetchBusy ? '…' : 'Fetch'}
              </button>
            </div>
            <div className="flex gap-1">
              <input
                className="flex-1 min-w-0 px-2 py-1 rounded border border-slate-300 text-[10px] font-mono"
                style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}
                placeholder="Or paste canonical SMILES…"
                value={assessment.params.canonicalSmiles || ''}
                onChange={(e) => updateParam({ canonicalSmiles: e.target.value })}
              />
              <button
                type="button"
                disabled={fetchBusy}
                onClick={() => handleFetchApi('smiles')}
                className="px-2 py-1 rounded border border-slate-300 text-[10px] font-bold cursor-pointer"
                style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}
              >
                SMILES
              </button>
            </div>
            {fetchMsg && <div className="text-[10px]" style={{ color: '#0369A1' }}>{fetchMsg}</div>}
          </div>

          <label className="block">
            <span className="text-[10.5px] font-semibold" style={{ color: '#475569' }}>Dissolution Medium</span>
            <select
              className="w-full px-2 py-1 rounded border border-slate-300 text-xs"
              style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}
              value={assessment.params.mediumType || 'Phosphate Buffer (USP 6.8)'}
              onChange={(e) => {
                const m = e.target.value as M15MediumType;
                updateParam({ mediumType: m, mediumPh: M15_MEDIA_DEFAULTS[m].ph });
              }}
            >
              {Object.keys(M15_MEDIA_DEFAULTS).map((m) => (
                <option key={m} value={m}>{m}</option>
              ))}
            </select>
          </label>

          <div>
            <div className="flex justify-between text-[10.5px] font-semibold">
              <span style={{ color: '#475569' }}>Medium pH Adjustment</span>
              <span className="font-mono font-bold">pH {(assessment.params.mediumPh ?? 6.8).toFixed(1)}</span>
            </div>
            <input
              type="range"
              min={1.0}
              max={9.0}
              step={0.1}
              value={assessment.params.mediumPh ?? 6.8}
              onChange={(e) => updateParam({ mediumPh: Number(e.target.value) })}
              className="w-full"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            {[
              { k: 'disintegrationTimeSec' as const, label: 'DT (s) [M14]', step: 10 },
              { k: 'particleD50Um' as const, label: 'D50 (µm)', step: 1 },
              { k: 'doseMg' as const, label: 'Dose (mg)', step: 10 },
              { k: 'solubilityMgMl' as const, label: 'Base Cs (mg/mL)', step: 0.05 },
              { k: 'mediumVolumeMl' as const, label: 'Volume (mL)', step: 50 },
              { k: 'diffusivityScale' as const, label: 'Agitation Scale', step: 0.1 },
            ].map((f) => (
              <label key={f.k} className="block">
                <span className="text-[10px] font-semibold" style={{ color: '#475569' }}>{f.label}</span>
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
        </div>

        <div className="lg:col-span-8 space-y-3">
          <div className="rounded-xl border border-slate-300 p-4 space-y-2.5" style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold">2-Stage Cascade &amp; Saved DIS-# Batch Overlay</h3>
              <button
                type="button"
                onClick={() =>
                  downloadCsv(
                    [['Time_min', 'Liberated_pct', 'Dissolved_pct', 'Conc_mg_mL'], ...res.points.map((p) => [p.timeMin, p.liberatedPct, p.dissolvedPct, p.concentrationMgMl])],
                    'M15_Bridge_Dissolution.csv'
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
              <text x={pL} y="20" fontSize="11.5" fontWeight="700" fill="#0F172A">
                {assessment.params.apiName || assessment.sampleName} @ {assessment.params.mediumType || 'pH 6.8'} (pH {(assessment.params.mediumPh ?? 6.8).toFixed(1)})
              </text>
              <rect x={pL} y={pT} width={pw} height={ph} fill="none" stroke="#CBD5E1" />
              {[0, 25, 50, 75, 100].map((v) => (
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
              <text x={W - pR - 4} y={yF(85) - 4} textAnchor="end" fontSize="8.5" fill="#DC2626" fontWeight="700">85% Target</text>
              {batches.map((b) => (
                <path
                  key={b.batchId}
                  d={b.points.map((p, i) => `${i === 0 ? 'M' : 'L'}${xF(p.timeMin).toFixed(1)},${yF(p.dissolvedPct).toFixed(1)}`).join(' ')}
                  fill="none"
                  stroke={b.color}
                  strokeWidth="1.6"
                  strokeOpacity="0.85"
                />
              ))}
              <path d={libPath} fill="none" stroke="#94A3B8" strokeWidth="1.4" strokeDasharray="5,3" />
              <path d={disPath} fill="none" stroke="#0F172A" strokeWidth="2.4" />
              <text x={pL + pw / 2} y={H - 8} textAnchor="middle" fontSize="10" fontWeight="600" fill="#0F172A">Time (min)</text>
              <text x={15} y={pT + ph / 2} transform={`rotate(-90,15,${pT + ph / 2})`} textAnchor="middle" fontSize="10" fontWeight="600" fill="#0F172A">Cumulative %</text>
            </svg>
            <div className="text-xs" style={{ color: '#334155' }}>{res.summary}</div>
          </div>

          {/* Saved DIS-# Batch Comparison Table */}
          <div className="rounded-xl border border-slate-300 p-4 space-y-2" style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}>
            <h3 className="text-sm font-bold">Saved Disintegration Batches ({batches.length})</h3>
            {batches.length === 0 ? (
              <div className="text-xs py-2" style={{ color: '#64748B' }}>Click <strong>Save Batch (DIS-1)</strong> above to compare different APIs, media, or pH levels side-by-side.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-[11px] border-collapse">
                  <thead>
                    <tr style={{ backgroundColor: '#0F172A', color: '#FFFFFF' }}>
                      <th className="px-2 py-1 text-left">Batch</th>
                      <th className="px-2 py-1 text-left">API</th>
                      <th className="px-2 py-1 text-left">Medium / pH</th>
                      <th className="px-2 py-1 text-right">DT (s)</th>
                      <th className="px-2 py-1 text-right">Sink</th>
                      <th className="px-2 py-1 text-right">T50</th>
                      <th className="px-2 py-1 text-right">DE%</th>
                      <th className="px-2 py-1 text-center">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {batches.map((b, i) => (
                      <tr key={b.batchId} style={{ backgroundColor: i % 2 === 0 ? '#FFFFFF' : '#F8FAFC' }}>
                        <td className="px-2 py-1 font-mono font-bold">
                          <span className="inline-block w-2 h-2 rounded-full mr-1" style={{ backgroundColor: b.color }} />
                          {b.batchId}
                        </td>
                        <td className="px-2 py-1 font-semibold">{b.apiName}</td>
                        <td className="px-2 py-1">{b.mediumType} ({b.mediumPh.toFixed(1)})</td>
                        <td className="px-2 py-1 text-right font-mono">{b.dtSec}</td>
                        <td className="px-2 py-1 text-right font-mono">{b.sinkRatio}×</td>
                        <td className="px-2 py-1 text-right font-mono">{b.t50Min ?? '—'}</td>
                        <td className="px-2 py-1 text-right font-mono font-bold">{b.dePct}%</td>
                        <td className="px-2 py-1 text-center flex items-center justify-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => sendProfileToM16(b.points, `${b.batchId}: ${b.apiName}`)}
                            className="px-1.5 py-0.5 rounded text-[10px] font-bold cursor-pointer"
                            style={{ backgroundColor: '#E0F2FE', color: '#0369A1' }}
                          >
                            → M16
                          </button>
                          <button
                            type="button"
                            onClick={() => commit({ ...assessment, batches: batches.filter((x) => x.batchId !== b.batchId) })}
                            className="text-slate-400 hover:text-red-600 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
