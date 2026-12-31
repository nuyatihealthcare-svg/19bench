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
  Upload,
} from 'lucide-react';
import type { ExperimentLedger } from '../../types/experiment';
import type {
  Module10Assessment,
  NmrInputMode,
  NmrNucleus,
  NmrSection,
} from '../../types/module10';
import {
  analyzeMeasuredPeaks,
  buildLorentzianSpectrum,
  calculateQnmr,
  comparePredictedVsMeasured,
  createInitialModule10Assessment,
  getNmrSolvent,
  NMR_SOLVENTS,
  parseNmrPeakListText,
  runPredictiveNmr,
} from './nmrEngine';
import { M10InfoHoverLayer } from './M10InfoHover';
import { estimateMwFromSmiles } from '../m09-uvvis/uvvisEngine';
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
  const w = vb && vb.width > 0 ? vb.width : 500;
  const h = vb && vb.height > 0 ? vb.height : 260;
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
    canvas.height = (h + 24) * scale;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = '#0F172A';
      ctx.font = `bold ${12 * scale}px system-ui, sans-serif`;
      ctx.fillText(title, 12 * scale, 17 * scale);
      ctx.drawImage(img, 0, 24 * scale, w * scale, h * scale);
      const a = document.createElement('a');
      a.download = filename;
      a.href = canvas.toDataURL('image/png');
      a.click();
    }
    URL.revokeObjectURL(url);
  };
  img.src = url;
}

