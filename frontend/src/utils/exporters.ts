import type { ExperimentLedger, LabManual, ResearcherProfile } from '../types/experiment';
import { calcDissolutionKinetics, calcParticleStats, convertSolubility, detectPeaks, fitLinearOLS } from './math';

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

function esc(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildAcademicExperimentHTML(
  ledger: ExperimentLedger,
  indexLabel?: string
): string {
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
  const bestModel = [...diss.models].sort((a, b) => b.r2 - a.r2)[0];
  const kpModel = diss.models.find((m) => m.name === 'Korsmeyer-Peppas');
  const kpMatch = kpModel?.paramLabel.match(/n\s*=\s*([0-9.]+)/);
  const kpN = kpMatch ? parseFloat(kpMatch[1]) : NaN;
  const kpMechanism = Number.isNaN(kpN)
    ? 'undetermined due to insufficient kinetic points'
    : kpN <= 0.45
    ? 'Fickian diffusion-controlled release (Case I transport)'
    : kpN < 0.89
    ? 'anomalous (non-Fickian) diffusion-erosion coupled transport'
    : 'Case II / super-Case II relaxation-controlled release';

  const entrapped = Math.max(0, ledger.m8.drugMassMg - ledger.m8.unentrappedDrugMg);
  const eePct = ledger.m8.drugMassMg > 0 ? (entrapped / ledger.m8.drugMassMg) * 100 : 0;
  const dlPct =
    ledger.m8.lipidMassMg + entrapped > 0
      ? (entrapped / (ledger.m8.lipidMassMg + entrapped)) * 100
      : 0;
  const lipinskiPass =
    ledger.m2.mw > 0 &&
    ledger.m2.mw <= 500 &&
    ledger.m2.logP <= 5 &&
    ledger.m2.hbd <= 5 &&
    ledger.m2.hba <= 10;

  const ftirPeaks = detectPeaks(ledger.m11.points, ledger.m11.minProminence, 'minima');
  const dscPeaks = detectPeaks(ledger.m12.points, 0.8, 'minima');

  const solRows = ledger.m5.entries
    .map((e) => {
      const conv = convertSolubility(e.rawConc, e.unit, ledger.m5.mw);
      const er = ledger.m5.baselineMgMl > 0 ? conv.mgMl / ledger.m5.baselineMgMl : 0;
      return `<tr>
        <td>${esc(e.medium)}</td>
        <td>${conv.mgMl.toFixed(4)}</td>
        <td>${conv.ugMl.toFixed(1)}</td>
        <td>${conv.mM.toFixed(4)}</td>
        <td><strong>${er.toFixed(1)}&times;</strong></td>
      </tr>`;
    })
    .join('');

  const compatRows = ledger.m6
    .map(
      (r) => `<tr>
      <td>${esc(r.excipient)}</td>
      <td>${esc(r.ratio)}</td>
      <td>${esc(r.condition)}</td>
      <td>${esc(r.physicalObs)}</td>
      <td>${r.assayRetentionPct.toFixed(1)}%</td>
      <td>${esc(r.status)}</td>
    </tr>`
    )
    .join('');

  const dissRows = diss.models
    .map(
      (m) => `<tr>
      <td>${esc(m.name)}</td>
      <td>${m.r2.toFixed(4)}</td>
      <td>${esc(m.paramLabel)}</td>
    </tr>`
    )
    .join('');

  return `
  <section class="experiment-block">
    <div class="exp-header">
      <div class="exp-id">${esc(indexLabel ? `${indexLabel} · ` : '')}${esc(ledger.experiment_id)}</div>
      <h2>${esc(ledger.title)}</h2>
      ${ledger.description ? `<p class="lead">${esc(ledger.description)}</p>` : ''}
      <p class="meta-line"><strong>Active / Molecule:</strong> ${esc(ledger.molecule_name || 'Not specified')} &nbsp;|&nbsp; <strong>Last Updated:</strong> ${esc(ledger.updated_at.slice(0, 19).replace('T', ' '))} UTC</p>
    </div>

    <h3>1. Objective, Problem Framing &amp; Scope</h3>
    <p>
      ${
        ledger.m1.problemStatement
          ? esc(ledger.m1.problemStatement)
          : `This experimental investigation (${esc(ledger.experiment_id)}) was designed to systematically evaluate the preformulation, optimization, analytical characterization, and in-vitro performance of ${esc(ledger.molecule_name || 'the candidate compound')} as a ${esc(ledger.m1.dosageForm || 'pharmaceutical formulation')}.`
      }
      ${
        ledger.m1.noveltyClaim
          ? ` The proposed formulation strategy specifically addresses: ${esc(ledger.m1.noveltyClaim)}`
          : ''
      }
      Heuristic scope assessment recorded a novelty index of <strong>${ledger.m1.noveltyScore}/100</strong> and a feasibility index of <strong>${ledger.m1.feasibilityScore}/100</strong>.
    </p>
    ${(() => {
      const m1Scope = ledger.module_1_scope;
      const cand =
        m1Scope?.candidates.find((c) => c.ps_id === (m1Scope.locked_primary_ps_id || m1Scope.active_ps_id)) ||
        m1Scope?.candidates[0];
      const rev =
        cand?.revisions.find((r) => r.version === cand.active_version) ||
        cand?.revisions[cand.revisions.length - 1];
      if (!rev || !rev.papers.length) return '';
      const reviews = rev.paper_reviews || {};
      const inc = rev.papers.filter((p) => reviews[p.paper_id]?.decision === 'include').length;
      const exc = rev.papers.filter((p) => reviews[p.paper_id]?.decision === 'exclude').length;
      const unscr = rev.papers.length - inc - exc;
      const sup = rev.papers.filter((p) => reviews[p.paper_id]?.stance === 'supports').length;
      const gap = rev.papers.filter((p) => reviews[p.paper_id]?.stance === 'gap').length;
      const con = rev.papers.filter((p) => reviews[p.paper_id]?.stance === 'contradicts').length;
      const tagged = rev.papers.filter((p) => reviews[p.paper_id]?.decision || reviews[p.paper_id]?.stance);
      const rows = tagged
        .map((p) => {
          const r = reviews[p.paper_id] || {};
          return `<tr>
            <td>${esc(p.title.slice(0, 90))}</td>
            <td>${p.year || 'n/a'}</td>
            <td>${esc(p.doi || p.pmid || p.source)}</td>
            <td>${esc(r.decision ? r.decision.toUpperCase() : '—')}</td>
            <td>${esc(r.stance ? r.stance.toUpperCase() : '—')}</td>
          </tr>`;
        })
        .join('');
      return `
        <p><strong>PRISMA-Style Literature Screening (${esc(cand?.ps_id || 'PS-1')} v${rev.version}):</strong> Identified <strong>${rev.papers.length}</strong> deduplicated records; Included <strong>${inc}</strong>, Excluded <strong>${exc}</strong>, Unscreened <strong>${unscr}</strong>. Researcher stance tags: <strong>${sup}</strong> Supporting, <strong>${gap}</strong> Gap, <strong>${con}</strong> Contradicting.${rev.year_trend ? ` Ten-year publication trend classified as <strong>${esc(rev.year_trend.trend_label)}</strong> (${esc(rev.year_trend.source)}).` : ''}</p>
        ${
          tagged.length
            ? `<table>
                <thead><tr><th>Reference Title</th><th>Year</th><th>Identifier / Source</th><th>Screening</th><th>Stance</th></tr></thead>
                <tbody>${rows}</tbody>
              </table>`
            : ''
        }
      `;
    })()}

    <h3>2. In-Silico &amp; Preformulation Profile</h3>
    ${
      ledger.m2.smiles
        ? `<p>Structural evaluation of <strong>${esc(ledger.m2.compoundName || ledger.molecule_name)}</strong> (canonical SMILES: <code>${esc(ledger.m2.smiles)}</code>) yielded a molecular weight of ${ledger.m2.mw} g/mol, LogP of ${ledger.m2.logP}, ${ledger.m2.hbd} hydrogen-bond donors, ${ledger.m2.hba} hydrogen-bond acceptors, and a TPSA of ${ledger.m2.tpsa} &Aring;&sup2;, which <strong>${lipinskiPass ? 'satisfies' : 'shows deviations from'}</strong> Lipinski&rsquo;s Rule of Five for oral drug-likeness.</p>`
        : `<p>No SMILES descriptor data was recorded for this experiment ledger.</p>`
    }
    ${
      ledger.m3.length
        ? `<p>Molecular docking runs (${ledger.m3.length} record${ledger.m3.length > 1 ? 's' : ''}) indicated binding affinities down to <strong>${Math.min(...ledger.m3.map((r) => r.bindingAffinityKcal)).toFixed(1)} kcal/mol</strong> (note: in-silico queue stub estimates require validation against wet-lab binding assays).</p>`
        : ''
    }
    ${
      ledger.m5.entries.length
        ? `<table>
            <thead><tr><th>Medium</th><th>mg/mL</th><th>&micro;g/mL</th><th>mM</th><th>Enhancement</th></tr></thead>
            <tbody>${solRows}</tbody>
          </table>`
        : ''
    }
    ${
      ledger.m6.length
        ? `<table>
            <thead><tr><th>Excipient</th><th>Ratio</th><th>Condition</th><th>Physical Observation</th><th>Assay Retention</th><th>Status</th></tr></thead>
            <tbody>${compatRows}</tbody>
          </table>`
        : ''
    }

    <h3>3. Formulation Optimization &amp; Batch Scaling</h3>
    <p>
      For batch <strong>${esc(ledger.m8.batchName)}</strong> (drug mass: ${ledger.m8.drugMassMg} mg; lipid/matrix: ${ledger.m8.lipidMassMg} mg; surfactant: ${ledger.m8.surfactantMassMg} mg), the deterministic mass balance established an entrapment efficiency (EE%) of <strong>${eePct.toFixed(2)}%</strong> and a drug loading (DL%) of <strong>${dlPct.toFixed(2)}%</strong> at a lipid-to-drug ratio of ${(ledger.m8.drugMassMg > 0 ? ledger.m8.lipidMassMg / ledger.m8.drugMassMg : 0).toFixed(1)}:1. At a scale factor of ${ledger.m8.scaleFactor}&times; with ${ledger.m8.overagePct}% manufacturing overage, the pilot drug requirement is <strong>${((ledger.m8.drugMassMg * ledger.m8.scaleFactor * (1 + ledger.m8.overagePct / 100)) / 1000).toFixed(3)} g</strong>.
    </p>
    ${
      ledger.m7.runs.length
        ? `<p>Design of Experiments (DOE) analysis encompassed <strong>${ledger.m7.runs.length} experimental runs</strong> targeting <em>${esc(ledger.m7.targetResponse)}</em>. Confirmation testing demonstrated a predicted value of ${ledger.m7.confirmationPredicted} versus an observed experimental response of <strong>${ledger.m7.confirmationObserved}</strong>.</p>`
        : ''
    }

    <h3>4. Analytical &amp; Solid-State Characterization</h3>
    ${
      calStd.length >= 2
        ? `<p>Ordinary least-squares (OLS) spectrophotometric calibration produced the regression equation <code>A = ${fit.slope.toFixed(5)}C ${fit.intercept >= 0 ? '+' : '-'} ${Math.abs(fit.intercept).toFixed(5)}</code> with a coefficient of determination of <strong>R&sup2; = ${fit.r2.toFixed(5)}</strong> (Adjusted R&sup2; = ${fit.adjR2.toFixed(5)}), satisfying the ICH Q2(R1) linearity gate (${fit.r2 >= 0.995 ? 'PASS &ge; 0.995' : 'REVIEW &lt; 0.995'}). The calculated Limit of Detection (LOD) and Limit of Quantification (LOQ) were <strong>${fit.lod.toFixed(3)}</strong> and <strong>${fit.loq.toFixed(3)}</strong> concentration units, respectively.</p>`
        : `<p>Calibration standards have not yet been entered for this experiment.</p>`
    }
    ${
      pStats.count > 0
        ? `<p>Particle-size distribution analysis (n = ${pStats.count}) yielded a mean diameter of <strong>${pStats.mean.toFixed(1)} nm</strong> (SD = ${pStats.sd.toFixed(1)} nm), with percentile values of D<sub>10</sub> = ${pStats.d10.toFixed(1)} nm, D<sub>50</sub> = ${pStats.d50.toFixed(1)} nm, and D<sub>90</sub> = ${pStats.d90.toFixed(1)} nm (Span = ${pStats.span.toFixed(3)}; PDI &approx; <strong>${pStats.pdi.toFixed(3)}</strong>).</p>`
        : ''
    }
    ${
      ftirPeaks.length > 0
        ? `<p>FTIR spectral inspection detected <strong>${ftirPeaks.length}</strong> prominent transmittance minima at ${ftirPeaks.slice(0, 6).map((p) => `${p.x} cm<sup>&minus;1</sup>`).join(', ')} (functional-group assignments are heuristic and should be confirmed against pharmacopeial reference spectra).</p>`
        : ''
    }
    ${
      dscPeaks.length > 0
        ? `<p>DSC thermal profiling identified <strong>${dscPeaks.length}</strong> endothermic transition peak(s) at ${dscPeaks.map((p) => `${p.x} &deg;C`).join(', ')}.</p>`
        : ''
    }

    <h3>5. In-Vitro Dissolution Kinetics &amp; Similarity Assessment</h3>
    ${
      diss.corrected.length > 0
        ? `<p>Following sample volume-replacement correction (${ledger.m14.sampleVolumeMl} mL aliquot in ${ledger.m14.mediumVolumeMl} mL medium), profile comparison against the reference yielded a difference factor of <strong>f<sub>1</sub> = ${diss.f1.toFixed(2)}</strong> and a similarity factor of <strong>f<sub>2</sub> = ${diss.f2.toFixed(2)}</strong>. Among the six evaluated mathematical release models, <strong>${esc(bestModel?.name || 'N/A')}</strong> provided the highest goodness of fit (R&sup2; = ${bestModel ? bestModel.r2.toFixed(4) : '0.0000'}). The Korsmeyer-Peppas release exponent suggests ${kpMechanism}.</p>
           <table>
             <thead><tr><th>Kinetic Model</th><th>R&sup2;</th><th>Derived Parameter</th></tr></thead>
             <tbody>${dissRows}</tbody>
           </table>`
        : `<p>No dissolution timepoint profile has been recorded for this experiment yet.</p>`
    }

    <h3>6. Researcher Notes, Viva Phrasing &amp; Audit Trail</h3>
    ${
      ledger.m19.length
        ? `<ul>${ledger.m19.map((n) => `<li><strong>[Step ${n.stepId} &middot; ${esc(n.category)}]</strong> ${esc(n.text)} <span class="muted">(${esc(n.timestamp.slice(0, 10))})</span></li>`).join('')}</ul>`
        : `<p class="muted">No audit notes logged yet in Module 19.</p>`
    }
  </section>
  `;
}

function openPrintableAcademicPDF(
  docTitle: string,
  subtitle: string,
  bodyHTML: string,
  researcher?: ResearcherProfile | null
) {
  const generatedAt = new Date().toLocaleString();
  const win = window.open('', '_blank', 'width=960,height=780');
  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>${esc(docTitle)}</title>
<style>
  @page { margin: 18mm 16mm; }
  body { font-family: Georgia, "Times New Roman", serif; color: #0f172a; line-height: 1.55; margin: 0; padding: 28px 36px; background: #ffffff; }
  .print-toolbar { display: flex; justify-content: flex-end; gap: 10px; margin-bottom: 18px; padding-bottom: 12px; border-bottom: 1px dashed #cbd5e1; font-family: Arial, sans-serif; }
  .print-btn { background: #ea580c; color: #fff; border: none; padding: 8px 16px; border-radius: 6px; font-weight: 700; cursor: pointer; font-size: 13px; }
  .cover-banner { border-bottom: 2.5px solid #0f172a; padding-bottom: 14px; margin-bottom: 22px; }
  .brand { font-family: Arial, sans-serif; font-size: 11px; letter-spacing: 1.5px; text-transform: uppercase; color: #ea580c; font-weight: 700; }
  h1 { font-size: 24px; margin: 4px 0 6px; color: #0f172a; }
  .subtitle { font-size: 13px; color: #475569; margin: 0 0 12px; }
  .meta-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 6px 20px; font-family: Arial, sans-serif; font-size: 11.5px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; padding: 10px 14px; }
  .experiment-block { margin-bottom: 28px; page-break-inside: avoid; }
  .exp-header { border-left: 4px solid #ea580c; padding-left: 12px; margin-bottom: 14px; }
  .exp-id { font-family: "Courier New", monospace; font-size: 11px; color: #ea580c; font-weight: 700; }
  h2 { font-size: 19px; margin: 2px 0 4px; color: #0f172a; }
  h3 { font-family: Arial, sans-serif; font-size: 12.5px; text-transform: uppercase; letter-spacing: 0.6px; color: #1e293b; border-bottom: 1px solid #cbd5e1; padding-bottom: 3px; margin-top: 16px; margin-bottom: 8px; }
  p, li { font-size: 12.5px; text-align: justify; margin: 6px 0; }
  .lead { font-style: italic; color: #334155; }
  .meta-line { font-family: Arial, sans-serif; font-size: 11px; color: #475569; }
  code { font-family: "Courier New", monospace; background: #f1f5f9; padding: 1px 4px; border-radius: 3px; font-size: 11px; }
  table { border-collapse: collapse; width: 100%; margin: 10px 0 14px; font-family: Arial, sans-serif; font-size: 11.5px; }
  th, td { border: 1px solid #cbd5e1; padding: 6px 8px; text-align: left; }
  th { background: #f1f5f9; font-weight: 700; color: #0f172a; }
  .muted { color: #64748b; }
  .signature-row { display: flex; justify-content: space-between; margin-top: 32px; padding-top: 12px; border-top: 1px solid #cbd5e1; font-family: Arial, sans-serif; font-size: 11px; color: #334155; }
  .page-break { page-break-before: always; }
  @media print { .print-toolbar { display: none; } body { padding: 0; } }
</style>
</head>
<body>
  <div class="print-toolbar">
    <button class="print-btn" onclick="window.print()">Print / Save as PDF</button>
  </div>
  <header class="cover-banner">
    <div class="brand">19Bench &middot; Academic Formulation &amp; Analytical Result Report</div>
    <h1>${esc(docTitle)}</h1>
    <p class="subtitle">${esc(subtitle)}</p>
    <div class="meta-grid">
      <div><strong>Researcher:</strong> ${esc(researcher?.name || 'Not signed in')}${researcher?.designation ? ` (${esc(researcher.designation)})` : ''}</div>
      <div><strong>Institute:</strong> ${esc(researcher?.institute || '—')}</div>
      <div><strong>Email / Phone:</strong> ${esc(researcher?.email || '—')}${researcher?.phone ? ` &middot; ${esc(researcher.phone)}` : ''}</div>
      <div><strong>Generated:</strong> ${esc(generatedAt)}</div>
    </div>
  </header>
  ${bodyHTML}
  <div class="signature-row">
    <div>Prepared by: ________________________<br /><span class="muted">${esc(researcher?.name || 'Researcher')}</span></div>
    <div>Verified / Guide Signature: ________________________<br /><span class="muted">19Bench Deterministic Ledger</span></div>
  </div>
  <script>window.addEventListener('load', () => { setTimeout(() => { window.print(); }, 350); });</script>
</body>
</html>`;

  if (win) {
    win.document.open();
    win.document.write(html);
    win.document.close();
  } else {
    downloadBlob(html, `${docTitle.replace(/[^a-zA-Z0-9_-]+/g, '_')}_Academic_Report.html`, 'text/html;charset=utf-8');
  }
}

export function exportAcademicResultPDF(
  ledger: ExperimentLedger,
  manual?: LabManual | null,
  researcher?: ResearcherProfile | null
) {
  const subtitle = manual
    ? `Lab Manual: ${manual.title} (${manual.id}) · Experiment ID: ${ledger.experiment_id}`
    : `Experiment ID: ${ledger.experiment_id}`;
  openPrintableAcademicPDF(
    `${ledger.experiment_id} — ${ledger.title}`,
    subtitle,
    buildAcademicExperimentHTML(ledger),
    researcher
  );
}

export function exportManualCompiledPDF(
  manual: LabManual,
  researcher?: ResearcherProfile | null
) {
  const sections = manual.experiments.length
    ? manual.experiments
        .map(
          (exp, idx) =>
            `${idx > 0 ? '<div class="page-break"></div>' : ''}${buildAcademicExperimentHTML(exp, `Experiment ${idx + 1}`)}`
        )
        .join('\n')
    : '<p class="muted">No experiments have been added to this manual yet.</p>';
  openPrintableAcademicPDF(
    `${manual.id} — ${manual.title}`,
    `${manual.description} (${manual.experiments.length} experiment${manual.experiments.length === 1 ? '' : 's'} compiled)`,
    sections,
    researcher
  );
}

