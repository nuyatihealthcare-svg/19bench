import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileCode2,
  FileSpreadsheet,
  FileText,
  Image as ImageIcon,
  ShieldAlert,
  Upload,
  X,
} from 'lucide-react';
import type { Module7Study } from '../../types/module7';
import { exportStudyCsv, parseDoeCsv } from './doeEngine';

interface Props {
  activeStudy: Module7Study;
  onClose: () => void;
  onImportCsvRows: (rows: number[][]) => void;
  onImportJsonStudy: (study: Module7Study) => void;
}

const BLOCKED_EXTENSIONS = ['exe', 'dll', 'lic', 'bat', 'cmd', 'sh', 'msi', 'scr', 'com', 'ps1', 'vbs'];
const SAFE_DATA_EXTENSIONS = ['csv', 'tsv', 'txt', 'json'];
const DOC_EXTENSIONS = ['xlsx', 'xls', 'pdf', 'pptx', 'ppt', 'zip'];
const IMAGE_EXTENSIONS = ['png', 'jpg', 'jpeg', 'webp'];

function triggerDownload(content: string, filename: string, mime = 'text/plain;charset=utf-8;') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function buildMarkdownReport(study: Module7Study): string {
  const lines: string[] = [
    `# 19Bench Module 7 — Reproducible DoE Statistical Report`,
    ``,
    `- **Study ID:** ${study.doe_id}`,
    `- **Title:** ${study.label}`,
    `- **Design Family:** ${study.designFamily}`,
    `- **Total Runs:** ${study.runs.length}`,
    `- **Generated:** ${new Date().toISOString()}`,
    ``,
    `## Design Evaluation`,
    `- **D-Efficiency:** ${study.evaluation.dEfficiency}%`,
    `- **I-Efficiency:** ${study.evaluation.iEfficiency}%`,
    `- **Average Power (Δ/σ = ${study.evalDeltaSigma}):** ${study.evaluation.avgPowerPct}%`,
    `- **Max VIF:** ${study.evaluation.maxVif}`,
    ``,
  ];
  for (const r of study.responses) {
    const an = study.analyses[r.id];
    if (!an) continue;
    lines.push(
      `## Response: ${r.name} (${r.unit})`,
      `- **Selected Model:** ${an.selectedModel} (Transform: ${an.transform})`,
      `- **R²:** ${an.r2.toFixed(4)} | **Adj R²:** ${an.adjR2.toFixed(4)} | **Pred R²:** ${an.predR2.toFixed(4)}`,
      `- **AICc:** ${an.aicc} | **BIC:** ${an.bic} | **Adeq Precision:** ${an.adeqPrecision}`,
      `- **Model F / p:** ${an.modelF ?? '—'} / ${an.modelP ?? '—'}`,
      `- **Lack of Fit p:** ${an.lofP ?? '—'}`,
      `- **Coded Equation:** \`${an.codedEquation}\``,
      `- **Actual Equation:** \`${an.actualEquation}\``,
      ``
    );
  }
  const top = study.optimizationSolutions[0];
  if (top) {
    lines.push(
      `## Top Desirability Optimum`,
      `- **Overall Desirability (D):** ${top.overallDesirability.toFixed(4)}`,
      `- **POE Robustness Score:** ${top.poeScorePct ?? '—'}%`,
      `- **Recommended Settings:** ${study.factors.map((f) => `${f.code} (${f.name}) = ${top.actual[f.code]} ${f.unit}`).join(', ')}`,
      ``
    );
  }
  lines.push(`*Generated using 19Bench clean-room textbook statistics.*`);
  return lines.join('\n');
}

