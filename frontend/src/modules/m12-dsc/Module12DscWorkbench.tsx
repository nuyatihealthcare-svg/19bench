import React, { useMemo, useState } from 'react';
import {
  Activity,
  BookOpen,
  Download,
  FileSpreadsheet,
  FlaskConical,
  Image as ImageIcon,
  Plus,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import type { ExperimentLedger } from '../../types/experiment';
import type {
  DscComponentCurve,
  DscConvention,
  DscDetectedEvent,
  DscInputMode,
  DscLibraryHit,
  DscMatchResult,
  DscPoint,
  DscPreprocessOptions,
  DscSection,
  Module12Assessment,
} from '../../types/module12';
import {
  compareDscEvents,
  createInitialModule12Assessment,
  detectDscEvents,
  DSC_MIXTURE_COLORS,
  EXCIPIENT_DSC_PRESETS,
  parseDscCsvText,
  preprocessDscCurve,
  runPredictiveDsc,
  searchDscLibrary,
  subtractDscComponent,
} from './dscEngine';
import { digitizeDscImage } from './dscImageDigitizer';
import { M12InfoHoverLayer } from './M12InfoHover';
import { estimateMwFromSmiles } from '../m09-uvvis/uvvisEngine';
import { fetchApiFromPubChem } from '../m08-nano/NanoApiLookup';
import { createInitialModule8Assessment } from '../m08-nano/nanoEngine';

interface Props {
  ledger: ExperimentLedger;
  updateLedger: (updater: (prev: ExperimentLedger) => ExperimentLedger) => void;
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

function renderDscSvg(
  id: string,
  title: string,
  points: DscPoint[],
  convention: DscConvention,
  markers: Array<{ tempC: number; label: string; color: string }>,
  strokeColor: string,
  badgeText: string,
  overlays?: DscComponentCurve[]
) {
  const W = 760;
  const H = 310;
  const padL = 62;
  const padR = 22;
  const padT = 36;
  const padB = 42;
  const pw = W - padL - padR;
  const ph = H - padT - padB;

  const tVals = points.map((p) => p.tempC);
  const tMin = tVals.length ? Math.min(...tVals) : 25;
  const tMax = tVals.length ? Math.max(...tVals) : 350;
  const tSpan = Math.max(10, tMax - tMin);

  const allY = [...points.map((p) => p.heatFlow)];
  if (overlays) {
    for (const ov of overlays) for (const p of ov.curve) allY.push(p.heatFlow);
  }
  const rawMin = allY.length ? Math.min(...allY, -0.5) : -3;
  const rawMax = allY.length ? Math.max(...allY, 0.5) : 3;
  const padY = Math.max(0.25, (rawMax - rawMin) * 0.14);
  const yMin = rawMin - padY;
  const yMax = rawMax + padY;
  const ySpan = Math.max(0.2, yMax - yMin);

  const xFor = (t: number) => padL + ((Math.max(tMin, Math.min(tMax, t)) - tMin) / tSpan) * pw;
  const yFor = (hf: number) => padT + ph - ((hf - yMin) / ySpan) * ph;

  const mainPath = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'}${xFor(p.tempC).toFixed(1)},${yFor(p.heatFlow).toFixed(1)}`)
    .join(' ');

  const xTicks: number[] = [];
  const stepT = tSpan <= 150 ? 25 : 50;
  for (let t = Math.ceil(tMin / stepT) * stepT; t <= tMax; t += stepT) xTicks.push(t);

  return (
    <svg id={id} viewBox={`0 0 ${W} ${H}`} className="w-full h-auto rounded border border-slate-200" style={{ backgroundColor: '#FFFFFF' }}>
      <rect x="0" y="0" width={W} height={H} fill="#FFFFFF" />
      <text x={padL} y="22" fontSize="12" fontWeight="700" fill="#0F172A">{title}</text>
      <rect x={W - 196} y="8" width="174" height="20" rx="4" fill="#F1F5F9" stroke="#CBD5E1" />
      <text x={W - 109} y="21.5" textAnchor="middle" fontSize="9" fontWeight="700" fontFamily="monospace" fill="#0F172A">
        {badgeText}
      </text>

      <rect x={padL} y={padT} width={pw} height={ph} fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1" />
      <line x1={padL} y1={yFor(0)} x2={W - padR} y2={yFor(0)} stroke="#CBD5E1" strokeDasharray="4,3" strokeWidth="1" />

      {xTicks.map((t) => (
        <g key={t}>
          <line x1={xFor(t)} y1={padT} x2={xFor(t)} y2={padT + ph} stroke="#F1F5F9" strokeWidth="1" />
          <text x={xFor(t)} y={padT + ph + 15} textAnchor="middle" fontSize="9.5" fontFamily="monospace" fill="#334155">{t}</text>
        </g>
      ))}

      {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
        const val = yMin + frac * ySpan;
        return (
          <g key={frac}>
            <line x1={padL} y1={yFor(val)} x2={W - padR} y2={yFor(val)} stroke="#F1F5F9" strokeWidth="1" />
            <text x={padL - 8} y={yFor(val) + 3.5} textAnchor="end" fontSize="9.5" fontFamily="monospace" fill="#334155">
              {val.toFixed(1)}
            </text>
          </g>
        );
      })}

      {/* Marker guidelines */}
      {markers.slice(0, 12).map((m, idx) => {
        const x = xFor(m.tempC);
        const labelY = padT + 14 + (idx % 3) * 12;
        return (
          <g key={`${m.tempC}-${idx}`}>
            <line x1={x} y1={padT} x2={x} y2={padT + ph} stroke={m.color} strokeOpacity="0.22" strokeDasharray="2,2" strokeWidth="1" />
            <text x={x} y={labelY} textAnchor="middle" fontSize="8.5" fontWeight="700" fontFamily="monospace" fill={m.color}>
              {m.tempC}° {m.label.slice(0, 10)}
            </text>
          </g>
        );
      })}

      {/* Optional dashed component overlays */}
      {overlays &&
        overlays.map((ov) => (
          <path
            key={ov.id}
            d={ov.curve.map((p, i) => `${i === 0 ? 'M' : 'L'}${xFor(p.tempC).toFixed(1)},${yFor(p.heatFlow).toFixed(1)}`).join(' ')}
            fill="none"
            stroke={ov.color}
            strokeWidth="1.25"
            strokeDasharray="5,3"
            strokeOpacity="0.72"
          />
        ))}

      {/* Main thermogram */}
      <path d={mainPath} fill="none" stroke={strokeColor} strokeWidth="2.1" />

      <text x={padL + pw / 2} y={H - 8} textAnchor="middle" fontSize="10.5" fontWeight="600" fill="#0F172A">
        Temperature (°C)
      </text>
      <text x={15} y={padT + ph / 2} transform={`rotate(-90,15,${padT + ph / 2})`} textAnchor="middle" fontSize="10" fontWeight="600" fill="#0F172A">
        Heat Flow (mW/mg) · {convention === 'endo_down' ? 'Endo ↓' : 'Endo ↑'}
      </text>
    </svg>
  );
}

