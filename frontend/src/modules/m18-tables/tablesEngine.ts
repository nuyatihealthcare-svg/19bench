import type { ExperimentLedger } from '../../types/experiment';
import {
  M18_SOURCE_META,
  type M18TableData,
  type M18TableSource,
  type Module18Assessment,
} from '../../types/module18';
import { analyzeModule16Dissolution, createInitialModule16Assessment } from '../m16-dissolution/dissolutionEngine';
import { createInitialModule15Assessment, runM15BridgeSimulation } from '../m15-bridge/bridgeEngine';
import { calculateDisintegrationMetrics, createInitialModule14Assessment } from '../m14-disintegrx/disintegrxEngine';

/** Deterministic 64-bit dual FNV-1a provenance hash. */
export function computeM18Hash(payload: unknown): string {
  const s = JSON.stringify(payload);
  let h1 = 0x811c9dc5;
  let h2 = 0x811c9dc5 ^ 0x9e3779b9;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= c ^ (i & 0xff);
    h2 = Math.imul(h2, 0x01000193);
  }
  return `m18-${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
}

export function formatM18Cell(val: string | number, decimals: Module18Assessment['decimals']): string {
  if (typeof val === 'number') {
    if (!Number.isFinite(val)) return '—';
    if (decimals === 'auto') {
      if (Number.isInteger(val)) return String(val);
      return Math.abs(val) < 0.01 && val !== 0 ? val.toExponential(2) : Number(val.toFixed(4)).toString();
    }
    return val.toFixed(decimals);
  }
  return String(val ?? '');
}

export function computeColumnSummary(
  rows: Array<Array<string | number>>,
  colIdx: number
): { isNumeric: boolean; n: number; mean: number; sd: number; min: number; max: number } | null {
  const nums = rows
    .map((r) => (typeof r[colIdx] === 'number' ? (r[colIdx] as number) : Number(r[colIdx])))
    .filter((n) => Number.isFinite(n));
  if (nums.length < 2) return null;
  const mean = nums.reduce((a, b) => a + b, 0) / nums.length;
  const sd = Math.sqrt(nums.reduce((s, v) => s + (v - mean) ** 2, 0) / (nums.length - 1));
  return {
    isNumeric: true,
    n: nums.length,
    mean,
    sd,
    min: Math.min(...nums),
    max: Math.max(...nums),
  };
}

export function parseM18Csv(raw: string): { columns: string[]; rows: Array<Array<string | number>>; error?: string } {
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !l.startsWith('#'));
  if (lines.length < 2) {
    return { columns: [], rows: [], error: 'Need at least a header row and 1 data row.' };
  }
  const delim = lines[0].includes('\t') ? '\t' : ',';
  const columns = lines[0].split(delim).map((c) => c.trim());
  const rows: Array<Array<string | number>> = [];
  for (let i = 1; i < lines.length; i++) {
    const parts = lines[i].split(delim).map((cell) => {
      const t = cell.trim();
      if (t === '') return '';
      const n = Number(t);
      return Number.isFinite(n) ? n : t;
    });
    rows.push(columns.map((_, ci) => parts[ci] ?? ''));
  }
  return { columns, rows };
}

export function buildM18TableFromLedger(
  ledger: ExperimentLedger,
  source: M18TableSource,
  customCsv = ''
): M18TableData {
  const name = ledger.molecule_name?.trim() || 'Curcumin';
  const expId = ledger.experiment_id || 'EXP-LOCAL';

  if (source === 'm16_kinetics') {
    const m16 = ledger.module16_assessment ?? createInitialModule16Assessment(ledger);
    const res = analyzeModule16Dissolution(m16);
    return {
      source,
      title: `${name} — Dissolution Release Kinetics`,
      caption: `Table. Mathematical model fitting of ${name} in-vitro dissolution (${expId}; FDA f₁ = ${res.f1.toFixed(2)}, f₂ = ${res.f2.toFixed(2)}, verdict: ${res.similarityVerdict}).`,
      footnote: `Best fit ranked by Adjusted R² (tie-break lower AIC). Korsmeyer–Peppas fit strictly within Q ≤ 60%. Gate: [EXPERIMENTAL].`,
      dataGate: 'EXPERIMENTAL',
      columns: ['Model', 'Equation', 'R²', 'Adj R²', 'RMSE', 'AIC', 'Parameters', 'Mechanism'],
      rows: res.models.map((m) => [m.name, m.equation, m.r2, m.adjR2, m.rmse, m.aic, m.paramLabel, m.mechanism]),
      hiddenCols: [],
    };
  }

  if (source === 'm16_dissolution') {
    const m16 = ledger.module16_assessment ?? createInitialModule16Assessment(ledger);
    const res = analyzeModule16Dissolution(m16);
    return {
      source,
      title: `${name} — Volume-Corrected Dissolution Profile`,
      caption: `Table. Time-course dissolution data comparing Test (volume-corrected) vs Reference formulations (${expId}; Sink = ${res.sinkRatio}×).`,
      footnote: `Volume correction: Q_corr,n = Q_raw,n + (Vs/Vm)·ΣQ_raw,i. FDA f₂ points used: ${res.f2PointCount}. Gate: [EXPERIMENTAL].`,
      dataGate: 'EXPERIMENTAL',
      columns: ['Time (min)', 'Test Raw (%)', 'Test Corrected (%)', 'Reference (%)', '|Diff| (%)'],
      rows: res.corrected.map((p) => [p.timeMin, p.testRawPct, p.testCorrPct, p.refPct, p.absDiffPct]),
      hiddenCols: [],
    };
  }

  if (source === 'm15_batches') {
    const m15 = ledger.module15_assessment ?? createInitialModule15Assessment(ledger);
    const batches = m15.batches || [];
    const active = runM15BridgeSimulation(m15.params);
    const rows: Array<Array<string | number>> = [
      [
        'ACTIVE',
        m15.params.apiName || name,
        m15.params.mediumType || 'Phosphate Buffer (pH 6.8)',
        m15.params.mediumPh ?? 6.8,
        m15.params.disintegrationTimeSec,
        active.effectiveSolubilityMgMl,
        active.sinkRatio,
        active.t50Min ?? '—',
        active.t80Min ?? '—',
        active.dePct,
        active.mdtMin,
      ],
      ...batches.map((b) => [
        b.batchId,
        b.apiName,
        b.mediumType,
        b.mediumPh,
        b.dtSec,
        '—',
        b.sinkRatio,
        b.t50Min ?? '—',
        b.t80Min ?? '—',
        b.dePct,
        b.mdtMin,
      ]),
    ];
    return {
      source,
      title: `${name} — M15 Coupled Disintegration–Dissolution Batches`,
      caption: `Table. Comparative summary of coupled disintegration–dissolution bridge simulations (${expId}).`,
      footnote: `Effective solubility includes medium surfactant boost and heuristic SMILES pH shift. Gate: [SIMULATED].`,
      dataGate: 'SIMULATED',
      columns: ['Batch', 'API', 'Medium', 'pH', 'DT (s)', 'Cs,eff (mg/mL)', 'Sink (×)', 'T50 (min)', 'T80 (min)', 'DE (%)', 'MDT (min)'],
      rows,
      hiddenCols: [],
    };
  }

  if (source === 'm14_formulation') {
    const m14 = ledger.module14_assessment ?? createInitialModule14Assessment(ledger);
    const res = calculateDisintegrationMetrics(m14.formulation, {
      actualDT: m14.actualDT,
      assayConfirmed: m14.assayConfirmed,
    });
    return {
      source,
      title: `${name} — M14 Dosage Form Composition & CQAs`,
      caption: `Table. DisintegRx formulation (${m14.formulation.dosageForm}, ${m14.formulation.bufferType}) yielding predicted DT = ${res.predictedDT} s (${res.uspPass ? 'PASS' : 'FAIL'} USP limit ≤ ${res.uspLimitSec} s).`,
      footnote: `Swelling/Bond Ratio = ${res.bondStrengthRatio}. Porosity = ${m14.formulation.porosity}%. Gate: [SIMULATED].`,
      dataGate: 'SIMULATED',
      columns: ['Ingredient ID', 'Custom Name / API', 'Role', 'Conc. (% w/w)', 'SMILES'],
      rows: m14.formulation.ingredients.map((it) => [
        it.ingredientId,
        it.customName || it.ingredientId,
        it.role || 'excipient',
        it.concentration,
        it.smiles || '—',
      ]),
      hiddenCols: [],
    };
  }

  if (source === 'm13_psd') {
    const m13 = ledger.module13_assessment;
    const bulk = m13?.powderQc?.bulkDensityGcm3 ?? 0.42;
    const tap = m13?.powderQc?.tapDensityGcm3 ?? 0.54;
    const carr = tap > 0 ? Number((((tap - bulk) / tap) * 100).toFixed(1)) : 0;
    const hausner = bulk > 0 ? Number((tap / bulk).toFixed(2)) : 0;
    return {
      source,
      title: `${name} — Particle Size & Powder QC Metrics`,
      caption: `Table. Summary of Module 13 particle morphology and USP <1174> powder flowability parameters (${expId}).`,
      footnote: `Gate: [SIMULATED]. Verify powder flow and PSD experimentally via DLS/LD and tap-density testing.`,
      dataGate: 'SIMULATED',
      columns: ['Parameter', 'Value', 'Unit', 'Source'],
      rows: [
        ['Laser Diffraction d50', m13?.ld?.d50Um ?? 45, 'µm', 'M13 LD'],
        ['Bulk Density', bulk, 'g/cm³', 'M13 USP <1174>'],
        ['Tapped Density', tap, 'g/cm³', 'M13 USP <1174>'],
        ['True Density', m13?.powderQc?.trueDensityGcm3 ?? 1.25, 'g/cm³', 'M13 Powder QC'],
        ["Carr's Compressibility Index", carr, '%', 'Calculated'],
        ['Hausner Ratio', hausner, '—', 'Calculated'],
      ],
      hiddenCols: [],
    };
  }

  if (source === 'm12_dsc') {
    return {
      source,
      title: `${name} — DSC Thermal Transitions Summary (M12)`,
      caption: `Table. Key differential scanning calorimetry (DSC) thermal events for ${name} (${expId}; heating rate 10 °C/min).`,
      footnote: `Confirm onset/peak temperatures and enthalpy (ΔH) experimentally under N₂ purge. Gate: [SIMULATED].`,
      dataGate: 'SIMULATED',
      columns: ['Thermal Event', 'Onset (°C)', 'Peak (°C)', 'Endset (°C)', 'ΔH (J/g)', 'Interpretation'],
      rows: [
        ['Glass Transition (Tg)', 66, 69, 73, '—', 'Amorphous phase relaxation step'],
        ['Melting Endotherm (Tm)', 174, 178, 183, -98.4, 'Primary crystalline lattice melt'],
        ['Decomposition (Td)', 248, 265, 290, '—', 'Thermal degradation onset (> 240 °C)'],
      ],
      hiddenCols: [],
    };
  }

  if (source === 'm11_ftir') {
    return {
      source,
      title: `${name} — FTIR Characteristic Absorption Bands (M11)`,
      caption: `Table. Principal infrared functional-group assignments for ${name} (${expId}).`,
      footnote: `Verify experimental ATR/KBr peak positions (±4 cm⁻¹ tolerance). Gate: [SIMULATED].`,
      dataGate: 'SIMULATED',
      columns: ['Wavenumber (cm⁻¹)', 'Intensity', 'Functional Group', 'Vibration Mode', 'Confidence'],
      rows: [
        [3320, 'Strong / Broad', 'O–H (Phenolic)', 'Stretching', 'High'],
        [1628, 'Strong', 'C=O / C=C', 'Conjugated stretching', 'High'],
        [1510, 'Strong', 'Aromatic C=C', 'Ring stretching', 'High'],
        [1278, 'Strong', 'Aryl C–O', 'Enolic / phenolic stretch', 'Medium'],
        [1026, 'Medium', 'C–O–C', 'Methoxy ether stretch', 'Medium'],
      ],
      hiddenCols: [],
    };
  }

  if (source === 'm9_uvvis') {
    const pts = Array.isArray(ledger.m9) ? ledger.m9 : [];
    return {
      source,
      title: `${name} — UV-Vis Calibration Standards`,
      caption: `Table. Measured UV-Vis absorbance calibration standards and unknown samples (${expId}).`,
      footnote: `Verify R² ≥ 0.999 and blank subtraction prior to assay quantitation. Gate: [CALIBRATED].`,
      dataGate: 'CALIBRATED',
      columns: ['Label', 'Type', 'Concentration (µg/mL)', 'Absorbance (AU)'],
      rows: pts.length
        ? pts.map((p, i) => [p.label || `S${i + 1}`, p.isUnknown ? 'Unknown' : 'Standard', p.conc, p.absorbance])
        : [
            ['STD-1', 'Standard', 2, 0.142],
            ['STD-2', 'Standard', 4, 0.281],
            ['STD-3', 'Standard', 6, 0.425],
            ['STD-4', 'Standard', 8, 0.562],
          ],
      hiddenCols: [],
    };
  }

  if (source === 'm17_figures') {
    const figs = ledger.module17_assessment?.savedFigures || [];
    return {
      source,
      title: `${name} — Manuscript Figure Manifest (M17)`,
      caption: `Table. Saved publication figures with provenance hashes and journal pre-flight settings (${expId}).`,
      footnote: `Each figure is traceable via its 64-bit FNV-1a provenance hash.`,
      dataGate: 'MIXED',
      columns: ['Figure ID', 'Label', 'Source', 'Gate', 'Preset', 'DPI', 'Provenance Hash'],
      rows: figs.length
        ? figs.map((f) => [f.figId, f.label, f.config.source.toUpperCase(), f.config.dataGate, f.config.preset, f.config.dpi, f.provenanceHash])
        : [['—', 'No saved figures in M17 yet', '—', '—', '—', '—', '—']],
      hiddenCols: [],
    };
  }

  if (source === 'custom_csv') {
    const parsed = parseM18Csv(customCsv);
    return {
      source,
      title: `${name} — Custom Publication Table`,
      caption: `Table. Custom experimental data imported via CSV/TSV (${expId}).`,
      footnote: `Gate: [CUSTOM_CSV]. Verify units and significant figures prior to submission.`,
      dataGate: 'CUSTOM_CSV',
      columns: parsed.columns.length ? parsed.columns : ['Column A', 'Column B'],
      rows: parsed.rows.length ? parsed.rows : [['Sample 1', 10], ['Sample 2', 20]],
      hiddenCols: [],
    };
  }

  // Default: Executive cross-module summary
  const m14 = ledger.module14_assessment ?? createInitialModule14Assessment(ledger);
  const m14Res = calculateDisintegrationMetrics(m14.formulation);
  const m15 = ledger.module15_assessment ?? createInitialModule15Assessment(ledger);
  const m15Res = runM15BridgeSimulation(m15.params);
  const m16 = ledger.module16_assessment ?? createInitialModule16Assessment(ledger);
  const m16Res = analyzeModule16Dissolution(m16);
  const m17Count = ledger.module17_assessment?.savedFigures?.length ?? 0;

  return {
    source: 'experiment_summary',
    title: `${name} — Executive 19Bench Experiment Summary`,
    caption: `Table 1. Consolidated physicochemical, formulation, and release characterization metrics for ${name} (${expId}).`,
    footnote: `Compiled automatically from active 19Bench ledger. Verify [SIMULATED] values via wet-lab [CALIBRATED]/[EXPERIMENTAL] assays.`,
    dataGate: 'MIXED',
    columns: ['Module', 'Parameter', 'Value', 'Status / Gate'],
    rows: [
      ['M2 Identity', 'Canonical SMILES', ledger.m2?.smiles ? `${ledger.m2.smiles.slice(0, 32)}${ledger.m2.smiles.length > 32 ? '…' : ''}` : 'Not set', ledger.m2?.smiles ? 'ENTERED' : 'PENDING'],
      ['M14 DisintegRx', 'Dosage Form / Predicted DT', `${m14.formulation.dosageForm} — ${m14Res.predictedDT} s`, m14Res.uspPass ? 'PASS USP' : 'FAIL USP'],
      ['M15 Bridge', 'Cs,eff / Sink Ratio / DE%', `${m15Res.effectiveSolubilityMgMl} mg/mL · ${m15Res.sinkRatio}× · ${m15Res.dePct}%`, m15Res.sinkPass ? 'SINK PASS' : 'SINK LIMITED'],
      ['M16 Dissolution', 'FDA f₁ / f₂ Similarity', `f₁=${m16Res.f1.toFixed(2)}, f₂=${m16Res.f2.toFixed(2)}`, m16Res.similarityVerdict],
      ['M16 Kinetics', 'Best Fit Model (Adj R²)', `${m16Res.bestModel?.name || 'N/A'} (${m16Res.bestModel?.adjR2.toFixed(4) ?? '—'})`, 'EXPERIMENTAL'],
      ['M17 Figures', 'Saved Publication Figures', `${m17Count} figure(s)`, m17Count > 0 ? 'READY' : 'DRAFT'],
      ['M19 Notes', 'Manuscript / Audit Notes', `${(ledger.m19 || []).length} note(s)`, 'AUDIT'],
    ],
    hiddenCols: [],
  };
}

// ---------------------------------------------------------------------------
// Publication Exporters (CSV, Markdown, LaTeX Booktabs, Word/HTML .doc, JSON)
// ---------------------------------------------------------------------------
function visibleMatrix(table: M18TableData, decimals: Module18Assessment['decimals']): { headers: string[]; rows: string[][] } {
  const keepIdx = table.columns
    .map((c, i) => ({ c, i }))
    .filter(({ c }) => !table.hiddenCols.includes(c));
  return {
    headers: keepIdx.map((k) => k.c),
    rows: table.rows.map((r) => keepIdx.map((k) => formatM18Cell(r[k.i], decimals))),
  };
}

export function tableToCsv(table: M18TableData, decimals: Module18Assessment['decimals']): string {
  const { headers, rows } = visibleMatrix(table, decimals);
  const esc = (v: string) => (/[",\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  return [headers.map(esc).join(','), ...rows.map((r) => r.map(esc).join(','))].join('\n');
}

export function tableToMarkdown(table: M18TableData, decimals: Module18Assessment['decimals']): string {
  const { headers, rows } = visibleMatrix(table, decimals);
  const sep = headers.map(() => '---');
  return [
    `**${table.caption}**`,
    '',
    `| ${headers.join(' | ')} |`,
    `| ${sep.join(' | ')} |`,
    ...rows.map((r) => `| ${r.join(' | ')} |`),
    '',
    `*${table.footnote}*`,
  ].join('\n');
}

export function tableToLatex(table: M18TableData, decimals: Module18Assessment['decimals']): string {
  const { headers, rows } = visibleMatrix(table, decimals);
  const escTex = (v: string) =>
    v.replace(/\\/g, '\\textbackslash{}')
      .replace(/([%$&_#{}])/g, '\\$1');
  const align = headers.map((_, i) => (i === 0 ? 'l' : 'r')).join('');
  return [
    '\\begin{table}[htbp]',
    '\\centering',
    `\\caption{${escTex(table.caption)}}`,
    `\\begin{tabular}{${align}}`,
    '\\toprule',
    `${headers.map((h) => `\\textbf{${escTex(h)}}`).join(' & ')} \\\\`,
    '\\midrule',
    ...rows.map((r) => `${r.map(escTex).join(' & ')} \\\\`),
    '\\bottomrule',
    '\\end{tabular}',
    `\\\\[4pt]{\\footnotesize ${escTex(table.footnote)}}`,
    '\\end{table}',
  ].join('\n');
}

export function tableToWordHtml(
  table: M18TableData,
  decimals: Module18Assessment['decimals'],
  experimentId: string,
  provenanceHash: string
): string {
  const { headers, rows } = visibleMatrix(table, decimals);
  const escH = (v: string) => v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return `<!DOCTYPE html>