function renderNmrStickSvg(
  svgId: string,
  title: string,
  nucleus: NmrNucleus,
  peaks: Array<{ ppm: number; intensity: number; color: string; label: string; multiplicity?: string; jHz?: number }>,
  solventMarkers: Array<{ ppm: number; note: string }>,
  tagText: string,
  tagColor: string,
  fieldMhz = 400
) {
  const pL = 34;
  const pT = 28;
  const pW = 442;
  const pH = 184;
  const pB = pT + pH;
  const baseY = pB - 14;
  const peakTopRoom = pH - 42;
  const maxPpm = nucleus === '1H' ? Math.max(12, Math.ceil(Math.max(...peaks.map((p) => p.ppm), 11) + 0.5)) : 220;
  const minPpm = 0;
  const maxInt = Math.max(1, ...peaks.map((p) => p.intensity));
  // Standard NMR x-axis: high δ (downfield) on LEFT, 0 ppm (TMS) on RIGHT
  const xFor = (ppm: number) => pL + ((maxPpm - Math.min(maxPpm, Math.max(minPpm, ppm))) / (maxPpm - minPpm)) * pW;
  const step = nucleus === '1H' ? (maxPpm > 13 ? 2 : 1) : 20;
  const ticks: number[] = [];
  for (let t = 0; t <= maxPpm; t += step) ticks.push(t);

  const trace = buildLorentzianSpectrum(peaks, nucleus, maxPpm, 420, fieldMhz);
  const tracePath = trace
    .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${xFor(pt.ppm).toFixed(1)} ${(baseY - pt.y * peakTopRoom).toFixed(1)}`)
    .join(' ');
  const traceColor = tagColor === '#059669' ? '#047857' : '#B45309';

  return (
    <svg id={svgId} viewBox="0 0 492 260" className="w-full h-auto block rounded border border-slate-200" style={{ backgroundColor: '#FFFFFF' }}>
      <rect x="0" y="0" width="492" height="260" fill="#FFFFFF" />
      <text x="255" y="17" textAnchor="middle" fontSize="10.5" fontWeight="bold" fill="#0F172A" fontFamily="system-ui, sans-serif">
        {title}
      </text>
      <rect x={pL} y={pT} width={pW} height={pH} fill="#FFFFFF" stroke="#0F172A" strokeWidth="1.2" />

      {/* Residual solvent reference bands */}
      {solventMarkers.map((s, idx) => {
        const xx = xFor(s.ppm);
        return (
          <g key={`sol-${idx}`}>
            <line x1={xx} y1={pT} x2={xx} y2={pB} stroke="#FCA5A5" strokeWidth="2.5" strokeDasharray="3,2" />
            <text x={xx} y={pT + 10} textAnchor="middle" fontSize="6.8" fill="#B91C1C" fontFamily="ui-monospace, monospace">
              solv
            </text>
          </g>
        );
      })}

      {/* Baseline */}
      <line x1={pL} y1={baseY} x2={pL + pW} y2={baseY} stroke="#CBD5E1" strokeWidth="0.9" />

      {/* Realistic Lorentzian NMR trace */}
      <path d={tracePath} fill="none" stroke={traceColor} strokeWidth="1.55" strokeLinejoin="round" />

      {/* Color-coded peak marker pins & δ labels */}
      {peaks.map((pk, idx) => {
        const xx = xFor(pk.ppm);
        const h = Math.max(10, (pk.intensity / maxInt) * peakTopRoom);
        const yy = baseY - h;
        const showLabel = peaks.length <= 12 || pk.intensity >= maxInt * 0.45;
        return (
          <g key={idx}>
            <line x1={xx} y1={baseY} x2={xx} y2={yy} stroke={pk.color} strokeWidth="1" opacity="0.45">
              <title>{pk.label} ({pk.ppm.toFixed(2)} ppm)</title>
            </line>
            <circle cx={xx} cy={yy} r="2.2" fill={pk.color} stroke="#FFFFFF" strokeWidth="0.6">
              <title>{pk.label} ({pk.ppm.toFixed(2)} ppm)</title>
            </circle>
            {showLabel && (
              <text x={xx} y={Math.max(pT + 18, yy - 5)} textAnchor="middle" fontSize="6.5" fill="#334155" fontFamily="ui-monospace, monospace">
                {pk.ppm.toFixed(1)}
              </text>
            )}
          </g>
        );
      })}

      {/* X ticks */}
      {ticks.map((t) => (
        <g key={t}>
          <line x1={xFor(t)} y1={pB} x2={xFor(t)} y2={pB + 4} stroke="#0F172A" strokeWidth="1.1" />
          <text x={xFor(t)} y={pB + 15} textAnchor="middle" fontSize="8.8" fill="#0F172A" fontFamily="ui-monospace, monospace">
            {t}
          </text>
        </g>
      ))}

      <text x={pL + pW - 6} y={pT + 12} textAnchor="end" fontSize="7.6" fontWeight="bold" fill={tagColor} fontFamily="ui-monospace, monospace">
        {tagText} · {fieldMhz} MHz
      </text>
      <text x={pL + pW / 2} y="246" textAnchor="middle" fontSize="10" fontWeight="bold" fill="#0F172A" fontFamily="system-ui, sans-serif">
        Chemical Shift δ (ppm) — Downfield (deshielded) ← → Upfield (TMS)
      </text>
    </svg>
  );
}

const FLAG_STYLES: Record<string, { bg: string; text: string }> = {
  ANALYTE: { bg: '#DCFCE7', text: '#166534' },
  SOLVENT: { bg: '#FEE2E2', text: '#991B1B' },
  WATER: { bg: '#E0F2FE', text: '#075985' },
  GREASE: { bg: '#FEF3C7', text: '#92400E' },
  TRACE_SOLVENT: { bg: '#FFEDD5', text: '#9A3412' },
};

export const Module10NmrWorkbench: React.FC<Props> = ({ ledger, updateLedger }) => {
  const assessment = useMemo<Module10Assessment>(
    () => ledger.module10_assessment ?? createInitialModule10Assessment(ledger),
    [ledger]
  );

  const [lookupBusy, setLookupBusy] = useState(false);
  const [lookupMsg, setLookupMsg] = useState<string | null>(null);
  const [pasteText, setPasteText] = useState('');

  const commit = (next: Module10Assessment) => {
    const stamped = { ...next, updatedAt: new Date().toISOString() };
    updateLedger((prev) => ({
      ...prev,
      module10_assessment: stamped,
      m10: {
        ...prev.m10,
        notes: prev.m10?.notes || `NMR (${stamped.wetlabNucleus}) analyzed in ${stamped.wetlabSolventId}`,
      },
    }));
  };

  const setSection = (activeSection: NmrSection) => commit({ ...assessment, activeSection });
  const updatePred = (patch: Partial<Module10Assessment['predictive']>) =>
    commit({ ...assessment, predictive: { ...assessment.predictive, ...patch } });
  const updateQnmr = (patch: Partial<Module10Assessment['qnmr']>) =>
    commit({ ...assessment, qnmr: { ...assessment.qnmr, ...patch } });

  const pred = useMemo(() => runPredictiveNmr(assessment.predictive), [assessment.predictive]);
  const predSolvent = getNmrSolvent(assessment.predictive.solventId);
  const wetSolvent = getNmrSolvent(assessment.wetlabSolventId);
  const wetPeaksFiltered = useMemo(
    () => assessment.measuredPeaks.filter((p) => p.nucleus === assessment.wetlabNucleus),
    [assessment.measuredPeaks, assessment.wetlabNucleus]
  );
  const assignedPeaks = useMemo(
    () => analyzeMeasuredPeaks(wetPeaksFiltered, assessment.wetlabSolventId),
    [wetPeaksFiltered, assessment.wetlabSolventId]
  );
  const qnmrRes = useMemo(() => calculateQnmr(assessment.qnmr), [assessment.qnmr]);
  const comparison = useMemo(
    () =>
      comparePredictedVsMeasured(
        assessment.wetlabNucleus === '1H' ? pred.peaks1H : pred.peaks13C,
        assignedPeaks,
        assessment.wetlabNucleus,
        assessment.wetlabSolventId,
        pred.method
      ),
    [pred, assignedPeaks, assessment.wetlabNucleus, assessment.wetlabSolventId]
  );

  const m2Mols = ledger.module2_molecules || [];
  const inputMode: NmrInputMode = assessment.predictive.inputMode ?? 'name';

  const handleLookup = async (mode: 'name' | 'smiles') => {
    const q = mode === 'name' ? assessment.predictive.sampleName : assessment.predictive.canonicalSmiles;
    if (!q.trim()) return;
    setLookupBusy(true);
    setLookupMsg(null);
    try {
      const baseApi = createInitialModule8Assessment(ledger).api;
      const res = await fetchApiFromPubChem(
        q,
        { ...baseApi, name: assessment.predictive.sampleName, smiles: assessment.predictive.canonicalSmiles, mw: assessment.predictive.mw },
        mode
      );
      if (res.ok && res.patch) {
        const parsed = res.patch.smiles ? estimateMwFromSmiles(res.patch.smiles) : null;
        updatePred({
          sampleName: res.patch.name || assessment.predictive.sampleName,
          canonicalSmiles: res.patch.smiles || assessment.predictive.canonicalSmiles,
          mw: res.patch.mw || assessment.predictive.mw,
          molecularFormula: parsed?.ok ? parsed.formula : assessment.predictive.molecularFormula,
        });
        setLookupMsg(`Fetched from PubChem: ${res.patch.name || q} (MW ${res.patch.mw?.toFixed(2)} g/mol).`);
      } else if (mode === 'smiles') {
        const parsed = estimateMwFromSmiles(q);
        if (parsed.ok) {
          updatePred({ canonicalSmiles: q.trim(), mw: parsed.mw, molecularFormula: parsed.formula });
          setLookupMsg(`Not in PubChem — parsed offline: MW ${parsed.mw.toFixed(2)} g/mol (${parsed.formula}).`);
        } else {
          setLookupMsg('Could not parse SMILES syntax.');
        }
      } else {
        setLookupMsg('Name not found in PubChem — switch to By SMILES (Novel).');
      }
    } catch {
      if (mode === 'smiles') {
        const parsed = estimateMwFromSmiles(q);
        if (parsed.ok) {
          updatePred({ canonicalSmiles: q.trim(), mw: parsed.mw, molecularFormula: parsed.formula });
          setLookupMsg(`Offline SMILES fallback: MW ${parsed.mw.toFixed(2)} g/mol (${parsed.formula}).`);
        }
      } else {
        setLookupMsg('PubChem unreachable — switch to By SMILES (Novel).');
      }
    } finally {
      setLookupBusy(false);
    }
  };

  const downloadPeaksCsv = () => {
    const header = ['Peak_ID', 'Nucleus', 'Delta_ppm', 'Integration', 'J_Hz', 'Multiplicity', 'Flag', 'Region', 'Assignment', 'Note'];
    const rows = assignedPeaks.map((p) => [
      p.id,
      p.nucleus,
      p.deltaPpm.toFixed(3),
      p.integration.toFixed(3),
      p.jHz != null ? p.jHz.toFixed(2) : '',
      p.multiplicity || '',
      p.flag,
      `"${p.region.replace(/"/g, '""')}"`,
      `"${p.probableAssignment.replace(/"/g, '""')}"`,
      `"${p.note.replace(/"/g, '""')}"`,
    ]);
    const csv = [header, ...rows].map((l) => l.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `M10_NMR_Peaks_${assessment.wetlabNucleus}_${assessment.wetlabSolventId}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const activePredPeaks = assessment.predictive.nucleus === '1H' ? pred.peaks1H : pred.peaks13C;

  return (
    <div className="space-y-4">
      <M10InfoHoverLayer enabled={true} />

      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-[#0C131A] border border-slate-800 rounded-xl px-4 py-3">
        <div className="flex items-center gap-3">
          <span className="px-2 py-0.5 rounded bg-sky-500/20 border border-sky-400/40 text-sky-300 font-mono text-xs font-bold">
            10/19
          </span>
          <div>
            <h2 className="text-sm sm:text-base font-bold text-white">
              ¹H / ¹³C NMR &amp; qNMR Purity Engine
            </h2>
            <p className="text-[11px] text-slate-400">
              Predictive chemical-shift triage, Fulmer residual-solvent flagging &amp; USP ⟨761⟩ quantitative NMR
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {([
            { id: 'predictive', label: '1. Predictive ¹H/¹³C', bg: '#F59E0B', info: 'sec1_tab' },
            { id: 'wetlab', label: '2. Wet-Lab & qNMR', bg: '#10B981', info: 'sec2_tab' },
            { id: 'guide', label: '3. Formula & Solvent Guide', bg: '#38BDF8', info: 'sec3_tab' },
          ] as const).map((t) => (
            <button
              key={t.id}
              type="button"
              data-m10-info={t.info}
              onClick={() => setSection(t.id)}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer border inline-flex items-center gap-1"
              style={
                assessment.activeSection === t.id
                  ? { backgroundColor: t.bg, color: '#0F172A', borderColor: t.bg }
                  : { backgroundColor: '#0F172A', color: '#CBD5E1', borderColor: '#334155' }
              }
            >
              {t.id === 'guide' && <BookOpen className="w-3.5 h-3.5" />}
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* SECTION 1: PREDICTIVE 1H / 13C TRIAGE */}
      {assessment.activeSection === 'predictive' && (
        <div className="space-y-4">
          <div
            className="rounded-xl border px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
            style={{ backgroundColor: '#FFFBEB', borderColor: '#F59E0B', color: '#78350F' }}
          >
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" style={{ color: '#B45309' }} />
              <span>
                <strong>ESTIMATED / SIMULATED — Pre-Acquisition Triage Only.</strong> {pred.uncertaintyNote}
              </span>
            </div>
            <span className="px-2 py-0.5 rounded font-mono text-[10px] font-bold" style={{ backgroundColor: '#F59E0B', color: '#0F172A' }}>
              ESTIMATED / SIMULATED
            </span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-5 m7-white-box rounded-xl border border-slate-300 p-4 space-y-3" style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}>
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold flex items-center gap-1.5" style={{ color: '#0F172A' }}>
                  <Sparkles className="w-4 h-4 text-amber-600" /> Structure &amp; Acquisition
                </h3>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded" style={{ backgroundColor: pred.method === 'REFERENCE_ANCHOR' ? '#DCFCE7' : '#FEF3C7', color: pred.method === 'REFERENCE_ANCHOR' ? '#166534' : '#92400E' }}>
                  {pred.method === 'REFERENCE_ANCHOR' ? 'Reference Anchor' : 'SMILES Heuristic'}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-1 p-1 rounded-lg border border-slate-300" style={{ backgroundColor: '#F1F5F9' }}>
                {([
                  { id: 'name', label: 'By Name' },
                  { id: 'smiles', label: 'By SMILES (Novel)' },
                  { id: 'm2', label: `From M2 (${m2Mols.length})` },
                ] as const).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => updatePred({ inputMode: m.id })}
                    className="py-1 rounded text-[10.5px] font-semibold cursor-pointer"
                    style={inputMode === m.id ? { backgroundColor: '#0F172A', color: '#FFFFFF' } : { backgroundColor: 'transparent', color: '#334155' }}
                  >
                    {m.label}
                  </button>
                ))}
              </div>

              {inputMode === 'name' && (
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    className="flex-1 px-2.5 py-1.5 rounded border border-slate-300 text-xs"
                    style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}
                    value={assessment.predictive.sampleName}
                    onChange={(e) => updatePred({ sampleName: e.target.value })}
                    placeholder="e.g., Curcumin, Aspirin, Caffeine"
                  />
                  <button
                    type="button"
                    disabled={lookupBusy}
                    onClick={() => handleLookup('name')}
                    className="px-2.5 py-1.5 rounded text-xs font-semibold flex items-center gap-1 cursor-pointer"
                    style={{ backgroundColor: '#0F172A', color: '#FFFFFF' }}
                  >
                    <Search className="w-3.5 h-3.5" /> {lookupBusy ? '…' : 'Find'}
                  </button>
                </div>
              )}

              {inputMode === 'smiles' && (
                <div className="space-y-1.5">
                  <textarea
                    rows={3}
                    className="w-full px-2.5 py-1.5 rounded border border-slate-300 text-[11px] font-mono"
                    style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}
                    value={assessment.predictive.canonicalSmiles}
                    onChange={(e) => updatePred({ canonicalSmiles: e.target.value })}
                    placeholder="Paste canonical SMILES…"
                  />
                  <button
                    type="button"
                    disabled={lookupBusy}
                    onClick={() => handleLookup('smiles')}
                    className="w-full py-1.5 rounded text-xs font-semibold cursor-pointer"
                    style={{ backgroundColor: '#0F172A', color: '#FFFFFF' }}
                  >
                    {lookupBusy ? 'Analyzing…' : 'Analyze SMILES (PubChem → Offline)'}
                  </button>
                </div>
              )}

              {inputMode === 'm2' && (
                m2Mols.length > 0 ? (
                  <select
                    className="w-full text-xs rounded border border-slate-300 px-2.5 py-2"
                    style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}
                    defaultValue=""
                    onChange={(e) => {
                      const mol = m2Mols.find((m) => m.mol_id === e.target.value);
                      if (!mol) return;
                      updatePred({
                        sampleName: mol.identity?.common_name || mol.identity?.iupac_name || mol.mol_id,
                        canonicalSmiles: mol.identity?.canonical_smiles || assessment.predictive.canonicalSmiles,
                        mw: mol.props?.mw || assessment.predictive.mw,
                        molecularFormula: mol.identity?.formula,
                      });
                    }}
                  >
                    <option value="">Select Module 2 ligand…</option>
                    {m2Mols.map((m) => (
                      <option key={m.mol_id} value={m.mol_id}>
                        {m.mol_id} — {m.identity?.common_name || 'Ligand'}
                      </option>
                    ))}
                  </select>
                ) : (
                  <div className="text-[11px] rounded border px-3 py-2" style={{ backgroundColor: '#FFFBEB', borderColor: '#F59E0B', color: '#78350F' }}>
                    No Module 2 ligands saved yet. Use <strong>By Name</strong> or <strong>By SMILES (Novel)</strong>.
                  </div>
                )
              )}

              {lookupMsg && (
                <p className="text-[10.5px] font-mono rounded border px-2 py-1" style={{ backgroundColor: '#F0F9FF', borderColor: '#BAE6FD', color: '#075985' }}>
                  {lookupMsg}
                </p>
              )}

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-semibold mb-1" style={{ color: '#334155' }}>Deuterated Solvent</label>
                  <select
                    className="w-full px-2 py-1.5 rounded border border-slate-300 text-xs"
                    style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}
                    value={assessment.predictive.solventId}
                    onChange={(e) => updatePred({ solventId: e.target.value })}
                  >
                    {NMR_SOLVENTS.map((s) => (
                      <option key={s.id} value={s.id}>{s.label}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold mb-1" style={{ color: '#334155' }}>Nucleus</label>
                  <div className="grid grid-cols-2 gap-1">
                    {(['1H', '13C'] as const).map((nuc) => (
                      <button
                        key={nuc}
                        type="button"
                        onClick={() => updatePred({ nucleus: nuc })}
                        className="py-1.5 rounded text-xs font-mono font-bold border cursor-pointer"
                        style={
                          assessment.predictive.nucleus === nuc
                            ? { backgroundColor: '#0284C7', color: '#FFFFFF', borderColor: '#0284C7' }
                            : { backgroundColor: '#F8FAFC', color: '#334155', borderColor: '#CBD5E1' }
                        }
                      >
                        {nuc === '1H' ? '¹H NMR' : '¹³C NMR'}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="text-[11px] rounded-lg border px-3 py-2 space-y-1" style={{ backgroundColor: '#F8FAFC', borderColor: '#CBD5E1', color: '#0F172A' }}>
                <div><strong>Residual Solvent:</strong> {predSolvent.residual1H.map((r) => `${r.ppm} ppm (${r.mult})`).join(', ')} · H₂O: {predSolvent.h2o1H} ppm</div>
                {pred.warnings.slice(1).map((w, i) => (
                  <div key={i} style={{ color: '#92400E' }}>• {w}</div>
                ))}
              </div>
            </div>

            <div className="lg:col-span-7 space-y-4">
              <div data-m10-info="nmr_spectrum" className="m7-white-box rounded-xl border border-slate-300 p-4 space-y-2.5" style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}>
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-bold flex items-center gap-1.5" style={{ color: '#0F172A' }}>
                    <Activity className="w-4 h-4 text-amber-600" /> Simulated {assessment.predictive.nucleus === '1H' ? '¹H' : '¹³C'} NMR Spectrum ({predSolvent.formula})
                  </h3>
                  <button
                    type="button"
                    onClick={() => downloadSvgAsPng('m10-pred-svg', `${assessment.predictive.sampleName} — ESTIMATED ${assessment.predictive.nucleus} NMR`, `m10_est_${assessment.predictive.nucleus}.png`)}
                    className="px-2.5 py-1 rounded text-[10px] font-mono flex items-center gap-1 cursor-pointer"
                    style={{ backgroundColor: '#0F172A', color: '#FFFFFF' }}
                  >
                    <Download className="w-3 h-3" /> PNG
                  </button>
                </div>

                {renderNmrStickSvg(
                  'm10-pred-svg',
                  `${assessment.predictive.sampleName} — ${assessment.predictive.nucleus === '1H' ? '¹H' : '¹³C'} NMR (${predSolvent.formula})`,
                  assessment.predictive.nucleus,
                  activePredPeaks.map((p) => ({
                    ppm: p.deltaPpm,
                    intensity: p.relIntensity,
                    color: '#D97706',
                    label: `${p.assignment} [${p.multiplicity}]`,
                  })),
                  assessment.predictive.nucleus === '1H'
                    ? [...predSolvent.residual1H.map((r) => ({ ppm: r.ppm, note: r.note })), { ppm: predSolvent.h2o1H, note: 'H₂O' }]
                    : predSolvent.residual13C.map((r) => ({ ppm: r.ppm, note: r.note })),
                  'ESTIMATED / SIMULATED',
                  '#B45309'
                )}
              </div>

              <div className="m7-white-box rounded-xl border border-slate-300 p-4 space-y-2" style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}>
                <h3 className="text-sm font-bold" style={{ color: '#0F172A' }}>
                  Predicted {assessment.predictive.nucleus === '1H' ? '¹H' : '¹³C'} Resonance Table ({activePredPeaks.length} signals)
                </h3>
                <div className="overflow-x-auto border border-slate-300 rounded">
                  <table className="w-full text-[11px] font-mono">
                    <thead style={{ backgroundColor: '#1E293B', color: '#FFFFFF' }}>
                      <tr>
                        <th className="px-2.5 py-1.5 text-right">δ (ppm)</th>
                        <th className="px-2 py-1.5 text-center">Mult.</th>
                        {assessment.predictive.nucleus === '1H' && <th className="px-2 py-1.5 text-right">H</th>}
                        <th className="px-2.5 py-1.5 text-left">Region</th>
                        <th className="px-2.5 py-1.5 text-left">Assignment</th>
                      </tr>
                    </thead>
                    <tbody>
                      {activePredPeaks.map((p, i) => (
                        <tr key={i} className="border-t border-slate-200" style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}>
                          <td className="px-2.5 py-1 text-right font-bold">{p.deltaPpm.toFixed(2)}</td>
                          <td className="px-2 py-1 text-center">{p.multiplicity}</td>
                          {assessment.predictive.nucleus === '1H' && <td className="px-2 py-1 text-right">{p.protonCount ?? '—'}</td>}
                          <td className="px-2.5 py-1 font-sans">{p.region}</td>
                          <td className="px-2.5 py-1 font-sans">{p.assignment}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SECTION 2: WET-LAB PEAK LIST & qNMR */}
      {assessment.activeSection === 'wetlab' && (
        <div className="space-y-4">
          <div
            className="rounded-xl border px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
            style={{ backgroundColor: '#ECFDF5', borderColor: '#10B981', color: '#065F46' }}
          >
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" style={{ color: '#059669' }} />
              <span>
                <strong>MEASURED / ANALYZED — Wet-Lab Peak List &amp; USP ⟨761⟩ qNMR Purity.</strong> Auto-flags residual solvents, H₂O/HOD, and grease peaks from Fulmer et al. (2010).
              </span>
            </div>
            <span className="px-2 py-0.5 rounded font-mono text-[10px] font-bold" style={{ backgroundColor: '#10B981', color: '#0F172A' }}>
              MEASURED / ANALYZED
            </span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Left: Peak Entry & Paste */}
            <div className="lg:col-span-5 space-y-4">
              <div className="m7-white-box rounded-xl border border-slate-300 p-4 space-y-3" style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}>
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold flex items-center gap-1.5" style={{ color: '#0F172A' }}>
                    <FlaskConical className="w-4 h-4 text-emerald-600" /> Wet-Lab Controls
                  </h3>
                  <div className="flex gap-1">
                    {(['1H', '13C'] as const).map((nuc) => (
                      <button
                        key={nuc}
                        type="button"
                        onClick={() => commit({ ...assessment, wetlabNucleus: nuc })}
                        className="px-2 py-1 rounded text-[10.5px] font-mono font-bold border cursor-pointer"
                        style={
                          assessment.wetlabNucleus === nuc
                            ? { backgroundColor: '#059669', color: '#FFFFFF', borderColor: '#059669' }
                            : { backgroundColor: '#F8FAFC', color: '#334155', borderColor: '#CBD5E1' }
                        }
                      >
                        {nuc === '1H' ? '¹H' : '¹³C'}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div className="col-span-2">
                    <label className="block text-[11px] font-semibold mb-1" style={{ color: '#334155' }}>Solvent Used</label>
                    <select
                      className="w-full px-2 py-1.5 rounded border border-slate-300 text-xs"
                      style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}
                      value={assessment.wetlabSolventId}
                      onChange={(e) => commit({ ...assessment, wetlabSolventId: e.target.value })}
                    >
                      {NMR_SOLVENTS.map((s) => (
                        <option key={s.id} value={s.id}>{s.label}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold mb-1" style={{ color: '#334155' }}>Field (MHz)</label>
                    <select
                      className="w-full px-1.5 py-1.5 rounded border border-slate-300 text-xs font-mono"
                      style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}
                      value={assessment.fieldMhz ?? 400}
                      onChange={(e) => commit({ ...assessment, fieldMhz: Number(e.target.value) as 300 | 400 | 500 | 600 })}
                    >
                      <option value={300}>300</option>
                      <option value={400}>400</option>
                      <option value={500}>500</option>
                      <option value={600}>600</option>
                    </select>
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-[11px] font-semibold" style={{ color: '#334155' }}>
                      Paste or Upload Peak List (δ, integ, J, mult)
                    </label>
                    <label
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-slate-300 text-[10px] font-mono font-semibold cursor-pointer"
                      style={{ backgroundColor: '#F1F5F9', color: '#0F172A' }}
                    >
                      <Upload className="w-3 h-3" /> CSV/TXT
                      <input
                        type="file"
                        accept=".csv,.txt,.tsv"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (!f) return;
                          const reader = new FileReader();
                          reader.onload = () => {
                            const parsed = parseNmrPeakListText(String(reader.result || ''), assessment.wetlabNucleus);
                            if (parsed.length > 0) {
                              commit({
                                ...assessment,
                                measuredPeaks: [
                                  ...assessment.measuredPeaks.filter((p) => p.nucleus !== assessment.wetlabNucleus),
                                  ...parsed,
                                ],
                              });
                            }
                          };
                          reader.readAsText(f);
                          e.target.value = '';
                        }}
                      />
                    </label>
                  </div>
                  <textarea
                    rows={3}
                    className="w-full px-2 py-1.5 rounded border border-slate-300 text-[11px] font-mono"
                    style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}
                    value={pasteText}
                    onChange={(e) => setPasteText(e.target.value)}
                    placeholder={'7.55, 2.01, 15.8, d\n3.84, 6.05, , s\n2.50, 0.35, , quin'}
                  />
                  <div className="flex gap-2 mt-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        const parsed = parseNmrPeakListText(pasteText, assessment.wetlabNucleus);
                        if (parsed.length > 0) {
                          commit({
                            ...assessment,
                            measuredPeaks: [
                              ...assessment.measuredPeaks.filter((p) => p.nucleus !== assessment.wetlabNucleus),
                              ...parsed,
                            ],
                          });
                          setPasteText('');
                        }
                      }}
                      className="flex-1 py-1.5 rounded text-xs font-semibold cursor-pointer"
                      style={{ backgroundColor: '#0F172A', color: '#FFFFFF' }}
                    >
                      Replace {assessment.wetlabNucleus} Peak List
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        commit({
                          ...assessment,
                          measuredPeaks: [
                            ...assessment.measuredPeaks,
                            {
                              id: `${assessment.wetlabNucleus}-${assessment.measuredPeaks.length + 1}`,
                              nucleus: assessment.wetlabNucleus,
                              deltaPpm: assessment.wetlabNucleus === '1H' ? 7.26 : 77.16,
                              integration: 1,
                              multiplicity: 's',
                            },
                          ],
                        })
                      }
                      className="px-2.5 py-1.5 rounded text-xs font-semibold border border-slate-300 cursor-pointer flex items-center gap-1"
                      style={{ backgroundColor: '#F8FAFC', color: '#0F172A' }}
                    >
                      <Plus className="w-3.5 h-3.5" /> Add
                    </button>
                  </div>
                </div>
              </div>

              {/* qNMR Purity Calculator */}
              <div data-m10-info="qnmr_card" className="m7-white-box rounded-xl border border-slate-300 p-4 space-y-2.5" style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}>
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold" style={{ color: '#0F172A' }}>USP ⟨761⟩ qNMR Purity Calculator</h3>
                  <span
                    className="text-[10px] font-mono font-bold px-2 py-0.5 rounded"
                    style={
                      qnmrRes.status === 'PASS_ASSAY'
                        ? { backgroundColor: '#DCFCE7', color: '#166534' }
                        : { backgroundColor: '#FEF3C7', color: '#92400E' }
                    }
                  >
                    {qnmrRes.valid ? `${qnmrRes.purityPct.toFixed(2)}% w/w` : 'INVALID'}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2 text-[10.5px]">
                  {[
                    { k: 'analyteIntegral', label: 'Analyte Integral (I_x)' },
                    { k: 'stdIntegral', label: 'IS Integral (I_s)' },
                    { k: 'analyteProtons', label: 'Analyte Protons (N_x)' },
                    { k: 'stdProtons', label: 'IS Protons (N_s)' },
                    { k: 'analyteMw', label: 'Analyte MW (M_x)' },
                    { k: 'stdMw', label: 'IS MW (M_s)' },
                    { k: 'analyteMassMg', label: 'Sample Mass (m_x mg)' },
                    { k: 'stdMassMg', label: 'IS Mass (m_s mg)' },
                  ].map((f) => (
                    <div key={f.k}>
                      <label className="block font-semibold mb-0.5" style={{ color: '#334155' }}>{f.label}</label>
                      <input
                        type="number"
                        step="0.01"
                        className="w-full px-2 py-1 border border-slate-300 rounded font-mono text-[11px]"
                        style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}
                        value={assessment.qnmr[f.k as keyof Module10Assessment['qnmr']] as number}
                        onChange={(e) => updateQnmr({ [f.k]: Number(e.target.value) } as Partial<Module10Assessment['qnmr']>)}
                      />
                    </div>
                  ))}
                </div>
                <div>
                  <label className="block text-[10.5px] font-semibold mb-0.5" style={{ color: '#334155' }}>IS Certified Purity P_s (%)</label>
                  <input
                    type="number"
                    step="0.1"
                    className="w-full px-2 py-1 border border-slate-300 rounded font-mono text-[11px]"
                    style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}
                    value={assessment.qnmr.stdPurityPct}
                    onChange={(e) => updateQnmr({ stdPurityPct: Number(e.target.value) })}
                  />
                </div>
                <div className="text-[11px] rounded border px-3 py-2 leading-relaxed" style={{ backgroundColor: '#F8FAFC', borderColor: '#CBD5E1', color: '#0F172A' }}>
                  <strong>Result:</strong> {qnmrRes.interpretation}
                  {qnmrRes.warnings.map((w, i) => (
                    <div key={i} className="mt-1" style={{ color: '#92400E' }}>• {w}</div>
                  ))}
                </div>
              </div>
            </div>

            {/* Right: Wet-Lab Stick Spectrum + Assigned Peaks Table */}
            <div className="lg:col-span-7 space-y-4">
              <div data-m10-info="nmr_spectrum" className="m7-white-box rounded-xl border border-slate-300 p-4 space-y-2.5" style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}>
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-bold flex items-center gap-1.5" style={{ color: '#0F172A' }}>
                    <Activity className="w-4 h-4 text-emerald-600" /> Measured {assessment.wetlabNucleus === '1H' ? '¹H' : '¹³C'} Peak Spectrum ({wetSolvent.formula})
                  </h3>
                  <button
                    type="button"
                    onClick={() => downloadSvgAsPng('m10-wet-svg', `Measured ${assessment.wetlabNucleus} NMR (${wetSolvent.formula})`, `m10_measured_${assessment.wetlabNucleus}.png`)}
                    className="px-2.5 py-1 rounded text-[10px] font-mono flex items-center gap-1 cursor-pointer"
                    style={{ backgroundColor: '#0F172A', color: '#FFFFFF' }}
                  >
                    <Download className="w-3 h-3" /> PNG
                  </button>
                </div>

                {renderNmrStickSvg(
                  'm10-wet-svg',
                  `Measured ${assessment.wetlabNucleus === '1H' ? '¹H' : '¹³C'} Peaks (${wetSolvent.formula})`,
                  assessment.wetlabNucleus,
                  assignedPeaks.map((p) => ({
                    ppm: p.deltaPpm,
                    intensity: p.integration || 1,
                    color: p.flag === 'ANALYTE' ? '#059669' : p.flag === 'SOLVENT' ? '#DC2626' : '#0284C7',
                    label: `${p.id}: ${p.probableAssignment}`,
                    multiplicity: p.multiplicity,
                    jHz: p.jHz,
                  })),
                  assessment.wetlabNucleus === '1H'
                    ? [...wetSolvent.residual1H.map((r) => ({ ppm: r.ppm, note: r.note })), { ppm: wetSolvent.h2o1H, note: 'H₂O' }]
                    : wetSolvent.residual13C.map((r) => ({ ppm: r.ppm, note: r.note })),
                  'MEASURED / ANALYZED',
                  '#059669',
                  assessment.fieldMhz ?? 400
                )}

                {/* Automatic Plain-English Structure Verification Verdict */}
                {(() => {
                  const badge =
                    comparison.verdict === 'CONSISTENT'
                      ? { bg: '#DCFCE7', text: '#166534', border: '#86EFAC', label: `CONSISTENT (${comparison.matchPct}%)` }
                      : comparison.verdict === 'PARTIAL_MATCH'
                        ? { bg: '#FEF3C7', text: '#92400E', border: '#FCD34D', label: `PARTIAL MATCH (${comparison.matchPct}%)` }
                        : comparison.verdict === 'LOW_MATCH'
                          ? { bg: '#FEE2E2', text: '#991B1B', border: '#FCA5A5', label: `LOW MATCH (${comparison.matchPct}%)` }
                          : { bg: '#F1F5F9', text: '#334155', border: '#CBD5E1', label: 'AWAITING PEAKS' };
                  return (
                    <div
                      className="rounded-lg border px-3 py-2.5 text-[11px] leading-relaxed space-y-1"
                      style={{ backgroundColor: '#F8FAFC', borderColor: badge.border, color: '#0F172A' }}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <strong>Structure Check vs. Predicted ({assessment.predictive.sampleName}):</strong>
                        <span className="px-2 py-0.5 rounded font-mono text-[10px] font-bold" style={{ backgroundColor: badge.bg, color: badge.text }}>
                          {badge.label}
                        </span>
                      </div>
                      <p style={{ color: '#1E293B' }}>{comparison.plainEnglishSummary}</p>
                      {comparison.missingPeaks.length > 0 && (
                        <div className="text-[10.5px]" style={{ color: '#92400E' }}>
                          <strong>Missing expected:</strong> {comparison.missingPeaks.slice(0, 5).map((m) => `${m.predPpm.toFixed(1)} ppm (${m.assignment})`).join(', ')}
                        </div>
                      )}
                      {comparison.extraAnalytePeaks.length > 0 && (
                        <div className="text-[10.5px]" style={{ color: '#0369A1' }}>
                          <strong>Extra analyte peaks:</strong> {comparison.extraAnalytePeaks.slice(0, 5).map((e) => `${e.measPpm.toFixed(2)} ppm`).join(', ')}
                        </div>
                      )}
                    </div>
                  );
                })()}
              </div>

              <div data-m10-info="peaks_table" className="m7-white-box rounded-xl border border-slate-300 p-4 space-y-2.5" style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-bold" style={{ color: '#0F172A' }}>
                    Assigned Peaks &amp; Residual Solvent Flags ({assignedPeaks.length})
                  </h3>
                  <button
                    type="button"
                    onClick={downloadPeaksCsv}
                    className="px-2.5 py-1 rounded text-[10.5px] font-mono font-semibold flex items-center gap-1 cursor-pointer"
                    style={{ backgroundColor: '#0F172A', color: '#FFFFFF' }}
                  >
                    <Download className="w-3.5 h-3.5" /> Download Table (CSV)
                  </button>
                </div>
                <div className="overflow-x-auto border border-slate-300 rounded">
                  <table className="w-full text-[11px] font-mono">
                    <thead style={{ backgroundColor: '#1E293B', color: '#FFFFFF' }}>
                      <tr>
                        <th className="px-2 py-1.5 text-right">δ (ppm)</th>
                        <th className="px-2 py-1.5 text-right">Integ.</th>
                        <th className="px-2 py-1.5 text-center">Flag</th>
                        <th className="px-2 py-1.5 text-left">Assignment</th>
                        <th className="px-1.5 py-1.5 text-center">Del</th>
                      </tr>
                    </thead>
                    <tbody>
                      {assignedPeaks.map((p) => {
                        const st = FLAG_STYLES[p.flag] || FLAG_STYLES.ANALYTE;
                        return (
                          <tr key={p.id} className="border-t border-slate-200" style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}>
                            <td className="px-2 py-1 text-right font-bold">{p.deltaPpm.toFixed(2)}</td>
                            <td className="px-2 py-1 text-right">{p.integration.toFixed(2)}</td>
                            <td className="px-2 py-1 text-center">
                              <span className="px-1.5 py-0.5 rounded text-[9.5px] font-bold" style={{ backgroundColor: st.bg, color: st.text }}>
                                {p.flag}
                              </span>
                            </td>
                            <td className="px-2 py-1 font-sans">
                              {p.probableAssignment}
                              {p.note && <span className="text-[10px] ml-1" style={{ color: '#64748B' }}>({p.note})</span>}
                            </td>
                            <td className="px-1.5 py-1 text-center">
                              <button
                                type="button"
                                onClick={() => commit({ ...assessment, measuredPeaks: assessment.measuredPeaks.filter((m) => m.id !== p.id) })}
                                className="text-rose-600 cursor-pointer"
                                aria-label="Remove peak"
                              >
                                <Trash2 className="w-3.5 h-3.5 inline" />
                              </button>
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
        </div>
      )}

      {/* SECTION 3: FORMULA & DEUTERATED SOLVENT GUIDE */}
      {assessment.activeSection === 'guide' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="m7-white-box rounded-xl border border-slate-300 p-4 space-y-2" style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}>
              <h3 className="text-sm font-bold" style={{ color: '#0F172A' }}>USP ⟨761⟩ / IUPAC qNMR Workflow</h3>
              <ol className="list-decimal list-inside space-y-1.5 text-[11.5px]" style={{ color: '#1E293B' }}>
                <li>Weigh sample (<em>m_x</em>) and certified internal standard (<em>m_s</em>, e.g., maleic acid) on an analytical balance.</li>
                <li>Dissolve completely in deuterated solvent (e.g., DMSO-d₆ or CDCl₃).</li>
                <li>Acquire ¹H NMR with long relaxation delay (<strong>D1 ≥ 5×T₁</strong>, typically 10–30 s) and manual phase/baseline correction.</li>
                <li>Select one clean, non-overlapping peak for analyte (<em>I_x, N_x</em>) and one for internal standard (<em>I_s, N_s</em>).</li>
                <li>Exclude all flagged SOLVENT, WATER, and GREASE signals from integration.</li>
              </ol>
            </div>
            <div className="m7-white-box rounded-xl border border-slate-300 p-4 space-y-2" style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}>
              <h3 className="text-sm font-bold" style={{ color: '#0F172A' }}>Core Equations</h3>
              <div className="space-y-1.5 text-[11px] font-mono" style={{ color: '#0369A1' }}>
                <div className="p-2 rounded border border-slate-200 bg-slate-50" style={{ backgroundColor: '#F8FAFC', color: '#0F172A' }}>
                  <strong>Chemical Shift:</strong> δ (ppm) = (ν_sample − ν_TMS) / ν_0 × 10⁶
                </div>
                <div className="p-2 rounded border border-slate-200 bg-slate-50" style={{ backgroundColor: '#F8FAFC', color: '#0F172A' }}>
                  <strong>qNMR Purity:</strong> P_x = (I_x/I_s)·(N_s/N_x)·(M_x/M_s)·(m_s/m_x)·P_s
                </div>
                <div className="p-2 rounded border border-slate-200 bg-slate-50" style={{ backgroundColor: '#F8FAFC', color: '#0F172A' }}>
                  <strong>Molar Ratio:</strong> n_x / n_s = (I_x / N_x) ÷ (I_s / N_s)
                </div>
              </div>
            </div>
          </div>

          <div className="m7-white-box rounded-xl border border-slate-300 p-4 space-y-2.5" style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}>
            <h3 className="text-sm font-bold" style={{ color: '#0F172A' }}>
              Fulmer et al. (2010) Deuterated Solvent Residual Peak Reference
            </h3>
            <div className="overflow-x-auto border border-slate-300 rounded">
              <table className="w-full text-[11px]">
                <thead style={{ backgroundColor: '#1E293B', color: '#FFFFFF' }}>
                  <tr>
                    <th className="px-2.5 py-1.5 text-left">Solvent</th>
                    <th className="px-2 py-1.5 text-left">¹H Residual (ppm)</th>
                    <th className="px-2 py-1.5 text-right">H₂O / HOD</th>
                    <th className="px-2 py-1.5 text-left">¹³C Residual (ppm)</th>
                    <th className="px-2.5 py-1.5 text-left">Practical Note</th>
                  </tr>
                </thead>
                <tbody>
                  {NMR_SOLVENTS.map((s) => (
                    <tr key={s.id} className="border-t border-slate-200" style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}>
                      <td className="px-2.5 py-1 font-semibold">{s.label}</td>
                      <td className="px-2 py-1 font-mono">{s.residual1H.map((r) => `${r.ppm} (${r.mult})`).join(', ')}</td>
                      <td className="px-2 py-1 text-right font-mono">{s.h2o1H} ppm</td>
                      <td className="px-2 py-1 font-mono">{s.residual13C.length ? s.residual13C.map((r) => `${r.ppm} (${r.mult})`).join(', ') : 'None'}</td>
                      <td className="px-2.5 py-1" style={{ color: '#475569' }}>{s.note}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Beginner's 1-Minute NMR Reading Guide */}
          <div className="m7-white-box rounded-xl border border-slate-300 p-4 space-y-2.5" style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}>
            <h3 className="text-sm font-bold" style={{ color: '#0F172A' }}>
              Beginner’s 1-Minute ¹H NMR Chemical-Shift Cheat Sheet (No Prior Expertise Needed)
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-[11px]">
              {[
                { range: '0.0 – 2.0 ppm', label: 'Aliphatic / Greasy Chains', desc: 'Simple -CH₃ and -CH₂- carbons (alkanes, fatty chains, ibuprofen methyls). 0.0 ppm = TMS reference.' },
                { range: '2.0 – 3.2 ppm', label: 'Next to C=O, N, or Rings', desc: 'Acetyl methyls (aspirin, paracetamol), N-methyls (caffeine, metformin), benzylic CH₂.' },
                { range: '3.2 – 4.5 ppm', label: 'Next to Oxygen (-O-)', desc: 'Methoxy groups (-OCH₃ in curcumin), sugars, alcohols, ethers. Note: H₂O in DMSO-d₆ sits at 3.33 ppm.' },
                { range: '4.5 – 6.5 ppm', label: 'Alkenes (=CH-) & Enols', desc: 'Double-bond protons, sugar anomeric H, or DCM impurity (5.30 ppm). Note: H₂O in D₂O sits at 4.79 ppm.' },
                { range: '6.5 – 8.5 ppm', label: 'Aromatic Rings (Benzene)', desc: 'Almost every aromatic drug shows crisp doublets/triplets here. Watch CDCl₃ solvent at 7.26 ppm.' },
                { range: '9.0 – 16.5 ppm', label: 'OH, NH, CHO & COOH', desc: 'Phenolic OH, amide NH, aldehydes (9.5–10), acids (11–13), and H-bonded enols (up to 16 ppm).' },
              ].map((b) => (
                <div key={b.range} className="rounded-lg border border-slate-200 p-2.5" style={{ backgroundColor: '#F8FAFC', color: '#0F172A' }}>
                  <div className="font-mono font-bold text-[11px]" style={{ color: '#0369A1' }}>{b.range}</div>
                  <div className="font-bold mt-0.5">{b.label}</div>
                  <p className="text-[10.5px] mt-0.5 leading-snug" style={{ color: '#475569' }}>{b.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Module10NmrWorkbench;