function FirstDerivativeSvg({ id, title, points }: { id: string; title: string; points: DscPoint[] }) {
  const W = 760;
  const H = 200;
  const padL = 62;
  const padR = 22;
  const padT = 30;
  const padB = 34;
  const pw = W - padL - padR;
  const ph = H - padT - padB;
  const tMin = Math.min(...points.map((p) => p.tempC));
  const tMax = Math.max(...points.map((p) => p.tempC));
  const maxAbs = Math.max(1e-4, ...points.map((p) => Math.abs(p.heatFlow)));
  const xFor = (t: number) => padL + ((t - tMin) / Math.max(1, tMax - tMin)) * pw;
  const yFor = (v: number) => padT + ph / 2 - (v / maxAbs) * (ph * 0.44);
  const pathD = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${xFor(p.tempC).toFixed(1)},${yFor(p.heatFlow).toFixed(1)}`).join(' ');

  return (
    <svg id={id} viewBox={`0 0 ${W} ${H}`} className="w-full h-auto rounded border border-slate-200" style={{ backgroundColor: '#FFFFFF' }}>
      <rect x="0" y="0" width={W} height={H} fill="#FFFFFF" />
      <text x={padL} y="19" fontSize="11.5" fontWeight="700" fill="#0F172A">{title}</text>
      <text x={W - padR} y="19" textAnchor="end" fontSize="9.5" fontFamily="monospace" fill="#475569">dHF / dT (onset sharpening)</text>
      <line x1={padL} y1={padT + ph / 2} x2={W - padR} y2={padT + ph / 2} stroke="#94A3B8" strokeDasharray="4,3" strokeWidth="1" />
      <rect x={padL} y={padT} width={pw} height={ph} fill="none" stroke="#CBD5E1" strokeWidth="1" />
      <path d={pathD} fill="none" stroke="#7C3AED" strokeWidth="1.6" />
      <text x={padL + pw / 2} y={H - 6} textAnchor="middle" fontSize="10" fontWeight="600" fill="#0F172A">Temperature (°C)</text>
      <text x={14} y={padT + ph / 2} transform={`rotate(-90,14,${padT + ph / 2})`} textAnchor="middle" fontSize="9.5" fontWeight="600" fill="#0F172A">dHF/dT</text>
    </svg>
  );
}

function MatchVerdictCard({ match, label }: { match: DscMatchResult; label: string }) {
  const styles =
    match.verdict === 'EXACT_MATCH'
      ? { bg: '#DCFCE7', fg: '#166534', border: '#86EFAC' }
      : match.verdict === 'STRONG_MATCH'
      ? { bg: '#DBEAFE', fg: '#1E40AF', border: '#93C5FD' }
      : match.verdict === 'PARTIAL_MATCH'
      ? { bg: '#FEF3C7', fg: '#92400E', border: '#FCD34D' }
      : { bg: '#F1F5F9', fg: '#334155', border: '#CBD5E1' };
  return (
    <div className="rounded-lg border p-3 space-y-1" style={{ backgroundColor: styles.bg, borderColor: styles.border, color: styles.fg }}>
      <div className="flex items-center justify-between text-xs font-bold">
        <span>Thermal Match vs {label}</span>
        <span className="font-mono">{match.matchPct}%</span>
      </div>
      <div className="text-[11px] leading-snug">{match.summary}</div>
    </div>
  );
}

function LibrarySearchCard({ hits, sourceLabel }: { hits: DscLibraryHit[]; sourceLabel: string }) {
  if (!hits.length) return null;
  const tierColor = (tier: DscLibraryHit['tier']) =>
    tier === 'EXACT'
      ? { bg: '#DCFCE7', fg: '#166534', bar: '#16A34A' }
      : tier === 'STRONG'
      ? { bg: '#DBEAFE', fg: '#1E40AF', bar: '#2563EB' }
      : tier === 'MODERATE'
      ? { bg: '#FEF3C7', fg: '#92400E', bar: '#D97706' }
      : { bg: '#F1F5F9', fg: '#475569', bar: '#94A3B8' };

  return (
    <div className="m7-white-box rounded-xl border border-slate-300 p-3.5 space-y-2" style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-xs font-bold" style={{ color: '#0F172A' }}>HQI Thermal Library Search (19 References)</div>
        <span className="text-[10px] font-mono px-2 py-0.5 rounded" style={{ backgroundColor: '#F1F5F9', color: '#334155' }}>
          {sourceLabel} · Pearson r × 1000
        </span>
      </div>
      <div className="space-y-1.5">
        {hits.map((h, i) => {
          const st = tierColor(h.tier);
          return (
            <div key={`${h.name}-${i}`} className="flex items-center gap-2 text-[11px]">
              <span className="w-4 font-mono font-bold text-right" style={{ color: '#64748B' }}>{i + 1}.</span>
              <span className="w-40 truncate font-semibold" style={{ color: '#0F172A' }}>
                {h.name}{h.primaryTmC ? ` (${h.primaryTmC}°C)` : ''}
              </span>
              <span
                className="text-[9px] font-mono px-1.5 py-0.5 rounded"
                style={{ backgroundColor: h.kind === 'API' ? '#EEF2FF' : '#F0FDF4', color: h.kind === 'API' ? '#3730A3' : '#166534' }}
              >
                {h.kind}
              </span>
              <div className="flex-1 h-2 rounded-full overflow-hidden" style={{ backgroundColor: '#E2E8F0' }}>
                <div className="h-full rounded-full" style={{ width: `${Math.max(2, h.hqi / 10)}%`, backgroundColor: st.bar }} />
              </div>
              <span className="w-16 text-right font-mono font-bold" style={{ color: '#0F172A' }}>{h.hqi}/1000</span>
              <span className="w-16 text-center text-[9.5px] font-mono font-bold px-1.5 py-0.5 rounded" style={{ backgroundColor: st.bg, color: st.fg }}>
                {h.tier}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function DetectedEventsTable({ events, title, csvName }: { events: DscDetectedEvent[]; title: string; csvName: string }) {
  return (
    <div className="m7-white-box rounded-xl border border-slate-300 p-4 space-y-2.5" style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-bold" style={{ color: '#0F172A' }}>{title} ({events.length})</h3>
        <button
          type="button"
          onClick={() =>
            downloadCsv(
              [
                ['Event', 'Onset_C', 'Peak_C', 'Endset_C', 'DeltaH_Jg', 'HeatFlow_Peak', 'Behavior'],
                ...events.map((e) => [e.eventType, e.onsetC, e.peakC, e.endsetC, e.enthalpyJg, e.heatFlowPeak, e.behavior]),
              ],
              csvName
            )
          }
          className="px-2.5 py-1 rounded text-[10.5px] font-mono flex items-center gap-1 cursor-pointer"
          style={{ backgroundColor: '#0F172A', color: '#FFFFFF' }}
        >
          <Download className="w-3.5 h-3.5" /> Download Table (CSV)
        </button>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-[11px] border-collapse">
          <thead>
            <tr style={{ backgroundColor: '#0F172A', color: '#FFFFFF' }}>
              <th className="px-2 py-1.5 text-left">Type</th>
              <th className="px-2 py-1.5 text-right">Onset (°C)</th>
              <th className="px-2 py-1.5 text-right">Peak (°C)</th>
              <th className="px-2 py-1.5 text-right">Endset (°C)</th>
              <th className="px-2 py-1.5 text-right">ΔH (J/g)</th>
              <th className="px-2 py-1.5 text-left">Thermal Interpretation</th>
            </tr>
          </thead>
          <tbody>
            {events.map((ev, i) => (
              <tr key={ev.id} style={{ backgroundColor: i % 2 === 0 ? '#FFFFFF' : '#F8FAFC', color: '#0F172A' }}>
                <td className="px-2 py-1 font-semibold whitespace-nowrap">
                  <span className="inline-block w-2 h-2 rounded-full mr-1" style={{ backgroundColor: ev.color }} />
                  {ev.eventType}
                </td>
                <td className="px-2 py-1 text-right font-mono">{ev.onsetC}</td>
                <td className="px-2 py-1 text-right font-mono font-bold">{ev.peakC}</td>
                <td className="px-2 py-1 text-right font-mono">{ev.endsetC}</td>
                <td className="px-2 py-1 text-right font-mono">{ev.enthalpyJg}</td>
                <td className="px-2 py-1 text-[10.5px]" style={{ color: '#475569' }}>{ev.behavior}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export const Module12DscWorkbench: React.FC<Props> = ({ ledger, updateLedger }) => {
  const assessment = useMemo<Module12Assessment>(
    () => ledger.module12_assessment ?? createInitialModule12Assessment(ledger),
    [ledger]
  );

  const [lookupBusy, setLookupBusy] = useState(false);
  const [lookupMsg, setLookupMsg] = useState<string | null>(null);
  const [pasteCsv, setPasteCsv] = useState('');
  const [imgBusy, setImgBusy] = useState(false);
  const [imgMsg, setImgMsg] = useState<string | null>(null);
  const [subCompId, setSubCompId] = useState<string>('');
  const [subScale, setSubScale] = useState<number>(0.5);

  const commit = (next: Module12Assessment) => {
    const stamped = { ...next, updatedAt: new Date().toISOString() };
    updateLedger((prev) => ({
      ...prev,
      module12_assessment: stamped,
      m12: {
        fileName: stamped.csvFileName || prev.m12.fileName,
        points: stamped.csvPoints.length
          ? stamped.csvPoints.map((p) => ({ x: p.tempC, y: p.heatFlow }))
          : prev.m12.points,
        sampleMassMg: stamped.predictive.sampleMassMg,
      },
    }));
  };

  const setSection = (activeSection: DscSection) => commit({ ...assessment, activeSection });
  const updatePred = (patch: Partial<Module12Assessment['predictive']>) =>
    commit({ ...assessment, predictive: { ...assessment.predictive, ...patch } });

  const preprocessOpts: DscPreprocessOptions = assessment.preprocess ?? {
    baselineCorrection: false,
    smooth: false,
    firstDerivative: false,
  };
  const updatePreprocess = (patch: Partial<DscPreprocessOptions>) =>
    commit({ ...assessment, preprocess: { ...preprocessOpts, ...patch } });

  const pred = useMemo(() => runPredictiveDsc(assessment.predictive), [assessment.predictive]);

  const activeSubId =
    subCompId && pred.componentCurves.some((c) => c.id === subCompId)
      ? subCompId
      : pred.componentCurves[1]?.id || '';
  const diffResult = useMemo(
    () =>
      pred.isMixture && activeSubId
        ? subtractDscComponent(
            pred,
            activeSubId,
            subScale,
            assessment.predictive.convention,
            assessment.predictive.tStartC,
            assessment.predictive.tEndC,
            assessment.predictive.components
          )
        : null,
    [pred, activeSubId, subScale, assessment.predictive.convention, assessment.predictive.tStartC, assessment.predictive.tEndC, assessment.predictive.components]
  );

  const csvBasePoints = useMemo(
    () =>
      preprocessDscCurve(assessment.csvPoints, {
        baselineCorrection: preprocessOpts.baselineCorrection,
        smooth: preprocessOpts.smooth,
        firstDerivative: false,
      }),
    [assessment.csvPoints, preprocessOpts.baselineCorrection, preprocessOpts.smooth]
  );
  const csvD1Points = useMemo(
    () =>
      preprocessOpts.firstDerivative
        ? preprocessDscCurve(csvBasePoints, { baselineCorrection: false, smooth: false, firstDerivative: true })
        : [],
    [csvBasePoints, preprocessOpts.firstDerivative]
  );
  const csvEvents = useMemo(
    () => detectDscEvents(csvBasePoints, assessment.csvConvention, assessment.minProminence, assessment.predictive.heatingRateCMin),
    [csvBasePoints, assessment.csvConvention, assessment.minProminence, assessment.predictive.heatingRateCMin]
  );
  const csvMatch = useMemo(() => compareDscEvents(pred.events, csvEvents, 12), [pred.events, csvEvents]);
  const csvLibraryHits = useMemo(
    () => searchDscLibrary(csvBasePoints, assessment.csvConvention, 5),
    [csvBasePoints, assessment.csvConvention]
  );

  const imgEvents = useMemo(
    () => detectDscEvents(assessment.imagePoints, 'endo_down', Math.max(0.2, assessment.minProminence * 0.7), assessment.predictive.heatingRateCMin),
    [assessment.imagePoints, assessment.minProminence, assessment.predictive.heatingRateCMin]
  );
  const imgMatch = useMemo(() => compareDscEvents(pred.events, imgEvents, 18), [pred.events, imgEvents]);
  const imgLibraryHits = useMemo(
    () => searchDscLibrary(assessment.imagePoints, 'endo_down', 5),
    [assessment.imagePoints]
  );

  const m2Mols = ledger.module2_molecules || [];
  const inputMode: DscInputMode = assessment.predictive.inputMode ?? 'name';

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
          mw: res.patch.mw || parsed?.mw || assessment.predictive.mw,
          molecularFormula: parsed?.formula || assessment.predictive.molecularFormula,
        });
        setLookupMsg(`Loaded ${res.patch.name || q} (MW ${Number(res.patch.mw || parsed?.mw || 0).toFixed(2)}).`);
      } else {
        setLookupMsg('No PubChem match found — using offline thermal heuristic.');
      }
    } catch {
      const est = estimateMwFromSmiles(assessment.predictive.canonicalSmiles);
      if (est && est.mw > 0) updatePred({ mw: est.mw, molecularFormula: est.formula });
      setLookupMsg('Offline fallback applied using SMILES molecular weight.');
    } finally {
      setLookupBusy(false);
    }
  };

  const ensureMixtureList = () => {
    if (assessment.predictive.components && assessment.predictive.components.length > 0) {
      return assessment.predictive.components;
    }
    return [
      {
        id: `D-${Date.now()}-1`,
        sampleName: assessment.predictive.sampleName,
        canonicalSmiles: assessment.predictive.canonicalSmiles,
        mw: assessment.predictive.mw,
        ratio: 50,
        color: DSC_MIXTURE_COLORS[0],
        enabled: true,
      },
    ];
  };

  const addExcipientToMix = (presetKey: string) => {
    const ex = EXCIPIENT_DSC_PRESETS.find((e) => e.key === presetKey);
    if (!ex) return;
    const list = ensureMixtureList();
    updatePred({
      components: [
        ...list,
        {
          id: `D-${Date.now()}`,
          sampleName: ex.label,
          canonicalSmiles: ex.smiles,
          mw: ex.mw,
          ratio: 50,
          color: DSC_MIXTURE_COLORS[list.length % DSC_MIXTURE_COLORS.length],
          enabled: true,
        },
      ],
      showComponentOverlays: true,
    });
  };

  const runImageExtraction = async (cfg: NonNullable<Module12Assessment['imageConfig']>) => {
    setImgBusy(true);
    setImgMsg(null);
    try {
      const res = await digitizeDscImage(cfg);
      commit({ ...assessment, imageConfig: cfg, imagePoints: res.points });
      setImgMsg(res.note);
    } catch (err) {
      setImgMsg(err instanceof Error ? err.message : 'Image digitization failed.');
    } finally {
      setImgBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <M12InfoHoverLayer />

      {/* Header */}
      <div className="rounded-xl border border-slate-300 p-4 flex flex-wrap items-center justify-between gap-3" style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}>
        <div>
          <div className="text-[11px] font-mono font-bold uppercase tracking-wider" style={{ color: '#DC2626' }}>
            Module 12 / 19 · Thermal Analysis Suite
          </div>
          <h2 className="text-lg font-extrabold" style={{ color: '#0F172A' }}>
            DSC Thermogram Predictor, CSV &amp; Vision-ML Image Analyzer
          </h2>
          <p className="text-xs" style={{ color: '#475569' }}>
            Predict 25 → 350 °C DSC curves (single APIs, novel SMILES, or mixtures), preprocess benchtop CSVs, or digitize thermogram images with HQI library search.
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {[
            { id: 'predictive' as const, label: '1. Predictive DSC', bg: '#DC2626', info: 'sec1_tab' },
            { id: 'csv' as const, label: '2. CSV Upload & Match', bg: '#10B981', info: 'sec2_tab' },
            { id: 'image' as const, label: '3. Image Digitizer', bg: '#8B5CF6', info: 'sec3_tab' },
            { id: 'guide' as const, label: '4. Formulas & Guide', bg: '#0F172A', info: 'sec4_tab' },
          ].map((t) => {
            const active = assessment.activeSection === t.id;
            return (
              <button
                key={t.id}
                type="button"
                data-m12-info={t.info}
                onClick={() => setSection(t.id)}
                className="px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer border"
                style={{
                  backgroundColor: active ? t.bg : '#F8FAFC',
                  color: active ? '#FFFFFF' : '#0F172A',
                  borderColor: active ? t.bg : '#CBD5E1',
                }}
              >
                {t.id === 'predictive' && <FlaskConical className="w-3.5 h-3.5" />}
                {t.id === 'csv' && <FileSpreadsheet className="w-3.5 h-3.5" />}
                {t.id === 'image' && <ImageIcon className="w-3.5 h-3.5" />}
                {t.id === 'guide' && <BookOpen className="w-3.5 h-3.5" />}
                {t.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* TAB 1: PREDICTIVE DSC */}
      {assessment.activeSection === 'predictive' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-4 space-y-3 rounded-xl border border-slate-300 p-4" style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}>
            <div className="flex gap-1">
              {(['name', 'smiles', 'm2'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => updatePred({ inputMode: m })}
                  className="flex-1 py-1 rounded text-[11px] font-bold border cursor-pointer"
                  style={{
                    backgroundColor: inputMode === m ? '#0F172A' : '#F8FAFC',
                    color: inputMode === m ? '#FFFFFF' : '#334155',
                    borderColor: inputMode === m ? '#0F172A' : '#CBD5E1',
                  }}
                >
                  {m === 'name' ? 'By Name' : m === 'smiles' ? 'SMILES' : 'From M2'}
                </button>
              ))}
            </div>

            {inputMode === 'm2' && (
              <select
                className="w-full px-2.5 py-1.5 rounded border border-slate-300 text-xs"
                style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}
                onChange={(e) => {
                  const mol = m2Mols.find((x) => x.mol_id === e.target.value);
                  if (mol) {
                    updatePred({
                      sampleName: mol.identity?.common_name || mol.identity?.iupac_name || mol.mol_id,
                      canonicalSmiles: mol.identity?.canonical_smiles || assessment.predictive.canonicalSmiles,
                      mw: mol.props?.mw || assessment.predictive.mw,
                    });
                  }
                }}
                defaultValue=""
              >
                <option value="" disabled>Select Module 2 molecule...</option>
                {m2Mols.map((m) => (
                  <option key={m.mol_id} value={m.mol_id}>{m.mol_id} — {m.identity?.common_name || 'Ligand'} (MW {m.props?.mw})</option>
                ))}
              </select>
            )}

            <div>
              <label className="block text-[11px] font-semibold mb-1" style={{ color: '#334155' }}>Sample / API Name</label>
              <div className="flex gap-1.5">
                <input
                  className="flex-1 px-2.5 py-1.5 rounded border border-slate-300 text-xs"
                  style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}
                  value={assessment.predictive.sampleName}
                  onChange={(e) => updatePred({ sampleName: e.target.value })}
                />
                <button
                  type="button"
                  disabled={lookupBusy}
                  onClick={() => handleLookup('name')}
                  className="px-2.5 py-1.5 rounded text-xs font-semibold flex items-center gap-1 cursor-pointer"
                  style={{ backgroundColor: '#0F172A', color: '#FFFFFF' }}
                >
                  <Search className="w-3.5 h-3.5" /> {lookupBusy ? '…' : 'Fetch'}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold mb-1" style={{ color: '#334155' }}>Canonical SMILES</label>
              <textarea
                rows={2}
                className="w-full px-2.5 py-1.5 rounded border border-slate-300 text-[10.5px] font-mono"
                style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}
                value={assessment.predictive.canonicalSmiles}
                onChange={(e) => updatePred({ canonicalSmiles: e.target.value })}
              />
            </div>

            {lookupMsg && <div className="text-[10.5px] px-2 py-1 rounded" style={{ backgroundColor: '#F1F5F9', color: '#334155' }}>{lookupMsg}</div>}

            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-[10px] font-semibold" style={{ color: '#475569' }}>MW (Da)</label>
                <input
                  type="number"
                  className="w-full px-2 py-1 rounded border border-slate-300 text-xs font-mono"
                  style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}
                  value={assessment.predictive.mw}
                  onChange={(e) => updatePred({ mw: Number(e.target.value) || 0 })}
                />
              </div>
              <div>
                <label className="block text-[10px] font-semibold" style={{ color: '#475569' }}>Rate (°C/min)</label>
                <input
                  type="number"
                  className="w-full px-2 py-1 rounded border border-slate-300 text-xs font-mono"
                  style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}
                  value={assessment.predictive.heatingRateCMin}
                  onChange={(e) => updatePred({ heatingRateCMin: Number(e.target.value) || 10 })}
                />
              </div>
              <div>
                <label className="block text-[10px] font-semibold" style={{ color: '#475569' }}>Mass (mg)</label>
                <input
                  type="number"
                  className="w-full px-2 py-1 rounded border border-slate-300 text-xs font-mono"
                  style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}
                  value={assessment.predictive.sampleMassMg}
                  onChange={(e) => updatePred({ sampleMassMg: Number(e.target.value) || 5 })}
                />
              </div>
            </div>

            <div className="flex gap-1.5">
              {(['endo_down', 'endo_up'] as const).map((conv) => (
                <button
                  key={conv}
                  type="button"
                  onClick={() => updatePred({ convention: conv })}
                  className="flex-1 py-1 rounded text-[11px] font-bold border cursor-pointer"
                  style={{
                    backgroundColor: assessment.predictive.convention === conv ? '#DC2626' : '#F8FAFC',
                    color: assessment.predictive.convention === conv ? '#FFFFFF' : '#334155',
                    borderColor: assessment.predictive.convention === conv ? '#DC2626' : '#CBD5E1',
                  }}
                >
                  {conv === 'endo_down' ? 'Endo Down (USP/TA)' : 'Endo Up (PerkinElmer)'}
                </button>
              ))}
            </div>

            {/* Mixture Builder */}
            <div className="border-t border-slate-200 pt-2.5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold" style={{ color: '#0F172A' }}>
                  Sample Mixture ({(assessment.predictive.components || []).length || 1} active)
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const list = ensureMixtureList();
                    updatePred({
                      components: [
                        ...list,
                        {
                          id: `D-${Date.now()}`,
                          sampleName: 'PEG 4000',
                          canonicalSmiles: 'OCCOCCO',
                          mw: 4000,
                          ratio: 50,
                          color: DSC_MIXTURE_COLORS[list.length % DSC_MIXTURE_COLORS.length],
                          enabled: true,
                        },
                      ],
                      showComponentOverlays: true,
                    });
                  }}
                  className="px-2 py-0.5 rounded text-[10.5px] font-bold flex items-center gap-1 cursor-pointer"
                  style={{ backgroundColor: '#0F172A', color: '#FFFFFF' }}
                >
                  <Plus className="w-3 h-3" /> Add Sample
                </button>
              </div>
              <select
                className="w-full px-2 py-1 rounded border border-slate-300 text-[11px]"
                style={{ backgroundColor: '#F8FAFC', color: '#0F172A' }}
                defaultValue=""
                onChange={(e) => {
                  if (e.target.value) {
                    addExcipientToMix(e.target.value);
                    e.target.value = '';
                  }
                }}
              >
                <option value="">+ Quick-add Excipient Preset…</option>
                {EXCIPIENT_DSC_PRESETS.map((ex) => (
                  <option key={ex.key} value={ex.key}>{ex.label}</option>
                ))}
              </select>

              {(assessment.predictive.components || []).map((comp) => (
                <div key={comp.id} className="flex items-center gap-1.5 text-[11px] rounded border border-slate-200 px-2 py-1" style={{ backgroundColor: '#F8FAFC' }}>
                  <input
                    type="checkbox"
                    checked={comp.enabled}
                    onChange={(e) =>
                      updatePred({
                        components: (assessment.predictive.components || []).map((c) =>
                          c.id === comp.id ? { ...c, enabled: e.target.checked } : c
                        ),
                      })
                    }
                  />
                  <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: comp.color }} />
                  <input
                    className="flex-1 min-w-0 px-1 py-0.5 rounded border border-slate-200 text-[11px]"
                    style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}
                    value={comp.sampleName}
                    onChange={(e) =>
                      updatePred({
                        components: (assessment.predictive.components || []).map((c) =>
                          c.id === comp.id ? { ...c, sampleName: e.target.value } : c
                        ),
                      })
                    }
                  />
                  <input
                    type="number"
                    className="w-12 px-1 py-0.5 rounded border border-slate-200 text-[11px] font-mono text-right"
                    style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}
                    value={comp.ratio}
                    onChange={(e) =>
                      updatePred({
                        components: (assessment.predictive.components || []).map((c) =>
                          c.id === comp.id ? { ...c, ratio: Number(e.target.value) || 0 } : c
                        ),
                      })
                    }
                  />
                  <button
                    type="button"
                    onClick={() =>
                      updatePred({
                        components: (assessment.predictive.components || []).filter((c) => c.id !== comp.id),
                      })
                    }
                    className="text-slate-400 hover:text-red-600 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-8 space-y-3">
            <div data-m12-info="dsc_graph" className="rounded-xl border border-slate-300 p-4 space-y-2.5" style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold flex items-center gap-1.5" style={{ color: '#0F172A' }}>
                  <Activity className="w-4 h-4 text-red-600" />
                  {pred.isMixture ? 'Predicted Mixture DSC Thermogram' : `Predicted DSC — ${assessment.predictive.sampleName}`}
                </h3>
                <button
                  type="button"
                  onClick={() =>
                    downloadSvgAsPng(
                      'm12-pred-svg',
                      `${pred.isMixture ? 'Mixture' : assessment.predictive.sampleName} — Predicted DSC`,
                      'm12_predicted_dsc.png'
                    )
                  }
                  className="px-2.5 py-1 rounded text-[10.5px] font-mono flex items-center gap-1 cursor-pointer"
                  style={{ backgroundColor: '#0F172A', color: '#FFFFFF' }}
                >
                  <Download className="w-3.5 h-3.5" /> Download PNG
                </button>
              </div>
              {renderDscSvg(
                'm12-pred-svg',
                pred.isMixture ? `Mixture DSC (${pred.componentCurves.length} Samples)` : `${assessment.predictive.sampleName} (${assessment.predictive.heatingRateCMin} °C/min)`,
                pred.curve,
                assessment.predictive.convention,
                pred.events.map((e) => ({ tempC: e.peakC, label: e.eventType, color: e.color })),
                pred.isMixture ? '#0F172A' : '#DC2626',
                pred.isMixture ? 'ESTIMATED MIXTURE' : 'ESTIMATED / SIMULATED',
                assessment.predictive.showComponentOverlays ? pred.componentCurves : undefined
              )}
              <div className="text-[11px]" style={{ color: '#334155' }}>
                <strong>Summary:</strong> {pred.summary} <span className="text-[10px]" style={{ color: '#64748B' }}>({pred.uncertaintyNote})</span>
              </div>

              {pred.interactionAlerts.length > 0 && (
                <div className="rounded-lg border px-3 py-2 text-[11px] space-y-1" style={{ backgroundColor: '#FFFBEB', borderColor: '#F59E0B', color: '#78350F' }}>
                  <div className="font-bold">Thermal Incompatibility &amp; Overlap Watchlist ({pred.interactionAlerts.length})</div>
                  {pred.interactionAlerts.map((al, i) => (
                    <div key={i} className="text-[10.5px]">
                      • <strong>[{al.severity}] ~{al.avgTempC} °C:</strong> {al.components.join(' & ')} ({al.eventTypes.join(' vs ')}) — {al.note}
                    </div>
                  ))}
                </div>
              )}

              {pred.isMixture && pred.componentCurves.length >= 2 && diffResult && (
                <div className="rounded-xl border border-slate-300 p-3 space-y-2" style={{ backgroundColor: '#F8FAFC', color: '#0F172A' }}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs font-bold">Difference / Subtraction Thermogram (HF_mix − k·HF_comp)</div>
                    <button
                      type="button"
                      onClick={() => downloadSvgAsPng('m12-diff-svg', `DSC Difference (${diffResult.subtractedName})`, 'm12_difference_dsc.png')}
                      className="px-2 py-1 rounded text-[10px] font-mono flex items-center gap-1 cursor-pointer"
                      style={{ backgroundColor: '#0F172A', color: '#FFFFFF' }}
                    >
                      <Download className="w-3 h-3" /> PNG
                    </button>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2 items-center">
                    <select
                      value={activeSubId}
                      onChange={(e) => setSubCompId(e.target.value)}
                      className="px-2 py-1 rounded border border-slate-300 text-xs font-semibold"
                      style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}
                    >
                      {pred.componentCurves.map((cs) => (
                        <option key={cs.id} value={cs.id}>Subtract: {cs.sampleName} ({cs.weightPct}% w/w)</option>
                      ))}
                    </select>
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] font-mono font-bold">k = {subScale.toFixed(2)}</span>
                      <input type="range" min={0} max={1.5} step={0.05} value={subScale} onChange={(e) => setSubScale(Number(e.target.value))} className="flex-1" />
                      <button
                        type="button"
                        onClick={() => {
                          const cs = pred.componentCurves.find((c) => c.id === activeSubId);
                          if (cs) setSubScale(Number((cs.weightPct / 100).toFixed(2)));
                        }}
                        className="px-2 py-0.5 rounded border border-slate-300 text-[10px] font-mono cursor-pointer"
                        style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}
                      >
                        Match w/w
                      </button>
                      <label className="flex items-center gap-1 text-[10px] font-semibold cursor-pointer whitespace-nowrap" style={{ color: '#334155' }}>
                        <input
                          type="checkbox"
                          checked={Boolean(assessment.predictive.showComponentOverlays)}
                          onChange={(e) => updatePred({ showComponentOverlays: e.target.checked })}
                        />
                        Overlays
                      </label>
                    </div>
                  </div>
                  {renderDscSvg(
                    'm12-diff-svg',
                    `Difference (Mix − ${diffResult.scaleFactor.toFixed(2)}× ${diffResult.subtractedName})`,
                    diffResult.curve,
                    diffResult.convention,
                    diffResult.residualEvents.map((e) => ({ tempC: e.peakC, label: e.eventType, color: '#0284C7' })),
                    '#0284C7',
                    'SUBTRACTED RESIDUAL'
                  )}
                  <div className="text-[10.5px]" style={{ color: '#334155' }}>{diffResult.summary}</div>
                </div>
              )}
            </div>
          </div>

          <div className="lg:col-span-12 rounded-xl border border-slate-300 p-4 space-y-2.5" style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold">Complete Thermal Event Table ({pred.events.length} events)</h3>
              <button
                type="button"
                onClick={() =>
                  downloadCsv(
                    [
                      ['Source', 'Event', 'Onset_C', 'Peak_C', 'Endset_C', 'DeltaH_Jg', 'Behavior'],
                      ...pred.events.map((e) => [e.sourceComponent || '', e.eventType, e.onsetC, e.peakC, e.endsetC, e.enthalpyJg, e.behavior]),
                    ],
                    'M12_Predicted_DSC_Events.csv'
                  )
                }
                className="px-2.5 py-1 rounded text-[10.5px] font-mono flex items-center gap-1 cursor-pointer"
                style={{ backgroundColor: '#0F172A', color: '#FFFFFF' }}
              >
                <Download className="w-3.5 h-3.5" /> Download Table (CSV)
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-[11px] border-collapse">
                <thead>
                  <tr style={{ backgroundColor: '#0F172A', color: '#FFFFFF' }}>
                    <th className="px-2 py-1.5 text-left">Source</th>
                    <th className="px-2 py-1.5 text-left">Event</th>
                    <th className="px-2 py-1.5 text-right">Onset (°C)</th>
                    <th className="px-2 py-1.5 text-right">Peak (°C)</th>
                    <th className="px-2 py-1.5 text-right">Endset (°C)</th>
                    <th className="px-2 py-1.5 text-right">ΔH (J/g)</th>
                    <th className="px-2 py-1.5 text-left">Thermal Behavior</th>
                  </tr>
                </thead>
                <tbody>
                  {pred.events.map((e, i) => (
                    <tr key={e.id} style={{ backgroundColor: i % 2 === 0 ? '#FFFFFF' : '#F8FAFC', color: '#0F172A' }}>
                      <td className="px-2 py-1 font-semibold whitespace-nowrap">{e.sourceComponent || assessment.predictive.sampleName}</td>
                      <td className="px-2 py-1 font-bold whitespace-nowrap">
                        <span className="inline-block w-2 h-2 rounded-full mr-1" style={{ backgroundColor: e.color }} />
                        {e.eventType}
                      </td>
                      <td className="px-2 py-1 text-right font-mono">{e.onsetC}</td>
                      <td className="px-2 py-1 text-right font-mono font-bold">{e.peakC}</td>
                      <td className="px-2 py-1 text-right font-mono">{e.endsetC}</td>
                      <td className="px-2 py-1 text-right font-mono">{e.enthalpyJg}</td>
                      <td className="px-2 py-1 text-[10.5px]" style={{ color: '#475569' }}>{e.behavior}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: CSV UPLOAD & ANALYZER */}
      {assessment.activeSection === 'csv' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-4 space-y-3 rounded-xl border border-slate-300 p-4" style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}>
            <label className="block border-2 border-dashed border-slate-300 rounded-lg p-3 text-center cursor-pointer hover:border-emerald-500" style={{ backgroundColor: '#F8FAFC' }}>
              <Upload className="w-5 h-5 mx-auto mb-1 text-emerald-600" />
              <div className="text-xs font-bold">Upload DSC CSV / TXT</div>
              <div className="text-[10px]" style={{ color: '#64748B' }}>Temperature (°C), Heat Flow (mW/mg)</div>
              <input
                type="file"
                accept=".csv,.txt,.tsv"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  const reader = new FileReader();
                  reader.onload = () => {
                    const parsed = parseDscCsvText(String(reader.result || ''));
                    if (parsed.points.length >= 5) {
                      commit({ ...assessment, csvFileName: file.name, csvPoints: parsed.points, csvConvention: parsed.detectedConvention });
                    }
                  };
                  reader.readAsText(file);
                }}
              />
            </label>

            <div>
              <label className="block text-[11px] font-semibold mb-1" style={{ color: '#334155' }}>Or Paste Temp (°C), Heat Flow</label>
              <textarea
                rows={3}
                className="w-full px-2 py-1.5 rounded border border-slate-300 text-[10.5px] font-mono"
                style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}
                value={pasteCsv}
                onChange={(e) => setPasteCsv(e.target.value)}
                placeholder={'25, 0.0\n170, -0.4\n176, -3.4\n182, -0.3'}
              />
              <button
                type="button"
                onClick={() => {
                  const parsed = parseDscCsvText(pasteCsv);
                  if (parsed.points.length >= 5) {
                    commit({ ...assessment, csvFileName: 'Pasted_DSC.csv', csvPoints: parsed.points, csvConvention: parsed.detectedConvention });
                    setPasteCsv('');
                  }
                }}
                className="w-full mt-1.5 py-1.5 rounded text-xs font-semibold cursor-pointer"
                style={{ backgroundColor: '#0F172A', color: '#FFFFFF' }}
              >
                Load Pasted Thermogram
              </button>
            </div>

            <div>
              <div className="flex justify-between text-[11px] font-semibold mb-1">
                <span>Event Prominence Threshold</span>
                <span className="font-mono">{assessment.minProminence}</span>
              </div>
              <input
                type="range"
                min={0.1}
                max={2.0}
                step={0.05}
                value={assessment.minProminence}
                onChange={(e) => commit({ ...assessment, minProminence: Number(e.target.value) })}
                className="w-full"
              />
            </div>

            <div className="flex gap-1.5">
              {(['endo_down', 'endo_up'] as const).map((conv) => (
                <button
                  key={conv}
                  type="button"
                  onClick={() => commit({ ...assessment, csvConvention: conv })}
                  className="flex-1 py-1 rounded text-[10.5px] font-bold border cursor-pointer"
                  style={{
                    backgroundColor: assessment.csvConvention === conv ? '#047857' : '#F8FAFC',
                    color: assessment.csvConvention === conv ? '#FFFFFF' : '#334155',
                    borderColor: assessment.csvConvention === conv ? '#047857' : '#CBD5E1',
                  }}
                >
                  {conv === 'endo_down' ? 'Endo Down (↓)' : 'Endo Up (↑)'}
                </button>
              ))}
            </div>

            <MatchVerdictCard match={csvMatch} label={assessment.predictive.sampleName} />
          </div>

          <div className="lg:col-span-8 space-y-3">
            <div data-m12-info="dsc_graph" className="rounded-xl border border-slate-300 p-4 space-y-2.5" style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold flex items-center gap-1.5">
                  <Activity className="w-4 h-4 text-emerald-600" /> {assessment.csvFileName || 'Measured DSC Thermogram'}
                </h3>
                <button
                  type="button"
                  onClick={() => downloadSvgAsPng('m12-csv-svg', `${assessment.csvFileName} — Measured DSC`, 'm12_measured_dsc.png')}
                  className="px-2.5 py-1 rounded text-[10.5px] font-mono flex items-center gap-1 cursor-pointer"
                  style={{ backgroundColor: '#0F172A', color: '#FFFFFF' }}
                >
                  <Download className="w-3.5 h-3.5" /> Download PNG
                </button>
              </div>
              {renderDscSvg(
                'm12-csv-svg',
                `Measured DSC (${assessment.csvFileName})`,
                csvBasePoints,
                assessment.csvConvention,
                csvEvents.map((e) => ({ tempC: e.peakC, label: e.eventType, color: e.color })),
                '#047857',
                preprocessOpts.baselineCorrection || preprocessOpts.smooth ? 'PREPROCESSED · MEASURED' : 'MEASURED / ANALYZED'
              )}
              <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px]">
                <span className="font-bold" style={{ color: '#334155' }}>Signal Pre-processing:</span>
                <button
                  type="button"
                  onClick={() => updatePreprocess({ baselineCorrection: !preprocessOpts.baselineCorrection })}
                  className="px-2.5 py-1 rounded border text-[10.5px] font-semibold cursor-pointer"
                  style={{
                    backgroundColor: preprocessOpts.baselineCorrection ? '#0F172A' : '#FFFFFF',
                    color: preprocessOpts.baselineCorrection ? '#FFFFFF' : '#0F172A',
                    borderColor: preprocessOpts.baselineCorrection ? '#0F172A' : '#CBD5E1',
                  }}
                >
                  Baseline Correction
                </button>
                <button
                  type="button"
                  onClick={() => updatePreprocess({ smooth: !preprocessOpts.smooth })}
                  className="px-2.5 py-1 rounded border text-[10.5px] font-semibold cursor-pointer"
                  style={{
                    backgroundColor: preprocessOpts.smooth ? '#0F172A' : '#FFFFFF',
                    color: preprocessOpts.smooth ? '#FFFFFF' : '#0F172A',
                    borderColor: preprocessOpts.smooth ? '#0F172A' : '#CBD5E1',
                  }}
                >
                  Savitzky–Golay Smooth
                </button>
                <button
                  type="button"
                  onClick={() => updatePreprocess({ firstDerivative: !preprocessOpts.firstDerivative })}
                  className="px-2.5 py-1 rounded border text-[10.5px] font-semibold cursor-pointer"
                  style={{
                    backgroundColor: preprocessOpts.firstDerivative ? '#7C3AED' : '#FFFFFF',
                    color: preprocessOpts.firstDerivative ? '#FFFFFF' : '#0F172A',
                    borderColor: preprocessOpts.firstDerivative ? '#7C3AED' : '#CBD5E1',
                  }}
                >
                  1st Derivative (dHF/dT)
                </button>
              </div>
              {preprocessOpts.firstDerivative && csvD1Points.length >= 5 && (
                <FirstDerivativeSvg id="m12-csv-d1-svg" title={`1st-Derivative Onset View — ${assessment.csvFileName}`} points={csvD1Points} />
              )}
            </div>
            <LibrarySearchCard hits={csvLibraryHits} sourceLabel={assessment.csvFileName || 'Uploaded CSV'} />
          </div>

          <div className="lg:col-span-12">
            <DetectedEventsTable events={csvEvents} title="Detected Thermal Events (CSV)" csvName="M12_Detected_DSC_Events.csv" />
          </div>
        </div>
      )}

      {/* TAB 3: IMAGE DIGITIZER */}
      {assessment.activeSection === 'image' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-4 space-y-3 rounded-xl border border-slate-300 p-4" style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}>
            <label className="block border-2 border-dashed border-slate-300 rounded-lg p-3 text-center cursor-pointer hover:border-purple-500" style={{ backgroundColor: '#F8FAFC' }}>
              <ImageIcon className="w-5 h-5 mx-auto mb-1 text-purple-600" />
              <div className="text-xs font-bold">Upload DSC Thermogram Image</div>
              <div className="text-[10px]" style={{ color: '#64748B' }}>PNG / JPG screenshot of DSC plot</div>
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  const reader = new FileReader();
                  reader.onload = () => {
                    const cfg = {
                      fileName: file.name,
                      dataUrl: String(reader.result || ''),
                      xStartC: assessment.imageConfig?.xStartC ?? 25,
                      xEndC: assessment.imageConfig?.xEndC ?? 350,
                      yMin: assessment.imageConfig?.yMin ?? -5,
                      yMax: assessment.imageConfig?.yMax ?? 5,
                      curvePolarity: assessment.imageConfig?.curvePolarity ?? 'dark',
                      sensitivity: assessment.imageConfig?.sensitivity ?? 6,
                    };
                    runImageExtraction(cfg);
                  };
                  reader.readAsDataURL(file);
                }}
              />
            </label>

            {imgMsg && <div className="text-[10.5px] px-2 py-1 rounded" style={{ backgroundColor: '#F1F5F9', color: '#334155' }}>{imgMsg}</div>}
            {imgBusy && <div className="text-xs font-mono" style={{ color: '#7C3AED' }}>Digitizing curve pixels…</div>}

            {assessment.imageConfig && (
              <div className="space-y-2 border-t border-slate-200 pt-2">
                <div className="grid grid-cols-2 gap-1.5 text-[10.5px]">
                  <label className="block">
                    <span className="font-semibold" style={{ color: '#475569' }}>T Start (°C)</span>
                    <input
                      type="number"
                      className="w-full px-1.5 py-1 rounded border border-slate-300 font-mono"
                      style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}
                      value={assessment.imageConfig.xStartC}
                      onChange={(e) => commit({ ...assessment, imageConfig: { ...assessment.imageConfig!, xStartC: Number(e.target.value) } })}
                    />
                  </label>
                  <label className="block">
                    <span className="font-semibold" style={{ color: '#475569' }}>T End (°C)</span>
                    <input
                      type="number"
                      className="w-full px-1.5 py-1 rounded border border-slate-300 font-mono"
                      style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}
                      value={assessment.imageConfig.xEndC}
                      onChange={(e) => commit({ ...assessment, imageConfig: { ...assessment.imageConfig!, xEndC: Number(e.target.value) } })}
                    />
                  </label>
                  <label className="block">
                    <span className="font-semibold" style={{ color: '#475569' }}>HF Min</span>
                    <input
                      type="number"
                      className="w-full px-1.5 py-1 rounded border border-slate-300 font-mono"
                      style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}
                      value={assessment.imageConfig.yMin}
                      onChange={(e) => commit({ ...assessment, imageConfig: { ...assessment.imageConfig!, yMin: Number(e.target.value) } })}
                    />
                  </label>
                  <label className="block">
                    <span className="font-semibold" style={{ color: '#475569' }}>HF Max</span>
                    <input
                      type="number"
                      className="w-full px-1.5 py-1 rounded border border-slate-300 font-mono"
                      style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}
                      value={assessment.imageConfig.yMax}
                      onChange={(e) => commit({ ...assessment, imageConfig: { ...assessment.imageConfig!, yMax: Number(e.target.value) } })}
                    />
                  </label>
                </div>
                <div className="flex gap-1.5">
                  {(['dark', 'colored'] as const).map((pol) => (
                    <button
                      key={pol}
                      type="button"
                      onClick={() => commit({ ...assessment, imageConfig: { ...assessment.imageConfig!, curvePolarity: pol } })}
                      className="flex-1 py-1 rounded text-[10.5px] font-bold border cursor-pointer"
                      style={{
                        backgroundColor: assessment.imageConfig!.curvePolarity === pol ? '#7C3AED' : '#F8FAFC',
                        color: assessment.imageConfig!.curvePolarity === pol ? '#FFFFFF' : '#334155',
                        borderColor: assessment.imageConfig!.curvePolarity === pol ? '#7C3AED' : '#CBD5E1',
                      }}
                    >
                      {pol === 'dark' ? 'Dark Curve' : 'Colored Curve'}
                    </button>
                  ))}
                </div>
                <div>
                  <div className="flex justify-between text-[10.5px] font-semibold">
                    <span style={{ color: '#475569' }}>Sensitivity</span>
                    <span className="font-mono">{assessment.imageConfig.sensitivity}/10</span>
                  </div>
                  <input
                    type="range"
                    min={1}
                    max={10}
                    step={1}
                    value={assessment.imageConfig.sensitivity}
                    onChange={(e) => commit({ ...assessment, imageConfig: { ...assessment.imageConfig!, sensitivity: Number(e.target.value) } })}
                    className="w-full"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => runImageExtraction(assessment.imageConfig!)}
                  className="w-full py-1.5 rounded text-xs font-semibold cursor-pointer"
                  style={{ backgroundColor: '#7C3AED', color: '#FFFFFF' }}
                >
                  Re-Extract Curve
                </button>
              </div>
            )}

            <MatchVerdictCard match={imgMatch} label={assessment.predictive.sampleName} />
          </div>

          <div className="lg:col-span-8 space-y-3">
            <div data-m12-info="dsc_graph" className="rounded-xl border border-slate-300 p-4 space-y-2.5" style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}>
              <h3 className="text-sm font-bold">Digitized DSC Thermogram ({assessment.imagePoints.length} pts)</h3>
              {assessment.imagePoints.length > 0 ? (
                renderDscSvg(
                  'm12-img-svg',
                  `Digitized DSC (${assessment.imageConfig?.fileName || 'Image'})`,
                  assessment.imagePoints,
                  'endo_down',
                  imgEvents.map((e) => ({ tempC: e.peakC, label: e.eventType, color: e.color })),
                  '#7C3AED',
                  'DIGITIZED FROM IMAGE'
                )
              ) : (
                <div className="h-44 rounded border border-dashed border-slate-300 flex items-center justify-center text-xs" style={{ color: '#64748B', backgroundColor: '#F8FAFC' }}>
                  Upload a DSC thermogram image on the left to extract the curve and run HQI search.
                </div>
              )}
            </div>
            {assessment.imagePoints.length > 0 && (
              <LibrarySearchCard hits={imgLibraryHits} sourceLabel={assessment.imageConfig?.fileName || 'Digitized Image'} />
            )}
          </div>

          {imgEvents.length > 0 && (
            <div className="lg:col-span-12">
              <DetectedEventsTable events={imgEvents} title="Detected Events (Digitized Image)" csvName="M12_Digitized_DSC_Events.csv" />
            </div>
          )}
        </div>
      )}

      {/* TAB 4: FORMULAS & GUIDELINE */}
      {assessment.activeSection === 'guide' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[
            { title: 'Enthalpy Integration (ΔH)', eq: 'ΔH (J/g) = ∫ [HF(t) − HF_base(t)] dt', desc: 'Area under the melting/crystallization peak normalized by sample mass (mg) and heating rate (°C/min).' },
            { title: '% Crystallinity (Xc)', eq: 'Xc (%) = [(ΔHm − ΔHc) / ΔHm°] × 100', desc: 'Ratio of measured fusion enthalpy (minus cold crystallization) to the 100% crystalline reference enthalpy ΔHm°.' },
            { title: 'Gordon–Taylor / Fox Tg', eq: '1 / Tg,mix ≈ Σ (w_i / Tg,i)  [K]', desc: 'Predicts the glass-transition temperature of miscible amorphous drug–polymer blends from weight fractions w_i.' },
            { title: 'van ’t Hoff Melting Depression', eq: 'Tm0 − Tm ≈ (R·Tm0² / ΔHf) · x_imp', desc: 'Lowered and broadened Tm signals impurity, amorphous mixing, eutectic formation, or excipient interaction.' },
            { title: 'USP ⟨891⟩ / ASTM E794 Onset', eq: 'Extrapolated onset = baseline ∩ inflection tangent', desc: 'Onset temperature is far less sensitive to sample mass and heating rate than peak maximum Tp.' },
            { title: 'HQI Library Similarity', eq: 'HQI = round(max(0, r_Pearson) × 1000)', desc: 'Compares any measured DSC curve against all 19 reference API/excipient thermograms on a 0–1000 scale.' },
          ].map((c) => (
            <div key={c.title} className="rounded-xl border border-slate-300 p-4 space-y-1.5" style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}>
              <div className="text-sm font-bold">{c.title}</div>
              <div className="font-mono text-xs px-2.5 py-1.5 rounded" style={{ backgroundColor: '#F1F5F9', color: '#0F172A' }}>{c.eq}</div>
              <div className="text-xs leading-relaxed" style={{ color: '#475569' }}>{c.desc}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