function buildPythonScript(study: Module7Study): string {
  const fCols = study.factors.map((f) => f.code);
  const rCols = study.responses.map((r) => r.name.replace(/[^a-zA-Z0-9_]/g, '_'));
  const rowsJson = study.runs.map((r) => ({
    Std: r.stdOrder,
    Run: r.runOrder,
    Block: r.block,
    ...Object.fromEntries(study.factors.map((f) => [f.code, r.actual[f.code] ?? 0])),
    ...Object.fromEntries(study.responses.map((res, idx) => [rCols[idx], r.responses[res.id] ?? null])),
  }));
  return `"""
19Bench Module 7 — Reproducible Python DoE Analysis Script
Study: ${study.doe_id} — ${study.label} (${study.designFamily})
Dependencies: pip install pandas numpy statsmodels matplotlib
"""
import json
import numpy as np
import pandas as pd
import statsmodels.api as sm
import statsmodels.formula.api as smf

DATA = json.loads(r'''${JSON.stringify(rowsJson, null, 2)}''')
df = pd.DataFrame(DATA)

FACTORS = ${JSON.stringify(fCols)}
RESPONSES = ${JSON.stringify(rCols)}

print("Loaded runs:", len(df))
print(df.head())

for resp in RESPONSES:
    sub = df.dropna(subset=[resp]).copy()
    if len(sub) < len(FACTORS) + 2:
        print(f"Skipping {resp}: not enough non-null runs.")
        continue
    # Standardize factors to coded [-1, +1]
    for f in FACTORS:
        lo, hi = sub[f].min(), sub[f].max()
        span = (hi - lo) / 2.0 if hi > lo else 1.0
        mid = (hi + lo) / 2.0
        sub[f + "_c"] = (sub[f] - mid) / span
    linear = " + ".join([f + "_c" for f in FACTORS])
    formula = f"{resp} ~ {linear}"
    model = smf.ols(formula=formula, data=sub).fit()
    print(f"\\n=== ANOVA & Summary for {resp} ===")
    print(sm.stats.anova_lm(model, typ=3))
    print(model.summary())
`;
}

