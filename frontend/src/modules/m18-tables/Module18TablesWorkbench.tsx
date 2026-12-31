import React, { useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  Copy,
  Download,
  Edit3,
  FileCode2,
  FileSpreadsheet,
  FileText,
  Palette,
  Plus,
  RefreshCw,
  Save,
  Table2,
  Trash2,
  Upload,
} from 'lucide-react';
import type { ExperimentLedger } from '../../types/experiment';
import {
  M18_SOURCE_META,
  M18_STYLE_META,
  type M18SavedTable,
  type M18TableSource,
  type M18TableStyle,
  type M18UiTheme,
  type Module18Assessment,
} from '../../types/module18';
import {
  buildM18TableFromLedger,
  computeColumnSummary,
  computeM18Hash,
  createInitialModule18Assessment,
  exportTablesToXlsx,
  formatM18Cell,
  parseM18Csv,
  tableBookletToWordHtml,
  tableToCsv,
  tableToLatex,
  tableToMarkdown,
  tableToWordHtml,
} from './tablesEngine';

interface Props {
  ledger: ExperimentLedger;
  updateLedger: (updater: (prev: ExperimentLedger) => ExperimentLedger) => void;
}

const SOURCES: M18TableSource[] = [
  'experiment_summary',
  'm16_kinetics',
  'm16_dissolution',
  'm15_batches',
  'm14_formulation',
  'm13_psd',
  'm12_dsc',
  'm11_ftir',
  'm9_uvvis',
  'm17_figures',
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

export const Module18TablesWorkbench: React.FC<Props> = ({ ledger, updateLedger }) => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [sortCol, setSortCol] = useState<{ col: number; asc: boolean } | null>(null);
  const [csvError, setCsvError] = useState<string | null>(null);
  const [editMode, setEditMode] = useState(false);

  const exportQuickGraphPng = () => {
    const svgEl = svgRef.current;
    if (!svgEl) return;
    const serialized = new XMLSerializer().serializeToString(svgEl);
    const url = URL.createObjectURL(new Blob([serialized], { type: 'image/svg+xml;charset=utf-8' }));
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = 740 * 3;
      canvas.height = 360 * 3;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        canvas.toBlob((b) => {
          if (b) downloadBlob(b, `${ledger.experiment_id}_m18_graph_300dpi.png`);
        }, 'image/png');
      }
      URL.revokeObjectURL(url);
    };
    img.src = url;
  };

  const assessment: Module18Assessment = useMemo(
    () => ledger.module18_assessment ?? createInitialModule18Assessment(ledger),
    [ledger]
  );
  const tbl = assessment.activeTable;

  const commit = (next: Module18Assessment) => {
    updateLedger((prev) => ({
      ...prev,
      module18_assessment: { ...next, updatedAt: new Date().toISOString() },
    }));
  };

  const flash = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2600);
  };

  const provenanceHash = useMemo(
    () => computeM18Hash({ exp: ledger.experiment_id, tbl, decimals: assessment.decimals }),
    [ledger.experiment_id, tbl, assessment.decimals]
  );

  const loadSource = (source: M18TableSource) => {
    if (source === 'custom_csv') {
      const parsed = parseM18Csv(assessment.customCsv);
      if (parsed.error) {
        setCsvError(parsed.error);
        return;
      }
      setCsvError(null);
    }
    const nextTbl = buildM18TableFromLedger(ledger, source, assessment.customCsv);
    setSortCol(null);
    commit({
      ...assessment,
      activeTable: nextTbl,
      graphXCol: 0,
      graphYCol: Math.min(2, Math.max(1, nextTbl.columns.length - 1)),
    });
    flash(`Loaded ${M18_SOURCE_META[source].short}.`);
  };

  const visibleCols = useMemo(
    () =>
      tbl.columns
        .map((c, idx) => ({ name: c, idx }))
        .filter(({ name }) => !tbl.hiddenCols.includes(name)),
    [tbl.columns, tbl.hiddenCols]
  );

  const displayRows = useMemo(() => {
    const indexed = tbl.rows.map((r, ri) => ({ r, ri }));
    if (sortCol == null) return indexed;
    return [...indexed].sort((a, b) => {
      const va = a.r[sortCol.col];
      const vb = b.r[sortCol.col];
      const na = typeof va === 'number' ? va : Number(va);
      const nb = typeof vb === 'number' ? vb : Number(vb);
      if (Number.isFinite(na) && Number.isFinite(nb)) {
        return sortCol.asc ? na - nb : nb - na;
      }
      return sortCol.asc
        ? String(va ?? '').localeCompare(String(vb ?? ''))
        : String(vb ?? '').localeCompare(String(va ?? ''));
    });
  }, [tbl.rows, sortCol]);

  const saveTable = () => {
    const idx = assessment.savedTables.length + 1;
    const saved: M18SavedTable = {
      tableId: `Table-${idx}`,
      label: `Table ${idx}: ${tbl.title.slice(0, 34)}`,
      data: JSON.parse(JSON.stringify(tbl)),
      style: assessment.style,
      provenanceHash,
      savedAt: new Date().toISOString(),
    };
    commit({ ...assessment, savedTables: [...assessment.savedTables, saved] });
    flash(`Saved ${saved.tableId} to gallery.`);
  };

  const sendCaptionToM19 = () => {
    updateLedger((prev) => ({
      ...prev,
      m19: [
        ...(prev.m19 || []),
        {
          id: `note-${Date.now()}`,
          stepId: 18,
          category: 'Manuscript',
          text: `${tbl.caption} ${tbl.footnote} [${provenanceHash}]`,
          timestamp: new Date().toISOString(),
        },
      ],
    }));
    flash('Table caption sent to Module 19 Notes.');
  };

  const handleCsvFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result || '');
      const parsed = parseM18Csv(text);
      if (parsed.error) {
        setCsvError(parsed.error);
        return;
      }
      setCsvError(null);
      const nextTbl = buildM18TableFromLedger(ledger, 'custom_csv', text);
      commit({ ...assessment, customCsv: text, activeTable: nextTbl, activeTab: 'builder' });
      flash(`Imported ${f.name} (${parsed.rows.length} rows).`);
    };
    reader.readAsText(f);
  };

  // Style border helpers for publication tables
  const tableClass =
    assessment.style === 'three_line' || assessment.style === 'nature'
      ? 'border-t-2 border-b-2 border-slate-900'
      : assessment.style === 'grid'
      ? 'border border-slate-400'
      : 'border-t border-b border-slate-300';

  const cellPad = assessment.style === 'compact' ? 'px-2 py-1 text-[11px]' : 'px-3 py-2 text-xs';
  const cellBorder = assessment.style === 'grid' ? 'border border-slate-300' : 'border-b border-slate-200';

  // Quick Graph data derived from active table
  const graphData = useMemo(() => {
    const xIdx = Math.min(Math.max(0, assessment.graphXCol), Math.max(0, tbl.columns.length - 1));
    const yIdx = Math.min(Math.max(0, assessment.graphYCol), Math.max(0, tbl.columns.length - 1));
    const pts = tbl.rows
      .map((r) => ({
        label: String(r[xIdx] ?? ''),
        y: typeof r[yIdx] === 'number' ? (r[yIdx] as number) : Number(r[yIdx]),
      }))
      .filter((p) => Number.isFinite(p.y));
    return {
      xLabel: tbl.columns[xIdx] || 'Category',
      yLabel: tbl.columns[yIdx] || 'Value',
      pts,
    };
  }, [tbl, assessment.graphXCol, assessment.graphYCol]);

  return (
    <div className="space-y-4" data-m17-theme={assessment.uiTheme}>
      {/* Header */}
      <div className="m17-card rounded-xl border p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-indigo-100 text-indigo-800">MODULE 18 / 19</span>
            <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800">{tbl.dataGate}</span>
            <span className="px-2 py-0.5 rounded-full text-[11px] font-mono font-semibold bg-slate-100 text-slate-700">{provenanceHash}</span>
          </div>
          <h2 className="text-lg font-bold mt-1">Publication Tables & Quick Graph Builder</h2>
          <p className="text-xs m17-muted">
            Live sync from M1–M17 · 3-Line Booktabs / Grid / Nature · Export CSV, Word (.doc), LaTeX, Markdown & JSON
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="m17-subcard inline-flex items-center gap-1 px-2 py-1 rounded-lg border">
            <Palette className="w-3.5 h-3.5 m17-muted" />
            {([['paper', 'Paper'], ['dark', 'Dark'], ['contrast', 'Contrast']] as Array<[M18UiTheme, string]>).map(([id, lbl]) => (
              <button
                key={id}
                onClick={() => commit({ ...assessment, uiTheme: id })}
                className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                  assessment.uiTheme === id ? 'bg-sky-600 text-white' : 'm17-muted'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>
          <button
            onClick={saveTable}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-sky-600 text-white hover:bg-sky-700"
          >
            <Save className="w-3.5 h-3.5" /> Save Table ({assessment.savedTables.length})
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
          { id: 'builder', label: 'Table Builder', icon: Table2 },
          { id: 'graph', label: 'Quick Graph Preview', icon: BarChart3 },
          { id: 'saved', label: `Custom CSV & Saved (${assessment.savedTables.length})`, icon: FileSpreadsheet },
        ].map((t) => {
          const Icon = t.icon;
          const active = assessment.activeTab === t.id;
          return (
            <button
              key={t.id}
              onClick={() => commit({ ...assessment, activeTab: t.id as Module18Assessment['activeTab'] })}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold border ${
                active ? 'bg-slate-900 text-white border-slate-900' : 'bg-white text-slate-700 border-slate-300'
              }`}
            >
              <Icon className="w-3.5 h-3.5" /> {t.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: TABLE BUILDER */}
      {assessment.activeTab === 'builder' && (
        <div className="space-y-4">
          {/* Source Selector */}
          <div className="m17-card rounded-xl border p-3">
            <div className="text-[11px] font-bold uppercase tracking-wider m17-muted mb-2">Live Data Source (M1–M17 Ledger)</div>
            <div className="flex flex-wrap gap-1.5">
              {SOURCES.map((src) => (
                <button
                  key={src}
                  onClick={() => loadSource(src)}
                  className={`px-2.5 py-1 rounded-md text-xs font-semibold border ${
                    tbl.source === src ? 'bg-sky-600 text-white border-sky-600' : 'm17-subcard hover:opacity-85'
                  }`}
                >
                  {M18_SOURCE_META[src].short}
                </button>
              ))}
              <button
                onClick={() => loadSource(tbl.source)}
                className="ml-auto inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold border border-emerald-400 bg-emerald-50 text-emerald-800"
              >
                <RefreshCw className="w-3 h-3" /> Refresh
              </button>
            </div>
          </div>

          {/* Controls & Export Bar */}
          <div className="m17-card rounded-xl border p-3 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <select
                className="px-2 py-1 border rounded text-xs"
                value={assessment.style}
                onChange={(e) => commit({ ...assessment, style: e.target.value as M18TableStyle })}
              >
                {Object.entries(M18_STYLE_META).map(([id, meta]) => (
                  <option key={id} value={id}>{meta.label}</option>
                ))}
              </select>
              <select
                className="px-2 py-1 border rounded text-xs"
                value={String(assessment.decimals)}
                onChange={(e) => {
                  const v = e.target.value;
                  commit({ ...assessment, decimals: v === 'auto' ? 'auto' : (Number(v) as 0 | 1 | 2 | 3 | 4) });
                }}
              >
                <option value="auto">Decimals: Auto</option>
                <option value="0">0 decimals</option>
                <option value="1">1 decimal</option>
                <option value="2">2 decimals</option>
                <option value="3">3 decimals</option>
                <option value="4">4 decimals</option>
              </select>
              <label className="inline-flex items-center gap-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={assessment.showSummaryRow}
                  onChange={(e) => commit({ ...assessment, showSummaryRow: e.target.checked })}
                />
                Mean±SD Row
              </label>
              <label className="inline-flex items-center gap-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={assessment.showRowNumbers}
                  onChange={(e) => commit({ ...assessment, showRowNumbers: e.target.checked })}
                />
                #
              </label>
              <button
                onClick={() => setEditMode((m) => !m)}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded border text-[11px] font-semibold ${
                  editMode ? 'bg-amber-500 text-white border-amber-500' : 'border-slate-300 bg-white text-slate-800'
                }`}
              >
                <Edit3 className="w-3 h-3" /> {editMode ? 'Done Editing' : 'Edit Cells'}
              </button>
              <button
                onClick={() => {
                  const newRow = tbl.columns.map((_, i) => (i === 0 ? `Row ${tbl.rows.length + 1}` : 0));
                  commit({ ...assessment, activeTable: { ...tbl, rows: [...tbl.rows, newRow] } });
                  setEditMode(true);
                  flash('Added editable row.');
                }}
                className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-300 bg-white text-slate-800 text-[11px] font-semibold"
              >
                <Plus className="w-3 h-3" /> Row
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5">
              <button
                onClick={() => {
                  void exportTablesToXlsx(
                    [{ sheetName: tbl.source.slice(0, 28), data: tbl, provenanceHash }],
                    assessment.decimals,
                    ledger.experiment_id,
                    `${ledger.experiment_id}_${tbl.source}.xlsx`
                  ).then(() => flash('Downloaded native Excel (.xlsx) workbook.'));
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-emerald-600 text-white text-[11px] font-semibold hover:bg-emerald-700"
              >
                <FileSpreadsheet className="w-3 h-3" /> Excel (.xlsx)
              </button>
              <button
                onClick={() => downloadBlob(new Blob([tableToCsv(tbl, assessment.decimals)], { type: 'text/csv;charset=utf-8' }), `${ledger.experiment_id}_${tbl.source}.csv`)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-300 bg-white text-slate-800 text-[11px] font-semibold"
              >
                <Download className="w-3 h-3" /> CSV
              </button>
              <button
                onClick={() => downloadBlob(new Blob([tableToWordHtml(tbl, assessment.decimals, ledger.experiment_id, provenanceHash)], { type: 'application/msword' }), `${ledger.experiment_id}_${tbl.source}.doc`)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-300 bg-white text-slate-800 text-[11px] font-semibold"
              >
                <FileText className="w-3 h-3" /> Word (.doc)
              </button>
              <button
                onClick={() => { navigator.clipboard?.writeText(tableToLatex(tbl, assessment.decimals)); flash('LaTeX booktabs copied!'); }}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-300 bg-white text-slate-800 text-[11px] font-semibold"
              >
                <FileCode2 className="w-3 h-3" /> Copy LaTeX
              </button>
              <button
                onClick={() => { navigator.clipboard?.writeText(tableToMarkdown(tbl, assessment.decimals)); flash('Markdown table copied!'); }}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-300 bg-white text-slate-800 text-[11px] font-semibold"
              >
                <Copy className="w-3 h-3" /> Markdown
              </button>
              <button
                onClick={() => downloadBlob(new Blob([JSON.stringify({ experimentId: ledger.experiment_id, provenanceHash, table: tbl }, null, 2)], { type: 'application/json' }), `${ledger.experiment_id}_${tbl.source}.json`)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-300 bg-white text-slate-800 text-[11px] font-semibold"
              >
                JSON
              </button>
              <button
                onClick={sendCaptionToM19}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-slate-900 text-white text-[11px] font-semibold"
              >
                → Caption to M19
              </button>
            </div>
          </div>

          {/* Publication Table Preview */}
          <div className="m17-card rounded-xl border p-4 space-y-3">
            {/* Column visibility toggles */}
            <div className="flex flex-wrap gap-1.5 text-[11px]">
              <span className="font-bold m17-muted mr-1">Columns:</span>
              {tbl.columns.map((c) => {
                const hidden = tbl.hiddenCols.includes(c);
                return (
                  <button
                    key={c}
                    onClick={() => {
                      const nextHidden = hidden ? tbl.hiddenCols.filter((x) => x !== c) : [...tbl.hiddenCols, c];
                      if (nextHidden.length >= tbl.columns.length) return;
                      commit({ ...assessment, activeTable: { ...tbl, hiddenCols: nextHidden } });
                    }}
                    className={`px-2 py-0.5 rounded border font-semibold ${
                      hidden ? 'opacity-40 line-through m17-subcard' : 'bg-sky-50 text-sky-800 border-sky-200'
                    }`}
                  >
                    {c}
                  </button>
                );
              })}
            </div>

            <input
              className="w-full px-2.5 py-1.5 border rounded text-xs font-semibold"
              value={tbl.caption}
              onChange={(e) => commit({ ...assessment, activeTable: { ...tbl, caption: e.target.value } })}
            />

            <div className="m17-paper-surface overflow-x-auto p-3">
              <table className={`w-full text-left border-collapse ${tableClass}`}>
                <thead>
                  <tr>
                    {assessment.showRowNumbers && <th className={`${cellPad} border-b border-slate-400 font-bold`}>#</th>}
                    {visibleCols.map(({ name, idx }) => (
                      <th
                        key={name}
                        onClick={() => setSortCol((s) => (s && s.col === idx ? { col: idx, asc: !s.asc } : { col: idx, asc: true }))}
                        className={`${cellPad} border-b border-slate-400 font-bold cursor-pointer select-none whitespace-nowrap`}
                      >
                        {name} {sortCol?.col === idx ? (sortCol.asc ? '▲' : '▼') : ''}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {displayRows.map(({ r, ri }, rowPos) => (
                    <tr key={ri} className={assessment.style === 'striped' && rowPos % 2 === 1 ? 'm17-subcard' : ''}>
                      {assessment.showRowNumbers && <td className={`${cellPad} ${cellBorder} font-mono`}>{rowPos + 1}</td>}
                      {visibleCols.map(({ idx }) => (
                        <td key={idx} className={`${cellPad} ${cellBorder}`}>
                          {editMode ? (
                            <input
                              className="w-full min-w-[64px] px-1.5 py-0.5 border rounded text-[11px]"
                              value={String(r[idx] ?? '')}
                              onChange={(e) => {
                                const raw = e.target.value;
                                const num = Number(raw);
                                const nextVal = raw !== '' && Number.isFinite(num) ? num : raw;
                                const nextRows = tbl.rows.map((row, rowI) =>
                                  rowI === ri ? row.map((c, colI) => (colI === idx ? nextVal : c)) : row
                                );
                                commit({ ...assessment, activeTable: { ...tbl, rows: nextRows } });
                              }}
                            />
                          ) : (
                            formatM18Cell(r[idx], assessment.decimals)
                          )}
                        </td>
                      ))}
                      {editMode && (
                        <td className={`${cellPad} ${cellBorder} text-center`}>
                          <button
                            onClick={() => {
                              const nextRows = tbl.rows.filter((_, rowI) => rowI !== ri);
                              commit({ ...assessment, activeTable: { ...tbl, rows: nextRows } });
                            }}
                            title="Delete row"
                            className="text-rose-600 hover:text-rose-800"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                  {assessment.showSummaryRow && (
                    <tr className="m17-subcard font-bold">
                      {assessment.showRowNumbers && <td className={`${cellPad} border-t-2 border-slate-400`}>Σ</td>}
                      {visibleCols.map(({ idx }, vi) => {
                        const sum = computeColumnSummary(tbl.rows, idx);
                        return (
                          <td key={idx} className={`${cellPad} border-t-2 border-slate-400 font-mono text-[11px]`}>
                            {vi === 0 && !sum ? 'Mean ± SD' : sum ? `${sum.mean.toFixed(2)} ± ${sum.sd.toFixed(2)}` : '—'}
                          </td>
                        );
                      })}
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            <input
              className="w-full px-2.5 py-1 border rounded text-[11px] italic"
              value={tbl.footnote}
              onChange={(e) => commit({ ...assessment, activeTable: { ...tbl, footnote: e.target.value } })}
            />
            {assessment.showProvenanceFooter && (
              <div className="text-[10px] font-mono m17-muted">
                Source: {ledger.experiment_id} · Table: {tbl.source.toUpperCase()} · Gate: [{tbl.dataGate}] · Hash: {provenanceHash}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: QUICK GRAPH PREVIEW */}
      {assessment.activeTab === 'graph' && (
        <div className="m17-card rounded-xl border p-4 space-y-3">
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <select
              className="px-2 py-1 border rounded"
              value={assessment.graphType}
              onChange={(e) => commit({ ...assessment, graphType: e.target.value as 'bar' | 'line' })}
            >
              <option value="bar">Bar Chart</option>
              <option value="line">Line + Marker</option>
            </select>
            <label className="inline-flex items-center gap-1">
              <span className="font-semibold m17-muted">X:</span>
              <select className="px-2 py-1 border rounded" value={assessment.graphXCol} onChange={(e) => commit({ ...assessment, graphXCol: Number(e.target.value) })}>
                {tbl.columns.map((c, i) => <option key={c} value={i}>{c}</option>)}
              </select>
            </label>
            <label className="inline-flex items-center gap-1">
              <span className="font-semibold m17-muted">Y (numeric):</span>
              <select className="px-2 py-1 border rounded" value={assessment.graphYCol} onChange={(e) => commit({ ...assessment, graphYCol: Number(e.target.value) })}>
                {tbl.columns.map((c, i) => <option key={c} value={i}>{c}</option>)}
              </select>
            </label>
            <div className="ml-auto flex gap-1.5">
              <button
                onClick={() => {
                  if (!svgRef.current) return;
                  const s = new XMLSerializer().serializeToString(svgRef.current);
                  downloadBlob(new Blob([s], { type: 'image/svg+xml;charset=utf-8' }), `${ledger.experiment_id}_m18_graph.svg`);
                }}
                className="inline-flex items-center gap-1 px-3 py-1 rounded bg-sky-600 text-white font-semibold"
              >
                <Download className="w-3.5 h-3.5" /> SVG
              </button>
              <button
                onClick={exportQuickGraphPng}
                className="inline-flex items-center gap-1 px-3 py-1 rounded border border-slate-300 bg-white text-slate-800 font-semibold"
              >
                <Download className="w-3.5 h-3.5" /> 300 DPI PNG
              </button>
            </div>
          </div>

          <div className="rounded-lg border border-slate-300 overflow-hidden" style={{ backgroundColor: '#FFFFFF' }}>
            {graphData.pts.length >= 2 ? (() => {
              const W = 740, H = 360, pL = 68, pR = 26, pT = 40, pB = 64;
              const pw = W - pL - pR, ph = H - pT - pB;
              const maxY = Math.max(1e-6, ...graphData.pts.map((p) => p.y));
              const minY = Math.min(0, ...graphData.pts.map((p) => p.y));
              const spanY = Math.max(1e-6, maxY - minY);
              const my = (v: number) => pT + ph - ((v - minY) / spanY) * ph;
              const slot = pw / graphData.pts.length;
              return (
                <svg ref={svgRef} xmlns="http://www.w3.org/2000/svg" viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', height: 'auto', backgroundColor: '#FFFFFF', display: 'block' }}>
                  <rect x={0} y={0} width={W} height={H} fill="#FFFFFF" />
                  <text x={W / 2} y={22} textAnchor="middle" fill="#0F172A" fontSize={14} fontWeight={800}>{tbl.title}</text>
                  <line x1={pL} y1={pT} x2={pL} y2={pT + ph} stroke="#0F172A" strokeWidth={1.4} />
                  <line x1={pL} y1={pT + ph} x2={pL + pw} y2={pT + ph} stroke="#0F172A" strokeWidth={1.4} />
                  {[0, 0.25, 0.5, 0.75, 1].map((f) => {
                    const val = minY + f * spanY;
                    const y = my(val);
                    return (
                      <g key={f}>
                        <line x1={pL} y1={y} x2={pL + pw} y2={y} stroke="#E2E8F0" strokeWidth={0.8} strokeDasharray="3,3" />
                        <text x={pL - 8} y={y + 3.5} textAnchor="end" fontSize={10} fill="#0F172A">{val.toFixed(2)}</text>
                      </g>
                    );
                  })}
                  {assessment.graphType === 'line' && (
                    <polyline
                      fill="none"
                      stroke="#0284C7"
                      strokeWidth={2.2}
                      points={graphData.pts.map((p, i) => `${pL + slot * (i + 0.5)},${my(p.y)}`).join(' ')}
                    />
                  )}
                  {graphData.pts.map((p, i) => {
                    const cx = pL + slot * (i + 0.5);
                    const y = my(p.y);
                    const bw = Math.min(48, slot * 0.56);
                    return (
                      <g key={i}>
                        {assessment.graphType === 'bar' ? (
                          <rect x={cx - bw / 2} y={Math.min(y, my(0))} width={bw} height={Math.max(1, Math.abs(my(0) - y))} fill="#0284C7" rx={2} />
                        ) : (
                          <circle cx={cx} cy={y} r={4.5} fill="#0284C7" stroke="#FFFFFF" strokeWidth={1} />
                        )}
                        <text x={cx} y={Math.min(y, my(0)) - 5} textAnchor="middle" fontSize={9.5} fontWeight={700} fill="#0F172A">{p.y.toFixed(2)}</text>
                        <text x={cx} y={pT + ph + 16} textAnchor="middle" fontSize={9.5} fill="#0F172A">
                          {p.label.length > 11 ? `${p.label.slice(0, 10)}…` : p.label}
                        </text>
                      </g>
                    );
                  })}
                  <text x={pL + pw / 2} y={H - 14} textAnchor="middle" fontSize={11} fontWeight={700} fill="#0F172A">{graphData.xLabel}</text>
                  <text x={16} y={pT + ph / 2} textAnchor="middle" fontSize={11} fontWeight={700} fill="#0F172A" transform={`rotate(-90, 16, ${pT + ph / 2})`}>{graphData.yLabel}</text>
                </svg>
              );
            })() : (
              <div className="p-10 text-center text-xs text-slate-600">Select a numeric Y column with ≥ 2 valid values to plot.</div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: CUSTOM CSV & SAVED TABLES */}
      {assessment.activeTab === 'saved' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="m17-card rounded-xl border p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold">Custom CSV / TSV Import</h3>
              <label className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-300 bg-white text-slate-800 text-xs font-semibold cursor-pointer">
                <Upload className="w-3.5 h-3.5" /> Upload
                <input type="file" accept=".csv,.tsv,.txt" className="hidden" onChange={handleCsvFile} />
              </label>
            </div>
            <textarea
              className="w-full h-44 p-2.5 border rounded font-mono text-xs"
              value={assessment.customCsv}
              onChange={(e) => commit({ ...assessment, customCsv: e.target.value })}
            />
            {csvError && <p className="text-xs font-semibold text-rose-600">{csvError}</p>}
            <button
              onClick={() => { loadSource('custom_csv'); commit({ ...assessment, activeTable: buildM18TableFromLedger(ledger, 'custom_csv', assessment.customCsv), activeTab: 'builder' }); }}
              className="px-4 py-1.5 rounded-lg bg-sky-600 text-white text-xs font-semibold"
            >
              Build Table from CSV
            </button>
          </div>

          <div className="m17-card rounded-xl border p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold">Saved Manuscript Tables ({assessment.savedTables.length})</h3>
              {assessment.savedTables.length > 0 && (
                <div className="flex gap-1.5">
                  <button
                    onClick={() => {
                      void exportTablesToXlsx(
                        assessment.savedTables.map((st) => ({ sheetName: st.tableId, data: st.data, provenanceHash: st.provenanceHash })),
                        assessment.decimals,
                        ledger.experiment_id,
                        `${ledger.experiment_id}_all_tables.xlsx`
                      ).then(() => flash('Exported multi-sheet Excel booklet!'));
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-emerald-600 text-white text-[11px] font-semibold"
                  >
                    <FileSpreadsheet className="w-3 h-3" /> All .xlsx
                  </button>
                  <button
                    onClick={() => {
                      const html = tableBookletToWordHtml(
                        assessment.savedTables.map((st) => ({ label: st.label, data: st.data, provenanceHash: st.provenanceHash })),
                        assessment.decimals,
                        ledger.experiment_id
                      );
                      downloadBlob(new Blob([html], { type: 'application/msword' }), `${ledger.experiment_id}_tables_booklet.doc`);
                      flash('Downloaded multi-table Word booklet!');
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-300 bg-white text-slate-800 text-[11px] font-semibold"
                  >
                    <FileText className="w-3 h-3" /> Word Booklet
                  </button>
                </div>
              )}
            </div>
            {assessment.savedTables.length === 0 ? (
              <p className="text-xs m17-muted py-6 text-center">No saved tables yet. Click <strong>Save Table</strong> in the header to archive tables for your manuscript or thesis.</p>
            ) : (
              <div className="space-y-2 max-h-96 overflow-y-auto">
                {assessment.savedTables.map((st) => (
                  <div key={st.tableId} className="m17-subcard p-2.5 rounded-lg border flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-bold truncate">{st.label}</div>
                      <div className="text-[10px] font-mono m17-muted">{st.provenanceHash} · {st.style} · {st.data.rows.length} rows</div>
                    </div>
                    <div className="flex gap-1.5 shrink-0">
                      <button
                        onClick={() => { commit({ ...assessment, activeTable: JSON.parse(JSON.stringify(st.data)), style: st.style, activeTab: 'builder' }); flash(`Loaded ${st.tableId}.`); }}
                        className="px-2 py-1 rounded text-[11px] font-semibold border border-slate-300 bg-white text-slate-800"
                      >
                        Load
                      </button>
                      <button
                        onClick={() => commit({ ...assessment, savedTables: assessment.savedTables.filter((x) => x.tableId !== st.tableId) })}
                        className="px-2 py-1 rounded text-[11px] text-rose-600 border border-rose-200 bg-white"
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
    </div>
  );
};
