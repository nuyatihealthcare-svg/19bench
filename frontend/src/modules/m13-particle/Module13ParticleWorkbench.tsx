import React, { useMemo, useState } from 'react';
import {
  Activity,
  Cpu,
  Download,
  FlaskConical,
  Layers,
  Microscope,
  Scale,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import type { ExperimentLedger } from '../../types/experiment';
import type { M13Gate, M13Section, Module13Assessment } from '../../types/module13';
import {
  buildParticlesFromDiameters,
  createInitialModule13Assessment,
  M13_LOG_MAX,
  M13_LOG_MIN,
  parseM13DistributionCsv,
} from './particleEngine';
import { analyzeMicroscopyImageOffThread, runM13Cached } from './m13WorkerClient';
import { M13InfoHoverLayer } from './M13InfoHover';

interface Props {
  ledger: ExperimentLedger;
  updateLedger: (updater: (prev: ExperimentLedger) => ExperimentLedger) => void;
}

const GATE_STYLES: Record<M13Gate, { bg: string; fg: string; border: string }> = {
  SIMULATED: { bg: '#EEF2FF', fg: '#3730A3', border: '#C7D2FE' },
  IMAGE_VERIFIED: { bg: '#F3E8FF', fg: '#6B21A8', border: '#E9D5FF' },
  CALIBRATED: { bg: '#DCFCE7', fg: '#166534', border: '#86EFAC' },
  ASSAY_REQUIRED: { bg: '#FEF3C7', fg: '#92400E', border: '#FCD34D' },
};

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
    const h = 320;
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

interface SpineSeries {
  label: string;
  color: string;
  dashed?: boolean;
  values: number[];
}

function CanonicalSpineSvg({
  id,
  title,
  centersNm,
  series,
  badge,
}: {
  id: string;
  title: string;
  centersNm: number[];
  series: SpineSeries[];
  badge: string;
}) {
  const W = 760;
  const H = 300;
  const padL = 56;
  const padR = 20;
  const padT = 34;
  const padB = 42;
  const pw = W - padL - padR;
  const ph = H - padT - padB;

  const active = series.filter((s) => s.values.some((v) => v > 0));
  const peak = Math.max(1e-6, ...active.flatMap((s) => s.values));

  const xForNm = (nm: number) => {
    const lg = Math.max(M13_LOG_MIN, Math.min(M13_LOG_MAX, Math.log10(Math.max(1, nm))));
    return padL + ((lg - M13_LOG_MIN) / (M13_LOG_MAX - M13_LOG_MIN)) * pw;
  };
  const yForVal = (v: number) => padT + ph - (v / (peak * 1.12)) * ph;

  const ticks = [
    { nm: 1, label: '1 nm' },
    { nm: 10, label: '10 nm' },
    { nm: 100, label: '100 nm' },
    { nm: 1000, label: '1 µm' },
    { nm: 10000, label: '10 µm' },
    { nm: 100000, label: '100 µm' },
    { nm: 1000000, label: '1 mm' },
  ];

  return (
    <svg id={id} viewBox={`0 0 ${W} ${H}`} className="w-full h-auto rounded border border-slate-200" style={{ backgroundColor: '#FFFFFF' }}>
      <rect x="0" y="0" width={W} height={H} fill="#FFFFFF" />
      <text x={padL} y="21" fontSize="12" fontWeight="700" fill="#0F172A">{title}</text>
      <rect x={W - 210} y="8" width="190" height="19" rx="4" fill="#F1F5F9" stroke="#CBD5E1" />
      <text x={W - 115} y="20.5" textAnchor="middle" fontSize="8.5" fontWeight="700" fontFamily="monospace" fill="#0F172A">
        {badge}
      </text>

      {/* Size regime shading */}
      <rect x={xForNm(1)} y={padT} width={xForNm(100) - xForNm(1)} height={ph} fill="#EEF2FF" opacity="0.45" />
      <rect x={xForNm(100)} y={padT} width={xForNm(1000) - xForNm(100)} height={ph} fill="#F0FDF4" opacity="0.45" />
      <rect x={xForNm(1000)} y={padT} width={xForNm(1000000) - xForNm(1000)} height={ph} fill="#FFFBEB" opacity="0.35" />

      <text x={(xForNm(1) + xForNm(100)) / 2} y={padT + 12} textAnchor="middle" fontSize="8.5" fill="#4338CA" fontWeight="600">Nano (&lt;100 nm)</text>
      <text x={(xForNm(100) + xForNm(1000)) / 2} y={padT + 12} textAnchor="middle" fontSize="8.5" fill="#15803D" fontWeight="600">Submicron</text>
      <text x={(xForNm(1000) + xForNm(100000)) / 2} y={padT + 12} textAnchor="middle" fontSize="8.5" fill="#92400E" fontWeight="600">Micron / Powder</text>

      <rect x={padL} y={padT} width={pw} height={ph} fill="none" stroke="#CBD5E1" strokeWidth="1" />
      {ticks.map((t) => (
        <g key={t.nm}>
          <line x1={xForNm(t.nm)} y1={padT} x2={xForNm(t.nm)} y2={padT + ph} stroke="#E2E8F0" strokeDasharray="2,2" />
          <text x={xForNm(t.nm)} y={padT + ph + 15} textAnchor="middle" fontSize="9.5" fontFamily="monospace" fill="#334155">{t.label}</text>
        </g>
      ))}

      {active.map((s) => {
        const d = s.values
          .map((v, i) => `${i === 0 ? 'M' : 'L'}${xForNm(centersNm[i]).toFixed(1)},${yForVal(v).toFixed(1)}`)
          .join(' ');
        return (
          <path
            key={s.label}
            d={d}
            fill="none"
            stroke={s.color}
            strokeWidth={s.dashed ? 1.5 : 2.1}
            strokeDasharray={s.dashed ? '5,3' : undefined}
          />
        );
      })}

      <text x={padL + pw / 2} y={H - 8} textAnchor="middle" fontSize="10.5" fontWeight="600" fill="#0F172A">
        Canonical Log-Spaced Diameter Spine (128 bins: 1 nm → 1 mm)
      </text>
      <text x={15} y={padT + ph / 2} transform={`rotate(-90,15,${padT + ph / 2})`} textAnchor="middle" fontSize="9.5" fontWeight="600" fill="#0F172A">
        Normalized Density
      </text>
    </svg>
  );
}

function MorphologyScatterSvg({ particles }: { particles: Module13Assessment['particles'] }) {
  const W = 560;
  const H = 220;
  const padL = 48;
  const padR = 16;
  const padT = 26;
  const padB = 34;
  const pw = W - padL - padR;
  const ph = H - padT - padB;
  const valid = particles.filter((p) => p.ecdNm > 0);
  const maxD = Math.max(300, ...valid.map((p) => p.ecdNm));
  const maxAr = Math.max(2.5, ...valid.map((p) => p.aspectRatio));
  const xF = (d: number) => padL + (d / (maxD * 1.08)) * pw;
  const yF = (ar: number) => padT + ph - ((ar - 0.95) / Math.max(0.5, maxAr - 0.9)) * ph;

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto rounded border border-slate-200" style={{ backgroundColor: '#FFFFFF' }}>
      <rect x="0" y="0" width={W} height={H} fill="#FFFFFF" />
      <text x={padL} y="16" fontSize="11" fontWeight="700" fill="#0F172A">Morphology QC: Aspect Ratio vs ECD (Aggregate Threshold AR &gt; 1.85)</text>
      <rect x={padL} y={padT} width={pw} height={ph} fill="none" stroke="#CBD5E1" />
      <line x1={padL} y1={yF(1.85)} x2={W - padR} y2={yF(1.85)} stroke="#DC2626" strokeDasharray="4,3" strokeWidth="1" />
      <text x={W - padR - 4} y={yF(1.85) - 4} textAnchor="end" fontSize="8.5" fill="#DC2626" fontWeight="700">AR = 1.85 aggregate gate</text>
      {valid.map((p) => (
        <circle
          key={p.id}
          cx={xF(p.ecdNm)}
          cy={yF(p.aspectRatio)}
          r={4}
          fill={p.isAggregate || p.aspectRatio > 1.85 || p.circularity < 0.62 ? '#DC2626' : '#0284C7'}
          opacity="0.82"
        />
      ))}
      <text x={padL + pw / 2} y={H - 7} textAnchor="middle" fontSize="9.5" fontWeight="600" fill="#0F172A">ECD Diameter (nm)</text>
      <text x={14} y={padT + ph / 2} transform={`rotate(-90,14,${padT + ph / 2})`} textAnchor="middle" fontSize="9.5" fontWeight="600" fill="#0F172A">Aspect Ratio</text>
    </svg>
  );
}