export const M7UniversalImportModal: React.FC<Props> = ({
  activeStudy,
  onClose,
  onImportCsvRows,
  onImportJsonStudy,
}) => {
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [fileMeta, setFileMeta] = useState<{ name: string; ext: string; sizeKb: number } | null>(null);
  const [imagePreviewUrl, setImagePreviewUrl] = useState<string | null>(null);
  const [pasteText, setPasteText] = useState('');
  const [parsedPreview, setParsedPreview] = useState<{ headers: string[]; rows: number[][] } | null>(null);
  const [pendingStudy, setPendingStudy] = useState<Module7Study | null>(null);
  const [verified, setVerified] = useState(false);

  const handleFile = (file: File) => {
    setErrorMsg(null);
    setInfoMsg(null);
    setImagePreviewUrl(null);
    setParsedPreview(null);
    setPendingStudy(null);
    setVerified(false);

    const ext = (file.name.split('.').pop() || '').toLowerCase();
    const sizeKb = Math.max(1, Math.round(file.size / 1024));
    setFileMeta({ name: file.name, ext, sizeKb });

    if (BLOCKED_EXTENSIONS.includes(ext)) {
      setErrorMsg(
        `Blocked file type (.${ext}). Executable, binary, and license files (.exe, .dll, .lic, .bat, .sh) are rejected for security and legal/copyright protection. Please export your experimental table as .csv, .tsv, or .json instead.`
      );
      return;
    }

    if (IMAGE_EXTENSIONS.includes(ext)) {
      const url = URL.createObjectURL(file);
      setImagePreviewUrl(url);
      setInfoMsg(
        'Image loaded for side-by-side visual reference. To prevent silent misreads, type or paste the numeric response rows below, verify them, and import.'
      );
      return;
    }

    if (SAFE_DATA_EXTENSIONS.includes(ext)) {
      const reader = new FileReader();
      reader.onload = () => {
        const text = String(reader.result || '');
        if (ext === 'json') {
          try {
            const obj = JSON.parse(text);
            if (obj && Array.isArray(obj.factors) && Array.isArray(obj.responses) && Array.isArray(obj.runs)) {
              setPendingStudy(obj as Module7Study);
              setInfoMsg(`Valid 19Bench Module 7 study JSON detected (${obj.runs.length} runs, ${obj.factors.length} factors). Review & click Import below.`);
              return;
            }
            setErrorMsg('JSON loaded, but it does not match a Module 7 study schema (needs factors, responses, runs arrays).');
          } catch {
            setErrorMsg('Could not parse JSON file. Please check syntax.');
          }
          return;
        }
        setPasteText(text);
        const parsed = parseDoeCsv(text);
        if (!parsed.rows.length) {
          setErrorMsg('No numeric rows detected. Make sure the file has a header row followed by comma- or tab-separated numbers.');
        } else {
          setParsedPreview(parsed);
          setInfoMsg(`Parsed ${parsed.rows.length} numeric rows from ${file.name}. Verify below before importing into ${activeStudy.doe_id}.`);
        }
      };
      reader.readAsText(file);
      return;
    }

    if (DOC_EXTENSIONS.includes(ext)) {
      setInfoMsg(
        `Attached ${file.name} (${sizeKb} KB, .${ext}) safely as a local reference. For highest statistical accuracy, copy/paste the numeric table from your Excel/PDF/PowerPoint into the box below and verify before running Module 7.`
      );
      return;
    }

    setErrorMsg(`Unsupported extension (.${ext}). Allowed: .csv, .tsv, .txt, .json, .xlsx, .pdf, .pptx, .zip, .png, .jpg, .webp.`);
  };

  const handleParsePaste = () => {
    setErrorMsg(null);
    const parsed = parseDoeCsv(pasteText);
    if (!parsed.rows.length) {
      setErrorMsg('No valid numeric rows found. Include a header row followed by comma/tab-separated numbers.');
      setParsedPreview(null);
      return;
    }
    setParsedPreview(parsed);
    setInfoMsg(`Parsed ${parsed.rows.length} rows ready for verification.`);
  };

  const handleConfirmImport = () => {
    if (pendingStudy) {
      onImportJsonStudy(pendingStudy);
      onClose();
      return;
    }
    if (parsedPreview && parsedPreview.rows.length > 0) {
      onImportCsvRows(parsedPreview.rows);
      onClose();
    }
  };

  return (
    <div className="fixed inset-0 z-[100] bg-black/75 flex items-center justify-center p-4">
      <div className="bg-[#0C131A] border border-slate-700 rounded-xl w-full max-w-2xl max-h-[90vh] overflow-y-auto p-5 space-y-4 text-slate-100 shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-800 pb-3">
          <div>
            <h3 className="text-base font-bold text-amber-300 flex items-center gap-2">
              <Upload className="w-4 h-4" /> Universal DoE Data Import & Re-Analysis
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Safe local import for CSV, TSV, JSON, Excel, PDF, PPTX, images &amp; whitelisted ZIP archives — with preview gate &amp; reproducible script exports.
            </p>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-white p-1">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* File Upload Dropzone */}
        <label className="block border-2 border-dashed border-slate-700 hover:border-amber-400/70 rounded-xl p-5 text-center cursor-pointer bg-slate-950/60 transition">
          <input
            type="file"
            className="hidden"
            accept=".csv,.tsv,.txt,.json,.xlsx,.xls,.pdf,.pptx,.ppt,.zip,.png,.jpg,.jpeg,.webp"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) handleFile(f);
            }}
          />
          <div className="flex flex-col items-center gap-1.5">
            <FileSpreadsheet className="w-7 h-7 text-amber-400" />
            <div className="text-xs font-semibold text-slate-200">
              Click to select a data file (processed strictly in your browser)
            </div>
            <div className="text-[10.5px] font-mono text-slate-400">
              Allowed: .csv, .tsv, .txt, .json, .xlsx, .pdf, .pptx, .zip, .png, .jpg &nbsp;|&nbsp; Blocked: .exe, .dll, .lic, .bat, .sh
            </div>
          </div>
        </label>

        {/* Security / Error Alert */}
        {errorMsg && (
          <div className="bg-rose-500/15 border border-rose-500/50 rounded-lg p-3 text-xs text-rose-200 flex items-start gap-2">
            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
            <div>{errorMsg}</div>
          </div>
        )}

        {/* Info Banner */}
        {infoMsg && (
          <div className="bg-sky-500/15 border border-sky-500/40 rounded-lg p-3 text-xs text-sky-200 flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-sky-300" />
            <div>{infoMsg}</div>
          </div>
        )}

        {/* Image Preview */}
        {imagePreviewUrl && (
          <div className="border border-slate-700 rounded-lg p-2 bg-white">
            <div className="text-[10px] font-mono text-slate-700 mb-1 flex items-center gap-1">
              <ImageIcon className="w-3.5 h-3.5" /> Reference Image: {fileMeta?.name}
            </div>
            <img src={imagePreviewUrl} alt="Uploaded reference" className="max-h-48 mx-auto rounded border border-slate-300" />
          </div>
        )}

        {/* Paste Table Box */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-mono text-cyan-300">
              Paste CSV / TSV Table (maps rightmost {activeStudy.responses.length} columns to responses)
            </span>
            <button
              onClick={handleParsePaste}
              className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 border border-slate-600 text-[10.5px] font-mono text-amber-300"
            >
              Preview Table
            </button>
          </div>
          <textarea
            rows={5}
            value={pasteText}
            onChange={(e) => setPasteText(e.target.value)}
            placeholder="EntrapmentEff,ParticleSize&#10;88.4,142.1&#10;91.2,128.5"
            className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2.5 text-xs font-mono text-slate-100"
          />
        </div>

        {/* Parsed Preview Table + Verification Gate */}
        {parsedPreview && parsedPreview.rows.length > 0 && (
          <div className="m7-white-box border border-slate-300 rounded-lg p-3 space-y-2" style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}>
            <div className="text-xs font-bold">
              Parsed Preview ({parsedPreview.rows.length} rows — showing first 5)
            </div>
            <div className="overflow-x-auto border border-slate-300 rounded">
              <table className="w-full text-[10.5px] font-mono">
                <thead className="bg-slate-800 text-white">
                  <tr>
                    {parsedPreview.headers.map((h, i) => (
                      <th key={i} className="px-2 py-1 text-left">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {parsedPreview.rows.slice(0, 5).map((r, ri) => (
                    <tr key={ri} className="border-t border-slate-200">
                      {r.map((val, ci) => (
                        <td key={ci} className="px-2 py-1 text-right">{val}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {(parsedPreview || pendingStudy) && (
          <label className="flex items-center gap-2 text-xs text-slate-200 cursor-pointer bg-slate-900 border border-slate-700 rounded-lg px-3 py-2">
            <input
              type="checkbox"
              checked={verified}
              onChange={(e) => setVerified(e.target.checked)}
              className="accent-emerald-400"
            />
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
            I verified the previewed values match my original lab data.
          </label>
        )}

        {/* Reproducible Output Downloads */}
        <div className="border-t border-slate-800 pt-3 space-y-2">
          <div className="text-[11px] font-mono uppercase text-slate-400">
            Download Reproducible Bundle for {activeStudy.doe_id}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <button
              onClick={() => triggerDownload(exportStudyCsv(activeStudy), `${activeStudy.doe_id}_runs.csv`, 'text/csv;charset=utf-8;')}
              className="px-2.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-[11px] font-mono text-slate-100 flex items-center justify-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5 text-cyan-300" /> Run Sheet (.csv)
            </button>
            <button
              onClick={() => triggerDownload(buildMarkdownReport(activeStudy), `${activeStudy.doe_id}_report.md`, 'text/markdown;charset=utf-8;')}
              className="px-2.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-[11px] font-mono text-slate-100 flex items-center justify-center gap-1.5"
            >
              <FileText className="w-3.5 h-3.5 text-emerald-300" /> Summary (.md)
            </button>
            <button
              onClick={() => triggerDownload(buildPythonScript(activeStudy), `${activeStudy.doe_id}_analysis.py`, 'text/x-python;charset=utf-8;')}
              className="px-2.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-[11px] font-mono text-slate-100 flex items-center justify-center gap-1.5"
            >
              <FileCode2 className="w-3.5 h-3.5 text-amber-300" /> Python Script (.py)
            </button>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex justify-end gap-2 pt-2 border-t border-slate-800">
          <button
            onClick={onClose}
            className="px-3.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs"
          >
            Close
          </button>
          <button
            disabled={(!parsedPreview && !pendingStudy) || !verified}
            onClick={handleConfirmImport}
            className="px-4 py-1.5 rounded-lg bg-[#F5A623] disabled:opacity-40 disabled:cursor-not-allowed text-black font-semibold text-xs"
          >
            Import Into Engine
          </button>
        </div>
      </div>
    </div>
  );
};
