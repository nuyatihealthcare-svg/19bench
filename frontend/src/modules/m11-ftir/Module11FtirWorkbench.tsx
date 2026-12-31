import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Image as ImageIcon,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import type { ExperimentLedger } from '../../types/experiment';
import type {
  FtirBandPrediction,
  FtirComponentSpectrum,
  FtirDetectedPeak,
  FtirInputMode,
  FtirLibraryHit,
  FtirMatchResult,
  FtirPoint,
  FtirPreprocessOptions,
  FtirSection,
  FtirYMode,
  Module11Assessment,
} from '../../types/module11';
import {
  compareFtirBands,
  createInitialModule11Assessment,
  detectFtirPeaks,
  EXCIPIENT_FTIR_PRESETS,
  IR_CORRELATION_TABLE,
  MIXTURE_COLORS,
  parseFtirCsvText,
  preprocessFtirSpectrum,
  runPredictiveFtir,
  searchFtirLibrary,
  subtractFtirComponent,
} from './ftirEngine';
import { digitizeFtirImage } from './ftirImageDigitizer';
import { M11InfoHoverLayer } from './M11InfoHover';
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
  const w = vb && vb.width > 0 ? vb.width : 540;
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

function downloadCsv(rows: Array<Array<string | number>>, filename: string) {
  const csv = rows.map((r) => r.join(',')).join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function renderFtirSvg(
  svgId: string,
  title: string,
  points: FtirPoint[],
  yMode: FtirYMode,
  highlights: Array<{ wn: number; label: string; color: string }>,
  lineColor: string,
  tagText: string,
  overlays?: FtirComponentSpectrum[]
) {
  const pL = 52;
  const pT = 30;
  const pW = 472;
  const pH = 192;
  const pB = pT + pH;
  const minWn = 400;
  const maxWn = 4000;
  // Standard FTIR axis: 4000 (left) -> 400 cm^-1 (right)
  const xFor = (wn: number) => pL + ((maxWn - Math.min(maxWn, Math.max(minWn, wn))) / (maxWn - minWn)) * pW;
  const ys = points.map((p) => p.y);
  const rawMax = ys.length ? Math.max(...ys) : yMode === 'transmittance' ? 100 : 1.5;
  const yMax = yMode === 'transmittance' ? 105 : Math.max(0.5, rawMax * 1.15);
  const yMin = yMode === 'transmittance' ? 0 : 0;
  const yFor = (y: number) => pB - ((Math.min(yMax, Math.max(yMin, y)) - yMin) / Math.max(1e-6, yMax - yMin)) * pH;

  const sorted = [...points].sort((a, b) => b.wn - a.wn);
  const pathD = sorted.map((p, i) => `${i === 0 ? 'M' : 'L'} ${xFor(p.wn).toFixed(1)} ${yFor(p.y).toFixed(1)}`).join(' ');
  const yTicks = yMode === 'transmittance' ? [0, 20, 40, 60, 80, 100] : [0, 0.25, 0.5, 0.75, 1].map((f) => Number((yMax * f).toFixed(2)));
  const xTicks = [4000, 3500, 3000, 2500, 2000, 1500, 1000, 500];

  return (
    <svg id={svgId} viewBox="0 0 540 272" className="w-full h-auto block rounded border border-slate-200" style={{ backgroundColor: '#FFFFFF' }}>
      <rect x="0" y="0" width="540" height="272" fill="#FFFFFF" />
      <text x="288" y="18" textAnchor="middle" fontSize="11" fontWeight="bold" fill="#0F172A" fontFamily="system-ui, sans-serif">
        {title}
      </text>

      {/* Functional-group highlight bands */}
      {highlights.slice(0, 14).map((h, i) => {
        const xx = xFor(h.wn);
        return (
          <g key={`hl-${i}`}>
            <rect x={xx - 5} y={pT} width="10" height={pH} fill={h.color} opacity="0.11" />
            <line x1={xx} y1={pT} x2={xx} y2={pB} stroke={h.color} strokeWidth="0.9" strokeDasharray="3,2" opacity="0.7" />
            <text
              x={xx}
              y={pT + 10 + (i % 3) * 9}
              textAnchor="middle"
              fontSize="6.3"
              fontWeight="bold"
              fill={h.color}
              fontFamily="ui-monospace, monospace"
            >
              {Math.round(h.wn)}
            </text>
          </g>
        );
      })}

      {/* Fingerprint divider line (1500 cm^-1) */}
      <line x1={xFor(1500)} y1={pT} x2={xFor(1500)} y2={pB} stroke="#94A3B8" strokeWidth="1" strokeDasharray="5,4" />
      <text x={xFor(1500) + 4} y={pB - 6} fontSize="7" fill="#64748B" fontFamily="system-ui, sans-serif">
        Fingerprint (&lt;1500 cm⁻¹)
      </text>

      <rect x={pL} y={pT} width={pW} height={pH} fill="none" stroke="#0F172A" strokeWidth="1.2" />

      {yTicks.map((yt) => (
        <g key={yt}>
          <line x1={pL} y1={yFor(yt)} x2={pL + pW} y2={yFor(yt)} stroke="#E2E8F0" strokeWidth="0.7" strokeDasharray="3,3" />
          <text x={pL - 6} y={yFor(yt) + 3} textAnchor="end" fontSize="8.8" fill="#0F172A" fontFamily="ui-monospace, monospace">
            {yMode === 'transmittance' ? `${yt}%` : yt.toFixed(2)}
          </text>
        </g>
      ))}
      {xTicks.map((xt) => (
        <g key={xt}>
          <line x1={xFor(xt)} y1={pB} x2={xFor(xt)} y2={pB + 4} stroke="#0F172A" strokeWidth="1.1" />
          <text x={xFor(xt)} y={pB + 15} textAnchor="middle" fontSize="8.8" fill="#0F172A" fontFamily="ui-monospace, monospace">
            {xt}
          </text>
        </g>
      ))}

      {/* Optional individual mixture component dashed overlays */}
      {overlays && overlays.length > 1 && overlays.map((ov) => {
        const od = [...ov.spectrum].sort((a, b) => b.wn - a.wn).map((p, i) => `${i === 0 ? 'M' : 'L'} ${xFor(p.wn).toFixed(1)} ${yFor(p.y).toFixed(1)}`).join(' ');
        return (
          <path key={ov.id} d={od} fill="none" stroke={ov.color} strokeWidth="1.15" strokeDasharray="4,3" opacity="0.65">
            <title>{ov.sampleName} ({ov.weightPct}% w/w)</title>
          </path>
        );
      })}

      {pathD && <path d={pathD} fill="none" stroke={lineColor} strokeWidth="1.9" strokeLinejoin="round" />}

      <text x={pL + 8} y={pB - 6} fontSize="7.5" fontWeight="bold" fill={lineColor} opacity="0.85" fontFamily="ui-monospace, monospace">
        {tagText}
      </text>
      <text x={pL + pW / 2} y="257" textAnchor="middle" fontSize="10.2" fontWeight="bold" fill="#0F172A" fontFamily="system-ui, sans-serif">
        Wavenumber (cm⁻¹)
      </text>
      <text transform={`translate(15 ${pT + pH / 2}) rotate(-90)`} textAnchor="middle" fontSize="10.2" fontWeight="bold" fill="#0F172A" fontFamily="system-ui, sans-serif">
        {yMode === 'transmittance' ? 'Transmittance (%T)' : 'Absorbance (AU)'}
      </text>
    </svg>
  );
}

function MatchVerdictCard({ match, label }: { match: FtirMatchResult; label: string }) {
  const badge =
    match.verdict === 'EXACT_MATCH'
      ? { bg: '#DCFCE7', text: '#166534', border: '#86EFAC', tag: `EXACT MATCH (${match.matchPct}%)` }
      : match.verdict === 'STRONG_MATCH'
        ? { bg: '#DCFCE7', text: '#166534', border: '#86EFAC', tag: `STRONG MATCH (${match.matchPct}%)` }
        : match.verdict === 'PARTIAL_MATCH'
          ? { bg: '#FEF3C7', text: '#92400E', border: '#FCD34D', tag: `PARTIAL MATCH (${match.matchPct}%)` }
          : match.verdict === 'LOW_MATCH'
            ? { bg: '#FEE2E2', text: '#991B1B', border: '#FCA5A5', tag: `LOW MATCH (${match.matchPct}%)` }
            : { bg: '#F1F5F9', text: '#334155', border: '#CBD5E1', tag: 'NO DATA' };
  return (
    <div
      data-m11-info="match_verdict"
      className="rounded-lg border px-3.5 py-2.5 text-[11px] space-y-1.5"
      style={{ backgroundColor: '#F8FAFC', borderColor: badge.border, color: '#0F172A' }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <strong>Exact Match vs. Predicted ({label}):</strong>
        <span className="px-2 py-0.5 rounded font-mono text-[10px] font-bold" style={{ backgroundColor: badge.bg, color: badge.text }}>
          {badge.tag}
        </span>
      </div>
      <p style={{ color: '#1E293B' }}>{match.summary}</p>
      {match.matchedPairs.length > 0 && (
        <div className="text-[10.5px] font-mono" style={{ color: '#166534' }}>
          <strong>Matched:</strong>{' '}
          {match.matchedPairs.slice(0, 6).map((m) => `${m.group} (${m.measWn} vs ${m.predWn}, Δ${m.deltaWn >= 0 ? '+' : ''}${m.deltaWn})`).join(' · ')}
        </div>
      )}
      {match.missingBands.length > 0 && (
        <div className="text-[10.5px]" style={{ color: '#92400E' }}>
          <strong>Missing expected:</strong> {match.missingBands.slice(0, 5).map((m) => `${m.group} (~${m.predWn} cm⁻¹)`).join(', ')}
        </div>
      )}
    </div>
  );
}

function PeaksTable({
  peaks,
  onDownload,
  title,
}: {
  peaks: FtirDetectedPeak[];
  onDownload: () => void;
  title: string;
}) {
  return (
    <div className="m7-white-box rounded-xl border border-slate-300 p-4 space-y-2.5" style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-bold" style={{ color: '#0F172A' }}>{title} ({peaks.length})</h3>
        <button
          type="button"
          onClick={onDownload}
          className="px-2.5 py-1 rounded text-[10.5px] font-mono font-semibold flex items-center gap-1 cursor-pointer"
          style={{ backgroundColor: '#0F172A', color: '#FFFFFF' }}
        >
          <Download className="w-3.5 h-3.5" /> Download Table (CSV)
        </button>
      </div>
      <div className="overflow-x-auto border border-slate-300 rounded">
        <table className="w-full text-[11px]">
          <thead style={{ backgroundColor: '#1E293B', color: '#FFFFFF' }}>
            <tr>
              <th className="px-2 py-1.5 text-right">cm⁻¹</th>
              <th className="px-2 py-1.5 text-center">Int.</th>
              <th className="px-2 py-1.5 text-left">Functional Group</th>
              <th className="px-2 py-1.5 text-left">Vibration Type</th>
              <th className="px-2 py-1.5 text-left">Behavior Description</th>
            </tr>
          </thead>
          <tbody>
            {peaks.map((pk) => (
              <tr key={pk.id} className="border-t border-slate-200" style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}>
                <td className="px-2 py-1 text-right font-mono font-bold whitespace-nowrap">
                  <span className="inline-block w-2 h-2 rounded-full mr-1" style={{ backgroundColor: pk.color }} />
                  {pk.wavenumber}
                </td>
                <td className="px-2 py-1 text-center font-mono">{pk.intensityLabel}</td>
                <td className="px-2 py-1 font-semibold whitespace-nowrap">{pk.matchedGroup}</td>
                <td className="px-2 py-1 whitespace-nowrap" style={{ color: '#334155' }}>{pk.vibrationType}</td>
                <td className="px-2 py-1 text-[10.5px]" style={{ color: '#475569' }}>{pk.behavior}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function LibrarySearchCard({ hits, sourceLabel }: { hits: FtirLibraryHit[]; sourceLabel: string }) {
  if (!hits.length) return null;
  const tierColor = (tier: FtirLibraryHit['tier']) =>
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
        <div className="text-xs font-bold" style={{ color: '#0F172A' }}>
          HQI Spectral Library Search (19 References)
        </div>
        <span className="text-[10px] font-mono px-2 py-0.5 rounded" style={{ backgroundColor: '#F1F5F9', color: '#334155' }}>
          {sourceLabel} · Pearson r × 1000
        </span>
      </div>
      <div className="space-y-1.5">
        {hits.map((h, i) => {
          const st = tierColor(h.tier);
          return (
            <div key={`${h.name}-${i}`} className="flex items-center gap-2 text-[11px]">
              <span className="w-4 font-mono font-bold text-right" style={{ color: '#64748B' }}>
                {i + 1}.
              </span>
              <span className="w-36 truncate font-semibold" style={{ color: '#0F172A' }}>
                {h.name}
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
              <span className="w-16 text-right font-mono font-bold" style={{ color: '#0F172A' }}>
                {h.hqi}/1000
              </span>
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

function SecondDerivativeSvg({ id, title, points }: { id: string; title: string; points: FtirPoint[] }) {
  const W = 760;
  const H = 220;
  const padL = 56;
  const padR = 20;
  const padT = 32;
  const padB = 34;
  const pw = W - padL - padR;
  const ph = H - padT - padB;
  const vals = points.map((p) => p.y);
  const maxAbs = Math.max(1e-4, ...vals.map((v) => Math.abs(v)));
  const xFor = (wn: number) => padL + ((4000 - Math.max(400, Math.min(4000, wn))) / 3600) * pw;
  const yFor = (v: number) => padT + ph / 2 - (v / maxAbs) * (ph * 0.44);
  const pathD = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'}${xFor(p.wn).toFixed(1)},${yFor(p.y).toFixed(1)}`)
    .join(' ');
  const ticks = [4000, 3500, 3000, 2500, 2000, 1500, 1000, 500];

  return (
    <svg id={id} viewBox={`0 0 ${W} ${H}`} className="w-full h-auto rounded border border-slate-200" style={{ backgroundColor: '#FFFFFF' }}>
      <rect x="0" y="0" width={W} height={H} fill="#FFFFFF" />
      <text x={padL} y="20" fontSize="11.5" fontWeight="700" fill="#0F172A">{title}</text>
      <text x={W - padR} y="20" textAnchor="end" fontSize="9.5" fontFamily="monospace" fill="#475569">d²y / dν² (Savitzky–Golay 5-pt)</text>
      <line x1={padL} y1={padT + ph / 2} x2={W - padR} y2={padT + ph / 2} stroke="#94A3B8" strokeDasharray="4,3" strokeWidth="1" />
      <rect x={padL} y={padT} width={pw} height={ph} fill="none" stroke="#CBD5E1" strokeWidth="1" />
      {ticks.map((t) => (
        <g key={t}>
          <line x1={xFor(t)} y1={padT} x2={xFor(t)} y2={padT + ph} stroke="#F1F5F9" strokeWidth="1" />
          <text x={xFor(t)} y={padT + ph + 14} textAnchor="middle" fontSize="9.5" fontFamily="monospace" fill="#334155">{t}</text>
        </g>
      ))}
      <text x={padL + pw / 2} y={H - 5} textAnchor="middle" fontSize="10" fontWeight="600" fill="#0F172A">Wavenumber (cm⁻¹)</text>
      <text x={14} y={padT + ph / 2} transform={`rotate(-90,14,${padT + ph / 2})`} textAnchor="middle" fontSize="9.5" fontWeight="600" fill="#0F172A">2nd Deriv.</text>
      <path d={pathD} fill="none" stroke="#7C3AED" strokeWidth="1.6" />
    </svg>
  );
}

export const Module11FtirWorkbench: React.FC<Props> = ({ ledger, updateLedger }) => {
  const assessment = useMemo<Module11Assessment>(
    () => ledger.module11_assessment ?? createInitialModule11Assessment(ledger),
    [ledger]
  );

  const [lookupBusy, setLookupBusy] = useState(false);
  const [lookupMsg, setLookupMsg] = useState<string | null>(null);
  const [pasteCsv, setPasteCsv] = useState('');
  const [imgBusy, setImgBusy] = useState(false);
  const [imgMsg, setImgMsg] = useState<string | null>(null);
  const [subCompId, setSubCompId] = useState<string>('');
  const [subScale, setSubScale] = useState<number>(0.5);

  const commit = (next: Module11Assessment) => {
    const stamped = { ...next, updatedAt: new Date().toISOString() };
    updateLedger((prev) => ({
      ...prev,
      module11_assessment: stamped,
      m11: {
        fileName: stamped.csvFileName || prev.m11.fileName,
        points: stamped.csvPoints.length
          ? stamped.csvPoints.map((p) => ({ x: p.wn, y: p.y }))
          : prev.m11.points,
        minProminence: stamped.minProminence,
      },
    }));
  };

  const setSection = (activeSection: FtirSection) => commit({ ...assessment, activeSection });
  const updatePred = (patch: Partial<Module11Assessment['predictive']>) =>
    commit({ ...assessment, predictive: { ...assessment.predictive, ...patch } });

  const preprocessOpts: FtirPreprocessOptions = assessment.preprocess ?? {
    baselineCorrection: false,
    smooth: false,
    secondDerivative: false,
  };
  const updatePreprocess = (patch: Partial<FtirPreprocessOptions>) =>
    commit({ ...assessment, preprocess: { ...preprocessOpts, ...patch } });

  const pred = useMemo(() => runPredictiveFtir(assessment.predictive), [assessment.predictive]);

  const activeSubId =
    subCompId && pred.componentSpectra.some((c) => c.id === subCompId)
      ? subCompId
      : pred.componentSpectra[1]?.id || '';
  const diffResult = useMemo(
    () =>
      pred.isMixture && activeSubId
        ? subtractFtirComponent(pred, activeSubId, subScale, assessment.predictive.yMode, assessment.predictive.components)
        : null,
    [pred, activeSubId, subScale, assessment.predictive.yMode, assessment.predictive.components]
  );

  // Apply baseline correction & smoothing before peak detection / matching / HQI search
  const csvBasePoints = useMemo(
    () =>
      preprocessFtirSpectrum(assessment.csvPoints, assessment.csvYMode, {
        baselineCorrection: preprocessOpts.baselineCorrection,
        smooth: preprocessOpts.smooth,
        secondDerivative: false,
      }),
    [assessment.csvPoints, assessment.csvYMode, preprocessOpts.baselineCorrection, preprocessOpts.smooth]
  );
  const csvDisplayPoints = useMemo(
    () =>
      preprocessOpts.secondDerivative
        ? preprocessFtirSpectrum(csvBasePoints, assessment.csvYMode, {
            baselineCorrection: false,
            smooth: false,
            secondDerivative: true,
          })
        : csvBasePoints,
    [csvBasePoints, assessment.csvYMode, preprocessOpts.secondDerivative]
  );
  const csvPeaks = useMemo(
    () => detectFtirPeaks(csvBasePoints, assessment.csvYMode, assessment.minProminence),
    [csvBasePoints, assessment.csvYMode, assessment.minProminence]
  );
  const csvMatch = useMemo(() => compareFtirBands(pred.bands, csvPeaks, 45), [pred.bands, csvPeaks]);
  const csvLibraryHits = useMemo(
    () => searchFtirLibrary(csvBasePoints, assessment.csvYMode, 5),
    [csvBasePoints, assessment.csvYMode]
  );

  const imgPeaks = useMemo(
    () => detectFtirPeaks(assessment.imagePoints, 'transmittance', Math.max(4, assessment.minProminence * 0.7)),
    [assessment.imagePoints, assessment.minProminence]
  );
  const imgMatch = useMemo(() => compareFtirBands(pred.bands, imgPeaks, 55), [pred.bands, imgPeaks]);
  const imgLibraryHits = useMemo(
    () => searchFtirLibrary(assessment.imagePoints, 'transmittance', 5),
    [assessment.imagePoints]
  );

  const m2Mols = ledger.module2_molecules || [];
  const inputMode: FtirInputMode = assessment.predictive.inputMode ?? 'name';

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
          setLookupMsg(`Offline SMILES parse: MW ${parsed.mw.toFixed(2)} g/mol (${parsed.formula}).`);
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
          setLookupMsg(`Offline SMILES parse: MW ${parsed.mw.toFixed(2)} g/mol (${parsed.formula}).`);
        }
      } else {
        setLookupMsg('PubChem unreachable — switch to By SMILES (Novel).');
      }
    } finally {
      setLookupBusy(false);
    }
  };

  const runImageExtraction = async (cfg: NonNullable<Module11Assessment['imageConfig']>) => {
    setImgBusy(true);
    setImgMsg(null);
    try {
      const res = await digitizeFtirImage(cfg);
      commit({ ...assessment, imageConfig: cfg, imagePoints: res.points });
      setImgMsg(res.confidenceNote);
    } catch (err) {
      setImgMsg(err instanceof Error ? err.message : 'Image digitization failed.');
    } finally {
      setImgBusy(false);
    }
  };

  const exportPredictedBandsCsv = (bands: FtirBandPrediction[]) => {
    downloadCsv(
      [
        ['Band_ID', 'Wavenumber_cm-1', 'Source_Component', 'Weight_Pct', 'Range_cm-1', 'Functional_Group', 'Vibration_Type', 'Intensity', 'Physical_Behavior'],
        ...bands.map((b) => [
          b.id,
          b.wavenumber,
          `"${(b.sourceComponent || assessment.predictive.sampleName).replace(/"/g, '""')}"`,
          b.weightFractionPct ?? 100,
          b.rangeLabel,
          `"${b.group}"`,
          `"${b.vibrationType}"`,
          b.intensity,
          `"${b.behavior.replace(/"/g, '""')}"`,
        ]),
      ],
      `M11_Predicted_FTIR_${pred.isMixture ? 'Mixture' : assessment.predictive.sampleName.replace(/\s+/g, '_')}.csv`
    );
  };

  const exportDetectedPeaksCsv = (peaks: FtirDetectedPeak[], prefix: string) => {
    downloadCsv(
      [
        ['Peak_ID', 'Wavenumber_cm-1', 'Value', 'Prominence', 'Intensity', 'Region', 'Functional_Group', 'Vibration_Type', 'Behavior'],
        ...peaks.map((p) => [p.id, p.wavenumber, p.value, p.prominence, p.intensityLabel, `"${p.region}"`, `"${p.matchedGroup}"`, `"${p.vibrationType}"`, `"${p.behavior.replace(/"/g, '""')}"`]),
      ],
      `${prefix}_Peaks.csv`
    );
  };

  return (
    <div className="space-y-4">
      <M11InfoHoverLayer enabled={true} />

      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-[#0C131A] border border-slate-800 rounded-xl px-4 py-3">
        <div className="flex items-center gap-3">
          <span className="px-2 py-0.5 rounded bg-sky-500/20 border border-sky-400/40 text-sky-300 font-mono text-xs font-bold">
            11/19
          </span>
          <div>
            <h2 className="text-sm sm:text-base font-bold text-white">
              FTIR Vibrational Predictor, CSV &amp; Vision-ML Image Analyzer
            </h2>
            <p className="text-[11px] text-slate-400">
              Predict 4000 → 400 cm⁻¹ IR spectra, upload wet-lab CSVs, or digitize any FTIR image with 1-to-1 functional-group matching
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {([
            { id: 'predictive', label: '1. Predictive FTIR', bg: '#F59E0B', info: 'sec1_tab' },
            { id: 'csv', label: '2. CSV Upload & Match', bg: '#10B981', info: 'sec2_tab' },
            { id: 'image', label: '3. Image Digitizer', bg: '#8B5CF6', info: 'sec3_tab' },
            { id: 'guide', label: '4. Formula & IR Table', bg: '#38BDF8', info: 'sec4_tab' },
          ] as const).map((t) => (
            <button
              key={t.id}
              type="button"
              data-m11-info={t.info}
              onClick={() => setSection(t.id)}
              className="px-2.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer border inline-flex items-center gap-1"
              style={
                assessment.activeSection === t.id
                  ? { backgroundColor: t.bg, color: t.id === 'image' ? '#FFFFFF' : '#0F172A', borderColor: t.bg }
                  : { backgroundColor: '#0F172A', color: '#CBD5E1', borderColor: '#334155' }
              }
            >
              {t.id === 'image' && <ImageIcon className="w-3.5 h-3.5" />}
              {t.id === 'csv' && <FileSpreadsheet className="w-3.5 h-3.5" />}
              {t.id === 'guide' && <BookOpen className="w-3.5 h-3.5" />}
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* SECTION 1: PREDICTIVE FTIR */}
      {assessment.activeSection === 'predictive' && (
        <div className="space-y-4">
          <div className="rounded-xl border px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs" style={{ backgroundColor: '#FFFBEB', borderColor: '#F59E0B', color: '#78350F' }}>
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" style={{ color: '#B45309' }} />
              <span><strong>ESTIMATED / SIMULATED — Vibrational Prediction.</strong> {pred.uncertaintyNote}</span>
            </div>
            <span className="px-2 py-0.5 rounded font-mono text-[10px] font-bold" style={{ backgroundColor: '#F59E0B', color: '#0F172A' }}>
              ESTIMATED / SIMULATED
            </span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-4 m7-white-box rounded-xl border border-slate-300 p-4 space-y-3" style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}>
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold flex items-center gap-1.5" style={{ color: '#0F172A' }}>
                  <Sparkles className="w-4 h-4 text-amber-600" /> Sample Input
                </h3>
                <span className="text-[9.5px] font-mono px-2 py-0.5 rounded" style={{ backgroundColor: pred.method === 'REFERENCE_ANCHOR' ? '#DCFCE7' : '#FEF3C7', color: pred.method === 'REFERENCE_ANCHOR' ? '#166534' : '#92400E' }}>
                  {pred.method === 'REFERENCE_ANCHOR' ? 'Reference IR' : 'SMILES Heuristic'}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-1 p-1 rounded-lg border border-slate-300" style={{ backgroundColor: '#F1F5F9' }}>
                {([
                  { id: 'name', label: 'By Name' },
                  { id: 'smiles', label: 'By SMILES' },
                  { id: 'm2', label: `M2 (${m2Mols.length})` },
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
                    placeholder="Curcumin, Aspirin, Paracetamol…"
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
                      <option key={m.mol_id} value={m.mol_id}>{m.mol_id} — {m.identity?.common_name || 'Ligand'}</option>
                    ))}
                  </select>
                ) : (
                  <div className="text-[11px] rounded border px-3 py-2" style={{ backgroundColor: '#FFFBEB', borderColor: '#F59E0B', color: '#78350F' }}>
                    No Module 2 ligands saved yet. Use <strong>By Name</strong> or <strong>By SMILES</strong>.
                  </div>
                )
              )}

              {lookupMsg && (
                <p className="text-[10.5px] font-mono rounded border px-2 py-1" style={{ backgroundColor: '#F0F9FF', borderColor: '#BAE6FD', color: '#075985' }}>
                  {lookupMsg}
                </p>
              )}

              {/* Sample Mixture Builder (+ Add Samples) */}
              <div className="space-y-2 pt-2 border-t border-slate-200">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[11px] font-bold" style={{ color: '#0F172A' }}>
                    Sample Mixture ({(assessment.predictive.components || []).length || 1} active)
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const existing = assessment.predictive.components || [];
                      const nextList =
                        existing.length === 0
                          ? [
                              {
                                id: 'S-1',
                                sampleName: assessment.predictive.sampleName || 'API',
                                canonicalSmiles: assessment.predictive.canonicalSmiles,
                                mw: assessment.predictive.mw,
                                molecularFormula: assessment.predictive.molecularFormula,
                                ratio: 1,
                                color: MIXTURE_COLORS[0],
                                enabled: true,
                              },
                            ]
                          : existing;
                      const nextIdx = nextList.length + 1;
                      updatePred({
                        components: [
                          ...nextList,
                          {
                            id: `S-${nextIdx}`,
                            sampleName: `Sample ${nextIdx}`,
                            canonicalSmiles: '',
                            mw: 250,
                            ratio: 1,
                            color: MIXTURE_COLORS[(nextIdx - 1) % MIXTURE_COLORS.length],
                            enabled: true,
                          },
                        ],
                        showComponentOverlays: true,
                      });
                    }}
                    className="px-2 py-1 rounded text-[10px] font-semibold flex items-center gap-1 cursor-pointer"
                    style={{ backgroundColor: '#0F172A', color: '#FFFFFF' }}
                  >
                    <Plus className="w-3 h-3" /> Add Sample
                  </button>
                </div>

                {/* 1-Click Add Current Primary or Common Excipient Preset */}
                <div className="flex gap-1.5">
                  <select
                    className="flex-1 text-[10.5px] rounded border border-slate-300 px-2 py-1"
                    style={{ backgroundColor: '#F8FAFC', color: '#0F172A' }}
                    defaultValue=""
                    onChange={(e) => {
                      const key = e.target.value;
                      if (!key) return;
                      const exc = EXCIPIENT_FTIR_PRESETS.find((x) => x.key === key);
                      if (!exc) return;
                      const existing = assessment.predictive.components || [];
                      const base =
                        existing.length === 0
                          ? [
                              {
                                id: 'S-1',
                                sampleName: assessment.predictive.sampleName || 'API',
                                canonicalSmiles: assessment.predictive.canonicalSmiles,
                                mw: assessment.predictive.mw,
                                molecularFormula: assessment.predictive.molecularFormula,
                                ratio: 1,
                                color: MIXTURE_COLORS[0],
                                enabled: true,
                              },
                            ]
                          : existing;
                      const idx = base.length;
                      updatePred({
                        components: [
                          ...base,
                          {
                            id: `S-${idx + 1}`,
                            sampleName: exc.label,
                            canonicalSmiles: exc.smiles,
                            mw: exc.mw,
                            molecularFormula: exc.formula,
                            ratio: 1,
                            color: MIXTURE_COLORS[idx % MIXTURE_COLORS.length],
                            enabled: true,
                          },
                        ],
                        showComponentOverlays: true,
                      });
                      e.target.value = '';
                    }}
                  >
                    <option value="">+ Add Excipient Preset…</option>
                    {EXCIPIENT_FTIR_PRESETS.map((ex) => (
                      <option key={ex.key} value={ex.key}>
                        {ex.label}
                      </option>
                    ))}
                  </select>
                  {(assessment.predictive.components || []).length > 0 && (
                    <button
                      type="button"
                      onClick={() => updatePred({ components: [], showComponentOverlays: false })}
                      className="px-2 py-1 rounded text-[10px] border border-slate-300 cursor-pointer shrink-0"
                      style={{ backgroundColor: '#FFFFFF', color: '#64748B' }}
                    >
                      Single Mode
                    </button>
                  )}
                </div>

                {/* Active Mixture Rows */}
                {(assessment.predictive.components || []).length > 0 && (
                  <div className="space-y-1.5 max-h-56 overflow-y-auto pr-0.5">
                    {(assessment.predictive.components || []).map((comp, cIdx) => {
                      const spec = pred.componentSpectra.find((cs) => cs.id === comp.id);
                      return (
                        <div
                          key={comp.id}
                          className="rounded-lg border p-2 space-y-1 text-[10.5px]"
                          style={{ backgroundColor: '#F8FAFC', borderColor: comp.enabled ? comp.color : '#CBD5E1', opacity: comp.enabled ? 1 : 0.6 }}
                        >
                          <div className="flex items-center gap-1.5">
                            <input
                              type="checkbox"
                              checked={comp.enabled}
                              onChange={(e) => {
                                const next = [...(assessment.predictive.components || [])];
                                next[cIdx] = { ...next[cIdx], enabled: e.target.checked };
                                updatePred({ components: next });
                              }}
                            />
                            <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: comp.color }} />
                            <input
                              type="text"
                              className="flex-1 min-w-0 px-1.5 py-0.5 rounded border border-slate-300 text-[10.5px] font-semibold"
                              style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}
                              value={comp.sampleName}
                              onChange={(e) => {
                                const next = [...(assessment.predictive.components || [])];
                                next[cIdx] = { ...next[cIdx], sampleName: e.target.value };
                                updatePred({ components: next });
                              }}
                              placeholder="Sample / API / Excipient"
                            />
                            <input
                              type="number"
                              min="0.1"
                              step="0.5"
                              title="Mass / part ratio"
                              className="w-12 px-1 py-0.5 rounded border border-slate-300 text-right font-mono text-[10.5px]"
                              style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}
                              value={comp.ratio}
                              onChange={(e) => {
                                const next = [...(assessment.predictive.components || [])];
                                next[cIdx] = { ...next[cIdx], ratio: Math.max(0.1, Number(e.target.value) || 0.1) };
                                updatePred({ components: next });
                              }}
                            />
                            <span className="font-mono text-[9.5px] w-10 text-right shrink-0" style={{ color: '#475569' }}>
                              {spec ? `${spec.weightPct}%` : '—'}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                const next = (assessment.predictive.components || []).filter((c) => c.id !== comp.id);
                                updatePred({ components: next });
                              }}
                              className="text-rose-600 cursor-pointer shrink-0"
                              aria-label="Remove sample"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          <input
                            type="text"
                            className="w-full px-1.5 py-0.5 rounded border border-slate-200 font-mono text-[9.5px]"
                            style={{ backgroundColor: '#FFFFFF', color: '#334155' }}
                            value={comp.canonicalSmiles}
                            onChange={(e) => {
                              const next = [...(assessment.predictive.components || [])];
                              next[cIdx] = { ...next[cIdx], canonicalSmiles: e.target.value };
                              updatePred({ components: next });
                            }}
                            placeholder="Optional canonical SMILES (for novel samples)"
                          />
                        </div>
                      );
                    })}
                    <label className="inline-flex items-center gap-1.5 text-[10.5px] cursor-pointer pt-0.5" style={{ color: '#334155' }}>
                      <input
                        type="checkbox"
                        checked={Boolean(assessment.predictive.showComponentOverlays)}
                        onChange={(e) => updatePred({ showComponentOverlays: e.target.checked })}
                      />
                      Show individual component dashed overlays on graph
                    </label>
                  </div>
                )}
              </div>

              <div className="space-y-1">
                <label className="block text-[11px] font-semibold" style={{ color: '#334155' }}>Y-Axis Display Mode</label>
                <div className="grid grid-cols-2 gap-1.5">
                  {(['transmittance', 'absorbance'] as const).map((ym) => (
                    <button
                      key={ym}
                      type="button"
                      onClick={() => updatePred({ yMode: ym })}
                      className="py-1.5 rounded text-xs font-semibold border cursor-pointer"
                      style={assessment.predictive.yMode === ym ? { backgroundColor: '#0284C7', color: '#FFFFFF', borderColor: '#0284C7' } : { backgroundColor: '#F8FAFC', color: '#334155', borderColor: '#CBD5E1' }}
                    >
                      {ym === 'transmittance' ? '% Transmittance' : 'Absorbance (AU)'}
                    </button>
                  ))}
                </div>
              </div>

              <div className="text-[11px] rounded border px-3 py-2 leading-relaxed" style={{ backgroundColor: '#F8FAFC', borderColor: '#CBD5E1', color: '#0F172A' }}>
                <strong>Summary:</strong> {pred.summary}
              </div>
            </div>

            <div className="lg:col-span-8 space-y-4">
              <div data-m11-info="ftir_graph" className="m7-white-box rounded-xl border border-slate-300 p-4 space-y-2.5" style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-bold flex items-center gap-1.5" style={{ color: '#0F172A' }}>
                    <Activity className="w-4 h-4 text-amber-600" /> {pred.isMixture ? 'Predicted Mixture FTIR (Beer–Lambert Superposition)' : 'Predicted FTIR Spectrum — Functional Groups Highlighted'}
                  </h3>
                  <button
                    type="button"
                    onClick={() => downloadSvgAsPng('m11-pred-svg', `${pred.isMixture ? 'Mixture' : assessment.predictive.sampleName} — Predicted FTIR`, `m11_pred_ftir_${pred.isMixture ? 'mixture' : assessment.predictive.sampleName.replace(/\s+/g, '_')}.png`)}
                    className="px-2.5 py-1 rounded text-[10.5px] font-mono flex items-center gap-1 cursor-pointer"
                    style={{ backgroundColor: '#0F172A', color: '#FFFFFF' }}
                  >
                    <Download className="w-3.5 h-3.5" /> Download PNG
                  </button>
                </div>

                {renderFtirSvg(
                  'm11-pred-svg',
                  pred.isMixture
                    ? `Mixture FTIR — ${pred.componentSpectra.length} Samples (4000–400 cm⁻¹)`
                    : `${assessment.predictive.sampleName} — Predicted FTIR (4000–400 cm⁻¹)`,
                  pred.spectrum,
                  assessment.predictive.yMode,
                  pred.bands.map((b) => ({ wn: b.wavenumber, label: b.group, color: b.color })),
                  pred.isMixture ? '#0F172A' : '#D97706',
                  pred.isMixture ? 'ESTIMATED MIXTURE · Σ wᵢAᵢ' : 'ESTIMATED / SIMULATED',
                  assessment.predictive.showComponentOverlays ? pred.componentSpectra : undefined
                )}

                {pred.isMixture && (
                  <div className="flex flex-wrap gap-2 text-[10.5px] font-mono">
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-slate-300" style={{ backgroundColor: '#F1F5F9', color: '#0F172A' }}>
                      <span className="w-3 h-0.5 inline-block" style={{ backgroundColor: '#0F172A' }} />
                      Combined Mixture
                    </span>
                    {pred.componentSpectra.map((cs) => (
                      <span key={cs.id} className="inline-flex items-center gap-1 px-2 py-0.5 rounded border" style={{ backgroundColor: '#FFFFFF', borderColor: cs.color, color: '#0F172A' }}>
                        <span className="w-2.5 h-2.5 rounded-full inline-block" style={{ backgroundColor: cs.color }} />
                        {cs.sampleName} ({cs.weightPct}%)
                      </span>
                    ))}
                  </div>
                )}

                {pred.overlapAlerts.length > 0 && (
                  <div className="rounded-lg border px-3 py-2 text-[11px] space-y-1" style={{ backgroundColor: '#FFFBEB', borderColor: '#F59E0B', color: '#78350F' }}>
                    <div className="font-bold">Band Overlap &amp; Interaction Watchlist ({pred.overlapAlerts.length})</div>
                    {pred.overlapAlerts.map((al, i) => (
                      <div key={i} className="text-[10.5px]">
                        • <strong>~{al.avgWavenumber} cm⁻¹:</strong> {al.components.join(' & ')} ({al.groups.join(' vs ')}) — inspect for H-bonding shifts or broadening.
                      </div>
                    ))}
                  </div>
                )}

                {pred.isMixture && pred.componentSpectra.length >= 2 && diffResult && (
                  <div className="rounded-xl border border-slate-300 p-3 space-y-2.5" style={{ backgroundColor: '#F8FAFC', color: '#0F172A' }}>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="text-xs font-bold" style={{ color: '#0F172A' }}>
                          Difference / Subtraction Spectrum (A_mix − k·A_comp)
                        </div>
                        <div className="text-[10.5px]" style={{ color: '#475569' }}>
                          Isolate hidden API bands by subtracting an excipient or secondary component.
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => downloadSvgAsPng('m11-diff-svg', `Difference Spectrum (Mix - ${diffResult.scaleFactor.toFixed(2)}x ${diffResult.subtractedName})`, 'm11_difference_ftir.png')}
                        className="px-2 py-1 rounded text-[10px] font-mono flex items-center gap-1 cursor-pointer"
                        style={{ backgroundColor: '#0F172A', color: '#FFFFFF' }}
                      >
                        <Download className="w-3 h-3" /> PNG
                      </button>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 items-center">
                      <select
                        value={activeSubId}
                        onChange={(e) => setSubCompId(e.target.value)}
                        className="px-2.5 py-1.5 rounded border border-slate-300 text-xs font-semibold"
                        style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}
                      >
                        {pred.componentSpectra.map((cs) => (
                          <option key={cs.id} value={cs.id}>
                            Subtract: {cs.sampleName} ({cs.weightPct}% w/w)
                          </option>
                        ))}
                      </select>
                      <div className="flex items-center gap-2">
                        <span className="text-[11px] font-mono font-bold whitespace-nowrap" style={{ color: '#334155' }}>
                          k = {subScale.toFixed(2)}
                        </span>
                        <input
                          type="range"
                          min={0}
                          max={1.5}
                          step={0.05}
                          value={subScale}
                          onChange={(e) => setSubScale(Number(e.target.value))}
                          className="flex-1"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const cs = pred.componentSpectra.find((c) => c.id === activeSubId);
                            if (cs) setSubScale(Number((cs.weightPct / 100).toFixed(2)));
                          }}
                          className="px-2 py-1 rounded border border-slate-300 text-[10px] font-mono cursor-pointer"
                          style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}
                        >
                          Match w/w
                        </button>
                      </div>
                    </div>
                    {renderFtirSvg(
                      'm11-diff-svg',
                      `Difference Spectrum (Mix − ${diffResult.scaleFactor.toFixed(2)}× ${diffResult.subtractedName})`,
                      diffResult.spectrum,
                      diffResult.yMode,
                      diffResult.residualPeaks.map((p) => ({ wn: p.wavenumber, label: p.matchedGroup, color: '#0284C7' })),
                      '#0284C7',
                      'SUBTRACTED RESIDUAL'
                    )}
                    <div className="text-[10.5px]" style={{ color: '#334155' }}>
                      {diffResult.summary}
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap gap-1.5 text-[10px]">
                  {pred.bands.slice(0, 18).map((b) => (
                    <span key={b.id} className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-slate-200 font-mono" style={{ backgroundColor: '#F8FAFC', color: '#0F172A' }}>
                      <span className="w-2 h-2 rounded-full" style={{ backgroundColor: b.color }} />
                      {b.wavenumber} {b.group}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            <div className="lg:col-span-12 m7-white-box rounded-xl border border-slate-300 p-4 space-y-2.5" style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold" style={{ color: '#0F172A' }}>
                  Complete Wavenumber-by-Wavenumber Behavior Table ({pred.bands.length} bands)
                </h3>
                <button
                  type="button"
                  onClick={() => exportPredictedBandsCsv(pred.bands)}
                  className="px-2.5 py-1 rounded text-[10.5px] font-mono font-semibold flex items-center gap-1 cursor-pointer"
                  style={{ backgroundColor: '#0F172A', color: '#FFFFFF' }}
                >
                  <Download className="w-3.5 h-3.5" /> Download Table (CSV)
                </button>
              </div>
              <div className="overflow-x-auto border border-slate-300 rounded">
                <table className="w-full text-[11px]">
                  <thead style={{ backgroundColor: '#1E293B', color: '#FFFFFF' }}>
                    <tr>
                      <th className="px-2 py-1.5 text-right">cm⁻¹</th>
                      <th className="px-2 py-1.5 text-left">Source</th>
                      <th className="px-2 py-1.5 text-center">Range</th>
                      <th className="px-2 py-1.5 text-center">Int.</th>
                      <th className="px-2 py-1.5 text-left">Functional Group</th>
                      <th className="px-2 py-1.5 text-left">Vibration Type</th>
                      <th className="px-2 py-1.5 text-left">Physical Behavior at This Wavenumber</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pred.bands.map((b) => (
                      <tr key={b.id} className="border-t border-slate-200" style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}>
                        <td className="px-2 py-1 text-right font-mono font-bold whitespace-nowrap">
                          <span className="inline-block w-2 h-2 rounded-full mr-1" style={{ backgroundColor: b.color }} />
                          {b.wavenumber}
                        </td>
                        <td className="px-2 py-1 whitespace-nowrap font-semibold text-[10.5px]" style={{ color: b.color }}>
                          {b.sourceComponent || assessment.predictive.sampleName}
                          {b.weightFractionPct != null && pred.isMixture ? ` (${b.weightFractionPct}%)` : ''}
                        </td>
                        <td className="px-2 py-1 text-center font-mono text-[10px]">{b.rangeLabel}</td>
                        <td className="px-2 py-1 text-center font-mono">{b.intensity}</td>
                        <td className="px-2 py-1 font-semibold whitespace-nowrap">{b.group}</td>
                        <td className="px-2 py-1 whitespace-nowrap" style={{ color: '#334155' }}>{b.vibrationType}</td>
                        <td className="px-2 py-1 text-[10.5px]" style={{ color: '#475569' }}>{b.behavior}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SECTION 2: CSV UPLOAD & PEAK ANALYZER */}
      {assessment.activeSection === 'csv' && (
        <div className="space-y-4">
          <div className="rounded-xl border px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs" style={{ backgroundColor: '#ECFDF5', borderColor: '#10B981', color: '#065F46' }}>
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" style={{ color: '#059669' }} />
              <span><strong>MEASURED / ANALYZED — Wet-Lab CSV FTIR Spectrum.</strong> Auto-detects %T vs. Absorbance, highlights functional groups, and runs exact 1-to-1 matching against Section 1.</span>
            </div>
            <span className="px-2 py-0.5 rounded font-mono text-[10px] font-bold" style={{ backgroundColor: '#10B981', color: '#0F172A' }}>
              MEASURED / ANALYZED
            </span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-4 m7-white-box rounded-xl border border-slate-300 p-4 space-y-3" style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}>
              <h3 className="text-sm font-bold" style={{ color: '#0F172A' }}>Upload FTIR CSV / TXT</h3>
              <label
                className="w-full py-3 rounded-lg border-2 border-dashed border-sky-400 flex flex-col items-center justify-center gap-1 cursor-pointer text-xs font-semibold"
                style={{ backgroundColor: '#F0F9FF', color: '#0369A1' }}
              >
                <Upload className="w-5 h-5" />
                <span>Choose .csv / .txt / .tsv file</span>
                <span className="text-[10px] font-mono" style={{ color: '#475569' }}>{assessment.csvFileName || 'No file selected'}</span>
                <input
                  type="file"
                  accept=".csv,.txt,.tsv"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    const reader = new FileReader();
                    reader.onload = () => {
                      const parsed = parseFtirCsvText(String(reader.result || ''));
                      if (parsed.points.length >= 5) {
                        commit({ ...assessment, csvFileName: f.name, csvPoints: parsed.points, csvYMode: parsed.detectedMode });
                      }
                    };
                    reader.readAsText(f);
                    e.target.value = '';
                  }}
                />
              </label>

              <div>
                <label className="block text-[11px] font-semibold mb-1" style={{ color: '#334155' }}>Or Paste Wavenumber, %T / Abs</label>
                <textarea
                  rows={3}
                  className="w-full px-2 py-1.5 rounded border border-slate-300 text-[10.5px] font-mono"
                  style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}
                  value={pasteCsv}
                  onChange={(e) => setPasteCsv(e.target.value)}
                  placeholder={'4000, 97.5\n3500, 52.1\n1627, 29.4'}
                />
                <button
                  type="button"
                  onClick={() => {
                    const parsed = parseFtirCsvText(pasteCsv);
                    if (parsed.points.length >= 5) {
                      commit({ ...assessment, csvFileName: 'Pasted_FTIR.csv', csvPoints: parsed.points, csvYMode: parsed.detectedMode });
                      setPasteCsv('');
                    }
                  }}
                  className="w-full mt-1.5 py-1.5 rounded text-xs font-semibold cursor-pointer"
                  style={{ backgroundColor: '#0F172A', color: '#FFFFFF' }}
                >
                  Load Pasted Spectrum
                </button>
              </div>

              <div>
                <div className="flex justify-between text-[11px] font-semibold mb-1" style={{ color: '#334155' }}>
                  <span>Peak Prominence Threshold</span>
                  <span className="font-mono">{assessment.minProminence}</span>
                </div>
                <input
                  type="range"
                  min={2}
                  max={25}
                  step={1}
                  className="w-full"
                  value={assessment.minProminence}
                  onChange={(e) => commit({ ...assessment, minProminence: Number(e.target.value) })}
                />
              </div>

              <MatchVerdictCard match={csvMatch} label={assessment.predictive.sampleName} />
            </div>

            <div className="lg:col-span-8 space-y-4">
              <div data-m11-info="ftir_graph" className="m7-white-box rounded-xl border border-slate-300 p-4 space-y-2.5" style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-bold flex items-center gap-1.5" style={{ color: '#0F172A' }}>
                    <Activity className="w-4 h-4 text-emerald-600" /> {assessment.csvFileName || 'Measured FTIR Spectrum'}
                  </h3>
                  <button
                    type="button"
                    onClick={() => downloadSvgAsPng('m11-csv-svg', `${assessment.csvFileName} — Measured FTIR`, `m11_measured_ftir.png`)}
                    className="px-2.5 py-1 rounded text-[10.5px] font-mono flex items-center gap-1 cursor-pointer"
                    style={{ backgroundColor: '#0F172A', color: '#FFFFFF' }}
                  >
                    <Download className="w-3.5 h-3.5" /> Download PNG
                  </button>
                </div>
                {renderFtirSvg(
                  'm11-csv-svg',
                  `Measured FTIR (${assessment.csvFileName})`,
                  csvBasePoints,
                  assessment.csvYMode,
                  csvPeaks.map((p) => ({ wn: p.wavenumber, label: p.matchedGroup, color: p.color })),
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
                    onClick={() => updatePreprocess({ secondDerivative: !preprocessOpts.secondDerivative })}
                    className="px-2.5 py-1 rounded border text-[10.5px] font-semibold cursor-pointer"
                    style={{
                      backgroundColor: preprocessOpts.secondDerivative ? '#7C3AED' : '#FFFFFF',
                      color: preprocessOpts.secondDerivative ? '#FFFFFF' : '#0F172A',
                      borderColor: preprocessOpts.secondDerivative ? '#7C3AED' : '#CBD5E1',
                    }}
                  >
                    2nd Derivative (d²y/dν²)
                  </button>
                </div>
                {preprocessOpts.secondDerivative && csvDisplayPoints.length >= 5 && (
                  <SecondDerivativeSvg
                    id="m11-csv-d2-svg"
                    title={`2nd-Derivative Resolution View — ${assessment.csvFileName || 'CSV'}`}
                    points={csvDisplayPoints}
                  />
                )}
              </div>
              <LibrarySearchCard hits={csvLibraryHits} sourceLabel={assessment.csvFileName || 'Uploaded CSV'} />
            </div>

            <div className="lg:col-span-12">
              <PeaksTable
                peaks={csvPeaks}
                title="Detected CSV Peaks & Functional Groups"
                onDownload={() => exportDetectedPeaksCsv(csvPeaks, 'M11_CSV_FTIR')}
              />
            </div>
          </div>
        </div>
      )}

      {/* SECTION 3: FTIR IMAGE DIGITIZER (CV / ML) */}
      {assessment.activeSection === 'image' && (
        <div className="space-y-4">
          <div className="rounded-xl border px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs" style={{ backgroundColor: '#F5F3FF', borderColor: '#8B5CF6', color: '#4C1D95' }}>
            <div className="flex items-center gap-2">
              <ImageIcon className="w-4 h-4 shrink-0" style={{ color: '#7C3AED' }} />
              <span><strong>Vision-ML FTIR Image Digitizer.</strong> Upload any FTIR screenshot/photo (PNG/JPG/WEBP). Local computer vision extracts the curve, detects functional groups, and runs exact 1-to-1 matching against Section 1.</span>
            </div>
            <span className="px-2 py-0.5 rounded font-mono text-[10px] font-bold" style={{ backgroundColor: '#7C3AED', color: '#FFFFFF' }}>
              IMAGE → DATA → ML
            </span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-4 m7-white-box rounded-xl border border-slate-300 p-4 space-y-3" style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}>
              <h3 className="text-sm font-bold" style={{ color: '#0F172A' }}>Upload FTIR Image</h3>
              <label
                className="w-full py-3 rounded-lg border-2 border-dashed border-violet-400 flex flex-col items-center justify-center gap-1 cursor-pointer text-xs font-semibold"
                style={{ backgroundColor: '#F5F3FF', color: '#6D28D9' }}
              >
                <Upload className="w-5 h-5" />
                <span>Choose .png / .jpg / .webp</span>
                <span className="text-[10px] font-mono" style={{ color: '#475569' }}>{assessment.imageConfig?.fileName || 'No image uploaded'}</span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    const reader = new FileReader();
                    reader.onload = () => {
                      const cfg = {
                        fileName: f.name,
                        dataUrl: String(reader.result || ''),
                        xStartWn: assessment.imageConfig?.xStartWn ?? 4000,
                        xEndWn: assessment.imageConfig?.xEndWn ?? 400,
                        yMin: assessment.imageConfig?.yMin ?? 0,
                        yMax: assessment.imageConfig?.yMax ?? 100,
                        curvePolarity: assessment.imageConfig?.curvePolarity ?? 'dark',
                        sensitivity: assessment.imageConfig?.sensitivity ?? 6,
                      };
                      void runImageExtraction(cfg);
                    };
                    reader.readAsDataURL(f);
                    e.target.value = '';
                  }}
                />
              </label>

              {assessment.imageConfig && (
                <>
                  <div className="grid grid-cols-2 gap-2 text-[11px]">
                    <div>
                      <label className="block font-semibold mb-0.5" style={{ color: '#334155' }}>Left cm⁻¹</label>
                      <input type="number" className="w-full px-2 py-1 border border-slate-300 rounded font-mono" style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }} value={assessment.imageConfig.xStartWn} onChange={(e) => commit({ ...assessment, imageConfig: { ...assessment.imageConfig!, xStartWn: Number(e.target.value) } })} />
                    </div>
                    <div>
                      <label className="block font-semibold mb-0.5" style={{ color: '#334155' }}>Right cm⁻¹</label>
                      <input type="number" className="w-full px-2 py-1 border border-slate-300 rounded font-mono" style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }} value={assessment.imageConfig.xEndWn} onChange={(e) => commit({ ...assessment, imageConfig: { ...assessment.imageConfig!, xEndWn: Number(e.target.value) } })} />
                    </div>
                    <div>
                      <label className="block font-semibold mb-0.5" style={{ color: '#334155' }}>Curve Polarity</label>
                      <select className="w-full px-1.5 py-1 border border-slate-300 rounded" style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }} value={assessment.imageConfig.curvePolarity} onChange={(e) => commit({ ...assessment, imageConfig: { ...assessment.imageConfig!, curvePolarity: e.target.value as 'dark' | 'colored' } })}>
                        <option value="dark">Dark curve</option>
                        <option value="colored">Colored curve</option>
                      </select>
                    </div>
                    <div>
                      <label className="block font-semibold mb-0.5" style={{ color: '#334155' }}>Sensitivity ({assessment.imageConfig.sensitivity})</label>
                      <input type="range" min={1} max={10} className="w-full mt-1" value={assessment.imageConfig.sensitivity} onChange={(e) => commit({ ...assessment, imageConfig: { ...assessment.imageConfig!, sensitivity: Number(e.target.value) } })} />
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={imgBusy}
                    onClick={() => void runImageExtraction(assessment.imageConfig!)}
                    className="w-full py-1.5 rounded text-xs font-semibold cursor-pointer"
                    style={{ backgroundColor: '#7C3AED', color: '#FFFFFF' }}
                  >
                    {imgBusy ? 'Digitizing…' : 'Re-Extract & Analyze Curve'}
                  </button>
                </>
              )}

              {imgMsg && (
                <p className="text-[10.5px] font-mono rounded border px-2.5 py-1.5" style={{ backgroundColor: '#F5F3FF', borderColor: '#DDD6FE', color: '#5B21B6' }}>
                  {imgMsg}
                </p>
              )}

              <MatchVerdictCard match={imgMatch} label={assessment.predictive.sampleName} />
            </div>

            <div className="lg:col-span-8 space-y-4">
              {assessment.imageConfig && (
                <div className="m7-white-box rounded-xl border border-slate-300 p-3 space-y-1.5" style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}>
                  <div className="text-xs font-bold" style={{ color: '#0F172A' }}>Uploaded Source Image ({assessment.imageConfig.fileName})</div>
                  <img src={assessment.imageConfig.dataUrl} alt="Uploaded FTIR spectrum" className="max-h-52 w-auto mx-auto rounded border border-slate-200" />
                </div>
              )}

              <div data-m11-info="ftir_graph" className="m7-white-box rounded-xl border border-slate-300 p-4 space-y-2.5" style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-bold" style={{ color: '#0F172A' }}>
                    Digitized &amp; Highlighted FTIR Curve ({assessment.imagePoints.length} pts)
                  </h3>
                  <div className="flex gap-1.5">
                    {assessment.imagePoints.length > 0 && (
                      <>
                        <button
                          type="button"
                          onClick={() =>
                            downloadCsv(
                              [['Wavenumber_cm-1', 'Transmittance_pct'], ...assessment.imagePoints.map((p) => [p.wn, p.y])],
                              'M11_Digitized_FTIR.csv'
                            )
                          }
                          className="px-2 py-1 rounded text-[10px] font-mono border border-slate-300 cursor-pointer"
                          style={{ backgroundColor: '#F8FAFC', color: '#0F172A' }}
                        >
                          CSV
                        </button>
                        <button
                          type="button"
                          onClick={() => downloadSvgAsPng('m11-img-svg', `Digitized FTIR — ${assessment.imageConfig?.fileName || 'Image'}`, 'm11_digitized_ftir.png')}
                          className="px-2 py-1 rounded text-[10px] font-mono flex items-center gap-1 cursor-pointer"
                          style={{ backgroundColor: '#0F172A', color: '#FFFFFF' }}
                        >
                          <Download className="w-3 h-3" /> PNG
                        </button>
                      </>
                    )}
                  </div>
                </div>
                {assessment.imagePoints.length > 0 ? (
                  renderFtirSvg(
                    'm11-img-svg',
                    `Digitized FTIR (${assessment.imageConfig?.fileName || 'Image'})`,
                    assessment.imagePoints,
                    'transmittance',
                    imgPeaks.map((p) => ({ wn: p.wavenumber, label: p.matchedGroup, color: p.color })),
                    '#7C3AED',
                    'DIGITIZED FROM IMAGE'
                  )
                ) : (
                  <div className="h-44 rounded border border-dashed border-slate-300 flex items-center justify-center text-xs" style={{ color: '#64748B', backgroundColor: '#F8FAFC' }}>
                    Upload an FTIR spectrum image on the left to extract the curve and highlight functional groups.
                  </div>
                )}
              </div>
              {assessment.imagePoints.length > 0 && (
                <LibrarySearchCard hits={imgLibraryHits} sourceLabel={assessment.imageConfig?.fileName || 'Digitized Image'} />
              )}
            </div>

            {imgPeaks.length > 0 && (
              <div className="lg:col-span-12">
                <PeaksTable
                  peaks={imgPeaks}
                  title="Detected Peaks from Uploaded FTIR Image"
                  onDownload={() => exportDetectedPeaksCsv(imgPeaks, 'M11_Image_FTIR')}
                />
              </div>
            )}
          </div>
        </div>
      )}

      {/* SECTION 4: FORMULA, WORKFLOW & IR CORRELATION TABLE */}
      {assessment.activeSection === 'guide' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="m7-white-box rounded-xl border border-slate-300 p-4 space-y-2" style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}>
              <h3 className="text-sm font-bold" style={{ color: '#0F172A' }}>Core Vibrational Spectroscopy Equations</h3>
              <div className="space-y-1.5 text-[11px] font-mono">
                <div className="p-2 rounded border border-slate-200" style={{ backgroundColor: '#F8FAFC', color: '#0F172A' }}>
                  <strong>Hooke’s Law:</strong> ν̃ = (1 / 2πc) · √(k / μ), where μ = (m₁·m₂)/(m₁+m₂)
                </div>
                <div className="p-2 rounded border border-slate-200" style={{ backgroundColor: '#F8FAFC', color: '#0F172A' }}>
                  <strong>Transmittance ↔ Absorbance:</strong> A = log₁₀(100 / %T)
                </div>
                <div className="p-2 rounded border border-slate-200" style={{ backgroundColor: '#F8FAFC', color: '#0F172A' }}>
                  <strong>Spectral Shift:</strong> Δν = ν_measured − ν_predicted (cm⁻¹)
                </div>
              </div>
            </div>
            <div className="m7-white-box rounded-xl border border-slate-300 p-4 space-y-2" style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}>
              <h3 className="text-sm font-bold" style={{ color: '#0F172A' }}>Reading Any FTIR Spectrum in 3 Steps</h3>
              <ol className="list-decimal list-inside space-y-1.5 text-[11.5px]" style={{ color: '#1E293B' }}>
                <li><strong>Left (3600–2500 cm⁻¹):</strong> Look for broad O–H, sharp N–H, and aliphatic/aromatic C–H stretches.</li>
                <li><strong>Middle (2260–1500 cm⁻¹):</strong> Check triple bonds (C≡N), carbonyls (C=O, very strong 1650–1750), and aromatic C=C pairs (1600/1500).</li>
                <li><strong>Right (1500–400 cm⁻¹, Fingerprint):</strong> Confirm C–O/C–O–C stretches, nitro/sulfonyl bands, and aromatic substitution bends.</li>
              </ol>
            </div>
          </div>

          <div className="m7-white-box rounded-xl border border-slate-300 p-4 space-y-2.5" style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}>
            <h3 className="text-sm font-bold" style={{ color: '#0F172A' }}>Standard IR Correlation Table (4000 → 400 cm⁻¹)</h3>
            <div className="overflow-x-auto border border-slate-300 rounded">
              <table className="w-full text-[11px]">
                <thead style={{ backgroundColor: '#1E293B', color: '#FFFFFF' }}>
                  <tr>
                    <th className="px-2 py-1.5 text-center">Range (cm⁻¹)</th>
                    <th className="px-2 py-1.5 text-left">Functional Group</th>
                    <th className="px-2 py-1.5 text-left">Vibration</th>
                    <th className="px-2 py-1.5 text-center">Int.</th>
                    <th className="px-2 py-1.5 text-left">Physical Behavior</th>
                  </tr>
                </thead>
                <tbody>
                  {IR_CORRELATION_TABLE.map((r, i) => (
                    <tr key={i} className="border-t border-slate-200" style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}>
                      <td className="px-2 py-1 text-center font-mono whitespace-nowrap">{r.maxWn}–{r.minWn}</td>
                      <td className="px-2 py-1 font-semibold whitespace-nowrap">
                        <span className="inline-block w-2 h-2 rounded-full mr-1" style={{ backgroundColor: r.color }} />
                        {r.group}
                      </td>
                      <td className="px-2 py-1 whitespace-nowrap">{r.vibration}</td>
                      <td className="px-2 py-1 text-center font-mono">{r.intensity}</td>
                      <td className="px-2 py-1 text-[10.5px]" style={{ color: '#475569' }}>{r.behavior}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Module11FtirWorkbench;