<html><head><meta charset="utf-8"><title>${escH(table.title)}</title>
<style>
  body { font-family: Arial, Helvetica, sans-serif; color: #0F172A; margin: 28px; }
  .cap { font-size: 12px; font-weight: bold; margin-bottom: 8px; }
  table { border-collapse: collapse; width: 100%; font-size: 11px; border-top: 2px solid #0F172A; border-bottom: 2px solid #0F172A; }
  th { text-align: left; padding: 7px 8px; border-bottom: 1px solid #0F172A; background: #F8FAFC; font-weight: bold; }
  td { padding: 6px 8px; border-bottom: 1px solid #E2E8F0; }
  .foot { font-size: 10px; color: #475569; margin-top: 6px; font-style: italic; }
</style></head><body>
<div class="cap">${escH(table.caption)}</div>
<table>
  <thead><tr>${headers.map((h) => `<th>${escH(h)}</th>`).join('')}</tr></thead>
  <tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${escH(c)}</td>`).join('')}</tr>`).join('')}</tbody>
</table>
<div class="foot">${escH(table.footnote)} | Source: ${escH(experimentId)} | Gate: [${table.dataGate}] | Hash: ${provenanceHash}</div>
</body></html>`;
}

export function tableBookletToWordHtml(
  tables: Array<{ label: string; data: M18TableData; provenanceHash: string }>,
  decimals: Module18Assessment['decimals'],
  experimentId: string
): string {
  const escH = (v: string) => v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const sections = tables
    .map((t, idx) => {
      const { headers, rows } = visibleMatrix(t.data, decimals);
      return `<section style="${idx > 0 ? 'page-break-before: always;' : ''}">
  <h2 style="font-size:14px;color:#0F172A;margin:0 0 6px;">${escH(t.label)}</h2>
  <div class="cap">${escH(t.data.caption)}</div>
  <table>
    <thead><tr>${headers.map((h) => `<th>${escH(h)}</th>`).join('')}</tr></thead>
    <tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${escH(c)}</td>`).join('')}</tr>`).join('')}</tbody>
  </table>
  <div class="foot">${escH(t.data.footnote)} | Source: ${escH(experimentId)} | Gate: [${t.data.dataGate}] | Hash: ${t.provenanceHash}</div>
</section>`;
    })
    .join('\n');
  return `<!DOCTYPE html>
<html><head><meta charset="utf-8"><title>${escH(experimentId)} — Manuscript Tables Booklet</title>
<style>
  body { font-family: Arial, Helvetica, sans-serif; color: #0F172A; margin: 28px; }
  .cap { font-size: 12px; font-weight: bold; margin-bottom: 8px; }
  table { border-collapse: collapse; width: 100%; font-size: 11px; border-top: 2px solid #0F172A; border-bottom: 2px solid #0F172A; margin-bottom: 8px; }
  th { text-align: left; padding: 7px 8px; border-bottom: 1px solid #0F172A; background: #F8FAFC; font-weight: bold; }
  td { padding: 6px 8px; border-bottom: 1px solid #E2E8F0; }
  .foot { font-size: 10px; color: #475569; margin-top: 6px; font-style: italic; }
</style></head><body>
<h1 style="font-size:16px;margin-bottom:4px;">19Bench Manuscript Tables Booklet — ${escH(experimentId)}</h1>
<p style="font-size:11px;color:#475569;margin-top:0 0 18px;">Compiled ${tables.length} table(s) · Generated ${new Date().toISOString().slice(0, 10)}</p>
${sections}
</body></html>`;
}

/** Lazy-loaded native Excel (.xlsx) workbook exporter (single table or multi-sheet booklet). */
export async function exportTablesToXlsx(
  tables: Array<{ sheetName: string; data: M18TableData; provenanceHash: string }>,
  decimals: Module18Assessment['decimals'],
  experimentId: string,
  filename: string
): Promise<void> {
  const XLSX = await import('xlsx');
  const wb = XLSX.utils.book_new();
  const coverRows = [
    ['19Bench Publication Tables Workbook'],
    ['Experiment ID', experimentId],
    ['Exported At', new Date().toISOString()],
    ['Total Tables', tables.length],
    [],
    ['Sheet', 'Title', 'Data Gate', 'Provenance Hash'],
    ...tables.map((t) => [t.sheetName, t.data.title, t.data.dataGate, t.provenanceHash]),
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(coverRows), 'Cover');
  for (const t of tables) {
    const { headers, rows } = visibleMatrix(t.data, decimals);
    const aoa: Array<Array<string | number>> = [
      [t.data.caption],
      [],
      headers,
      ...rows.map((r) =>
        r.map((cell) => {
          const n = Number(cell);
          return cell !== '' && Number.isFinite(n) ? n : cell;
        })
      ),
      [],
      [`${t.data.footnote} | Hash: ${t.provenanceHash}`],
    ];
    const safeName = t.sheetName.replace(/[\\/?*[\]:]/g, '_').slice(0, 31) || 'Table';
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), safeName);
  }
  XLSX.writeFile(wb, filename);
}

export function createInitialModule18Assessment(ledger: ExperimentLedger): Module18Assessment {
  const activeTable = buildM18TableFromLedger(ledger, 'm16_kinetics');
  return {
    version: 1,
    activeTab: 'builder',
    uiTheme: 'paper',
    style: 'three_line',
    decimals: 'auto',
    showSummaryRow: true,
    showRowNumbers: false,
    showProvenanceFooter: true,
    activeTable,
    savedTables: [],
    customCsv: `Formulation,EE (%),DL (%),PDI,Zeta (mV)\nSLN-1,82.4,6.2,0.18,-28.4\nSLN-2,88.1,7.5,0.14,-31.2\nSLN-3,91.6,8.1,0.12,-34.0`,
    graphType: 'bar',
    graphXCol: 0,
    graphYCol: 2,
    updatedAt: new Date().toISOString(),
  };
}

export { M18_SOURCE_META };
