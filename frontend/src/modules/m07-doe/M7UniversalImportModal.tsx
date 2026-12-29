import React, { useEffect, useState } from 'react';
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
  onImportCsvRows: (rows: number[][], matchBy: 'std' | 'run', orderValues?: number[]) => void;
  onImportJsonStudy: (study: Module7Study) => void;
}

const BLOCKED_EXTENSIONS = ['exe', 'dll', 'lic', 'bat', 'cmd', 'sh', 'msi', 'scr', 'com', 'ps1', 'vbs'];
const SAFE_DATA_EXTENSIONS = ['csv', 'tsv', 'txt', 'json'];
const EXCEL_EXTENSIONS = ['xlsx', 'xls'];
const PDF_EXTENSIONS = ['pdf'];
const DOC_EXTENSIONS = ['pptx', 'ppt', 'zip'];
const IMAGE_EXTENSIONS = ['png', 'jpg', 'jpeg', 'webp'];

function detectOrderColumn(headers: string[], preferred: 'std' | 'run'): number {
  const norm = headers.map((h) => h.toLowerCase().replace(/[^a-z0-9]/g, ''));
  if (preferred === 'std') {
    const idx = norm.findIndex((h) => h === 'std' || h === 'stdorder' || h === 'standardorder');
    if (idx >= 0) return idx;
  } else {
    const idx = norm.findIndex((h) => h === 'run' || h === 'runorder' || h === 'runno');
    if (idx >= 0) return idx;
  }
  return -1;
}

async function extractPdfTableText(file: File): Promise<string> {
  const buf = await file.arrayBuffer();
  const bytes = new Uint8Array(buf);
  const decoder = new TextDecoder('latin1');
  const raw = decoder.decode(bytes);
  const chunks: string[] = [raw];

  // Also attempt to inflate FlateDecode PDF content streams natively in browser
  if (typeof DecompressionStream !== 'undefined') {
    const streamRegex = /stream\r?\n([\s\S]*?)\r?\nendstream/g;
    let match: RegExpExecArray | null;
    let count = 0;
    while ((match = streamRegex.exec(raw)) !== null && count < 20) {
      count++;
      const s = match[1];
      if (!s || s.length < 4 || s.length > 500_000) continue;
      const slice = new Uint8Array(s.length);
      for (let i = 0; i < s.length; i++) slice[i] = s.charCodeAt(i) & 0xff;
      try {
        const ds = new DecompressionStream('deflate');
        const writer = ds.writable.getWriter();
        void writer.write(slice);
        void writer.close();
        const out = await new Response(ds.readable).text();
        if (out) chunks.push(out);
      } catch {
        // Non-deflate or corrupt stream — skip safely
      }
    }
  }

  // Pull text runs from PDF literal strings (...) and extract lines containing >= 2 numbers
  const numLines: string[] = [];
  for (const chunk of chunks) {
    const lines = chunk.split(/\r?\n/);
    for (const line of lines) {
      const texts = [...line.matchAll(/\(([^()]*)\)/g)].map((m) => m[1]).join(' ').trim();
      const candidate = texts || line;
      const nums = candidate.match(/-?\d+(?:\.\d+)?/g);
      if (nums && nums.length >= 2 && nums.length <= 20 && !/[<>\\/]/.test(candidate.slice(0, 40))) {
        numLines.push(nums.join(','));
      }
    }
  }
  const unique = Array.from(new Set(numLines)).slice(0, 100);
  if (unique.length === 0) return '';
  const colCount = unique[0].split(',').length;
  const header = Array.from({ length: colCount }, (_, i) => `Col_${i + 1}`).join(',');
  return [header, ...unique].join('\n');
}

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

