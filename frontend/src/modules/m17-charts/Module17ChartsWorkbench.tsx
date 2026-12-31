import React, { useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  Download,
  Eye,
  FileSpreadsheet,
  LayoutGrid,
  Palette,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  ShieldCheck,
  Sparkles,
  Trash2,
  Undo2,
  Upload,
  AlertTriangle,
  XCircle,
} from 'lucide-react';
import type { ExperimentLedger } from '../../types/experiment';
import {
  M17_JOURNAL_PRESETS,
  M17_SOURCE_META,
  type M17AspectPreset,
  type M17CanvasBg,
  type M17ChartType,
  type M17ColorMode,
  type M17DataSource,
  type M17FigureConfig,
  type M17JournalPreset,
  type M17LineStyle,
  type M17MarkerShape,
  type M17PanelLayout,
  type M17SavedFigure,
  type M17UiTheme,
  type Module17Assessment,
} from '../../types/module17';
import {
  computeBlandAltman,
  computeBoxSummaries,
  computeGroupStats,
  computeLinearRegression,
  computeM17Hash,
  createInitialModule17Assessment,
  formatP,
  generateM17Caption,
  parseM17Csv,
  pullM17SourceData,
  runM17Preflight,
} from './chartsEngine';
import { M17SvgFigure } from './M17SvgFigure';

interface Props {
  ledger: ExperimentLedger;
  updateLedger: (updater: (prev: ExperimentLedger) => ExperimentLedger) => void;
}

const CHART_TYPES: Array<{ id: M17ChartType; label: string }> = [
  { id: 'line_symbol', label: 'Line + Symbol' },
  { id: 'scatter', label: 'Scatter' },
  { id: 'bar_sd', label: 'Bar ± SD' },
  { id: 'box_whisker', label: 'Box & Whisker' },
  { id: 'stacked_overlay', label: 'Stacked Overlay' },
  { id: 'dual_y', label: 'Dual-Y Axis' },
  { id: 'bland_altman', label: 'Bland–Altman' },
];

const SOURCES: M17DataSource[] = [
  'm16_dissolution',
  'm15_batches',
  'm14_sweep',
  'm13_psd',
  'm12_dsc',
  'm11_ftir',
  'm9_uvvis',
  'custom_csv',
];

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function exportSvgElement(svgEl: SVGSVGElement | null, filename: string) {
  if (!svgEl) return;
  const serialized = new XMLSerializer().serializeToString(svgEl);
  downloadBlob(new Blob([serialized], { type: 'image/svg+xml;charset=utf-8' }), filename);
}

function exportSvgAsPng(svgEl: SVGSVGElement | null, filename: string, scale = 3) {
  if (!svgEl) return;
  const vb = svgEl.viewBox.baseVal;
  const w = vb && vb.width ? vb.width : 760;
  const h = vb && vb.height ? vb.height : 440;
  const serialized = new XMLSerializer().serializeToString(svgEl);
  const svgBlob = new Blob([serialized], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(svgBlob);
  const img = new Image();
  img.onload = () => {
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(w * scale);
    canvas.height = Math.round(h * scale);
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      canvas.toBlob((blob) => {
        if (blob) downloadBlob(blob, filename);
      }, 'image/png');
    }
    URL.revokeObjectURL(url);
  };
  img.src = url;
}