export const Module13ParticleWorkbench: React.FC<Props> = ({ ledger, updateLedger }) => {
  const assessment = useMemo<Module13Assessment>(
    () => ledger.module13_assessment ?? createInitialModule13Assessment(ledger),
    [ledger]
  );

  const [pasteDiam, setPasteDiam] = useState(
    assessment.particles.map((p) => p.ecdNm).join(', ')
  );
  const [imgStatus, setImgStatus] = useState<string | null>(null);
  const [imgBusy, setImgBusy] = useState(false);

  const commit = (next: Module13Assessment) => {
    const stamped = { ...next, updatedAt: new Date().toISOString() };
    updateLedger((prev) => ({
      ...prev,
      module13_assessment: stamped,
      m13: {
        diametersNm: stamped.particles.map((p) => p.ecdNm),
        imageName: stamped.imageName || prev.m13.imageName,
        pixelScaleNmPerPx: stamped.pixelScaleNmPerPx,
      },
    }));
  };

  const setSection = (activeSection: M13Section) => commit({ ...assessment, activeSection });
  const run = useMemo(() => runM13Cached(assessment), [assessment]);

  const handleImageUpload = async (file: File) => {
    setImgBusy(true);
    setImgStatus(null);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Failed to read image file.'));
        reader.readAsDataURL(file);
      });
      const out = await analyzeMicroscopyImageOffThread(dataUrl, assessment.pixelScaleNmPerPx);
      if (out.diametersNm.length === 0) {
        setImgStatus('No dark particle blobs detected — try adjusting contrast or paste diameters directly.');
        return;
      }
      const nextParticles = buildParticlesFromDiameters(out.diametersNm);
      setPasteDiam(out.diametersNm.join(', '));
      commit({
        ...assessment,
        particles: nextParticles,
        imageName: file.name,
        imageVerified: true,
      });
      setImgStatus(`Extracted ${out.diametersNm.length} particle(s) in ${out.ms} ms (${out.workerUsed ? 'Web Worker' : 'Main thread fallback'}).`);
    } catch (err) {
      setImgStatus(err instanceof Error ? err.message : 'Image analysis failed.');
    } finally {
      setImgBusy(false);
    }
  };

  const spineSeries: SpineSeries[] = [
    { label: 'PBM Volume (q₃)', color: '#0F172A', values: run.pbmVolume },
    { label: 'PBM Number (q₀)', color: '#0284C7', dashed: true, values: run.pbmNumber },
    { label: 'PBM Intensity (Mie)', color: '#DC2626', values: run.pbmIntensity },
    ...(run.ldVolume ? [{ label: 'Laser Diff. (Vol)', color: '#10B981', dashed: true, values: run.ldVolume }] : []),
    ...(run.dlsIntensity ? [{ label: 'DLS Cumulants', color: '#EA580C', dashed: true, values: run.dlsIntensity }] : []),
    ...(run.uploadedCsvCurve ? [{ label: `CSV (${assessment.uploadedCsvName || 'Upload'})`, color: '#0D9488', values: run.uploadedCsvCurve }] : []),
    ...(run.morphology.totalCount > 0 ? [{ label: 'Microscopy ECD (q₀)', color: '#7C3AED', values: run.morphology.combinedCurveNum }] : []),
  ];

  const loadPreset = (preset: 'sln' | 'emulsion' | 'powder') => {
    if (preset === 'sln') {
      const base = createInitialModule13Assessment(ledger);
      setPasteDiam(base.particles.map((p) => p.ecdNm).join(', '));
      commit(base);
    } else if (preset === 'emulsion') {
      const diams = [165, 182, 194, 210, 224, 240, 260, 275, 290, 315, 340, 520];
      setPasteDiam(diams.join(', '));
      commit({
        ...assessment,
        sampleName: 'Lipid Nanoemulsion (Creaming Check)',
        pbm: { ...assessment.pbm, initialMedianNm: 220, initialSigmaG: 1.35, particleDensityGcm3: 0.91, fluidDensityGcm3: 0.998, viscosityMpas: 0.95, aggregationAlpha: 0.25, durationMin: 90 },
        dls: { ...assessment.dls, enabled: true, calibrated: true, zAvgNm: 285, pdi: 0.26, zetaMv: -34 },
        ld: { ...assessment.ld, enabled: true, calibrated: true, d10Um: 0.14, d50Um: 0.26, d90Um: 0.58, obscurationPct: 12.5 },
        particles: buildParticlesFromDiameters(diams),
        imageVerified: true,
      });
    } else {
      const diams = [4200, 6800, 9500, 12500, 16000, 21000, 28000, 36000, 48000, 75000, 140000];
      setPasteDiam(diams.join(', '));
      commit({
        ...assessment,
        sampleName: 'Spray-Dried Botanical Powder (USP <1174>)',
        pbm: { ...assessment.pbm, initialMedianNm: 18000, initialSigmaG: 1.65, growthRateNmMin: 0, shearRateSInv: 50, aggregationAlpha: 0.05, breakageRate: 0.01, durationMin: 30, particleDensityGcm3: 1.42, fluidDensityGcm3: 0.997, viscosityMpas: 0.89 },
        dls: { ...assessment.dls, enabled: false, calibrated: false },
        ld: { ...assessment.ld, enabled: true, calibrated: true, d10Um: 7.5, d50Um: 24.0, d90Um: 68.0, obscurationPct: 15.8 },
        nta: { ...assessment.nta, enabled: false, calibrated: false },
        particles: buildParticlesFromDiameters(diams),
        imageVerified: true,
        powderQc: { ...assessment.powderQc, bulkDensityGcm3: 0.36, tapDensityGcm3: 0.49, trueDensityGcm3: 1.42, moisturePct: 4.8 },
      });
    }
  };

  return (
    <div className="space-y-4">
      <M13InfoHoverLayer />

      {/* Header */}
      <div className="rounded-xl border border-slate-300 p-4 space-y-3" style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="text-[11px] font-mono font-bold uppercase tracking-wider" style={{ color: '#0284C7' }}>
              Module 13 / 19 · Canonical Log-Spine Particulate Engine
            </div>
            <h2 className="text-lg font-extrabold" style={{ color: '#0F172A' }}>
              Particle Size, Morphology &amp; Particulate CQAs
            </h2>
            <p className="text-xs" style={{ color: '#475569' }}>
              Reconciles PBM simulations, DLS / Laser Diffraction / NTA, microscopy stereology, and Stokes / powder QC on one 128-bin log spine (`1 nm → 1 mm`).
            </p>
          </div>
          <div data-m13-info="gates_bar" className="flex flex-wrap items-center gap-1.5">
            {run.activeGates.map((g) => {
              const st = GATE_STYLES[g];
              return (
                <span key={g} className="px-2 py-0.5 rounded-full border text-[10px] font-mono font-bold" style={{ backgroundColor: st.bg, color: st.fg, borderColor: st.border }}>
                  {g}
                </span>
              );
            })}
            <span className="px-2 py-0.5 rounded border border-slate-300 text-[10px] font-mono" style={{ backgroundColor: '#F8FAFC', color: '#334155' }}>
              {run.provenanceHash} · {run.executionTier} ({run.computeMs} ms)
            </span>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex flex-wrap gap-1.5">
          {[
            { id: 'overview' as const, label: '1. Spine & Reconcile', bg: '#0F172A', icon: <Layers className="w-3.5 h-3.5" /> },
            { id: 'pbm' as const, label: '2. PBM Simulation', bg: '#0284C7', icon: <Cpu className="w-3.5 h-3.5" />, info: 'pbm_tab' },
            { id: 'instruments' as const, label: '3. DLS / LD / NTA', bg: '#10B981', icon: <Activity className="w-3.5 h-3.5" /> },
            { id: 'morphology' as const, label: '4. Microscopy & Stereology', bg: '#7C3AED', icon: <Microscope className="w-3.5 h-3.5" /> },
            { id: 'couplings' as const, label: '5. Couplings & Powder QC', bg: '#D97706', icon: <Scale className="w-3.5 h-3.5" />, info: 'couplings' },
          ].map((t) => {
            const active = assessment.activeSection === t.id;
            return (
              <button
                key={t.id}
                type="button"
                data-m13-info={t.info}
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
            {[
              { id: 'sln' as const, label: 'Curcumin SLN' },
              { id: 'emulsion' as const, label: 'Nanoemulsion' },
              { id: 'powder' as const, label: 'Botanical Powder' },
            ].map((pr) => (
              <button
                key={pr.id}
                type="button"
                onClick={() => loadPreset(pr.id)}
                className="px-2 py-1 rounded border border-slate-300 text-[10px] font-semibold cursor-pointer"
                style={{ backgroundColor: '#FFFFFF', color: '#334155' }}
              >
                {pr.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* TAB 1: CANONICAL SPINE & RECONCILIATION */}
      {assessment.activeSection === 'overview' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
            {[
              { label: 'PBM D50 (Volume)', val: `${run.pbmMetricsVol.d50Nm} nm`, sub: `Span ${run.pbmMetricsVol.span}` },
              { label: 'DLS Z-Average', val: assessment.dls.enabled ? `${assessment.dls.zAvgNm} nm` : '—', sub: `PDI ${assessment.dls.pdi}` },
              { label: 'LD D[4,3] / D50', val: run.ldMetrics ? `${run.ldMetrics.d50Nm} nm` : '—', sub: `D90 ${run.ldMetrics?.d90Nm ?? '—'} nm` },
              { label: 'Microscopy ECD', val: run.morphology.totalCount ? `${run.morphology.meanEcdNm} nm` : '—', sub: `3D: ${run.morphology.stereology3dNm} nm` },
              { label: 'SSA / Aggregates', val: `${run.couplings.ssaM2g} m²/g`, sub: `Agg: ${run.morphology.aggregatePct}%` },
            ].map((k) => (
              <div key={k.label} className="rounded-xl border border-slate-300 p-3" style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}>
                <div className="text-[10px] font-semibold uppercase tracking-wide" style={{ color: '#64748B' }}>{k.label}</div>
                <div className="text-lg font-extrabold font-mono">{k.val}</div>
                <div className="text-[10.5px] font-mono" style={{ color: '#475569' }}>{k.sub}</div>
              </div>
            ))}
          </div>

          <div data-m13-info="spine_graph" className="rounded-xl border border-slate-300 p-4 space-y-2.5" style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold">Unified Canonical Log-Spine Overlay (All Modalities)</h3>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    downloadSvgAsPng('m13-spine-svg', `${assessment.sampleName} — Canonical Log-Spine PSD`, 'm13_canonical_psd.png')
                  }
                  className="px-2.5 py-1 rounded text-[10.5px] font-mono flex items-center gap-1 cursor-pointer"
                  style={{ backgroundColor: '#0F172A', color: '#FFFFFF' }}
                >
                  <Download className="w-3.5 h-3.5" /> PNG
                </button>
                <button
                  type="button"
                  onClick={() =>
                    downloadCsv(
                      [
                        ['Diameter_nm', 'PBM_Number', 'PBM_Volume', 'PBM_Intensity', 'Microscopy_Num'],
                        ...run.spineCentersNm.map((d, i) => [
                          d.toFixed(2),
                          run.pbmNumber[i].toExponential(4),
                          run.pbmVolume[i].toExponential(4),
                          run.pbmIntensity[i].toExponential(4),
                          run.morphology.combinedCurveNum[i].toExponential(4),
                        ]),
                      ],
                      'M13_Canonical_Spine_PSD.csv'
                    )
                  }
                  className="px-2.5 py-1 rounded border border-slate-300 text-[10.5px] font-mono cursor-pointer"
                  style={{ backgroundColor: '#F8FAFC', color: '#0F172A' }}
                >
                  Export Spine CSV
                </button>
              </div>
            </div>
            <CanonicalSpineSvg
              id="m13-spine-svg"
              title={`${assessment.sampleName} — Reconciled PSD`}
              centersNm={run.spineCentersNm}
              series={spineSeries}
              badge={`GATE: ${run.primaryGate}`}
            />
            <div className="flex flex-wrap gap-3 text-[10.5px]">
              {spineSeries.map((s) => (
                <span key={s.label} className="inline-flex items-center gap-1.5 font-semibold" style={{ color: '#334155' }}>
                  <span className="w-4 h-0.5 inline-block" style={{ backgroundColor: s.color, borderTop: s.dashed ? `2px dashed ${s.color}` : undefined }} />
                  {s.label}
                </span>
              ))}
            </div>
          </div>

          {/* Reconciliation Diagnostics */}
          <div className="rounded-xl border border-slate-300 p-4 space-y-2" style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}>
            <h3 className="text-sm font-bold flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-sky-600" /> Cross-Instrument Reconciliation &amp; Audit Notes
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              {run.reconciliation.map((it) => {
                const st =
                  it.severity === 'CRITICAL'
                    ? { bg: '#FEE2E2', fg: '#991B1B', border: '#FCA5A5' }
                    : it.severity === 'WARNING'
                    ? { bg: '#FEF3C7', fg: '#92400E', border: '#FCD34D' }
                    : it.severity === 'OK'
                    ? { bg: '#DCFCE7', fg: '#166534', border: '#86EFAC' }
                    : { bg: '#F1F5F9', fg: '#334155', border: '#CBD5E1' };
                return (
                  <div key={it.code} className="rounded-lg border p-2.5 text-[11px]" style={{ backgroundColor: st.bg, color: st.fg, borderColor: st.border }}>
                    <div className="font-bold">[{it.severity}] {it.title}</div>
                    <div className="text-[10.5px] opacity-90">{it.detail}</div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* CQA Basis Comparison Table */}
          <div className="rounded-xl border border-slate-300 p-4 space-y-2" style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}>
            <h3 className="text-sm font-bold">Basis Comparison (Same Population, Three Weightings)</h3>
            <div className="overflow-x-auto">
              <table className="w-full text-[11px] border-collapse">
                <thead>
                  <tr style={{ backgroundColor: '#0F172A', color: '#FFFFFF' }}>
                    <th className="px-2 py-1.5 text-left">Weighting / Source</th>
                    <th className="px-2 py-1.5 text-right">D10 (nm)</th>
                    <th className="px-2 py-1.5 text-right">D50 (nm)</th>
                    <th className="px-2 py-1.5 text-right">D90 (nm)</th>
                    <th className="px-2 py-1.5 text-right">Span</th>
                    <th className="px-2 py-1.5 text-right">D[3,2] (nm)</th>
                    <th className="px-2 py-1.5 text-right">D[4,3] (nm)</th>
                    <th className="px-2 py-1.5 text-right">PDI</th>
                  </tr>
                </thead>
                <tbody>
                  {[
                    { name: 'PBM Number (q₀)', m: run.pbmMetricsNum },
                    { name: 'PBM Volume (q₃)', m: run.pbmMetricsVol },
                    { name: 'PBM Intensity (Mie)', m: run.pbmMetricsInt },
                    ...(run.ldMetrics ? [{ name: 'Laser Diffraction (Vol)', m: run.ldMetrics }] : []),
                    ...(run.uploadedCsvMetrics ? [{ name: `Uploaded CSV (${assessment.uploadedCsvName || 'File'})`, m: run.uploadedCsvMetrics }] : []),
                    ...(run.morphology.totalCount > 0 ? [{ name: 'Microscopy ECD (Num)', m: run.morphology.metrics }] : []),
                  ].map((row, idx) => (
                    <tr key={row.name} style={{ backgroundColor: idx % 2 === 0 ? '#FFFFFF' : '#F8FAFC', color: '#0F172A' }}>
                      <td className="px-2 py-1 font-semibold">{row.name}</td>
                      <td className="px-2 py-1 text-right font-mono">{row.m.d10Nm}</td>
                      <td className="px-2 py-1 text-right font-mono font-bold">{row.m.d50Nm}</td>
                      <td className="px-2 py-1 text-right font-mono">{row.m.d90Nm}</td>
                      <td className="px-2 py-1 text-right font-mono">{row.m.span}</td>
                      <td className="px-2 py-1 text-right font-mono">{row.m.d32Nm}</td>
                      <td className="px-2 py-1 text-right font-mono">{row.m.d43Nm}</td>
                      <td className="px-2 py-1 text-right font-mono">{row.m.pdi}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: PBM SIMULATION */}
      {assessment.activeSection === 'pbm' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-4 rounded-xl border border-slate-300 p-4 space-y-2.5 text-xs" style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}>
            <h3 className="font-bold flex items-center gap-1.5"><FlaskConical className="w-4 h-4 text-sky-600" /> PBM Kernel Parameters</h3>
            {[
              { key: 'initialMedianNm' as const, label: 'Initial Median (nm)', min: 20, max: 2000, step: 5 },
              { key: 'initialSigmaG' as const, label: 'Geometric SD (σ_g)', min: 1.08, max: 2.5, step: 0.02 },
              { key: 'growthRateNmMin' as const, label: 'Growth Rate (nm/min)', min: 0, max: 10, step: 0.1 },
              { key: 'shearRateSInv' as const, label: 'Shear Rate (s⁻¹)', min: 0, max: 3000, step: 25 },
              { key: 'aggregationAlpha' as const, label: 'Aggregation Efficiency (α)', min: 0, max: 1, step: 0.02 },
              { key: 'breakageRate' as const, label: 'Breakage / Sonication Rate', min: 0, max: 0.15, step: 0.005 },
              { key: 'durationMin' as const, label: 'Simulation Time (min)', min: 5, max: 360, step: 5 },
              { key: 'viscosityMpas' as const, label: 'Fluid Viscosity (mPa·s)', min: 0.4, max: 10, step: 0.05 },
            ].map((ctl) => (
              <div key={ctl.key}>
                <div className="flex justify-between text-[11px] font-semibold">
                  <span>{ctl.label}</span>
                  <span className="font-mono">{assessment.pbm[ctl.key]}</span>
                </div>
                <input
                  type="range"
                  min={ctl.min}
                  max={ctl.max}
                  step={ctl.step}
                  value={assessment.pbm[ctl.key]}
                  onChange={(e) => commit({ ...assessment, pbm: { ...assessment.pbm, [ctl.key]: Number(e.target.value) } })}
                  className="w-full"
                />
              </div>
            ))}
            <div className="rounded border p-2 text-[10.5px] font-mono" style={{ backgroundColor: '#F8FAFC', borderColor: '#CBD5E1', color: '#334155' }}>
              Mass Conservation: <strong>{run.pbmMassRetentionPct}%</strong> · Hash: {run.provenanceHash}
            </div>
          </div>

          <div className="lg:col-span-8 rounded-xl border border-slate-300 p-4 space-y-2.5" style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}>
            <h3 className="text-sm font-bold">PBM Evolution: Initial vs Final Volume Distribution</h3>
            <CanonicalSpineSvg
              id="m13-pbm-svg"
              title={`PBM (${assessment.pbm.durationMin} min, α=${assessment.pbm.aggregationAlpha}, G=${assessment.pbm.growthRateNmMin} nm/min)`}
              centersNm={run.spineCentersNm}
              series={[
                { label: 'Initial Vol (t=0)', color: '#94A3B8', dashed: true, values: run.pbmInitialVol },
                { label: 'Evolved Vol (t=end)', color: '#0284C7', values: run.pbmVolume },
                { label: 'Evolved Intensity (Mie)', color: '#DC2626', dashed: true, values: run.pbmIntensity },
              ]}
              badge={`MASS ${run.pbmMassRetentionPct}%`}
            />
            <div className="text-xs" style={{ color: '#334155' }}>{run.summary}</div>
          </div>
        </div>
      )}

      {/* TAB 3: INSTRUMENTS (DLS / LD / NTA) */}
      {assessment.activeSection === 'instruments' && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* DLS */}
          <div className="rounded-xl border border-slate-300 p-4 space-y-2 text-xs" style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}>
            <div className="flex items-center justify-between">
              <h3 className="font-bold">DLS (Cumulants)</h3>
              <label className="flex items-center gap-1 text-[10.5px]">
                <input type="checkbox" checked={assessment.dls.calibrated} onChange={(e) => commit({ ...assessment, dls: { ...assessment.dls, calibrated: e.target.checked } })} />
                Calibrated
              </label>
            </div>
            {[
              { k: 'zAvgNm' as const, label: 'Z-Average (nm)' },
              { k: 'pdi' as const, label: 'PDI' },
              { k: 'zetaMv' as const, label: 'Zeta Potential (mV)' },
              { k: 'attenuator' as const, label: 'Attenuator (1–11)' },
            ].map((f) => (
              <label key={f.k} className="block">
                <span className="text-[10.5px] font-semibold" style={{ color: '#475569' }}>{f.label}</span>
                <input
                  type="number"
                  step="any"
                  className="w-full px-2 py-1 rounded border border-slate-300 font-mono"
                  style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}
                  value={assessment.dls[f.k]}
                  onChange={(e) => commit({ ...assessment, dls: { ...assessment.dls, [f.k]: Number(e.target.value) } })}
                />
              </label>
            ))}
          </div>

          {/* Laser Diffraction */}
          <div className="rounded-xl border border-slate-300 p-4 space-y-2 text-xs" style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}>
            <div className="flex items-center justify-between">
              <h3 className="font-bold">Laser Diffraction</h3>
              <label className="flex items-center gap-1 text-[10.5px]">
                <input type="checkbox" checked={assessment.ld.calibrated} onChange={(e) => commit({ ...assessment, ld: { ...assessment.ld, calibrated: e.target.checked } })} />
                Calibrated
              </label>
            </div>
            {[
              { k: 'd10Um' as const, label: 'D10 (µm)' },
              { k: 'd50Um' as const, label: 'D50 (µm)' },
              { k: 'd90Um' as const, label: 'D90 (µm)' },
              { k: 'obscurationPct' as const, label: 'Obscuration (%)' },
            ].map((f) => (
              <label key={f.k} className="block">
                <span className="text-[10.5px] font-semibold" style={{ color: '#475569' }}>{f.label}</span>
                <input
                  type="number"
                  step="any"
                  className="w-full px-2 py-1 rounded border border-slate-300 font-mono"
                  style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}
                  value={assessment.ld[f.k]}
                  onChange={(e) => commit({ ...assessment, ld: { ...assessment.ld, [f.k]: Number(e.target.value) } })}
                />
              </label>
            ))}
          </div>

          {/* NTA */}
          <div className="rounded-xl border border-slate-300 p-4 space-y-2 text-xs" style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}>
            <div className="flex items-center justify-between">
              <h3 className="font-bold">NTA (Number Track)</h3>
              <label className="flex items-center gap-1 text-[10.5px]">
                <input type="checkbox" checked={assessment.nta.calibrated} onChange={(e) => commit({ ...assessment, nta: { ...assessment.nta, calibrated: e.target.checked } })} />
                Calibrated
              </label>
            </div>
            {[
              { k: 'meanNm' as const, label: 'Mean Size (nm)' },
              { k: 'modeNm' as const, label: 'Mode Size (nm)' },
              { k: 'concentrationPerMl' as const, label: 'Concentration (particles/mL)' },
            ].map((f) => (
              <label key={f.k} className="block">
                <span className="text-[10.5px] font-semibold" style={{ color: '#475569' }}>{f.label}</span>
                <input
                  type="number"
                  step="any"
                  className="w-full px-2 py-1 rounded border border-slate-300 font-mono"
                  style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}
                  value={assessment.nta[f.k]}
                  onChange={(e) => commit({ ...assessment, nta: { ...assessment.nta, [f.k]: Number(e.target.value) } })}
                />
              </label>
            ))}
            <label className="block border border-dashed border-slate-300 rounded p-2 text-center cursor-pointer text-[10.5px]" style={{ backgroundColor: '#F8FAFC' }}>
              Upload PSD CSV (nm or µm)
              <input
                type="file"
                accept=".csv,.txt"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  const reader = new FileReader();
                  reader.onload = () => {
                    const parsed = parseM13DistributionCsv(String(reader.result || ''));
                    if (parsed.pairs.length >= 3) {
                      commit({ ...assessment, uploadedCsvName: file.name, uploadedCsvPairs: parsed.pairs });
                    }
                  };
                  reader.readAsText(file);
                }}
              />
            </label>
          </div>
        </div>
      )}

      {/* TAB 4: MICROSCOPY & STEREOLOGY */}
      {assessment.activeSection === 'morphology' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-4 rounded-xl border border-slate-300 p-4 space-y-3 text-xs" style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}>
            <label className="block border-2 border-dashed border-slate-300 rounded-lg p-3 text-center cursor-pointer hover:border-purple-500" style={{ backgroundColor: '#F8FAFC' }}>
              <Upload className="w-5 h-5 mx-auto mb-1 text-purple-600" />
              <div className="font-bold">Upload TEM / SEM / Optical Image</div>
              <div className="text-[10px]" style={{ color: '#64748B' }}>Scanned off-thread via Web Worker</div>
              <input type="file" accept="image/*" className="hidden" onChange={(e) => e.target.files?.[0] && handleImageUpload(e.target.files[0])} />
            </label>
            <label className="block">
              <span className="text-[10.5px] font-semibold" style={{ color: '#475569' }}>Scale (nm / pixel)</span>
              <input
                type="number"
                step="0.1"
                className="w-full px-2 py-1 rounded border border-slate-300 font-mono"
                style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}
                value={assessment.pixelScaleNmPerPx}
                onChange={(e) => commit({ ...assessment, pixelScaleNmPerPx: Math.max(0.05, Number(e.target.value) || 1) })}
              />
            </label>
            {imgBusy && <div className="text-xs font-mono text-purple-700">Running Web Worker image QC…</div>}
            {imgStatus && <div className="text-[10.5px] px-2 py-1 rounded" style={{ backgroundColor: '#F1F5F9', color: '#334155' }}>{imgStatus}</div>}

            <div>
              <label className="block text-[10.5px] font-semibold mb-1" style={{ color: '#475569' }}>Or Paste Particle Diameters (nm)</label>
              <textarea
                rows={3}
                className="w-full px-2 py-1.5 rounded border border-slate-300 text-[10.5px] font-mono"
                style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}
                value={pasteDiam}
                onChange={(e) => setPasteDiam(e.target.value)}
              />
              <button
                type="button"
                onClick={() => {
                  const nums = pasteDiam.split(/[\s,;]+/).map(Number).filter((n) => Number.isFinite(n) && n > 0);
                  if (nums.length > 0) commit({ ...assessment, particles: buildParticlesFromDiameters(nums) });
                }}
                className="w-full mt-1.5 py-1.5 rounded font-semibold cursor-pointer"
                style={{ backgroundColor: '#7C3AED', color: '#FFFFFF' }}
              >
                Apply Diameters &amp; Re-Bin
              </button>
            </div>
          </div>

          <div className="lg:col-span-8 space-y-3">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
              {[
                { label: 'Total Particles', val: run.morphology.totalCount },
                { label: 'Primary / Aggregates', val: `${run.morphology.primaryCount} / ${run.morphology.aggregateCount}` },
                { label: '2D → 3D Stereology', val: `${run.morphology.stereology3dNm} nm` },
                { label: 'Mean AR / Circularity', val: `${run.morphology.meanAspectRatio} / ${run.morphology.meanCircularity}` },
              ].map((m) => (
                <div key={m.label} className="rounded-lg border border-slate-300 p-2.5" style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}>
                  <div className="text-[10px]" style={{ color: '#64748B' }}>{m.label}</div>
                  <div className="text-sm font-extrabold font-mono">{m.val}</div>
                </div>
              ))}
            </div>
            <div className="rounded-xl border border-slate-300 p-3" style={{ backgroundColor: '#FFFFFF' }}>
              <MorphologyScatterSvg particles={assessment.particles} />
            </div>
          </div>
          {assessment.particles.length > 0 && (
            <div className="lg:col-span-12 rounded-xl border border-slate-300 p-4 space-y-2" style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold">Particle Morphology Descriptors ({assessment.particles.length} particles)</h3>
                <button
                  type="button"
                  onClick={() =>
                    downloadCsv(
                      [
                        ['ID', 'ECD_nm', 'FeretMax_nm', 'FeretMin_nm', 'AspectRatio', 'Circularity', 'Solidity', 'Class'],
                        ...assessment.particles.map((p) => [
                          p.id, p.ecdNm, p.feretMaxNm, p.feretMinNm, p.aspectRatio, p.circularity, p.solidity, p.isAggregate ? 'Aggregate' : 'Primary',
                        ]),
                      ],
                      'M13_Morphology_Particles.csv'
                    )
                  }
                  className="px-2.5 py-1 rounded text-[10.5px] font-mono flex items-center gap-1 cursor-pointer"
                  style={{ backgroundColor: '#0F172A', color: '#FFFFFF' }}
                >
                  <Download className="w-3.5 h-3.5" /> Download Table (CSV)
                </button>
              </div>
              <div className="overflow-x-auto max-h-56">
                <table className="w-full text-[11px] border-collapse">
                  <thead>
                    <tr style={{ backgroundColor: '#0F172A', color: '#FFFFFF' }}>
                      <th className="px-2 py-1 text-left">ID</th>
                      <th className="px-2 py-1 text-right">ECD (nm)</th>
                      <th className="px-2 py-1 text-right">Feret Max</th>
                      <th className="px-2 py-1 text-right">Feret Min</th>
                      <th className="px-2 py-1 text-right">AR</th>
                      <th className="px-2 py-1 text-right">Circularity</th>
                      <th className="px-2 py-1 text-right">Solidity</th>
                      <th className="px-2 py-1 text-center">Class</th>
                    </tr>
                  </thead>
                  <tbody>
                    {assessment.particles.slice(0, 60).map((p, i) => (
                      <tr key={p.id} style={{ backgroundColor: i % 2 === 0 ? '#FFFFFF' : '#F8FAFC', color: '#0F172A' }}>
                        <td className="px-2 py-1 font-mono font-bold">{p.id}</td>
                        <td className="px-2 py-1 text-right font-mono">{p.ecdNm}</td>
                        <td className="px-2 py-1 text-right font-mono">{p.feretMaxNm}</td>
                        <td className="px-2 py-1 text-right font-mono">{p.feretMinNm}</td>
                        <td className="px-2 py-1 text-right font-mono">{p.aspectRatio}</td>
                        <td className="px-2 py-1 text-right font-mono">{p.circularity}</td>
                        <td className="px-2 py-1 text-right font-mono">{p.solidity}</td>
                        <td className="px-2 py-1 text-center">
                          <span
                            className="px-1.5 py-0.5 rounded text-[9.5px] font-bold"
                            style={{
                              backgroundColor: p.isAggregate ? '#FEE2E2' : '#DCFCE7',
                              color: p.isAggregate ? '#991B1B' : '#166534',
                            }}
                          >
                            {p.isAggregate ? 'Aggregate' : 'Primary'}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 5: COUPLINGS & POWDER QC */}
      {assessment.activeSection === 'couplings' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-4 rounded-xl border border-slate-300 p-4 space-y-2.5 text-xs" style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}>
            <h3 className="font-bold">Powder / Botanical QC Inputs (USP ⟨1174⟩)</h3>
            {[
              { k: 'bulkDensityGcm3' as const, label: 'Bulk Density (g/cm³)' },
              { k: 'tapDensityGcm3' as const, label: 'Tapped Density (g/cm³)' },
              { k: 'trueDensityGcm3' as const, label: 'True Density (g/cm³)' },
              { k: 'moisturePct' as const, label: 'LOD / Moisture (%)' },
            ].map((f) => (
              <label key={f.k} className="block">
                <span className="text-[10.5px] font-semibold" style={{ color: '#475569' }}>{f.label}</span>
                <input
                  type="number"
                  step="0.01"
                  className="w-full px-2 py-1 rounded border border-slate-300 font-mono"
                  style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}
                  value={assessment.powderQc[f.k]}
                  onChange={(e) => commit({ ...assessment, powderQc: { ...assessment.powderQc, [f.k]: Number(e.target.value) } })}
                />
              </label>
            ))}
            <label className="flex items-center gap-2 text-[11px] font-semibold pt-1">
              <input
                type="checkbox"
                checked={assessment.powderQc.assayConfirmed}
                onChange={(e) => commit({ ...assessment, powderQc: { ...assessment.powderQc, assayConfirmed: e.target.checked } })}
              />
              Chemical Assay Confirmed (clears ASSAY_REQUIRED gate)
            </label>
          </div>

          <div className="lg:col-span-8 grid grid-cols-2 md:grid-cols-3 gap-3">
            {[
              { label: 'Specific Surface Area', val: `${run.couplings.ssaM2g} m²/g`, note: '6 / (ρ · D[3,2])' },
              { label: 'Stokes Settling (D50)', val: `${run.couplings.stokesD50UmS} µm/s`, note: `10 cm in ${run.couplings.sedimentTime10cmHrD50} h` },
              { label: 'Stokes Settling (D90)', val: `${run.couplings.stokesD90UmS} µm/s`, note: `10 cm in ${run.couplings.sedimentTime10cmHrD90} h` },
              { label: 'Porosity (ε)', val: `${run.couplings.porosityPct}%`, note: '1 − ρ_bulk / ρ_true' },
              { label: "Carr's Index / Hausner", val: `${run.couplings.carrIndex}% / ${run.couplings.hausnerRatio}`, note: `Flow: ${run.couplings.flowabilityGrade}` },
              { label: 'Size Fractions (Vol)', val: `<100 nm: ${run.couplings.nanoFractionLt100NmPct}%`, note: `<1 µm: ${run.couplings.submicronFractionLt1UmPct}% · <10 µm: ${run.couplings.finesLt10UmPct}%` },
            ].map((c) => (
              <div key={c.label} className="rounded-xl border border-slate-300 p-3 space-y-0.5" style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}>
                <div className="text-[10px] font-semibold uppercase" style={{ color: '#64748B' }}>{c.label}</div>
                <div className="text-base font-extrabold font-mono">{c.val}</div>
                <div className="text-[10.5px]" style={{ color: '#475569' }}>{c.note}</div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