function validateStudyJson(obj: unknown): { valid: true; study: Module7Study } | { valid: false; reason: string } {
  if (!obj || typeof obj !== 'object') {
    return { valid: false, reason: 'JSON root must be an object.' };
  }
  const s = obj as Record<string, unknown>;
  if (!Array.isArray(s.factors) || s.factors.length === 0) {
    return { valid: false, reason: 'Missing or empty "factors" array.' };
  }
  if (!Array.isArray(s.responses) || s.responses.length === 0) {
    return { valid: false, reason: 'Missing or empty "responses" array.' };
  }
  if (!Array.isArray(s.runs) || s.runs.length === 0) {
    return { valid: false, reason: 'Missing or empty "runs" array.' };
  }
  const seenCodes = new Set<string>();
  for (let i = 0; i < s.factors.length; i++) {
    const f = s.factors[i] as Record<string, unknown>;
    if (!f || typeof f.code !== 'string' || !f.code.trim()) {
      return { valid: false, reason: `Factor #${i + 1} is missing a valid "code".` };
    }
    if (seenCodes.has(f.code)) {
      return { valid: false, reason: `Duplicate factor code "${f.code}".` };
    }
    seenCodes.add(f.code);
    if (typeof f.low !== 'number' || !Number.isFinite(f.low) || typeof f.high !== 'number' || !Number.isFinite(f.high) || f.low > f.high) {
      return { valid: false, reason: `Factor "${f.code}" must have finite numeric "low" ≤ "high".` };
    }
  }
  const seenResp = new Set<string>();
  for (let i = 0; i < s.responses.length; i++) {
    const r = s.responses[i] as Record<string, unknown>;
    if (!r || typeof r.id !== 'string' || !r.id.trim() || typeof r.name !== 'string' || !r.name.trim()) {
      return { valid: false, reason: `Response #${i + 1} is missing a valid "id" or "name".` };
    }
    if (seenResp.has(r.id)) {
      return { valid: false, reason: `Duplicate response id "${r.id}".` };
    }
    seenResp.add(r.id);
  }
  for (let i = 0; i < s.runs.length; i++) {
    const row = s.runs[i] as Record<string, unknown>;
    if (!row || typeof row.coded !== 'object' || row.coded === null || typeof row.responses !== 'object' || row.responses === null) {
      return { valid: false, reason: `Run #${i + 1} is missing valid "coded" or "responses" objects.` };
    }
  }
  return { valid: true, study: obj as Module7Study };
}

