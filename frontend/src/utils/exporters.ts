import type { ExperimentLedger } from '../types/experiment';
import { calcDissolutionKinetics, calcParticleStats, fitLinearOLS } from './math';

export function downloadBlob(content: string | Blob, filename: string, mimeType: string) {
  const blob = content instanceof Blob ? content : new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function exportLedgerJSON(ledger: ExperimentLedger) {
  downloadBlob(
    JSON.stringify(ledger, null, 2),
    `${ledger.experiment_id}_ledger.json`,
    'application/json'
  );
}

export function exportArrayCSV(rows: Record<string, unknown>[], filename: string) {
  if (!rows.length) return;
  const headers = Object.keys(rows[0]);
  const csvLines = [
    headers.join(','),
    ...rows.map((r) =>
      headers
        .map((h) => {
          const val = String(r[h] ?? '');
          return val.includes(',') || val.includes('"') || val.includes('\n')
            ? `"${val.replace(/"/g, '""')}"`
            : val;
        })
        .join(',')
    ),
  ];
  downloadBlob(csvLines.join('\n'), filename, 'text/csv;charset=utf-8;');
}

export function exportWordHtmlReport(ledger: ExperimentLedger) {
  const calStd = ledger.m9.filter((p) => !p.isUnknown);
  const fit = fitLinearOLS(
    calStd.map((p) => p.conc),
    calStd.map((p) => p.absorbance)
  );
  const pStats = calcParticleStats(ledger.m13.diametersNm);
  const diss = calcDissolutionKinetics(
    ledger.m14.timepoints,
    ledger.m14.mediumVolumeMl,
    ledger.m14.sampleVolumeMl
  );

  const html = `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<title>${ledger.experiment_id} - ${ledger.title}</title>
<style>
  body { font-family: Calibri, Arial, sans-serif; margin: 36px; color: #1e293b; line-height: 1.5; }
  h1 { color: #0f172a; border-bottom: 2px solid #0284c7; padding-bottom: 6px; }
  h2 { color: #0369a1; margin-top: 24px; }
  table { border-collapse: collapse; width: 100%; margin: 12px 0; font-size: 13px; }
  th, td { border: 1px solid #cbd5e1; padding: 6px 10px; text-align: left; }
  th { background: #f1f5f9; }
  .meta { background: #f8fafc; padding: 12px; border: 1px solid #e2e8f0; border-radius: 6px; }
</style>
</head>
<body>
  <h1>19 — Experiment Summary Report</h1>
  <div class="meta">
    <p><strong>Experiment ID:</strong> ${ledger.experiment_id}</p>
    <p><strong>Title:</strong> ${ledger.title}</p>
    <p><strong>Molecule:</strong> ${ledger.molecule_name} (${ledger.m2.smiles})</p>
    <p><strong>Last Updated:</strong> ${ledger.updated_at}</p>
  </div>

  <h2>1. Problem Statement & Scope</h2>
  <p>${ledger.m1.problemStatement}</p>
  <p><strong>Novelty Score:</strong> ${ledger.m1.noveltyScore}/100 | <strong>Feasibility Score:</strong> ${ledger.m1.feasibilityScore}/100</p>

  <h2>2. Calibration & Regression Diagnostics</h2>
  <p>Slope: ${fit.slope.toFixed(5)} | Intercept: ${fit.intercept.toFixed(5)} | R²: ${fit.r2.toFixed(5)} | LOD: ${fit.lod.toFixed(3)} | LOQ: ${fit.loq.toFixed(3)}</p>

  <h2>3. Particle Size Summary</h2>
  <p>Mean: ${pStats.mean.toFixed(1)} nm | D10: ${pStats.d10.toFixed(1)} nm | D50: ${pStats.d50.toFixed(1)} nm | D90: ${pStats.d90.toFixed(1)} nm | PDI: ${pStats.pdi.toFixed(3)}</p>

  <h2>4. Dissolution Kinetics & Similarity</h2>
  <p>f1: ${diss.f1.toFixed(2)} | f2: ${diss.f2.toFixed(2)}</p>
  <table>
    <tr><th>Model</th><th>R²</th><th>Parameter</th></tr>
    ${diss.models.map((m) => `<tr><td>${m.name}</td><td>${m.r2.toFixed(4)}</td><td>${m.paramLabel}</td></tr>`).join('')}
  </table>

  <h2>5. Experiment Quotes & Audit Notes</h2>
  <ul>
    ${ledger.m19.map((n) => `<li><strong>[Step ${n.stepId} - ${n.category}]</strong> ${n.text} <em>(${n.timestamp})</em></li>`).join('')}
  </ul>
</body>
</html>`;

  downloadBlob(html, `${ledger.experiment_id}_report.doc`, 'application/msword');
}

export function exportSvgElement(svgEl: SVGSVGElement | null, filename: string, format: 'svg' | 'png') {
  if (!svgEl) return;
  const serializer = new XMLSerializer();
  const svgStr = serializer.serializeToString(svgEl);
  if (format === 'svg') {
    downloadBlob(svgStr, `${filename}.svg`, 'image/svg+xml;charset=utf-8');
    return;
  }
  const img = new Image();
  const svgBlob = new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(svgBlob);
  img.onload = () => {
    const canvas = document.createElement('canvas');
    const rect = svgEl.getBoundingClientRect();
    const scale = 2; // 2x DPI for publication clarity
    canvas.width = (rect.width || 700) * scale;
    canvas.height = (rect.height || 380) * scale;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.scale(scale, scale);
      ctx.drawImage(img, 0, 0, rect.width || 700, rect.height || 380);
      canvas.toBlob((pngBlob) => {
        if (pngBlob) downloadBlob(pngBlob, `${filename}.png`, 'image/png');
      }, 'image/png');
    }
    URL.revokeObjectURL(url);
  };
  img.src = url;
}