export const Module17ChartsWorkbench: React.FC<Props> = ({ ledger, updateLedger }) => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const composerRef = useRef<HTMLDivElement | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [refInput, setRefInput] = useState({ axis: 'y' as 'x' | 'y', value: '85', label: 'Spec 85%' });
  const [csvError, setCsvError] = useState<string | null>(null);
  const [canvasZoom, setCanvasZoom] = useState<75 | 100 | 125>(100);
  const [history, setHistory] = useState<M17FigureConfig[]>([]);

  const assessment: Module17Assessment = useMemo(
    () => ledger.module17_assessment ?? createInitialModule17Assessment(ledger),
    [ledger]
  );
  const cfg = assessment.activeFigure;
  const uiTheme: M17UiTheme = assessment.uiTheme || 'paper';
  const aspectDims =
    cfg.aspectPreset === '4:3' ? { w: 720, h: 520 } : cfg.aspectPreset === '2:1' ? { w: 860, h: 430 } : { w: 760, h: 440 };

  const commit = (next: Module17Assessment) => {
    updateLedger((prev) => ({
      ...prev,
      module17_assessment: { ...next, updatedAt: new Date().toISOString() },
    }));
  };

  const patchFig = (patch: Partial<M17FigureConfig>, pushUndo = true) => {
    if (pushUndo) {
      setHistory((prev) => [...prev.slice(-14), JSON.parse(JSON.stringify(cfg))]);
    }
    commit({ ...assessment, activeFigure: { ...cfg, ...patch } });
  };

  const undoFig = () => {
    if (!history.length) return;
    const prevCfg = history[history.length - 1];
    setHistory((h) => h.slice(0, -1));
    commit({ ...assessment, activeFigure: prevCfg });
    flash('Undid last figure change.');
  };

  const flash = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2600);
  };

  const provenanceHash = useMemo(() => computeM17Hash({ exp: ledger.experiment_id, cfg }), [ledger.experiment_id, cfg]);
  const regression = useMemo(() => {
    const first = cfg.series.find((s) => s.visible && s.points.length >= 3);
    return first ? computeLinearRegression(first) : null;
  }, [cfg.series]);
  const groupStats = useMemo(() => computeGroupStats(cfg.series), [cfg.series]);
  const boxSummaries = useMemo(() => computeBoxSummaries(cfg.series), [cfg.series]);
  const blandAltman = useMemo(() => computeBlandAltman(cfg.series), [cfg.series]);
  const preflight = useMemo(() => runM17Preflight(cfg), [cfg]);
  const caption = useMemo(
    () => generateM17Caption(cfg, ledger.experiment_id, regression, groupStats, blandAltman),
    [cfg, ledger.experiment_id, regression, groupStats, blandAltman]
  );

  const applySource = (source: M17DataSource) => {
    if (source === 'custom_csv') {
      const parsed = parseM17Csv(cfg.customCsv, M17_JOURNAL_PRESETS[cfg.preset].palette);
      if (parsed.error) {
        setCsvError(parsed.error);
        return;
      }
      setCsvError(null);
      patchFig({ source, dataGate: 'CUSTOM_CSV', xLabel: parsed.xLabel, yLabel: parsed.yLabel, series: parsed.series, refLines: [] });
      flash('Loaded custom CSV into Figure Studio.');
      return;
    }
    const pulled = pullM17SourceData(ledger, source, cfg.preset);
    patchFig({
      source,
      title: pulled.title,
      xLabel: pulled.xLabel,
      yLabel: pulled.yLabel,
      y2Label: pulled.y2Label,
      dataGate: pulled.dataGate,
      series: pulled.series,
      refLines: pulled.refLines,
    });
    flash(`Synced live data from ${M17_SOURCE_META[source].short}.`);
  };

  const applyPreset = (presetId: M17JournalPreset) => {
    const spec = M17_JOURNAL_PRESETS[presetId];
    patchFig({
      preset: presetId,
      boxFrame: spec.boxFrame,
      showGrid: spec.showGridDefault,
      series: cfg.series.map((s, i) => ({ ...s, color: spec.palette[i % spec.palette.length] })),
    });
  };

  const autoFixPreflight = () => {
    const spec = M17_JOURNAL_PRESETS.Nature;
    patchFig({
      dpi: Math.max(300, cfg.dpi) as 300 | 600,
      fontSizePt: Math.max(8, Math.min(12, cfg.fontSizePt)),
      showAuditFootnote: true,
      preset: 'Nature',
      series: cfg.series.map((s, i) => ({ ...s, color: spec.palette[i % spec.palette.length] })),
    });
    flash('Auto-fixed DPI, font size, Okabe-Ito palette & audit footnote.');
  };

  const saveFigure = () => {
    const nextIdx = assessment.savedFigures.length + 1;
    const figId = `Fig-${nextIdx}`;
    const saved: M17SavedFigure = {
      figId,
      label: `Fig ${nextIdx}: ${cfg.title.slice(0, 32)}`,
      config: JSON.parse(JSON.stringify(cfg)),
      provenanceHash,
      caption,
      savedAt: new Date().toISOString(),
    };
    const nextSlots = [...assessment.composerSlots];
    const emptyIdx = nextSlots.findIndex((s) => s === null);
    if (emptyIdx >= 0) nextSlots[emptyIdx] = figId;
    commit({ ...assessment, savedFigures: [...assessment.savedFigures, saved], composerSlots: nextSlots });
    flash(`Saved ${figId} to gallery & assigned to composer.`);
  };

  const sendCaptionToM19 = () => {
    updateLedger((prev) => ({
      ...prev,
      m19: [
        ...(prev.m19 || []),
        {
          id: `note-${Date.now()}`,
          stepId: 17,
          category: 'Manuscript',
          text: caption,
          timestamp: new Date().toISOString(),
        },
      ],
    }));
    flash('Figure caption sent to Module 19 Notes.');
  };

  const exportCsv = () => {
    const vis = cfg.series.filter((s) => s.visible && s.points.length > 0);
    if (!vis.length) return;
    const maxLen = Math.max(...vis.map((s) => s.points.length));
    const header = ['X', ...vis.flatMap((s) => [s.name, `${s.name}_err`])].join(',');
    const rows: string[] = [header];
    for (let i = 0; i < maxLen; i++) {
      const xVal = vis[0].points[i]?.x ?? '';
      const cols = vis.flatMap((s) => [s.points[i]?.y ?? '', s.points[i]?.err ?? '']);
      rows.push([xVal, ...cols].join(','));
    }
    downloadBlob(new Blob([rows.join('\n')], { type: 'text/csv;charset=utf-8' }), `${ledger.experiment_id}_m17_data.csv`);
  };

  const handleCsvFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result || '');
      const parsed = parseM17Csv(text, M17_JOURNAL_PRESETS[cfg.preset].palette);
      if (parsed.error) {
        setCsvError(parsed.error);
        return;
      }
      setCsvError(null);
      patchFig({ source: 'custom_csv', customCsv: text, dataGate: 'CUSTOM_CSV', xLabel: parsed.xLabel, yLabel: parsed.yLabel, series: parsed.series });
      flash(`Imported ${f.name} (${parsed.series.length} series).`);
    };
    reader.readAsText(f);
  };

  const exportComposerPng = () => {
    const wrap = composerRef.current;
    if (!wrap) return;
    const svgs = Array.from(wrap.querySelectorAll('svg'));
    if (!svgs.length) return;
    const cols = assessment.composerLayout === '1x2' ? 2 : 2;
    const rows = assessment.composerLayout === '1x2' ? 1 : 2;
    const cellW = 760;
    const cellH = 440;
    const canvas = document.createElement('canvas');
    canvas.width = cols * cellW;
    canvas.height = rows * cellH + 46;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#0F172A';
    ctx.font = 'bold 22px Arial';
    ctx.textAlign = 'center';
    ctx.fillText(assessment.composerTitle, canvas.width / 2, 30);

    let loaded = 0;
    svgs.slice(0, cols * rows).forEach((s, idx) => {
      const blob = new Blob([new XMLSerializer().serializeToString(s)], { type: 'image/svg+xml;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const img = new Image();
      img.onload = () => {
        const cx = (idx % cols) * cellW;
        const cy = 46 + Math.floor(idx / cols) * cellH;
        ctx.drawImage(img, cx, cy, cellW, cellH);
        URL.revokeObjectURL(url);
        loaded++;
        if (loaded === Math.min(svgs.length, cols * rows)) {
          canvas.toBlob((out) => {
            if (out) downloadBlob(out, `${ledger.experiment_id}_composite_figure.png`);
          }, 'image/png');
        }
      };
      img.src = url;
    });
  };

  const passCount = preflight.filter((c) => c.status === 'pass').length;

  return (
    <div className="space-y-4" data-m17-theme={uiTheme}>
      {/* Header Banner */}
      <div className="m17-card rounded-xl border p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-sky-100 text-sky-800">MODULE 17 / 19</span>
            <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800">{cfg.dataGate}</span>
            <span className="px-2 py-0.5 rounded-full text-[11px] font-mono font-semibold bg-slate-100 text-slate-700">{provenanceHash}</span>
          </div>
          <h2 className="text-lg font-bold mt-1">
            Origin-Style Publication Figure Studio
          </h2>
          <p className="text-xs m17-muted">
            Live-linked to M9–M16 · Real t-test/ANOVA & 95% CI · Journal Pre-Flight · Colorblind Preview · Multi-Panel A/B/C/D Composer
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {/* UI Theme Switcher */}
          <div className="m17-subcard inline-flex items-center gap-1 px-2 py-1 rounded-lg border">
            <Palette className="w-3.5 h-3.5 m17-muted" />
            {([['paper', 'Paper'], ['dark', 'Dark'], ['contrast', 'Contrast']] as Array<[M17UiTheme, string]>).map(([id, lbl]) => (
              <button
                key={id}
                onClick={() => commit({ ...assessment, uiTheme: id })}
                className={`px-2 py-0.5 rounded text-[11px] font-semibold transition ${
                  uiTheme === id ? 'bg-sky-600 text-white' : 'm17-muted hover:opacity-80'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>
          <button
            onClick={undoFig}
            disabled={!history.length}
            title="Undo last figure edit"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold border border-slate-300 bg-white text-slate-800 disabled:opacity-40"
          >
            <Undo2 className="w-3.5 h-3.5" /> Undo
          </button>
          <button
            onClick={() => { applySource(cfg.source); flash('Reset active figure from source.'); }}
            title="Reset to source defaults"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold border border-slate-300 bg-white text-slate-800"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Reset
          </button>
          <button
            onClick={saveFigure}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-sky-600 text-white hover:bg-sky-700"
          >
            <Save className="w-3.5 h-3.5" /> Save ({assessment.savedFigures.length})
          </button>
          <button
            onClick={() => exportSvgElement(svgRef.current, `${ledger.experiment_id}_m17.svg`)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold border border-slate-300 bg-white text-slate-800"
          >
            <Download className="w-3.5 h-3.5" /> SVG
          </button>
          <button
            onClick={() => exportSvgAsPng(svgRef.current, `${ledger.experiment_id}_m17_300dpi.png`, 3)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold border border-slate-300 bg-white text-slate-800"
          >
            <Download className="w-3.5 h-3.5" /> 300 DPI
          </button>
          <button
            onClick={() => exportSvgAsPng(svgRef.current, `${ledger.experiment_id}_m17_600dpi.png`, 6)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold border border-slate-300 bg-white text-slate-800"
          >
            <Download className="w-3.5 h-3.5" /> 600 DPI
          </button>
        </div>
      </div>

      {toast && (
        <div className="px-3 py-2 rounded-lg text-xs font-semibold bg-emerald-50 border border-emerald-200 text-emerald-800">
          {toast}
        </div>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: 'studio', label: 'Figure Studio', icon: Sparkles },
          { id: 'stats', label: 'Data & Stats', icon: FileSpreadsheet },
          { id: 'preflight', label: `Pre-Flight (${passCount}/${preflight.length}) & Gallery`, icon: ShieldCheck },
          { id: 'composer', label: 'Multi-Panel A/B/C/D', icon: LayoutGrid },
        ].map((t) => {
          const Icon = t.icon;
          const active = assessment.activeTab === t.id;
          return (
            <button
              key={t.id}
              onClick={() => commit({ ...assessment, activeTab: t.id as Module17Assessment['activeTab'] })}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold border transition ${
                active ? 'bg-slate-900 text-white border-slate-900' : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
              }`}
            >
              <Icon className="w-3.5 h-3.5" /> {t.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: FIGURE STUDIO */}
      {assessment.activeTab === 'studio' && (
        <div className="space-y-4">
          {/* Quick Source Pills */}
          <div className="m17-card rounded-xl border p-3">
            <div className="text-[11px] font-bold uppercase tracking-wider m17-muted mb-2">
              Live Data Source Pull (Sync from Active Experiment Ledger)
            </div>
            <div className="flex flex-wrap gap-1.5">
              {SOURCES.map((src) => {
                const active = cfg.source === src;
                return (
                  <button
                    key={src}
                    onClick={() => applySource(src)}
                    className={`px-2.5 py-1 rounded-md text-xs font-semibold border ${
                      active ? 'bg-sky-600 text-white border-sky-600' : 'm17-subcard hover:opacity-85'
                    }`}
                  >
                    {M17_SOURCE_META[src].short}
                  </button>
                );
              })}
              <button
                onClick={() => applySource(cfg.source)}
                className="ml-auto inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold border border-emerald-400 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
              >
                <RefreshCw className="w-3 h-3" /> Refresh
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Main Figure Canvas */}
            <div className="lg:col-span-8 space-y-3">
              {/* Canvas Flexibility Bar */}
              <div className="m17-card rounded-xl border px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <div className="flex items-center gap-1.5">
                  <span className="font-bold m17-muted">Ratio:</span>
                  {(['16:9', '4:3', '2:1'] as M17AspectPreset[]).map((ar) => (
                    <button
                      key={ar}
                      onClick={() => patchFig({ aspectPreset: ar })}
                      className={`px-2 py-0.5 rounded border font-semibold ${
                        (cfg.aspectPreset || '16:9') === ar ? 'bg-sky-600 text-white border-sky-600' : 'm17-subcard'
                      }`}
                    >
                      {ar}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="font-bold m17-muted">Canvas:</span>
                  {([['#FFFFFF', 'White'], ['#FFFDF7', 'Ivory'], ['transparent', 'Transp']] as Array<[M17CanvasBg, string]>).map(([bg, lbl]) => (
                    <button
                      key={bg}
                      onClick={() => patchFig({ canvasBg: bg })}
                      className={`px-2 py-0.5 rounded border font-semibold ${
                        (cfg.canvasBg || '#FFFFFF') === bg ? 'bg-sky-600 text-white border-sky-600' : 'm17-subcard'
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="font-bold m17-muted">Zoom:</span>
                  {([75, 100, 125] as Array<75 | 100 | 125>).map((z) => (
                    <button
                      key={z}
                      onClick={() => setCanvasZoom(z)}
                      className={`px-2 py-0.5 rounded border font-semibold ${
                        canvasZoom === z ? 'bg-sky-600 text-white border-sky-600' : 'm17-subcard'
                      }`}
                    >
                      {z}%
                    </button>
                  ))}
                </div>
              </div>

              <div className="rounded-xl border border-slate-300 overflow-auto shadow-sm" style={{ backgroundColor: cfg.canvasBg === 'transparent' ? '#F8FAFC' : (cfg.canvasBg || '#FFFFFF') }}>
                <div style={{ width: `${canvasZoom}%`, minWidth: '100%', maxWidth: canvasZoom === 125 ? '125%' : '100%', margin: '0 auto' }}>
                  <M17SvgFigure
                    svgRef={svgRef}
                    config={cfg}
                    experimentId={ledger.experiment_id}
                    provenanceHash={provenanceHash}
                    regression={regression}
                    groupStats={groupStats}
                    boxSummaries={boxSummaries}
                    blandAltman={blandAltman}
                    width={aspectDims.w}
                    height={aspectDims.h}
                  />
                </div>
              </div>

              {/* Auto Caption Bar */}
              <div className="m17-card rounded-xl border border-slate-200 p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-800">Auto-Generated Reviewer-Ready Figure Caption</span>
                  <div className="flex gap-1.5">
                    <button
                      onClick={() => { navigator.clipboard?.writeText(caption); flash('Caption copied to clipboard.'); }}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-semibold border border-slate-300 hover:bg-slate-50"
                    >
                      <Copy className="w-3 h-3" /> Copy
                    </button>
                    <button
                      onClick={sendCaptionToM19}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-semibold bg-slate-900 text-white hover:bg-slate-800"
                    >
                      → Send to M19
                    </button>
                    <button
                      onClick={exportCsv}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-semibold border border-slate-300 hover:bg-slate-50"
                    >
                      <Download className="w-3 h-3" /> CSV
                    </button>
                  </div>
                </div>
                <p className="text-xs text-slate-700 leading-relaxed">{caption}</p>
              </div>
            </div>

            {/* Right Origin-Style Inspector */}
            <div className="m17-card lg:col-span-4 space-y-3 rounded-xl border border-slate-200 p-3">
              <div className="text-xs font-bold uppercase tracking-wider text-slate-600">Origin-Style Inspector</div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">Chart Type</label>
                  <select
                    className="w-full px-2 py-1 border border-slate-300 rounded text-xs bg-white text-slate-900"
                    value={cfg.chartType}
                    onChange={(e) => patchFig({ chartType: e.target.value as M17ChartType })}
                  >
                    {CHART_TYPES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">Journal Preset</label>
                  <select
                    className="w-full px-2 py-1 border border-slate-300 rounded text-xs bg-white text-slate-900"
                    value={cfg.preset}
                    onChange={(e) => applyPreset(e.target.value as M17JournalPreset)}
                  >
                    {Object.values(M17_JOURNAL_PRESETS).map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">Title</label>
                <input
                  className="w-full px-2 py-1 border border-slate-300 rounded text-xs bg-white text-slate-900"
                  value={cfg.title}
                  onChange={(e) => patchFig({ title: e.target.value })}
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">X-Axis Label</label>
                  <input className="w-full px-2 py-1 border border-slate-300 rounded text-xs bg-white text-slate-900" value={cfg.xLabel} onChange={(e) => patchFig({ xLabel: e.target.value })} />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">Y-Axis Label</label>
                  <input className="w-full px-2 py-1 border border-slate-300 rounded text-xs bg-white text-slate-900" value={cfg.yLabel} onChange={(e) => patchFig({ yLabel: e.target.value })} />
                </div>
              </div>

              {/* Colorblind / Grayscale Simulator */}
              <div>
                <label className="flex items-center gap-1 text-[11px] font-semibold text-slate-600 mb-1">
                  <Eye className="w-3 h-3" /> Print / Accessibility Preview
                </label>
                <div className="grid grid-cols-3 gap-1">
                  {(['normal', 'deuteranopia', 'grayscale'] as M17ColorMode[]).map((m) => (
                    <button
                      key={m}
                      onClick={() => patchFig({ colorMode: m })}
                      className={`px-2 py-1 rounded text-[11px] font-semibold border capitalize ${
                        cfg.colorMode === m ? 'bg-slate-900 text-white border-slate-900' : 'bg-slate-50 text-slate-700 border-slate-200'
                      }`}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </div>

              {/* Toggles */}
              <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                {[
                  ['showErrorBars', 'Error Bars (±SD)'],
                  ['showTrendline', 'Trendline + R²'],
                  ['showCiBand', '95% CI Band'],
                  ['showSignificance', 'Sig Stars (* / **)'],
                  ['showGrid', 'Gridlines'],
                  ['boxFrame', 'Box Frame'],
                  ['logX', 'Log₁₀ X-Axis'],
                  ['logY', 'Log₁₀ Y-Axis'],
                  ['showDataLabels', 'Data Labels'],
                  ['showAuditFootnote', 'Audit Footnote'],
                ].map(([key, label]) => (
                  <label key={key} className="flex items-center gap-1.5 cursor-pointer text-slate-800">
                    <input
                      type="checkbox"
                      checked={Boolean(cfg[key as keyof M17FigureConfig])}
                      onChange={(e) => patchFig({ [key]: e.target.checked } as Partial<M17FigureConfig>)}
                    />
                    {label}
                  </label>
                ))}
              </div>

              {/* DPI & Font Size */}
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-semibold m17-muted mb-0.5">DPI Target</label>
                  <select className="w-full px-2 py-1 border rounded text-xs" value={cfg.dpi} onChange={(e) => patchFig({ dpi: Number(e.target.value) as 150 | 300 | 600 })}>
                    <option value={150}>150 DPI (Draft)</option>
                    <option value={300}>300 DPI (Journal)</option>
                    <option value={600}>600 DPI (Line Art)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold m17-muted mb-0.5">Font Size (pt)</label>
                  <input type="number" min={6} max={14} className="w-full px-2 py-1 border rounded text-xs" value={cfg.fontSizePt} onChange={(e) => patchFig({ fontSizePt: Number(e.target.value) || 9 })} />
                </div>
              </div>

              {/* Font Family Override */}
              <div>
                <label className="block text-[11px] font-semibold m17-muted mb-0.5">Journal Font Family</label>
                <select
                  className="w-full px-2 py-1 border rounded text-xs"
                  value={cfg.fontFamilyOverride || ''}
                  onChange={(e) => patchFig({ fontFamilyOverride: e.target.value || undefined })}
                >
                  <option value="">Preset Default ({M17_JOURNAL_PRESETS[cfg.preset].label})</option>
                  <option value="Arial, Helvetica, sans-serif">Arial / Helvetica (Sans)</option>
                  <option value="Inter, system-ui, sans-serif">Inter (Modern Sans)</option>
                  <option value="Times New Roman, Georgia, serif">Times New Roman (Serif)</option>
                  <option value="Courier New, monospace">Monospace</option>
                </select>
              </div>

              {/* Manual Axis Bounds */}
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold m17-muted">Axis Bounds (blank = Auto)</span>
                  {(cfg.xMin != null || cfg.xMax != null || cfg.yMin != null || cfg.yMax != null) && (
                    <button
                      onClick={() => patchFig({ xMin: undefined, xMax: undefined, yMin: undefined, yMax: undefined })}
                      className="text-[10px] font-bold text-sky-600 hover:underline"
                    >
                      Auto Reset
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-4 gap-1">
                  {([['xMin', 'X min'], ['xMax', 'X max'], ['yMin', 'Y min'], ['yMax', 'Y max']] as const).map(([key, ph]) => (
                    <input
                      key={key}
                      type="number"
                      placeholder={ph}
                      className="w-full px-1.5 py-0.5 border rounded text-[11px]"
                      value={cfg[key] ?? ''}
                      onChange={(e) => {
                        const raw = e.target.value;
                        patchFig({ [key]: raw === '' ? undefined : Number(raw) } as Partial<M17FigureConfig>);
                      }}
                    />
                  ))}
                </div>
              </div>

              {/* Per-series styling */}
              <div className="border-t border-slate-200 pt-2 space-y-1.5">
                <div className="text-[11px] font-bold text-slate-600">Series ({cfg.series.length})</div>
                {cfg.series.map((s, idx) => (
                  <div key={s.id} className="flex items-center gap-1.5 text-[11px]">
                    <input
                      type="checkbox"
                      checked={s.visible}
                      onChange={(e) => {
                        const next = cfg.series.map((x, i) => (i === idx ? { ...x, visible: e.target.checked } : x));
                        patchFig({ series: next });
                      }}
                    />
                    <input
                      type="color"
                      value={s.color}
                      onChange={(e) => {
                        const next = cfg.series.map((x, i) => (i === idx ? { ...x, color: e.target.value } : x));
                        patchFig({ series: next });
                      }}
                      className="w-5 h-5 rounded border border-slate-300 cursor-pointer"
                    />
                    <input
                      className="flex-1 min-w-0 px-1.5 py-0.5 border border-slate-200 rounded bg-white text-slate-900"
                      value={s.name}
                      onChange={(e) => {
                        const next = cfg.series.map((x, i) => (i === idx ? { ...x, name: e.target.value } : x));
                        patchFig({ series: next });
                      }}
                    />
                    <select
                      value={s.lineStyle}
                      onChange={(e) => {
                        const next = cfg.series.map((x, i) => (i === idx ? { ...x, lineStyle: e.target.value as M17LineStyle } : x));
                        patchFig({ series: next });
                      }}
                      title="Line style"
                      className="px-1 py-0.5 border rounded"
                    >
                      <option value="solid">—</option>
                      <option value="dashed">- -</option>
                      <option value="dotted">···</option>
                    </select>
                    <select
                      value={s.marker}
                      onChange={(e) => {
                        const next = cfg.series.map((x, i) => (i === idx ? { ...x, marker: e.target.value as M17MarkerShape } : x));
                        patchFig({ series: next });
                      }}
                      title="Marker shape"
                      className="px-1 py-0.5 border rounded"
                    >
                      <option value="circle">●</option>
                      <option value="square">■</option>
                      <option value="triangle">▲</option>
                      <option value="diamond">◆</option>
                    </select>
                    {cfg.chartType === 'dual_y' && (
                      <button
                        onClick={() => {
                          const next = cfg.series.map((x, i) => (i === idx ? { ...x, axis: x.axis === 'right' ? 'left' : 'right' } : x)) as typeof cfg.series;
                          patchFig({ series: next });
                        }}
                        className="px-1.5 py-0.5 rounded border border-slate-300 text-[10px] font-bold"
                      >
                        {s.axis === 'right' ? 'Y2' : 'Y1'}
                      </button>
                    )}
                  </div>
                ))}
              </div>

              {/* Reference Lines */}
              <div className="border-t border-slate-200 pt-2 space-y-1.5">
                <div className="text-[11px] font-bold text-slate-600">Reference Lines</div>
                <div className="flex gap-1">
                  <select className="px-1 py-0.5 border border-slate-300 rounded text-[11px] bg-white" value={refInput.axis} onChange={(e) => setRefInput({ ...refInput, axis: e.target.value as 'x' | 'y' })}>
                    <option value="y">Y</option>
                    <option value="x">X</option>
                  </select>
                  <input className="w-14 px-1 py-0.5 border border-slate-300 rounded text-[11px] bg-white" value={refInput.value} onChange={(e) => setRefInput({ ...refInput, value: e.target.value })} placeholder="Val" />
                  <input className="flex-1 min-w-0 px-1 py-0.5 border border-slate-300 rounded text-[11px] bg-white" value={refInput.label} onChange={(e) => setRefInput({ ...refInput, label: e.target.value })} placeholder="Label" />
                  <button
                    onClick={() => {
                      const val = Number(refInput.value);
                      if (!Number.isFinite(val)) return;
                      patchFig({
                        refLines: [...cfg.refLines, { id: `rl-${Date.now()}`, axis: refInput.axis, value: val, label: refInput.label || `${val}`, color: '#DC2626', style: 'dashed' }],
                      });
                    }}
                    className="px-2 py-0.5 rounded bg-slate-900 text-white text-[11px] font-bold"
                  >
                    <Plus className="w-3 h-3" />
                  </button>
                </div>
                {cfg.refLines.map((rl) => (
                  <div key={rl.id} className="flex items-center justify-between text-[11px] px-2 py-0.5 rounded bg-slate-50 border border-slate-200">
                    <span>{rl.axis.toUpperCase()} = {rl.value} ({rl.label})</span>
                    <button onClick={() => patchFig({ refLines: cfg.refLines.filter((r) => r.id !== rl.id) })} className="text-rose-600 hover:text-rose-800">
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: DATA & STATS */}
      {assessment.activeTab === 'stats' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* CSV / TSV Import */}
          <div className="m17-card rounded-xl border border-slate-200 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold">CSV / TSV Data Input</h3>
              <label className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-slate-300 text-xs font-semibold cursor-pointer hover:bg-slate-50">
                <Upload className="w-3.5 h-3.5" /> Upload CSV
                <input type="file" accept=".csv,.tsv,.txt" className="hidden" onChange={handleCsvFile} />
              </label>
            </div>
            <p className="text-[11px] text-slate-600">
              Format: <code>X, Series1, Series2, ...</code> or <code>X, Y, SD</code> (auto-enables error bars).
            </p>
            <textarea
              className="w-full h-44 p-2.5 border border-slate-300 rounded-lg font-mono text-xs bg-white text-slate-900"
              value={cfg.customCsv}
              onChange={(e) => patchFig({ customCsv: e.target.value })}
            />
            {csvError && <p className="text-xs font-semibold text-rose-600">{csvError}</p>}
            <button
              onClick={() => applySource('custom_csv')}
              className="px-4 py-1.5 rounded-lg bg-sky-600 text-white text-xs font-semibold hover:bg-sky-700"
            >
              Plot CSV Data
            </button>
          </div>

          {/* Statistical Analysis Readout */}
          <div className="space-y-3">
            {/* Group Stats (t-test / ANOVA) */}
            <div className="m17-card rounded-xl border border-slate-200 p-4 space-y-2">
              <h3 className="text-sm font-bold">Hypothesis Testing (Welch t-test / 1-Way ANOVA)</h3>
              <p className="text-xs text-slate-700">{groupStats.note}</p>
              {groupStats.pairwise.length > 0 && (
                <table className="w-full text-xs text-left border-t border-b border-slate-200 mt-2">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-600">
                      <th className="py-1.5">Comparison</th>
                      <th className="py-1.5">Δ Mean</th>
                      <th className="py-1.5">t (df)</th>
                      <th className="py-1.5">p (adj)</th>
                      <th className="py-1.5">Sig</th>
                    </tr>
                  </thead>
                  <tbody>
                    {groupStats.pairwise.map((pw, i) => (
                      <tr key={i} className="border-b border-slate-100">
                        <td className="py-1.5 font-medium">{pw.groupA} vs {pw.groupB}</td>
                        <td className="py-1.5 font-mono">{pw.meanDiff}</td>
                        <td className="py-1.5 font-mono">{pw.tStat} ({pw.df})</td>
                        <td className="py-1.5 font-mono">{formatP(pw.pAdj)}</td>
                        <td className="py-1.5 font-bold">{pw.stars}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>

            {/* Regression & ICH Q1A t90 */}
            <div className="m17-card rounded-xl border border-slate-200 p-4 space-y-1.5">
              <h3 className="text-sm font-bold">OLS Regression & ICH Q1A Shelf-Life (t₉₀)</h3>
              {regression ? (
                <div className="text-xs space-y-1 text-slate-700">
                  <div><strong>Series:</strong> {regression.seriesName} (n = {regression.n})</div>
                  <div className="font-mono">{regression.equation}</div>
                  <div>R² = <strong>{regression.r2.toFixed(4)}</strong> · Adj R² = <strong>{regression.adjR2.toFixed(4)}</strong> · RMSE = <strong>{regression.rmse.toFixed(4)}</strong></div>
                  <div>Estimated t₉₀ crossing: <strong>{regression.t90X != null ? regression.t90X : 'N/A (non-decreasing trend)'}</strong></div>
                </div>
              ) : (
                <p className="text-xs text-slate-500">Requires ≥ 3 points on an active series.</p>
              )}
            </div>

            {/* Bland-Altman */}
            <div className="m17-card rounded-xl border border-slate-200 p-4 space-y-1.5">
              <h3 className="text-sm font-bold">Bland–Altman Method Agreement</h3>
              {blandAltman ? (
                <div className="text-xs text-slate-700">
                  Mean bias = <strong>{blandAltman.bias}</strong> · SD(diff) = <strong>{blandAltman.sdDiff}</strong> · 95% LoA = <strong>[{blandAltman.lowerLoa}, {blandAltman.upperLoa}]</strong> (n = {blandAltman.n})
                </div>
              ) : (
                <p className="text-xs text-slate-500">Select ≥ 2 visible series with ≥ 3 paired points.</p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: PRE-FLIGHT & GALLERY */}
      {assessment.activeTab === 'preflight' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="m17-card rounded-xl border border-slate-200 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold">Journal Submission Pre-Flight Check ({passCount}/{preflight.length})</h3>
              <button
                onClick={autoFixPreflight}
                className="px-3 py-1 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700"
              >
                Auto-Fix All
              </button>
            </div>
            <div className="space-y-2">
              {preflight.map((c) => (
                <div key={c.id} className="flex items-start gap-2.5 p-2.5 rounded-lg border border-slate-200 bg-slate-50">
                  {c.status === 'pass' ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 mt-0.5 shrink-0" />
                  ) : c.status === 'warn' ? (
                    <AlertTriangle className="w-4 h-4 text-amber-600 mt-0.5 shrink-0" />
                  ) : (
                    <XCircle className="w-4 h-4 text-rose-600 mt-0.5 shrink-0" />
                  )}
                  <div className="text-xs">
                    <div className="font-bold text-slate-900">{c.label}</div>
                    <div className="text-slate-600">{c.detail}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="m17-card rounded-xl border border-slate-200 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold">Saved Figure Gallery ({assessment.savedFigures.length})</h3>
              <button onClick={saveFigure} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-sky-600 text-white text-xs font-semibold">
                <Save className="w-3 h-3" /> Save Current
              </button>
            </div>
            {assessment.savedFigures.length === 0 ? (
              <p className="text-xs text-slate-500 py-6 text-center">No saved figures yet. Click <strong>Save Figure</strong> to build your manuscript gallery and populate the Multi-Panel A/B/C/D Composer.</p>
            ) : (
              <div className="space-y-2 max-h-96 overflow-y-auto">
                {assessment.savedFigures.map((sf) => (
                  <div key={sf.figId} className="p-2.5 rounded-lg border border-slate-200 flex items-center justify-between gap-2 bg-slate-50">
                    <div className="min-w-0">
                      <div className="text-xs font-bold truncate">{sf.label}</div>
                      <div className="text-[10px] font-mono text-slate-500">{sf.provenanceHash} · {sf.config.preset} · {sf.config.dpi} DPI</div>
                    </div>
                    <div className="flex gap-1.5 shrink-0">
                      <button
                        onClick={() => { commit({ ...assessment, activeTab: 'studio', activeFigure: JSON.parse(JSON.stringify(sf.config)) }); flash(`Loaded ${sf.figId}.`); }}
                        className="px-2 py-1 rounded text-[11px] font-semibold border border-slate-300 bg-white hover:bg-slate-100"
                      >
                        Load
                      </button>
                      <button
                        onClick={() => {
                          commit({
                            ...assessment,
                            savedFigures: assessment.savedFigures.filter((x) => x.figId !== sf.figId),
                            composerSlots: assessment.composerSlots.map((id) => (id === sf.figId ? null : id)),
                          });
                        }}
                        className="px-2 py-1 rounded text-[11px] text-rose-600 border border-rose-200 bg-white hover:bg-rose-50"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: MULTI-PANEL COMPOSER (A / B / C / D) */}
      {assessment.activeTab === 'composer' && (
        <div className="space-y-4">
          <div className="m17-card rounded-xl border border-slate-200 p-3 flex flex-wrap items-center justify-between gap-3">
            <input
              className="flex-1 min-w-[220px] px-3 py-1.5 border border-slate-300 rounded-lg text-xs font-semibold bg-white text-slate-900"
              value={assessment.composerTitle}
              onChange={(e) => commit({ ...assessment, composerTitle: e.target.value })}
            />
            <div className="flex items-center gap-2">
              {(['1x2', '2x2'] as M17PanelLayout[]).map((l) => (
                <button
                  key={l}
                  onClick={() => commit({ ...assessment, composerLayout: l })}
                  className={`px-2.5 py-1 rounded text-xs font-semibold border ${
                    assessment.composerLayout === l ? 'bg-slate-900 text-white border-slate-900' : 'bg-white text-slate-700 border-slate-300'
                  }`}
                >
                  {l}
                </button>
              ))}
              <button
                onClick={exportComposerPng}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-600 text-white text-xs font-semibold hover:bg-sky-700"
              >
                <Download className="w-3.5 h-3.5" /> Export Composite PNG
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {(assessment.composerLayout === '1x2' ? [0, 1] : [0, 1, 2, 3]).map((slotIdx) => (
              <div key={slotIdx} className="m17-card rounded-lg border border-slate-200 p-2">
                <label className="block text-[11px] font-bold mb-1">Panel {String.fromCharCode(65 + slotIdx)}</label>
                <select
                  className="w-full px-2 py-1 border border-slate-300 rounded text-xs bg-white text-slate-900"
                  value={assessment.composerSlots[slotIdx] || ''}
                  onChange={(e) => {
                    const next = [...assessment.composerSlots];
                    next[slotIdx] = e.target.value || null;
                    commit({ ...assessment, composerSlots: next });
                  }}
                >
                  <option value="">(Use Active Figure)</option>
                  {assessment.savedFigures.map((sf) => (
                    <option key={sf.figId} value={sf.figId}>{sf.label}</option>
                  ))}
                </select>
              </div>
            ))}
          </div>

          <div
            ref={composerRef}
            className="rounded-xl border border-slate-300 p-4 space-y-2"
            
          >
            <div className="text-center text-sm font-bold">{assessment.composerTitle}</div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {(assessment.composerLayout === '1x2' ? [0, 1] : [0, 1, 2, 3]).map((slotIdx) => {
                const chosenId = assessment.composerSlots[slotIdx];
                const saved = assessment.savedFigures.find((x) => x.figId === chosenId);
                const figCfg = saved ? saved.config : cfg;
                const hash = saved ? saved.provenanceHash : provenanceHash;
                return (
                  <div key={slotIdx} className="border border-slate-200 rounded-lg overflow-hidden">
                    <M17SvgFigure
                      config={figCfg}
                      experimentId={ledger.experiment_id}
                      provenanceHash={hash}
                      panelLabel={String.fromCharCode(65 + slotIdx)}
                      width={680}
                      height={390}
                    />
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