function buildPythonScript(study: Module7Study): string {
  const fCols = study.factors.map((f) => f.code);
  const respSpecs = study.responses.map((r) => ({
    col: r.name.replace(/[^a-zA-Z0-9_]/g, '_') || r.id,
    model: r.selectedModel || 'LINEAR',
    transform: r.transform || 'NONE',
  }));
  const rowsJson = study.runs.map((r) => ({
    Std: r.stdOrder,
    Run: r.runOrder,
    Block: r.block,
    ...Object.fromEntries(study.factors.map((f) => [f.code, r.actual[f.code] ?? 0])),
    ...Object.fromEntries(study.responses.map((res, idx) => [respSpecs[idx].col, r.responses[res.id] ?? null])),
  }));
  const isMixture = study.designFamily === 'SIMPLEX_CENTROID' || study.designFamily === 'SIMPLEX_LATTICE';
  return `"""
19Bench Module 7 — Reproducible Python DoE Analysis Script
Study: ${study.doe_id} — ${study.label} (${study.designFamily})
Matches each response's active model order (LINEAR / 2FI / QUADRATIC / SPECIAL_CUBIC)
and power transformation (NONE / LN / SQRT / INVERSE / INVERSE_SQRT).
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
IS_MIXTURE = ${isMixture ? 'True' : 'False'}
RESPONSES = ${JSON.stringify(respSpecs, null, 2)}

def apply_transform(y, tr):
    if tr == "LN":
        return np.log(np.clip(y, 1e-6, None))
    if tr == "SQRT":
        return np.sqrt(np.clip(y, 0.0, None))
    if tr == "INVERSE":
        return 1.0 / np.where(np.abs(y) < 1e-6, 1e-6, y)
    if tr == "INVERSE_SQRT":
        return 1.0 / np.sqrt(np.clip(y, 1e-6, None))
    return y

def build_rhs(factors, order, is_mix):
    c = [f"{f}_c" for f in factors]
    if order == "MEAN":
        return "1"
    terms = list(c)
    if order in ("TWO_FI", "QUADRATIC", "SPECIAL_CUBIC"):
        for i in range(len(c)):
            for j in range(i + 1, len(c)):
                terms.append(f"{c[i]}:{c[j]}")
    if order == "QUADRATIC" and not is_mix:
        for fc in c:
            terms.append(f"I({fc}**2)")
    if order == "SPECIAL_CUBIC":
        for i in range(len(c)):
            for j in range(i + 1, len(c)):
                for k in range(j + 1, len(c)):
                    terms.append(f"{c[i]}:{c[j]}:{c[k]}")
    rhs = " + ".join(terms)
    return f"0 + {rhs}" if is_mix else rhs

print("Loaded runs:", len(df))
print(df.head())

for spec in RESPONSES:
    resp, order, tr = spec["col"], spec["model"], spec["transform"]
    sub = df.dropna(subset=[resp]).copy()
    if len(sub) < len(FACTORS) + 2:
        print(f"Skipping {resp}: not enough non-null runs.")
        continue
    # Standardize factors to coded [-1, +1] (or [0, 1] fraction for mixtures)
    for f in FACTORS:
        lo, hi = sub[f].min(), sub[f].max()
        if IS_MIXTURE:
            total = sub[FACTORS].sum(axis=1).replace(0, 1.0)
            sub[f + "_c"] = sub[f] / total
        else:
            span = (hi - lo) / 2.0 if hi > lo else 1.0
            mid = (hi + lo) / 2.0
            sub[f + "_c"] = (sub[f] - mid) / span
    sub["_y_fit"] = apply_transform(sub[resp].astype(float), tr)
    rhs = build_rhs(FACTORS, order, IS_MIXTURE)
    formula = f"_y_fit ~ {rhs}"
    model = smf.ols(formula=formula, data=sub).fit()
    print(f"\\n=== ANOVA & Summary for {resp} (Model={order}, Transform={tr}) ===")
    print(f"Formula: {formula}")
    try:
        print(sm.stats.anova_lm(model, typ=3))
    except Exception as exc:
        print("Type III ANOVA skipped (check collinearity):", exc)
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
  const [isDragging, setIsDragging] = useState(false);
  const [matchBy, setMatchBy] = useState<'std' | 'run'>('std');
  const [excelWorkbook, setExcelWorkbook] = useState<{ name: string; sheets: string[]; wb: any } | null>(null);
  const [selectedSheet, setSelectedSheet] = useState<string>('');

  // Clean up object URLs on replace/unmount to prevent memory leaks
  useEffect(() => {
    return () => {
      if (imagePreviewUrl) URL.revokeObjectURL(imagePreviewUrl);
    };
  }, [imagePreviewUrl]);

  const applyParsedPreview = (parsed: { headers: string[]; rows: number[][] }, sourceLabel: string) => {
    setParsedPreview(parsed);
    const hasStd = detectOrderColumn(parsed.headers, 'std') >= 0;
    const hasRun = detectOrderColumn(parsed.headers, 'run') >= 0;
    if (!hasStd && hasRun) setMatchBy('run');
    else if (hasStd) setMatchBy('std');
    const mismatch = parsed.rows.length !== activeStudy.runs.length;
    setInfoMsg(
      mismatch
        ? `Parsed ${parsed.rows.length} rows from ${sourceLabel}, but ${activeStudy.doe_id} has ${activeStudy.runs.length} runs. Choose Std or Run order matching below and verify carefully before importing.`
        : `Parsed ${parsed.rows.length} numeric rows from ${sourceLabel} (exact match with ${activeStudy.doe_id} runs). Verify below before importing.`
    );
  };

  const loadExcelSheet = async (wb: any, sheetName: string, fileName: string) => {
    const XLSX = await import('xlsx');
    const ws = wb.Sheets[sheetName];
    if (!ws) return;
    const csv = XLSX.utils.sheet_to_csv(ws);
    setPasteText(csv);
    const parsed = parseDoeCsv(csv);
    if (!parsed.rows.length) {
      setParsedPreview(null);
      setErrorMsg(`No numeric rows found in Excel sheet "${sheetName}". Try another sheet or paste rows manually.`);
    } else {
      setErrorMsg(null);
      applyParsedPreview(parsed, `${fileName} [${sheetName}]`);
    }
  };

  const handleFile = async (file: File) => {
    setErrorMsg(null);
    setInfoMsg(null);
    setImagePreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
    setParsedPreview(null);
    setPendingStudy(null);
    setExcelWorkbook(null);
    setSelectedSheet('');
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

    if (EXCEL_EXTENSIONS.includes(ext)) {
      try {
        const XLSX = await import('xlsx');
        const buf = await file.arrayBuffer();
        const wb = XLSX.read(buf, { type: 'array' });
        const sheets = wb.SheetNames || [];
        if (!sheets.length) {
          setErrorMsg('Excel workbook contains no sheets.');
          return;
        }
        setExcelWorkbook({ name: file.name, sheets, wb });
        setSelectedSheet(sheets[0]);
        await loadExcelSheet(wb, sheets[0], file.name);
      } catch {
        setErrorMsg(`Could not parse Excel file ${file.name}. Try exporting the sheet as .csv or pasting the cells below.`);
      }
      return;
    }

    if (PDF_EXTENSIONS.includes(ext)) {
      try {
        const extractedCsv = await extractPdfTableText(file);
        if (!extractedCsv) {
          setInfoMsg(
            `Attached ${file.name} (${sizeKb} KB, .pdf). No selectable numeric table rows were found (it may be a scanned/image PDF). Paste your numeric table below and verify before running Module 7.`
          );
          return;
        }
        setPasteText(extractedCsv);
        const parsed = parseDoeCsv(extractedCsv);
        if (parsed.rows.length > 0) {
          applyParsedPreview(parsed, `${file.name} (PDF text extract)`);
        } else {
          setInfoMsg(`Attached ${file.name} (${sizeKb} KB, .pdf). Could not auto-align columns — review or paste the numeric table below.`);
        }
      } catch {
        setInfoMsg(`Attached ${file.name} (${sizeKb} KB, .pdf) as a reference. Paste the numeric table below for exact import.`);
      }
      return;
    }

    if (SAFE_DATA_EXTENSIONS.includes(ext)) {
      const reader = new FileReader();
      reader.onload = () => {
        const text = String(reader.result || '');
        if (ext === 'json') {
          try {
            const obj = JSON.parse(text);
            const checked = validateStudyJson(obj);
            if (checked.valid) {
              setPendingStudy(checked.study);
              setInfoMsg(`Valid 19Bench Module 7 study JSON detected (${checked.study.runs.length} runs, ${checked.study.factors.length} factors). Review & click Import below.`);
              return;
            }
            setErrorMsg(`Invalid Module 7 study JSON: ${checked.reason}`);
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
          applyParsedPreview(parsed, file.name);
        }
      };
      reader.readAsText(file);
      return;
    }

    if (DOC_EXTENSIONS.includes(ext)) {
      setInfoMsg(
        `Attached ${file.name} (${sizeKb} KB, .${ext}) safely as a local reference. For highest statistical accuracy, copy/paste the numeric table from your PowerPoint/archive into the box below and verify before running Module 7.`
      );
      return;
    }

    setErrorMsg(`Unsupported extension (.${ext}). Allowed: .csv, .tsv, .txt, .json, .xlsx, .xls, .pdf, .pptx, .zip, .png, .jpg, .webp.`);
  };

  const handleParsePaste = () => {
    setErrorMsg(null);
    const parsed = parseDoeCsv(pasteText);
    if (!parsed.rows.length) {
      setErrorMsg('No valid numeric rows found. Include a header row followed by comma/tab-separated numbers.');
      setParsedPreview(null);
      return;
    }
    applyParsedPreview(parsed, 'pasted table');
  };

  const handleConfirmImport = () => {
    if (pendingStudy) {
      onImportJsonStudy(pendingStudy);
      onClose();
      return;
    }
    if (parsedPreview && parsedPreview.rows.length > 0) {
      const orderCol = detectOrderColumn(parsedPreview.headers, matchBy);
      const orderValues = orderCol >= 0 ? parsedPreview.rows.map((r) => r[orderCol]) : undefined;
      onImportCsvRows(parsedPreview.rows, matchBy, orderValues);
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
        <label
          onDragOver={(e) => {
            e.preventDefault();
            e.stopPropagation();
            if (!isDragging) setIsDragging(true);
          }}
          onDragLeave={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setIsDragging(false);
          }}
          onDrop={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setIsDragging(false);
            const f = e.dataTransfer?.files?.[0];
            if (f) handleFile(f);
          }}
          className={`block border-2 border-dashed rounded-xl p-5 text-center cursor-pointer transition ${
            isDragging
              ? 'border-amber-400 bg-amber-500/10'
              : 'border-slate-700 hover:border-amber-400/70 bg-slate-950/60'
          }`}
        >
          <input
            type="file"
            className="hidden"
            accept=".csv,.tsv,.txt,.json,.xlsx,.xls,.pdf,.pptx,.ppt,.zip,.png,.jpg,.jpeg,.webp"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) handleFile(f);
              e.target.value = '';
            }}
          />
          <div className="flex flex-col items-center gap-1.5">
            <FileSpreadsheet className="w-7 h-7 text-amber-400" />
            <div className="text-xs font-semibold text-slate-200">
              Drag &amp; drop or click to select a data file (processed strictly in your browser)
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

        {/* Multi-sheet Excel Picker */}
        {excelWorkbook && excelWorkbook.sheets.length > 1 && (
          <div className="flex flex-wrap items-center gap-2 bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs">
            <span className="text-slate-300 font-mono">Excel Sheet ({excelWorkbook.name}):</span>
            <select
              value={selectedSheet}
              onChange={(e) => {
                const next = e.target.value;
                setSelectedSheet(next);
                void loadExcelSheet(excelWorkbook.wb, next, excelWorkbook.name);
              }}
              className="bg-slate-950 border border-slate-600 rounded px-2 py-1 text-amber-300 font-mono text-xs"
            >
              {excelWorkbook.sheets.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </div>
        )}

        {/* Parsed Preview Table + Verification Gate */}
        {parsedPreview && parsedPreview.rows.length > 0 && (() => {
          const orderColIdx = detectOrderColumn(parsedPreview.headers, matchBy);
          return (
          <div className="m7-white-box border border-slate-300 rounded-lg p-3 space-y-2" style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}>
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold">
              <span>Parsed Preview ({parsedPreview.rows.length} rows — showing first 5)</span>
              <div className="flex items-center gap-1.5 text-[10.5px] font-mono">
                <span className="text-slate-600 font-normal">Match by:</span>
                <button
                  type="button"
                  onClick={() => setMatchBy('std')}
                  className={`px-2 py-0.5 rounded border ${matchBy === 'std' ? 'bg-sky-600 text-white border-sky-700' : 'bg-slate-100 text-slate-700 border-slate-300'}`}
                >
                  Std Order
                </button>
                <button
                  type="button"
                  onClick={() => setMatchBy('run')}
                  className={`px-2 py-0.5 rounded border ${matchBy === 'run' ? 'bg-sky-600 text-white border-sky-700' : 'bg-slate-100 text-slate-700 border-slate-300'}`}
                >
                  Run Order
                </button>
              </div>
            </div>
            <div className="text-[10.5px] font-mono text-slate-600">
              {orderColIdx >= 0
                ? `Auto-matched using column "${parsedPreview.headers[orderColIdx]}" → active ${matchBy === 'std' ? 'stdOrder' : 'runOrder'}. `
                : `No "${matchBy === 'std' ? 'Std' : 'Run'}" key column found — mapping sequentially by ${matchBy === 'std' ? 'Std' : 'Run'} order. `}
              Rightmost {activeStudy.responses.length} col(s) → <strong>{activeStudy.responses.map((r) => r.name).join(', ')}</strong>.
            </div>
            {parsedPreview.rows.length !== activeStudy.runs.length && (
              <div className="text-[11px] font-medium px-2.5 py-1.5 rounded border border-amber-400 bg-amber-50 text-amber-900">
                Row count mismatch: file has <strong>{parsedPreview.rows.length}</strong> rows, active study {activeStudy.doe_id} has <strong>{activeStudy.runs.length}</strong> runs. {orderColIdx >= 0 ? 'Only matching keys will update.' : `Only the first ${Math.min(parsedPreview.rows.length, activeStudy.runs.length)} runs (in ${matchBy === 'std' ? 'Std' : 'Run'} order) will update.`}
              </div>
            )}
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
          );
        })()}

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
