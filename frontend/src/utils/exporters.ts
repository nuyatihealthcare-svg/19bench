import type { ExperimentLedger, LabManual, Module2Molecule, ResearcherProfile } from '../types/experiment';
import { calcDissolutionKinetics, calcParticleStats, convertSolubility, detectPeaks, fitLinearOLS } from './math';
import { getRdkitSync } from '../services/rdkitService';
import { parseSdfOrMolToGraph, parseSmilesToGraph } from '../services/smilesEngine';
import { planRetrosynthesisRoute } from '../services/retrosynthesisEngine';
import {
  buildExcipientInstance,
  CARRIER_META,
  evaluateCustomExcipient,
  evaluateModule4Toxicity,
  evaluateSoloIngredient,
  getRouteMeta,
} from '../modules/m04-toxicity/toxicityEngine';
import { compareAllMethodsForSample } from '../modules/m05-solubility/solubilityEngine';
import {
  getSolventSpec,
  runPredictiveUvVis,
  runWetLabCalibration,
} from '../modules/m09-uvvis/uvvisEngine';
import {
  analyzeMeasuredPeaks,
  buildLorentzianSpectrum,
  calculateQnmr,
  comparePredictedVsMeasured,
  getNmrSolvent,
  runPredictiveNmr,
} from '../modules/m10-nmr/nmrEngine';
import {
  compareFtirBands,
  detectFtirPeaks,
  runPredictiveFtir,
} from '../modules/m11-ftir/ftirEngine';
import {
  compareDscEvents,
  detectDscEvents,
  runPredictiveDsc,
  searchDscLibrary,
} from '../modules/m12-dsc/dscEngine';
import { runModule13Pipeline } from '../modules/m13-particle/particleEngine';
import { calculateDisintegrationMetrics } from '../modules/m14-disintegrx/disintegrxEngine';
import { runM15BridgeSimulation } from '../modules/m15-bridge/bridgeEngine';
import { analyzeModule16Dissolution } from '../modules/m16-dissolution/dissolutionEngine';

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

  ${(() => {
    const m3Runs = ledger.module3_runs;
    if (!m3Runs || m3Runs.length === 0) return '';
    const run = m3Runs.find((r) => r.run_id === ledger.locked_m3_run_id) || m3Runs[0];
    return `
      <h2>2B. Multi-Taxon Molecular Docking (Module 3 — ${esc(run.run_id)})</h2>
      <p><strong>Lineage:</strong> ${esc(run.linked_ps_id)} &rarr; ${esc(run.active_ligand_id)} | <strong>Site:</strong> ${esc(run.binding_site.mode)}${run.binding_site.is_user_defined_site ? ' [USER_DEFINED_SITE]' : ''} | <strong>Seed:</strong> ${run.docking_engine.seed} | <strong>Gate:</strong> HYPOTHESIS_ONLY (WET_LAB_REQUIRED)</p>
      <table>
        <tr><th>Taxon</th><th>Target / PDB-AF</th><th>&Delta;G Proxy (kcal/mol)</th><th>Est. K<sub>i</sub> (nM)</th><th>LE</th><th>RMSD (&Aring;)</th><th>Convergence</th></tr>
        ${run.results_summary.per_target_results
          .map((res) => {
            const t = run.target_panels.find((x) => x.target_id === res.target_id);
            return `<tr><td>${esc(t?.taxon_kingdom || '—')}</td><td>${esc(t?.gene_or_enzyme || res.target_id)} (${esc(t?.pdb_or_af_id || '—')})</td><td>${res.affinity_proxy_kcal_mol}</td><td>${res.estimated_ki_nm.toLocaleString()}</td><td>${res.ligand_efficiency}</td><td>${res.cluster_rmsd_a}</td><td>${res.pose_convergence_score}%</td></tr>`;
          })
          .join('')}
      </table>
      <p><strong>Hypothesis Summary:</strong> ${esc(run.results_summary.mechanism_hypothesis)}</p>
      <p><strong>Formulation Context:</strong> ${esc(run.formulation_context_note)}</p>
    `;
  })()}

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

function m2StatusBadge(status: string): string {
  const s = status.toUpperCase();
  const cls =
    s === 'PASS' || s === 'LOCKED' || s === 'EXACT MATCH' || s === 'COMPUTED'
      ? 'badge-pass'
      : s === 'VIOLATION' || s === 'NOVEL / UNLISTED'
        ? 'badge-err'
        : s === 'INFO' || s === 'ESTIMATED' || s === 'WET_LAB_REQUIRED'
          ? 'badge-info'
          : 'badge-warn';
  return `<span class="m2-badge ${cls}">${esc(status)}</span>`;
}

const PRINT_EL_COLORS: Record<string, string> = {
  C: '#1e293b',
  O: '#dc2626',
  N: '#2563eb',
  S: '#b45309',
  P: '#c2410c',
  F: '#0d9488',
  Cl: '#15803d',
  Br: '#7e22ce',
  I: '#6d28d9',
  Na: '#4338ca',
  K: '#6d28d9',
  Ca: '#0f766e',
  Mg: '#047857',
};

function renderPrintStructureSvg(entity: Module2Molecule): { svg: string; engineLabel: string } {
  const smiles = (entity.identity.canonical_smiles || '').trim();
  if (!smiles) {
    return {
      svg: `<svg viewBox="0 0 280 120" width="280" height="120" xmlns="http://www.w3.org/2000/svg"><rect width="280" height="120" fill="#f8fafc" stroke="#cbd5e1"/><text x="140" y="64" text-anchor="middle" font-family="Arial,sans-serif" font-size="11" fill="#64748b">No SMILES recorded</text></svg>`,
      engineLabel: 'N/A',
    };
  }

  // 1) Prefer real RDKit.js WASM white-background textbook depiction if loaded
  try {
    const rdkit = getRdkitSync();
    if (rdkit) {
      const mol = rdkit.get_mol(smiles);
      if (mol && mol.is_valid()) {
        try {
          const opts = JSON.stringify({
            width: 300,
            height: 165,
            backgroundColour: [1.0, 1.0, 1.0, 1.0],
            bondLineWidth: 1.7,
            padding: 0.08,
            symbolColour: [0.08, 0.12, 0.18, 1.0],
            legend: '',
          });
          const svg = mol.get_svg_with_highlights
            ? mol.get_svg_with_highlights(opts)
            : mol.get_svg(300, 165);
          if (svg && svg.includes('<svg')) {
            return { svg, engineLabel: `RDKit v${rdkit.version()}` };
          }
        } finally {
          mol.delete();
        }
      } else {
        mol?.delete();
      }
    }
  } catch {
    // fall through to pure-JS SVG depiction
  }

  // 2) Guaranteed pure-JS fallback SVG depiction
  const sdfGraph = entity.sdf_3d ? parseSdfOrMolToGraph(entity.sdf_3d) : null;
  const graph = sdfGraph && sdfGraph.atoms.length > 0 ? sdfGraph : parseSmilesToGraph(smiles);
  if (!graph.atoms.length) {
    return {
      svg: `<svg viewBox="0 0 280 120" width="280" height="120" xmlns="http://www.w3.org/2000/svg"><rect width="280" height="120" fill="#f8fafc" stroke="#cbd5e1"/><text x="140" y="64" text-anchor="middle" font-family="Arial,sans-serif" font-size="11" fill="#64748b">Unparseable SMILES</text></svg>`,
      engineLabel: 'Text only',
    };
  }

  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const a of graph.atoms) {
    if (a.x < minX) minX = a.x;
    if (a.x > maxX) maxX = a.x;
    if (a.y < minY) minY = a.y;
    if (a.y > maxY) maxY = a.y;
  }
  const W = 300;
  const H = 165;
  const pad = 22;
  const spanX = Math.max(1.2, maxX - minX);
  const spanY = Math.max(1.2, maxY - minY);
  const scale = Math.min((W - pad * 2) / spanX, (H - pad * 2) / spanY);
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const px = (x: number) => W / 2 + (x - cx) * scale;
  const py = (y: number) => H / 2 + (y - cy) * scale;

  const bondLines = graph.bonds
    .map((b) => {
      const a = graph.atoms[b.a];
      const c = graph.atoms[b.b];
      if (!a || !c) return '';
      const x1 = px(a.x), y1 = py(a.y), x2 = px(c.x), y2 = py(c.y);
      const dx = x2 - x1, dy = y2 - y1;
      const len = Math.hypot(dx, dy) || 1;
      const nx = (-dy / len) * 2.4;
      const ny = (dx / len) * 2.4;
      const col = '#1e293b';
      if (b.order === 2) {
        return `<line x1="${(x1 + nx).toFixed(1)}" y1="${(y1 + ny).toFixed(1)}" x2="${(x2 + nx).toFixed(1)}" y2="${(y2 + ny).toFixed(1)}" stroke="${col}" stroke-width="1.4"/>` +
          `<line x1="${(x1 - nx).toFixed(1)}" y1="${(y1 - ny).toFixed(1)}" x2="${(x2 - nx).toFixed(1)}" y2="${(y2 - ny).toFixed(1)}" stroke="${col}" stroke-width="1.4"/>`;
      }
      if (b.order === 3) {
        return `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${col}" stroke-width="1.2"/>` +
          `<line x1="${(x1 + nx * 1.25).toFixed(1)}" y1="${(y1 + ny * 1.25).toFixed(1)}" x2="${(x2 + nx * 1.25).toFixed(1)}" y2="${(y2 + ny * 1.25).toFixed(1)}" stroke="${col}" stroke-width="1.2"/>` +
          `<line x1="${(x1 - nx * 1.25).toFixed(1)}" y1="${(y1 - ny * 1.25).toFixed(1)}" x2="${(x2 - nx * 1.25).toFixed(1)}" y2="${(y2 - ny * 1.25).toFixed(1)}" stroke="${col}" stroke-width="1.2"/>`;
      }
      return `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${col}" stroke-width="1.5" stroke-linecap="round"/>`;
    })
    .join('');

  const atomLabels = graph.atoms
    .map((a) => {
      if (a.el === 'C' && graph.bonds.some((b) => b.a === a.id || b.b === a.id)) return '';
      const x = px(a.x);
      const y = py(a.y);
      const color = PRINT_EL_COLORS[a.el] || '#0f172a';
      return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="7" fill="#ffffff"/>` +
        `<text x="${x.toFixed(1)}" y="${(y + 3.5).toFixed(1)}" text-anchor="middle" font-family="Arial,sans-serif" font-size="10" font-weight="700" fill="${color}">${esc(a.el)}</text>`;
    })
    .join('');

  return {
    svg: `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg" style="background:#ffffff;">${bondLines}${atomLabels}</svg>`,
    engineLabel: '19Bench 2D Parser',
  };
}

function renderSingleEntityDossier(
  entity: Module2Molecule,
  sectionNum: string,
  isLocked: boolean
): string {
  const roleLabel = (role: string) =>
    role === 'API_DRUG'
      ? 'API / Medicine'
      : role === 'BOTANICAL_MARKER'
        ? 'Botanical Marker'
        : role === 'EXCIPIENT'
          ? 'Excipient'
          : role === 'COFORMER'
            ? 'Co-former'
            : role === 'INTERMEDIATE'
              ? 'Intermediate'
              : 'Unclassified';

  const { svg: structSvg, engineLabel } = renderPrintStructureSvg(entity);
  const lip = entity.drug_likeness.find((d) => d.name === 'Lipinski Ro5');
  const qName = encodeURIComponent(entity.identity.common_name || entity.identity.canonical_smiles);
  const qSmi = encodeURIComponent(entity.identity.canonical_smiles);

  const ruleRows = entity.drug_likeness
    .map(
      (r) => `<tr>
        <td><strong>${esc(r.name)}</strong></td>
        <td>${r.violations}</td>
        <td>${esc(r.detail)}</td>
        <td>${m2StatusBadge(r.status)}</td>
      </tr>`
    )
    .join('');

  const chemblBlock = entity.chembl_summary
    ? `<div class="m2-kv-grid">
         <div><strong>ChEMBL ID:</strong> <a href="${esc(entity.chembl_summary.chemblUrl)}" target="_blank">${esc(entity.chembl_summary.chemblId)}</a></div>
         <div><strong>Max Clinical Phase:</strong> ${entity.chembl_summary.maxPhase !== null ? `Phase ${entity.chembl_summary.maxPhase}` : 'Preclinical / Unassigned'}</div>
         <div><strong>Total Assays:</strong> ${entity.chembl_summary.totalActivities.toLocaleString()}</div>
         <div><strong>IC<sub>50</sub> / K<sub>i</sub> / EC<sub>50</sub>:</strong> ${entity.chembl_summary.ic50Count.toLocaleString()} / ${entity.chembl_summary.kiCount.toLocaleString()} / ${entity.chembl_summary.ec50Count.toLocaleString()}</div>
       </div>
       ${
         entity.chembl_summary.topTargets.length
           ? `<p class="m2-small-p"><strong>Top Assayed Targets:</strong> ${entity.chembl_summary.topTargets
               .map((t) => `${esc(t.name)} (${t.count})`)
               .join('; ')}.</p>`
           : ''
       }`
    : `<p class="m2-small-p muted">No ChEMBL bioactivity snapshot recorded for ${esc(entity.mol_id)} at export time (expected for novel edits, unlisted salts, or offline sessions).</p>`;

  return `
  <div class="m2-entity-dossier">
    <div class="m2-subhead">
      ${esc(sectionNum)} ${esc(entity.mol_id)} v${entity.version} &mdash; ${esc(entity.identity.common_name || 'Unnamed Entity')}
      &nbsp;${m2StatusBadge(roleLabel(entity.role_classification))}
      &nbsp;${m2StatusBadge(entity.identity.match_status)}
      ${isLocked ? `&nbsp;${m2StatusBadge('LOCKED')}` : ''}
    </div>

    <div class="m2-dossier-top">
      <div class="m2-structure-box">
        <div class="m2-structure-svg">${structSvg}</div>
        <div class="m2-structure-cap">2D Structure &middot; ${esc(entity.mol_id)} (${esc(engineLabel)})</div>
      </div>
      <div class="m2-identity-col">
        <table class="m2-compact-table" style="margin:0;">
          <tbody>
            <tr><th>Mol ID / Version</th><td><strong>${esc(entity.mol_id)} v${entity.version}</strong>${entity.parent_mol_id ? ` <span class="muted">(fork of ${esc(entity.parent_mol_id)})</span>` : ' <span class="muted">(root entity)</span>'}</td></tr>
            <tr><th>Formula / Exact Mass</th><td>${esc(entity.identity.formula || '—')} &nbsp;/&nbsp; ${entity.identity.exact_mass} Da</td></tr>
            <tr><th>PubChem CID / Source</th><td>${esc(entity.identity.pubchem_cid || 'UNLISTED')} &nbsp;&middot;&nbsp; <code>${esc(entity.source_type)}</code></td></tr>
            <tr><th>Salt / Counterion</th><td>${esc(entity.identity.salt_form || 'Free base / parent')}${entity.identity.counterion ? ` (${esc(entity.identity.counterion)})` : ''}</td></tr>
            <tr><th>InChIKey</th><td><code class="wrap-code">${esc(entity.identity.inchikey || '—')}</code></td></tr>
            <tr><th>Canonical SMILES</th><td><code class="wrap-code">${esc(entity.identity.canonical_smiles)}</code></td></tr>
            ${entity.identity.inchi ? `<tr><th>InChI</th><td><code class="wrap-code">${esc(entity.identity.inchi)}</code></td></tr>` : ''}
            ${entity.linked_pmids.length ? `<tr><th>Linked PMIDs</th><td>${esc(entity.linked_pmids.join(', '))}</td></tr>` : ''}
          </tbody>
        </table>
      </div>
    </div>

    <div class="m2-mini-title">Physicochemical Descriptors ${m2StatusBadge(entity.provenance.props)}</div>
    <table class="m2-compact-table">
      <thead>
        <tr><th>MW</th><th>Exact Mass</th><th>cLogP</th><th>TPSA (&Aring;&sup2;)</th><th>HBD</th><th>HBA</th><th>Rot.B</th><th>Fsp3</th><th>Arom.R</th><th>MR</th><th>Charge</th><th>Heavy</th></tr>
      </thead>
      <tbody>
        <tr>
          <td>${entity.props.mw}</td>
          <td>${entity.props.exact_mass}</td>
          <td>${entity.props.clogp}</td>
          <td>${entity.props.tpsa}</td>
          <td>${entity.props.hbd}</td>
          <td>${entity.props.hba}</td>
          <td>${entity.props.rotatable_bonds}</td>
          <td>${entity.props.fraction_csp3}</td>
          <td>${entity.props.aromatic_rings}</td>
          <td>${entity.props.molar_refractivity}</td>
          <td>${entity.props.formal_charge}</td>
          <td>${entity.props.heavy_atoms}</td>
        </tr>
      </tbody>
    </table>

    <div class="m2-mini-title">Drug-Likeness &amp; Structural Alerts &middot; Ro5: ${lip ? `${lip.status} (${lip.violations}v)` : '—'}</div>
    <table class="m2-compact-table">
      <thead><tr><th>Rule Set</th><th>Violations</th><th>Criteria Detail</th><th>Gate</th></tr></thead>
      <tbody>${ruleRows}</tbody>
    </table>
    <p class="m2-small-p">
      <strong>PAINS / Brenk Screening:</strong>
      ${entity.pains_brenk_alerts.length ? entity.pains_brenk_alerts.map((a) => esc(a)).join('; ') : `0 heuristic alerts triggered ${m2StatusBadge('PASS')}`}
    </p>

    <div class="m2-mini-title">ADME Triage &amp; Formulation Cues ${m2StatusBadge(entity.provenance.adme)}</div>
    <div class="m2-kv-grid">
      <div><strong>GI Absorption:</strong> ${esc(entity.adme.gi_absorption)}</div>
      <div><strong>BBB Permeability:</strong> ${esc(entity.adme.bbb_permeability)}</div>
      <div><strong>P-gp Substrate:</strong> ${esc(entity.adme.pgp_substrate)}</div>
      <div><strong>ESOL LogS / Class:</strong> ${entity.adme.log_s} (${esc(entity.adme.solubility_class)})</div>
      <div><strong>Bioavailability Score:</strong> ${entity.adme.bioavailability_score}</div>
      <div><strong>CYP Flags:</strong> ${esc(entity.adme.cyp_flags.length ? entity.adme.cyp_flags.join(', ') : 'None flagged')}</div>
    </div>
    <ul class="m2-small-list">
      <li><strong>Ionizable Hint:</strong> ${esc(entity.formulation_cues.ionizable_hint)}</li>
      <li><strong>pH / Solubility:</strong> ${esc(entity.formulation_cues.ph_solubility_note)}</li>
      <li><strong>Carrier Fit:</strong> ${esc(entity.formulation_cues.carrier_hint)}</li>
      <li><strong>Wet-Lab Required:</strong> ${esc(entity.formulation_cues.wet_lab_required.join(' · '))}</li>
    </ul>

    ${(() => {
      const wl = entity.wet_lab_evidence;
      const hasWl = wl && (wl.aqueous_solubility_mg_ml || wl.melting_point_c || wl.polymorph_form || wl.pxrd_2theta_peaks || wl.notes);
      if (!hasWl) return '';
      return `
      <div class="m2-mini-title">Experimental Wet-Lab Evidence (Logged) ${m2StatusBadge('COMPUTED')}</div>
      <div class="m2-kv-grid">
        <div><strong>Measured Solubility:</strong> ${esc(wl.aqueous_solubility_mg_ml || '—')} mg/mL${wl.solubility_ph ? ` (pH ${esc(wl.solubility_ph)})` : ''}${wl.solubility_temp_c ? ` @ ${esc(wl.solubility_temp_c)} &deg;C` : ''}</div>
        <div><strong>DSC Melting Point:</strong> ${wl.melting_point_c ? `${esc(wl.melting_point_c)} &deg;C` : '—'}</div>
        <div><strong>Polymorph / Form:</strong> ${esc(wl.polymorph_form || '—')}</div>
        <div><strong>Hygroscopicity:</strong> ${esc(wl.hygroscopicity || '—')}</div>
        <div><strong>PXRD 2&theta; Peaks:</strong> ${esc(wl.pxrd_2theta_peaks || '—')}</div>
        <div><strong>Verified By / Date:</strong> ${esc(wl.verified_by || '—')}${wl.verified_date ? ` (${esc(wl.verified_date)})` : ''}</div>
      </div>
      ${wl.notes ? `<p class="m2-small-p"><strong>Lab Notes:</strong> ${esc(wl.notes)}</p>` : ''}`;
    })()}

    ${entity.conformer_source ? `<p class="m2-small-p"><strong>3D Conformer Source:</strong> <code>${esc(entity.conformer_source)}</code></p>` : ''}

    <div class="m2-mini-title">Assayed Bioactivity (EBI ChEMBL)</div>
    ${chemblBlock}

    ${(() => {
      const na = entity.novelty_audit_summary;
      if (!na) return '';
      return `
      <div class="m2-mini-title">Market &amp; Structural Novelty Audit ${m2StatusBadge('ESTIMATED')}</div>
      <div class="m2-kv-grid">
        <div><strong>Screening Verdict:</strong> ${esc(na.verdictLabel)}</div>
        <div><strong>Novelty Index:</strong> ${na.noveltyScore} / 100</div>
        <div><strong>PubChem Exact:</strong> ${na.exactPubchemCid ? `CID ${esc(na.exactPubchemCid)}` : 'No exact match'}</div>
        <div><strong>2D Analogs (&ge;${na.similarityThresholdPct}%):</strong> ${na.similarAnalogCount}</div>
        <div><strong>PubMed Hits:</strong> ${na.pubmedTotalHits.toLocaleString()}</div>
        <div><strong>ChEMBL Max Phase:</strong> ${na.chemblMaxPhase !== null ? `Phase ${na.chemblMaxPhase}` : '—'}</div>
      </div>
      <ul class="m2-small-list">${na.rationale.map((r) => `<li>${esc(r)}</li>`).join('')}</ul>
      ${na.topAnalogs.length ? `<p class="m2-small-p"><strong>Closest Neighbors:</strong> ${na.topAnalogs.map((a) => `CID ${esc(a.cid)} (${esc(a.title.slice(0, 28))}, ${esc(a.formula)})`).join(' · ')}</p>` : ''}`;
    })()}

    ${(() => {
      const plan = planRetrosynthesisRoute(entity.identity.canonical_smiles, entity.identity.common_name);
      return `
      <div class="m2-mini-title">Predicted Route of Synthesis (${plan.stepCount} Step${plan.stepCount === 1 ? '' : 's'} &middot; Est. Yield ${esc(plan.overallYieldEstimate)}) ${m2StatusBadge('ESTIMATED')}</div>
      <table class="m2-compact-table">
        <thead><tr><th>Step</th><th>Reaction</th><th>Precursors</th><th>Reagents &amp; Conditions</th><th>Yield</th></tr></thead>
        <tbody>
          ${plan.steps
            .map(
              (st) => `<tr>
                <td><strong>${st.stepNumber}</strong></td>
                <td><strong>${esc(st.reactionName)}</strong><br /><span class="muted">${esc(st.bondFormed)}</span></td>
                <td>${esc(st.precursors)}</td>
                <td>${esc(st.reagents)}<br /><span class="muted">${esc(st.conditions)}</span></td>
                <td>${esc(st.yieldRange)}</td>
              </tr>`
            )
            .join('')}
        </tbody>
      </table>`;
    })()}

    <div class="m2-mini-title">Synthetic Accessibility &amp; CMC Notes ${m2StatusBadge(entity.provenance.synthesis)}</div>
    <p class="m2-small-p">
      <strong>SA Score:</strong> <strong>${entity.synthesis_notes.sa_score} / 10</strong> (<em>${esc(entity.synthesis_notes.complexity_label)}</em>) &nbsp;&middot;&nbsp;
      <strong>Route:</strong> ${esc(entity.synthesis_notes.route_notes)}
    </p>
    <ul class="m2-small-list">
      <li><strong>Handling Flags:</strong> ${esc(entity.synthesis_notes.handling_flags.join(' · '))}</li>
      <li><strong>CMC / Lab Checks:</strong> ${esc(entity.synthesis_notes.cmc_checks.join(' · '))}</li>
    </ul>
    ${entity.indication_notes ? `<p class="m2-small-p"><strong>Role &amp; Indication Notes:</strong> ${esc(entity.indication_notes)}</p>` : ''}
    ${entity.validation_warnings.length ? `<p class="m2-small-p"><strong>Validation Warnings:</strong> ${entity.validation_warnings.map((w) => `[${esc(w.severity)}] ${esc(w.message)}`).join(' · ')}</p>` : ''}
    <p class="m2-small-p m2-links"><strong>Verify:</strong>
      <a href="${entity.identity.pubchem_cid ? `https://pubchem.ncbi.nlm.nih.gov/compound/${esc(entity.identity.pubchem_cid)}` : `https://pubchem.ncbi.nlm.nih.gov/#query=${qName}`}" target="_blank">PubChem</a> &middot;
      <a href="https://pubmed.ncbi.nlm.nih.gov/?term=${qName}" target="_blank">PubMed</a> &middot;
      <a href="https://scholar.google.com/scholar?q=${qName}" target="_blank">Google Scholar</a> &middot;
      <a href="https://patents.google.com/?q=${qName}+${qSmi.slice(0, 24)}" target="_blank">Google Patents</a>
    </p>
  </div>`;
}

function renderModule2AcademicSection(ledger: ExperimentLedger): string {
  const list = ledger.module2_molecules;
  if (!list || list.length === 0) {
    const lipinskiPass =
      ledger.m2.mw > 0 &&
      ledger.m2.mw <= 500 &&
      ledger.m2.logP <= 5 &&
      ledger.m2.hbd <= 5 &&
      ledger.m2.hba <= 10;
    return ledger.m2.smiles
      ? `<p>Structural evaluation of <strong>${esc(ledger.m2.compoundName || ledger.molecule_name)}</strong> (canonical SMILES: <code>${esc(ledger.m2.smiles)}</code>) yielded a molecular weight of ${ledger.m2.mw} g/mol, LogP of ${ledger.m2.logP}, ${ledger.m2.hbd} hydrogen-bond donors, ${ledger.m2.hba} hydrogen-bond acceptors, and a TPSA of ${ledger.m2.tpsa} &Aring;&sup2;, which <strong>${lipinskiPass ? 'satisfies' : 'shows deviations from'}</strong> Lipinski&rsquo;s Rule of Five for oral drug-likeness.</p>`
      : `<p>No SMILES descriptor data was recorded for this experiment ledger.</p>`;
  }

  const primary =
    list.find((e) => e.mol_id === ledger.locked_mol_id) ||
    list.find((e) => e.mol_id === ledger.active_mol_id) ||
    list[0];

  const roleLabel = (role: string) =>
    role === 'API_DRUG'
      ? 'API / Medicine'
      : role === 'BOTANICAL_MARKER'
        ? 'Botanical Marker'
        : role === 'EXCIPIENT'
          ? 'Excipient'
          : role === 'COFORMER'
            ? 'Co-former'
            : role === 'INTERMEDIATE'
              ? 'Intermediate'
              : 'Unclassified';

  const matrixRows = list
    .map((e) => {
      const eLip = e.drug_likeness.find((d) => d.name === 'Lipinski Ro5');
      const isLocked = e.mol_id === ledger.locked_mol_id;
      return `<tr>
        <td><strong>${esc(e.mol_id)} v${e.version}</strong>${e.parent_mol_id ? `<br /><span class="muted">fork of ${esc(e.parent_mol_id)}</span>` : ''}</td>
        <td>${esc(e.identity.common_name || 'Unnamed')}<br /><span class="muted">${esc(roleLabel(e.role_classification))}</span></td>
        <td>${esc(e.identity.formula || '—')}<br />${m2StatusBadge(e.identity.match_status)}</td>
        <td>${e.props.mw}</td>
        <td>${e.props.clogp}</td>
        <td>${e.props.tpsa}</td>
        <td>${e.props.hbd} / ${e.props.hba}</td>
        <td>${eLip ? `${eLip.violations} (${m2StatusBadge(eLip.status)})` : '—'}</td>
        <td>${e.props.sa_score}</td>
        <td>${isLocked ? m2StatusBadge('LOCKED') : '<span class="muted">Candidate</span>'}</td>
      </tr>`;
    })
    .join('');

  const allDossiers = list
    .map((entity, idx) =>
      renderSingleEntityDossier(
        entity,
        `2.${idx + 2}`,
        entity.mol_id === ledger.locked_mol_id
      )
    )
    .join('');

  return `
    <p>
      Module 2 (<em>Molecular &amp; Excipient Intelligence Workbench</em>) catalogued <strong>${list.length}</strong> chemical entit${list.length === 1 ? 'y' : 'ies'} linked to Module 1 scope <code>${esc(primary.linked_ps_id || 'PS-1')}</code>. The designated primary entity is <strong>${esc(primary.mol_id)} v${primary.version} &mdash; ${esc(primary.identity.common_name)}</strong> (${esc(roleLabel(primary.role_classification))}, status: ${esc(primary.identity.match_status)}${ledger.locked_mol_id === primary.mol_id ? ', <strong>locked for Modules 3&ndash;19</strong>' : ''}). Complete individual dossiers—including 2D chemical structures, identity lineage, physicochemical descriptors, drug-likeness rules, ADME triage, ChEMBL bioactivity, and CMC notes—are presented below for every <code>L-series</code> entity created in this experiment.
    </p>

    <div class="m2-subhead">2.1 Multi-Entity Comparison Matrix (${list.length} Entit${list.length === 1 ? 'y' : 'ies'})</div>
    <table class="m2-compact-table">
      <thead>
        <tr>
          <th>Mol ID</th>
          <th>Name / Role</th>
          <th>Formula / Match</th>
          <th>MW</th>
          <th>cLogP</th>
          <th>TPSA (&Aring;&sup2;)</th>
          <th>HBD/HBA</th>
          <th>Ro5</th>
          <th>SA</th>
          <th>Ledger</th>
        </tr>
      </thead>
      <tbody>${matrixRows}</tbody>
    </table>

    ${allDossiers}
  `;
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

    <h3>2. In-Silico &amp; Preformulation Profile (Module 2)</h3>
    ${renderModule2AcademicSection(ledger)}
    ${(() => {
      const m3Runs = ledger.module3_runs;
      if (!m3Runs || m3Runs.length === 0) {
        return ledger.m3.length
          ? `<p>Molecular docking runs (${ledger.m3.length} record${ledger.m3.length > 1 ? 's' : ''}) indicated binding affinities down to <strong>${Math.min(...ledger.m3.map((r) => r.bindingAffinityKcal)).toFixed(1)} kcal/mol</strong> (note: in-silico queue stub estimates require validation against wet-lab binding assays).</p>`
          : '';
      }
      const run = m3Runs.find((r) => r.run_id === ledger.locked_m3_run_id) || m3Runs[0];
      const results = run.results_summary.per_target_results;

      // Inline SVG 1: 4-Step Module 3 Workflow Diagram
      const workflowSvg = `<svg viewBox="0 0 680 78" style="width:100%;height:auto;display:block;margin:8px 0;border:1px solid #cbd5e1;border-radius:4px;background:#f8fafc;">
        <defs><marker id="m3arr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0 1 L10 5 L0 9 z" fill="#b45309"/></marker></defs>
        ${[
          { x: 10, t: '1. Pick Target', s: `${run.target_panels.length} Receptor(s) · Atlas/PDB` },
          { x: 178, t: '2. Prep Ligand', s: `${esc(run.active_ligand_id)} · pH 7.4 · Salt Rule` },
          { x: 346, t: '3. Flex-Torsion Dock', s: `Vina-Physics · Seed ${run.docking_engine.seed}` },
          { x: 514, t: '4. Review & Lock', s: `ΔΔG ${run.results_summary.selectivity_delta >= 0 ? '+' : ''}${run.results_summary.selectivity_delta} kcal/mol` },
        ].map((box, i) => `
          <rect x="${box.x}" y="14" width="150" height="50" rx="5" fill="${i === 2 ? '#fef3c7' : '#ffffff'}" stroke="${i === 2 ? '#d97706' : '#0f766e'}" stroke-width="1.3" />
          <text x="${box.x + 75}" y="35" text-anchor="middle" font-size="10.5" font-weight="700" fill="#0f172a" font-family="Arial, sans-serif">${box.t}</text>
          <text x="${box.x + 75}" y="51" text-anchor="middle" font-size="8.5" fill="#475569" font-family="monospace">${box.s}</text>
          ${i < 3 ? `<line x1="${box.x + 150}" y1="39" x2="${box.x + 166}" y2="39" stroke="#b45309" stroke-width="1.6" marker-end="url(#m3arr)" />` : ''}
        `).join('')}
      </svg>`;

      // Inline SVG 2: Cross-Receptor ΔG Affinity & Selectivity Bar Chart
      const maxAbsDg = Math.max(10, ...results.map((r) => Math.abs(r.affinity_proxy_kcal_mol)));
      const barW = Math.min(82, Math.floor(540 / Math.max(1, results.length)));
      const gap = 14;
      const chartLeft = 58;
      const affinitySvg = `<svg viewBox="0 0 680 170" style="width:100%;height:auto;display:block;border:1px solid #cbd5e1;border-radius:4px;background:#ffffff;">
        <text x="14" y="18" font-size="10" font-weight="700" fill="#0f172a" font-family="Arial, sans-serif">Fig. M3-A · Cross-Receptor Binding Affinity Profile (ΔG kcal/mol — more negative = stronger)</text>
        <line x1="${chartLeft}" y1="34" x2="660" y2="34" stroke="#94a3b8" stroke-width="1" />
        ${results.map((res, idx) => {
          const t = run.target_panels.find((x) => x.target_id === res.target_id);
          const x = chartLeft + 18 + idx * (barW + gap);
          const h = Math.max(6, (Math.abs(res.affinity_proxy_kcal_mol) / maxAbsDg) * 92);
          const fill = t?.taxon_kingdom === 'HUMAN' ? '#0f766e' : t?.taxon_kingdom === 'ANIMAL' ? '#d97706' : t?.taxon_kingdom === 'PLANT' ? '#15803d' : '#b91c1c';
          const lbl = (t?.pdb_or_af_id || res.target_id).slice(0, 10);
          return `
            <rect x="${x}" y="34" width="${barW}" height="${h.toFixed(1)}" rx="2" fill="${fill}" opacity="0.88" />
            <text x="${x + barW / 2}" y="${(34 + h + 12).toFixed(1)}" text-anchor="middle" font-size="8.5" font-weight="700" fill="#0f172a" font-family="monospace">${res.affinity_proxy_kcal_mol}</text>
            <text x="${x + barW / 2}" y="148" text-anchor="middle" font-size="8" font-weight="700" fill="#334155" font-family="monospace">${esc(lbl)}</text>
            <text x="${x + barW / 2}" y="160" text-anchor="middle" font-size="7" fill="#64748b" font-family="Arial, sans-serif">${esc(t?.taxon_kingdom || '')}</text>
          `;
        }).join('')}
        <text x="16" y="88" font-size="8" fill="#64748b" font-family="monospace" transform="rotate(-90 16 88)">ΔG (kcal/mol)</text>
      </svg>`;

      // Inline SVG 3: Cluster RMSD vs Pose Convergence Scatter Plot
      const convSvg = `<svg viewBox="0 0 680 148" style="width:100%;height:auto;display:block;border:1px solid #cbd5e1;border-radius:4px;background:#ffffff;">
        <text x="14" y="18" font-size="10" font-weight="700" fill="#0f172a" font-family="Arial, sans-serif">Fig. M3-B · Pose Convergence (%) vs. Cluster RMSD (Å) Quality Gate</text>
        <line x1="60" y1="32" x2="60" y2="122" stroke="#94a3b8" stroke-width="1" />
        <line x1="60" y1="122" x2="650" y2="122" stroke="#94a3b8" stroke-width="1" />
        <rect x="60" y="32" width="240" height="50" fill="#ecfdf5" opacity="0.7" />
        <text x="180" y="46" text-anchor="middle" font-size="7.5" fill="#047857" font-family="monospace">PREFERRED ZONE (RMSD ≤ 2.0 Å, Conv ≥ 55%)</text>
        ${results.map((res) => {
          const t = run.target_panels.find((x) => x.target_id === res.target_id);
          const cx = 60 + Math.min(4.0, Math.max(0.2, res.cluster_rmsd_a)) / 4.0 * 570;
          const cy = 122 - (Math.min(100, Math.max(0, res.pose_convergence_score)) / 100) * 86;
          return `
            <circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="7" fill="#d97706" stroke="#0f172a" stroke-width="1" opacity="0.9" />
            <text x="${(cx + 10).toFixed(1)}" y="${(cy + 3).toFixed(1)}" font-size="7.8" fill="#0f172a" font-family="monospace">${esc(t?.pdb_or_af_id || '')} (${res.pose_convergence_score}%)</text>
          `;
        }).join('')}
        <text x="355" y="140" text-anchor="middle" font-size="8" fill="#475569" font-family="monospace">Cluster RMSD (Å)</text>
        <text x="18" y="82" font-size="8" fill="#475569" font-family="monospace" transform="rotate(-90 18 82)">Conv (%)</text>
      </svg>`;

      const rows = results
        .map((res) => {
          const t = run.target_panels.find((x) => x.target_id === res.target_id);
          return `<tr>
            <td><strong>${esc(t?.taxon_kingdom || '—')}</strong></td>
            <td>${esc(t?.gene_or_enzyme || res.target_id)}<br /><span class="muted">${esc(t?.organism_scientific || '')}</span></td>
            <td><code>${esc(t?.pdb_or_af_id || '—')}</code><br />${m2StatusBadge(t?.structure_source === 'ALPHAFOLD_DB' ? 'WARN' : 'PASS')}</td>
            <td><strong>${res.affinity_proxy_kcal_mol}</strong></td>
            <td>${res.estimated_ki_nm.toLocaleString()} nM</td>
            <td>${res.ligand_efficiency}</td>
            <td>${res.cluster_rmsd_a} &Aring; (${res.pose_convergence_score}%)</td>
            <td>${esc(res.confidence_tier)}</td>
          </tr>`;
        })
        .join('');

      const bestTargetRes = [...results].sort((a, b) => a.affinity_proxy_kcal_mol - b.affinity_proxy_kcal_mol)[0];
      const bestTargetMeta = run.target_panels.find((x) => x.target_id === bestTargetRes?.target_id);

      return `
      <div class="m2-entity-dossier">
        <div class="m2-subhead">2B. Multi-Taxon Molecular Docking &amp; Physics Analysis (Module 3 &middot; ${esc(run.run_id)} v${run.version}) ${m2StatusBadge('ESTIMATED')}</div>
        <p class="m2-small-p"><strong>Workflow Pipeline Executed:</strong> Module 3 inherits locked scope <code>${esc(run.linked_ps_id)}</code> and ligand <code>${esc(run.active_ligand_id)}</code>, retrieves receptor structures across UniProt / RCSB PDB / AlphaFold DB (linked via the interactive 3D BodyParts3D/HuBMAP Human Atlas), evaluates binding poses using Trott &amp; Olson (2010) physics terms with flexible-torsion Rodrigues bond sampling, and compiles cross-receptor selectivity margins for downstream formulation gating.</p>
        ${workflowSvg}
        <div class="m2-kv-grid">
          <div><strong>Lineage:</strong> ${esc(run.linked_ps_id)} &rarr; ${esc(run.active_ligand_id)} &rarr; ${esc(run.run_id)}</div>
          <div><strong>Engine / Seed:</strong> ${esc(run.docking_engine.engine_name)} v${esc(run.docking_engine.engine_version)} (seed ${run.docking_engine.seed}, ex ${run.docking_engine.exhaustiveness})</div>
          <div><strong>Binding Site:</strong> ${esc(run.binding_site.mode)}${run.binding_site.is_user_defined_site ? ' [USER_DEFINED_SITE]' : ''}</div>
          <div><strong>Grid Box (XYZ):</strong> ctr (${run.binding_site.center_xyz.join(', ')}) / size (${run.binding_site.box_size_xyz.join('×')}) &Aring;</div>
          <div><strong>Top-Ranked Target:</strong> ${esc(bestTargetMeta?.gene_or_enzyme || '—')} (${esc(bestTargetMeta?.pdb_or_af_id || '—')}, ${bestTargetRes?.affinity_proxy_kcal_mol ?? '—'} kcal/mol)</div>
          <div><strong>Selectivity Margin (&Delta;&Delta;G):</strong> ${run.results_summary.selectivity_delta >= 0 ? '+' : ''}${run.results_summary.selectivity_delta} kcal/mol</div>
        </div>
        <div style="display:grid;grid-template-columns:1fr;gap:8px;margin:8px 0;">
          ${affinitySvg}
          ${convSvg}
        </div>
        <table class="m2-compact-table">
          <thead><tr><th>Taxon</th><th>Receptor / Organism</th><th>PDB / AF</th><th>&Delta;G (kcal/mol)</th><th>Est. K<sub>i</sub></th><th>LE</th><th>RMSD (Conv.)</th><th>Confidence</th></tr></thead>
          <tbody>${rows}</tbody>
        </table>
        <p class="m2-small-p"><strong>Detailed Result Interpretation:</strong> Across the <strong>${results.length}</strong> evaluated receptor(s), the strongest predicted interaction occurred with <strong>${esc(bestTargetMeta?.gene_or_enzyme || '—')}</strong> (<code>${esc(bestTargetMeta?.pdb_or_af_id || '—')}</code>) at <strong>${bestTargetRes?.affinity_proxy_kcal_mol ?? '—'} kcal/mol</strong> (Est. K<sub>i</sub> &approx; ${bestTargetRes?.estimated_ki_nm.toLocaleString() ?? '—'} nM; Ligand Efficiency = ${bestTargetRes?.ligand_efficiency ?? '—'}). A selectivity margin (&Delta;&Delta;G) of <strong>${run.results_summary.selectivity_delta >= 0 ? '+' : ''}${run.results_summary.selectivity_delta} kcal/mol</strong> distinguishes primary on-target engagement from secondary/off-target isoforms. Note that docking scores rank candidate binding hypotheses inside one setup and are <em>not</em> clinical diagnoses or experimentally measured affinities.</p>
        <p class="m2-small-p"><strong>Contact Diff:</strong> Shared: ${esc(run.results_summary.shared_contacts.join(', ') || '—')} &middot; Shifted/Lost: ${esc(run.results_summary.lost_contacts.join(', ') || '—')}</p>
        <p class="m2-small-p"><strong>Formulation-Context Bridge:</strong> ${esc(run.formulation_context_note)}</p>
        <p class="m2-small-p"><strong>Hypothesis Verdict (Wet-Lab Required):</strong> ${esc(run.results_summary.mechanism_hypothesis)}</p>
        <p class="m2-small-p"><strong>Recommended Validation Assays:</strong></p>
        <ul class="m2-small-list">${run.results_summary.assay_checklist.map((a) => `<li>${esc(a)}</li>`).join('')}</ul>
      </div>`;
    })()}
    ${(() => {
      const m4 = ledger.module4_assessment;
      if (!m4) return '';
      const freq = m4.nano.dosingFrequency || 'QD';
      const dur = m4.nano.exposureDuration || 'SUBACUTE';
      const wtKg = m4.nano.patientWeightKg && m4.nano.patientWeightKg > 0 ? m4.nano.patientWeightKg : 70;
      const mgPerKgDay = m4.nano.dailyApiDoseMg / wtKg;
      const carrierMeta = CARRIER_META[m4.nano.carrierType] || CARRIER_META.CUSTOM_CARRIER;
      const carrierLabel =
        m4.nano.customCarrierName?.trim()
          ? m4.nano.customCarrierName.trim()
          : carrierMeta.label;
      const isNano = carrierMeta.isNano;
      const apiPlusNanoScore = Math.round(
        m4.api_risk_score * (isNano ? 0.6 : 0.85) + m4.nano_risk_score * (isNano ? 0.4 : 0.15)
      );
      const levelColor = (lvl: string) =>
        lvl === 'HIGH' ? '#dc2626' : lvl === 'MODERATE' ? '#d97706' : '#059669';
      const levelBg = (lvl: string) =>
        lvl === 'HIGH' ? '#fef2f2' : lvl === 'MODERATE' ? '#fffbeb' : '#ecfdf5';

      // SVG 1: Stage Progression Bar Chart (1. Bare API -> 2. API + Nano -> 3. Final Formulation)
      const stages = [
        { label: '1. Bare API', val: m4.api_risk_score, color: '#64748b' },
        { label: '2. API + Nano', val: apiPlusNanoScore, color: '#0284c7' },
        { label: '3. Final Form.', val: m4.composite_risk_score, color: levelColor(m4.composite_level) },
      ];
      const stageSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 540 132" style="width:100%;max-width:540px;height:auto;border:1px solid #cbd5e1;border-radius:4px;background:#f8fafc;">
        <text x="14" y="18" font-size="10" font-weight="700" fill="#0f172a">1. STAGE PROGRESSION: COMPOSITE RISK SCORE (0&ndash;100, LOWER = SAFER)</text>
        ${stages
          .map((s, idx) => {
            const y = 32 + idx * 30;
            const w = Math.max(4, Math.round((Math.max(0, Math.min(100, s.val)) / 100) * 320));
            return `<text x="14" y="${y + 13}" font-size="9.5" font-weight="600" fill="#334155">${esc(s.label)}</text>
              <rect x="112" y="${y}" width="320" height="17" rx="3" fill="#e2e8f0" />
              <rect x="112" y="${y}" width="${w}" height="17" rx="3" fill="${s.color}" />
              <text x="442" y="${y + 13}" font-size="9.5" font-weight="700" fill="${s.color}">${s.val}/100</text>`;
          })
          .join('')}
        <text x="14" y="125" font-size="8" fill="#64748b">Rule-based screening comparison across formulation stages &middot; Low &lt; 34 | Moderate 34&ndash;59 | High &ge; 60</text>
      </svg>`;

      // Organ data shared by Radar + Grouped Bar
      const organs = [
        { name: 'Liver', api: m4.organ_scores.liver.api, form: m4.organ_scores.liver.formulated },
        { name: 'Heart', api: m4.organ_scores.heart.api, form: m4.organ_scores.heart.formulated },
        { name: 'Brain', api: m4.organ_scores.brain.api, form: m4.organ_scores.brain.formulated },
        { name: 'Kidney', api: m4.organ_scores.kidney.api, form: m4.organ_scores.kidney.formulated },
        { name: 'Lung', api: m4.organ_scores.lung.api, form: m4.organ_scores.lung.formulated },
      ];

      // SVG 2: 5-Axis Organ Radar Chart (API Solo vs. Formulated)
      const cx = 132;
      const cy = 104;
      const maxR = 64;
      const polar = (idx: number, val: number) => {
        const ang = -Math.PI / 2 + (idx * Math.PI * 2) / organs.length;
        const r = (Math.max(0, Math.min(100, val)) / 100) * maxR;
        return [cx + Math.cos(ang) * r, cy + Math.sin(ang) * r] as const;
      };
      const apiRadarPts = organs.map((o, i) => polar(i, o.api).join(',')).join(' ');
      const formRadarPts = organs.map((o, i) => polar(i, o.form).join(',')).join(' ');
      const radarSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 264 196" style="width:100%;max-width:264px;height:auto;border:1px solid #cbd5e1;border-radius:4px;background:#f8fafc;">
        <text x="10" y="16" font-size="9" font-weight="700" fill="#0f172a">2. 5-ORGAN RADAR PROFILE</text>
        ${[25, 50, 75, 100]
          .map((lvl) => `<polygon points="${organs.map((_, i) => polar(i, lvl).join(',')).join(' ')}" fill="none" stroke="#cbd5e1" stroke-width="0.9" />`)
          .join('')}
        ${organs
          .map((o, i) => {
            const [x, y] = polar(i, 100);
            const [lx, ly] = polar(i, 122);
            return `<line x1="${cx}" y1="${cy}" x2="${x}" y2="${y}" stroke="#cbd5e1" stroke-width="0.8" />
              <text x="${lx}" y="${ly + 3}" font-size="8.5" font-weight="600" text-anchor="middle" fill="#1e293b">${o.name}</text>`;
          })
          .join('')}
        <polygon points="${apiRadarPts}" fill="rgba(100,116,139,0.22)" stroke="#64748b" stroke-width="1.5" />
        <polygon points="${formRadarPts}" fill="rgba(217,119,6,0.25)" stroke="#d97706" stroke-width="1.8" />
        <rect x="44" y="180" width="8" height="8" fill="#64748b" rx="1" />
        <text x="56" y="187" font-size="7.8" fill="#334155">API Solo</text>
        <rect x="132" y="180" width="8" height="8" fill="#d97706" rx="1" />
        <text x="144" y="187" font-size="7.8" fill="#b45309">Final Formulation</text>
      </svg>`;

      // SVG 3: 5-Organ Risk Comparison Grouped Bar Chart
      const organBarSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 264 196" style="width:100%;max-width:264px;height:auto;border:1px solid #cbd5e1;border-radius:4px;background:#f8fafc;">
        <text x="10" y="16" font-size="9" font-weight="700" fill="#0f172a">3. ORGAN RISK BARS (API vs FORM.)</text>
        ${[0, 50, 100]
          .map((t) => {
            const y = 152 - Math.round((t / 100) * 110);
            return `<line x1="26" y1="${y}" x2="252" y2="${y}" stroke="#e2e8f0" stroke-width="0.9" />
              <text x="22" y="${y + 3}" font-size="7.5" text-anchor="end" fill="#64748b">${t}</text>`;
          })
          .join('')}
        ${organs
          .map((o, idx) => {
            const gx = 36 + idx * 43;
            const hApi = Math.max(2, Math.round((Math.max(0, Math.min(100, o.api)) / 100) * 110));
            const hForm = Math.max(2, Math.round((Math.max(0, Math.min(100, o.form)) / 100) * 110));
            return `<rect x="${gx}" y="${152 - hApi}" width="14" height="${hApi}" rx="1.5" fill="#94a3b8" />
              <text x="${gx + 7}" y="${149 - hApi}" font-size="6.8" text-anchor="middle" fill="#475569">${o.api}</text>
              <rect x="${gx + 16}" y="${152 - hForm}" width="14" height="${hForm}" rx="1.5" fill="#d97706" />
              <text x="${gx + 23}" y="${149 - hForm}" font-size="6.8" text-anchor="middle" font-weight="700" fill="#b45309">${o.form}</text>
              <text x="${gx + 15}" y="166" font-size="7.8" font-weight="600" text-anchor="middle" fill="#1e293b">${o.name}</text>`;
          })
          .join('')}
        <text x="10" y="186" font-size="7.3" fill="#64748b">Higher bar = greater estimated organ-liability priority.</text>
      </svg>`;

      // SVG 4: Risk Contributor Breakdown Stacked Bar
      const rc = m4.risk_contributors;
      const sumRc = Math.max(1, rc.apiPct + rc.excipientsPct + rc.nanoPct);
      const wApi = Math.round((rc.apiPct / sumRc) * 512);
      const wExc = Math.round((rc.excipientsPct / sumRc) * 512);
      const wNano = Math.max(0, 512 - wApi - wExc);
      const contribSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 540 66" style="width:100%;max-width:540px;height:auto;border:1px solid #cbd5e1;border-radius:4px;background:#f8fafc;">
        <text x="14" y="16" font-size="9.5" font-weight="700" fill="#0f172a">4. RISK CONTRIBUTOR BREAKDOWN (API ${rc.apiPct}% &middot; EXCIPIENTS ${rc.excipientsPct}% &middot; NANO / CARRIER ${rc.nanoPct}%)</text>
        <rect x="14" y="25" width="${wApi}" height="20" fill="#334155" />
        <rect x="${14 + wApi}" y="25" width="${wExc}" height="20" fill="#d97706" />
        <rect x="${14 + wApi + wExc}" y="25" width="${wNano}" height="20" fill="#0284c7" />
        <text x="14" y="58" font-size="8" fill="#475569">&#9632; API Intrinsic Liability (${rc.apiPct}%) &nbsp;&nbsp; <tspan fill="#b45309">&#9632; Excipients (${rc.excipientsPct}%)</tspan> &nbsp;&nbsp; <tspan fill="#0369a1">&#9632; Nanocarrier / Size / Zeta (${rc.nanoPct}%)</tspan></text>
      </svg>`;

      // SVG 5: Route Risk Comparison Chart (ORAL, IV, TOPICAL, OCULAR, INHALATION)
      const cmpRoutes = (['ORAL', 'IV', 'TOPICAL', 'OCULAR', 'INHALATION'] as const).map((rt) => {
        const evaluatedEx = m4.excipients.map((e) =>
          e.isCustom
            ? evaluateCustomExcipient(e, rt, m4.nano.dailyApiDoseMg)
            : buildExcipientInstance(e.id, e.concentrationPct, m4.nano.dailyApiDoseMg, rt)
        );
        const res = evaluateModule4Toxicity({
          linkedMolId: m4.linked_mol_id,
          moleculeName: m4.molecule_name,
          smiles: m4.smiles,
          route: rt,
          nano: m4.nano,
          excipients: evaluatedEx,
        });
        return {
          id: rt,
          label: getRouteMeta(rt).label.split(' ')[0],
          score: res.composite_risk_score,
          level: res.composite_level,
          isSelected: rt === m4.route,
        };
      });
      const routeSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 540 130" style="width:100%;max-width:540px;height:auto;border:1px solid #cbd5e1;border-radius:4px;background:#f8fafc;">
        <text x="14" y="17" font-size="9.5" font-weight="700" fill="#0f172a">5. ROUTE-OF-ADMINISTRATION RISK COMPARISON (SAME FORMULATION ACROSS 5 MARKET ROUTES)</text>
        ${cmpRoutes
          .map((rt, idx) => {
            const bx = 30 + idx * 100;
            const h = Math.max(4, Math.round((Math.max(0, Math.min(100, rt.score)) / 100) * 68));
            const fill = levelColor(rt.level);
            return `<rect x="${bx}" y="${98 - h}" width="64" height="${h}" rx="2" fill="${fill}" opacity="${rt.isSelected ? '1' : '0.68'}" stroke="${rt.isSelected ? '#0f172a' : 'none'}" stroke-width="${rt.isSelected ? '1.6' : '0'}" />
              <text x="${bx + 32}" y="${93 - h}" font-size="8.5" font-weight="700" text-anchor="middle" fill="${fill}">${rt.score}</text>
              <text x="${bx + 32}" y="112" font-size="8.5" font-weight="${rt.isSelected ? '700' : '500'}" text-anchor="middle" fill="#1e293b">${esc(rt.label)}${rt.isSelected ? ' *' : ''}</text>`;
          })
          .join('')}
        <text x="14" y="124" font-size="7.6" fill="#64748b">* Active selected route: ${esc(m4.route.replace(/_/g, ' '))} &middot; Bar height = composite risk score (0&ndash;100).</text>
      </svg>`;

      // SVG 6: Top 10 Highest-Risk Endpoints Horizontal Bar Chart
      const topEndpoints = [...m4.endpoints].sort((a, b) => b.score - a.score).slice(0, 10);
      const topEpSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 540 ${38 + topEndpoints.length * 19}" style="width:100%;max-width:540px;height:auto;border:1px solid #cbd5e1;border-radius:4px;background:#f8fafc;">
        <text x="14" y="17" font-size="9.5" font-weight="700" fill="#0f172a">6. TOP ${topEndpoints.length} ENDPOINT RISK RANKING (SORTED HIGHEST TO LOWEST)</text>
        ${topEndpoints
          .map((ep, idx) => {
            const y = 26 + idx * 19;
            const w = Math.max(4, Math.round((Math.max(0, Math.min(100, ep.score)) / 100) * 280));
            const col = levelColor(ep.level);
            return `<text x="14" y="${y + 11}" font-size="8.2" fill="#1e293b">${esc(ep.label)} (${esc(ep.shortCode)})</text>
              <rect x="200" y="${y + 1}" width="280" height="12" rx="2" fill="#e2e8f0" />
              <rect x="200" y="${y + 1}" width="${w}" height="12" rx="2" fill="${col}" />
              <text x="488" y="${y + 11}" font-size="8.2" font-weight="700" fill="${col}">${ep.score} ${esc(ep.level)}</text>`;
          })
          .join('')}
      </svg>`;

      // SVG 7: Adverse Outcome Pathway (AOP) Network Diagram
      const mieText = m4.alerts.length ? m4.alerts[0].name.slice(0, 26) : `${carrierLabel.slice(0, 22)} physics`;
      const ke1Text = m4.nano_factors.some((n) => n.level === 'HIGH') ? 'ROS / Membrane / CARPA' : 'Metabolic / Cellular Stress';
      const topOrg = [...organs].sort((a, b) => b.form - a.form)[0];
      const aopSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 540 94" style="width:100%;max-width:540px;height:auto;border:1px solid #cbd5e1;border-radius:4px;background:#f8fafc;">
        <text x="14" y="16" font-size="9.5" font-weight="700" fill="#0f172a">7. ADVERSE OUTCOME PATHWAY (AOP) HYPOTHESIS CHAIN</text>
        <defs><marker id="m4arrow" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto"><path d="M0,0 L6,3 L0,6 Z" fill="#475569" /></marker></defs>
        <rect x="14" y="28" width="114" height="48" rx="4" fill="#fef3c7" stroke="#d97706" stroke-width="1.2" />
        <text x="71" y="42" font-size="7.5" font-weight="700" text-anchor="middle" fill="#b45309">MIE (TRIGGER)</text>
        <text x="71" y="57" font-size="8" text-anchor="middle" fill="#1e293b">${esc(mieText)}</text>
        <line x1="128" y1="52" x2="144" y2="52" stroke="#475569" stroke-width="1.3" marker-end="url(#m4arrow)" />
        <rect x="148" y="28" width="114" height="48" rx="4" fill="#e0f2fe" stroke="#0284c7" stroke-width="1.2" />
        <text x="205" y="42" font-size="7.5" font-weight="700" text-anchor="middle" fill="#0369a1">KE1 (CELL STRESS)</text>
        <text x="205" y="57" font-size="8" text-anchor="middle" fill="#1e293b">${esc(ke1Text)}</text>
        <line x1="262" y1="52" x2="278" y2="52" stroke="#475569" stroke-width="1.3" marker-end="url(#m4arrow)" />
        <rect x="282" y="28" width="114" height="48" rx="4" fill="#f1f5f9" stroke="#64748b" stroke-width="1.2" />
        <text x="339" y="42" font-size="7.5" font-weight="700" text-anchor="middle" fill="#334155">KE2 (PRIORITY ORGAN)</text>
        <text x="339" y="57" font-size="8" text-anchor="middle" fill="#1e293b">${esc(topOrg.name)} (${topOrg.form}/100)</text>
        <line x1="396" y1="52" x2="412" y2="52" stroke="#475569" stroke-width="1.3" marker-end="url(#m4arrow)" />
        <rect x="416" y="28" width="110" height="48" rx="4" fill="${levelBg(m4.composite_level)}" stroke="${levelColor(m4.composite_level)}" stroke-width="1.4" />
        <text x="471" y="42" font-size="7.5" font-weight="700" text-anchor="middle" fill="${levelColor(m4.composite_level)}">AO (OUTCOME TIER)</text>
        <text x="471" y="56" font-size="8.2" font-weight="700" text-anchor="middle" fill="${levelColor(m4.composite_level)}">${esc(m4.composite_level)} &middot; GHS ${m4.ghs_class}</text>
        <text x="14" y="88" font-size="7.2" fill="#64748b">Hypothesis-level AOP linkage; confirm experimentally with OECD / ISO 10993 assays listed below.</text>
      </svg>`;

      // Solo vs Formulation Table rows
      const apiSolo = evaluateSoloIngredient(
        {
          type: 'api',
          name: m4.molecule_name || 'API',
          smiles: m4.smiles,
          dailyDoseMg: m4.nano.dailyApiDoseMg,
          apiRiskScore: m4.api_risk_score,
          alerts: m4.alerts,
        },
        m4.route
      );
      const soloRows = [
        apiSolo,
        ...m4.excipients.map((exc) => evaluateSoloIngredient({ type: 'excipient', exc }, m4.route)),
      ]
        .map(
          (sr) => `<tr>
            <td><strong>${esc(sr.name)}</strong></td>
            <td>${esc(sr.category)}</td>
            <td>${esc(sr.fdaIidStatus)}</td>
            <td>${sr.soloRiskScore}/100</td>
            <td style="background:${levelBg(sr.soloLevel)};color:${levelColor(sr.soloLevel)};font-weight:700;">${esc(sr.soloLevel)}</td>
            <td>${esc(sr.recommendedAssay)}</td>
          </tr>`
        )
        .join('');

      const alertRows = m4.alerts
        .map(
          (al) => `<tr>
            <td><strong>${esc(al.name)}</strong></td>
            <td><code>${esc(al.patternHint)}</code></td>
            <td style="color:${levelColor(al.severity)};font-weight:700;">${esc(al.severity)}</td>
            <td>${esc(al.impact)}</td>
          </tr>`
        )
        .join('');

      const excRows = m4.excipients
        .map(
          (e) => `<tr>
            <td><strong>${esc(e.name)}</strong>${e.isCustom ? ' <em>(Live/Custom)</em>' : ''}</td>
            <td>${esc(e.category)}</td>
            <td>${e.concentrationPct.toFixed(2)}%</td>
            <td>${e.dailyDoseMg.toFixed(1)} mg</td>
            <td>${esc(e.fdaIidStatus)}</td>
            <td>${e.hemolysisRisk ? 'Yes' : 'No'} / ${e.carpaRisk ? 'Yes' : 'No'}</td>
            <td style="color:${levelColor(e.riskLevel)};font-weight:700;">${esc(e.riskLevel)}</td>
          </tr>`
        )
        .join('');

      const endpointRows = m4.endpoints
        .map(
          (ep) => `<tr>
            <td>${esc(ep.category)}</td>
            <td><strong>${esc(ep.label)}</strong> (${esc(ep.shortCode)})</td>
            <td>${ep.score}/100</td>
            <td style="background:${levelBg(ep.level)};color:${levelColor(ep.level)};font-weight:700;">${esc(ep.level)}</td>
            <td>${esc(ep.rationale)} <em>[${esc(ep.wetLabAssay)}]</em></td>
          </tr>`
        )
        .join('');

      const nanoRows = m4.nano_factors
        .map(
          (nf) => `<tr>
            <td><strong>${esc(nf.label)}</strong></td>
            <td>${esc(nf.valueLabel)}</td>
            <td>${nf.score}/100</td>
            <td style="color:${levelColor(nf.level)};font-weight:700;">${esc(nf.level)}</td>
            <td>${esc(nf.mechanism)} <em>Mitigation: ${esc(nf.mitigation)}</em></td>
          </tr>`
        )
        .join('');

      return `
      <div class="m2-entity-dossier">
        <div class="m2-subhead">2C. Virtual Toxicity, Formulation Safety &amp; Nanotoxicology (Module 4 &middot; ${esc(m4.assessment_id)}) ${m2StatusBadge('ESTIMATED')}</div>
        <p class="m2-small-p"><strong>Screening Gate:</strong> <code>IN-SILICO RULE-BASED SCREENING &mdash; WET-LAB REQUIRED</code>. Consolidates live API SMILES structural alerts, nanocarrier physics, excipient daily burden, dosing regimen, route bioavailability, solo-vs-formulation comparisons, and AOP hypothesis mapping. Prioritize wet-lab OECD / ISO 10993 assays before any regulatory or clinical claim.</p>
        <div class="m2-kv-grid">
          <div><strong>Assessment ID:</strong> ${esc(m4.assessment_id)} (${esc(m4.timestamp.slice(0, 19).replace('T', ' '))})</div>
          <div><strong>API / Linked Mol:</strong> ${esc(m4.molecule_name || '—')} (<code>${esc(m4.linked_mol_id || 'LIVE')}</code>)</div>
          <div><strong>Route of Admin:</strong> ${esc(m4.route.replace(/_/g, ' '))}</div>
          <div><strong>Carrier &amp; Physics:</strong> ${esc(carrierLabel)} (${m4.nano.particleSizeNm} nm, &zeta; ${m4.nano.zetaPotentialMv} mV, PDI ${m4.nano.pdi.toFixed(2)})</div>
          <div><strong>Dose &amp; Regimen:</strong> ${m4.nano.dailyApiDoseMg} mg/day &middot; ${esc(freq)} &middot; ${esc(dur)} (${mgPerKgDay.toFixed(2)} mg/kg/day @ ${wtKg} kg)</div>
          <div><strong>GHS Class &amp; Est. LD<sub>50</sub>:</strong> Class ${m4.ghs_class} (${esc(m4.estimated_ld50_range_mg_kg)} mg/kg)</div>
          <div><strong>Composite Risk Tier:</strong> <span style="color:${levelColor(m4.composite_level)};font-weight:700;">${esc(m4.composite_level)} (${m4.composite_risk_score}/100)</span></div>
          <div><strong>PEG / Biodegradable:</strong> ${m4.nano.pegylated ? 'PEGylated' : 'Non-PEG'} / ${m4.nano.biodegradable ? 'Biodegradable' : 'Non-degradable'}</div>
        </div>
        ${m4.smiles ? `<p class="m2-small-p"><strong>Canonical SMILES:</strong> <code style="word-break:break-all;font-size:8px;">${esc(m4.smiles)}</code></p>` : ''}
        <div style="display:grid;grid-template-columns:1fr;gap:8px;margin:10px 0;">
          ${stageSvg}
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;align-items:start;">
            ${radarSvg}
            ${organBarSvg}
          </div>
          ${contribSvg}
          ${routeSvg}
          ${topEpSvg}
          ${aopSvg}
        </div>
        ${
          m4.qsar_report && m4.qsar_report.predictions.length > 0
            ? (() => {
                const q = m4.qsar_report!;
                const qSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 540 ${38 + q.predictions.length * 19}" style="width:100%;max-width:540px;height:auto;border:1px solid #cbd5e1;border-radius:4px;background:#f8fafc;">
                  <text x="14" y="17" font-size="9.5" font-weight="700" fill="#0f172a">8. ML / QSAR PREDICTED PROBABILITIES (TOX21 &middot; CLINTOX &middot; FDA DILIRANK)</text>
                  ${q.predictions
                    .map((p, idx) => {
                      const y = 26 + idx * 19;
                      const w = Math.max(4, Math.round((Math.max(0, Math.min(100, p.probability_pct)) / 100) * 240));
                      const col = levelColor(p.level);
                      return `<text x="14" y="${y + 11}" font-size="8" fill="#1e293b">${esc(p.dataset)}: ${esc(p.label.slice(0, 26))}</text>
                        <rect x="216" y="${y + 1}" width="240" height="12" rx="2" fill="#e2e8f0" />
                        <rect x="216" y="${y + 1}" width="${w}" height="12" rx="2" fill="${col}" />
                        <text x="462" y="${y + 11}" font-size="8" font-weight="700" fill="${col}">${p.probability_pct.toFixed(1)}% (${esc(p.ad_status === 'IN_DOMAIN' ? 'IN' : p.ad_status === 'BORDERLINE' ? 'BD' : 'OOD')})</text>`;
                    })
                    .join('')}
                </svg>`;
                const qRows = q.predictions
                  .map(
                    (p) => `<tr>
                      <td>${esc(p.dataset)}</td>
                      <td><strong>${esc(p.label)}</strong> (n=${p.n_total.toLocaleString()})</td>
                      <td>${p.probability_pct.toFixed(1)}%</td>
                      <td style="background:${levelBg(p.level)};color:${levelColor(p.level)};font-weight:700;">${esc(p.level)}</td>
                      <td>${esc(p.ad_status.replace(/_/g, ' '))} (${p.ad_max_tanimoto.toFixed(2)})</td>
                      <td>${p.roc_auc.toFixed(3)} / ${p.balanced_accuracy.toFixed(3)}</td>
                    </tr>`
                  )
                  .join('');
                return `<p class="m2-small-p"><strong>Trained ML / QSAR Toxicity Models &amp; Applicability Domain (AD):</strong> <em>${esc(q.algorithm)} &middot; ${esc(q.featurizer)}</em></p>
                  <div style="margin:6px 0;">${qSvg}</div>
                  <table class="m2-compact-table">
                    <thead><tr><th>Dataset</th><th>Endpoint</th><th>Prob %</th><th>Tier</th><th>AD (Max Tanimoto)</th><th>AUC / BalAcc</th></tr></thead>
                    <tbody>${qRows}</tbody>
                  </table>`;
              })()
            : ''
        }
        <p class="m2-small-p"><strong>SMILES Structural Alerts (${m4.alerts.length}):</strong></p>
        <table class="m2-compact-table">
          <thead><tr><th>Alert</th><th>Pattern</th><th>Severity</th><th>Toxicological Impact</th></tr></thead>
          <tbody>${alertRows || '<tr><td colspan="4">No major Ames / reactive electrophile structural alerts matched in SMILES.</td></tr>'}</tbody>
        </table>
        <p class="m2-small-p"><strong>Solo Ingredient Toxicity Comparison (API + Each Excipient):</strong></p>
        <table class="m2-compact-table">
          <thead><tr><th>Ingredient</th><th>Category</th><th>Status</th><th>Solo Risk</th><th>Tier</th><th>Recommended Assay</th></tr></thead>
          <tbody>${soloRows}</tbody>
        </table>
        <p class="m2-small-p"><strong>Excipients &amp; Live/Custom Ingredients (${m4.excipients.length}):</strong></p>
        <table class="m2-compact-table">
          <thead><tr><th>Name</th><th>Category</th><th>Conc %</th><th>Daily mg</th><th>Status</th><th>Hemolysis / CARPA</th><th>Risk</th></tr></thead>
          <tbody>${excRows || '<tr><td colspan="7">No excipients added (bare API formulation).</td></tr>'}</tbody>
        </table>
        <p class="m2-small-p"><strong>API 19-Endpoint Toxicity Profile (${m4.endpoints.length} endpoints):</strong></p>
        <table class="m2-compact-table">
          <thead><tr><th>Layer</th><th>Endpoint</th><th>Score</th><th>Status</th><th>Rationale &amp; Assay</th></tr></thead>
          <tbody>${endpointRows}</tbody>
        </table>
        <p class="m2-small-p"><strong>Nanotoxicology &amp; Carrier Risk Factors (${m4.nano_factors.length}):</strong></p>
        <table class="m2-compact-table">
          <thead><tr><th>Factor</th><th>Value</th><th>Score</th><th>Level</th><th>Mechanism &amp; Mitigation</th></tr></thead>
          <tbody>${nanoRows}</tbody>
        </table>
        <p class="m2-small-p"><strong>OECD / ISO 10993 Wet-Lab Validation Checklist (${m4.wet_lab_checklist.length}):</strong></p>
        <ul class="m2-small-list">${m4.wet_lab_checklist
          .map(
            (item) =>
              `<li><strong>${esc(item.assay)}</strong> (<code>${esc(item.standard)}</code> &middot; ${esc(item.priority)}): ${esc(item.reason)}</li>`
          )
          .join('')}</ul>
      </div>`;
    })()}
    ${(() => {
      const m5 = ledger.module5_assessment;
      if (!m5) return '';
      const fmt = (n: number, d = 3) => (!Number.isFinite(n) ? '—' : n > 0 && n < 0.001 ? n.toExponential(2) : n >= 1000 ? n.toFixed(1) : n.toFixed(d));

      // SVG 1: Multi-Solvent Solubility Profile (Log10)
      const maxLog = Math.max(1, ...m5.sim_results.map((r) => Math.log10(Math.max(1e-4, r.predMgMl)) + 4));
      const solSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 540 ${38 + m5.sim_results.length * 19}" style="width:100%;max-width:540px;height:auto;border:1px solid #cbd5e1;border-radius:4px;background:#f8fafc;">
        <text x="14" y="17" font-size="9.5" font-weight="700" fill="#0f172a">1. MULTI-SOLVENT SIMULATED SOLUBILITY (mg/mL &middot; LOG10 SCALE)</text>
        ${m5.sim_results
          .map((r, i) => {
            const y = 26 + i * 19;
            const w = Math.max(4, Math.min(240, Math.round(((Math.log10(Math.max(1e-4, r.predMgMl)) + 4) / maxLog) * 240)));
            const col = r.sinkOk ? '#059669' : '#d97706';
            return `<text x="14" y="${y + 11}" font-size="8" fill="#1e293b">${esc(r.name.slice(0, 28))}</text>
              <rect x="200" y="${y + 1}" width="240" height="12" rx="2" fill="#e2e8f0" />
              <rect x="200" y="${y + 1}" width="${w}" height="12" rx="2" fill="${col}" />
              <text x="446" y="${y + 11}" font-size="8" font-weight="700" fill="${col}">${fmt(r.predMgMl, 3)} mg/mL</text>`;
          })
          .join('')}
      </svg>`;

      // SVG 2: Henderson-Hasselbalch pH-Solubility Curve
      const logs = m5.ph_curve.map((p) => Math.log10(Math.max(1e-5, p.mgMl)));
      const minL = Math.min(...logs, -4);
      const maxL = Math.max(...logs, 1);
      const rng = Math.max(1, maxL - minL);
      const phPts = m5.ph_curve.map((p, i) => `${(44 + ((p.ph - 1) / 9) * 470).toFixed(1)},${(116 - ((logs[i] - minL) / rng) * 80).toFixed(1)}`).join(' ');
      const phSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 540 142" style="width:100%;max-width:540px;height:auto;border:1px solid #cbd5e1;border-radius:4px;background:#f8fafc;">
        <text x="14" y="17" font-size="9.5" font-weight="700" fill="#0f172a">2. HENDERSON&ndash;HASSELBALCH pH&ndash;SOLUBILITY PROFILE (${esc(m5.sim_inputs.ionizableType)})</text>
        ${[1.2, 4.5, 6.8, 7.4]
          .map((ph) => {
            const x = (44 + ((ph - 1) / 9) * 470).toFixed(1);
            return `<line x1="${x}" y1="32" x2="${x}" y2="116" stroke="#cbd5e1" stroke-dasharray="3,2" />
              <text x="${x}" y="129" font-size="7.5" text-anchor="middle" fill="#475569">pH ${ph}</text>`;
          })
          .join('')}
        <polyline fill="none" stroke="#d97706" stroke-width="2" points="${phPts}" />
        <text x="40" y="39" font-size="7" text-anchor="end" fill="#64748b">10^${maxL.toFixed(0)}</text>
        <text x="40" y="116" font-size="7" text-anchor="end" fill="#64748b">10^${minL.toFixed(0)}</text>
      </svg>`;

      // SVG 3: Wet-Lab OLS Calibration Curve (if present)
      const calSvg =
        m5.wet_lab_fit && m5.wet_lab_protocol.standards.length >= 2
          ? (() => {
              const pts = m5.wet_lab_protocol.standards;
              const mc = Math.max(0.01, ...pts.map((p) => p.concMgMl));
              const ma = Math.max(0.5, ...pts.map((p) => p.abs));
              const f = m5.wet_lab_fit!;
              return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 540 132" style="width:100%;max-width:540px;height:auto;border:1px solid #cbd5e1;border-radius:4px;background:#f8fafc;">
                <text x="14" y="17" font-size="9.5" font-weight="700" fill="#0f172a">3. WET-LAB CALIBRATION LINEARITY (R&sup2; = ${f.r2.toFixed(5)} &middot; ${f.ichQ2Pass ? 'ICH Q2(R1) PASS' : 'REVIEW'})</text>
                <line x1="44" y1="108" x2="510" y2="108" stroke="#94a3b8" />
                <line x1="44" y1="26" x2="44" y2="108" stroke="#94a3b8" />
                <line x1="44" y1="${(108 - (Math.max(0, f.intercept) / ma) * 78).toFixed(1)}" x2="510" y2="${(108 - (Math.min(ma, f.slope * mc + f.intercept) / ma) * 78).toFixed(1)}" stroke="#d97706" stroke-width="1.8" />
                ${pts.map((p) => `<circle cx="${(44 + (p.concMgMl / mc) * 466).toFixed(1)}" cy="${(108 - (p.abs / ma) * 78).toFixed(1)}" r="3" fill="#0284c7" />`).join('')}
                <text x="276" y="124" font-size="7.5" text-anchor="middle" fill="#475569">A = ${f.slope.toFixed(2)}C ${f.intercept >= 0 ? '+' : ''}${f.intercept.toFixed(4)} &middot; LOD ${fmt(f.lod, 5)} mg/mL &middot; LOQ ${fmt(f.loq, 5)} mg/mL</text>
              </svg>`;
            })()
          : '';

      const simRows = m5.sim_results
        .map(
          (r) => `<tr>
            <td><strong>${esc(r.name)}</strong></td>
            <td>${r.ph}</td>
            <td>${fmt(r.predMgMl, 4)}</td>
            <td>${fmt(r.predUgMl, 1)}</td>
            <td>${fmt(r.predMM, 3)}</td>
            <td>${fmt(r.doseNumberDo, 2)}</td>
            <td>${r.sinkOk ? 'SINK' : 'NO SINK'}</td>
            <td>${esc(r.uspClass)}</td>
          </tr>`
        )
        .join('');

      const wlRows = m5.wet_lab_samples
        .map(
          (s) => `<tr>
            <td><strong>${esc(s.solventName)}</strong></td>
            <td>${s.phFinal}</td>
            <td>${s.rawAbs.toFixed(3)} / DF ${s.dilutionFactor}&times;</td>
            <td><strong>${fmt(s.satMgMl, 4)}</strong></td>
            <td>${fmt(s.satUgMl, 1)}</td>
            <td>${fmt(s.satMM, 3)}</td>
            <td>${esc(s.uspClass)}</td>
            <td>${s.errorPct != null ? `${s.errorPct >= 0 ? '+' : ''}${s.errorPct.toFixed(1)}%` : '&mdash;'}</td>
          </tr>`
        )
        .join('');

      return `
      <div class="m2-entity-dossier">
        <div class="m2-subhead">2D. Solubility, BCS Classification, Sink Conditions &amp; Wet-Lab Calibration (Module 5 &middot; ${esc(m5.assessment_id)}) ${m2StatusBadge('ESTIMATED')}</div>
        <div class="m2-kv-grid">
          <div><strong>Sample:</strong> ${esc(m5.sim_inputs.sampleName)} (${esc(m5.sim_inputs.sampleCategory)}, ${esc(m5.sim_inputs.physicalState)})</div>
          <div><strong>Method:</strong> ${esc(m5.sim_inputs.method)}</div>
          <div><strong>MW / cLogP / Tm:</strong> ${m5.sim_inputs.mw} g/mol &middot; ${m5.sim_inputs.logP} &middot; ${m5.sim_inputs.meltingPointC} &deg;C</div>
          <div><strong>Intrinsic S<sub>0</sub> (GSE):</strong> ${fmt(m5.intrinsic_aqueous_mg_ml, 4)} mg/mL (${fmt(m5.intrinsic_aqueous_mg_ml * 1000, 1)} &micro;g/mL)</div>
          <div><strong>BCS Solubility Class:</strong> ${esc(m5.bcs_solubility_class)} (max Do = ${fmt(m5.bcs_worst_do, 2)})</div>
          <div><strong>Conditions / Nano Boost:</strong> ${m5.sim_inputs.tempC} &deg;C &middot; ${m5.sim_inputs.contactTimeH} h &middot; ${m5.nano_boost_factor.toFixed(2)}&times;</div>
        </div>
        <div style="display:grid;grid-template-columns:1fr;gap:8px;margin:8px 0;">
          ${solSvg}
          ${phSvg}
          ${calSvg}
        </div>
        ${(() => {
          const mc = compareAllMethodsForSample(m5.sim_inputs);
          const maxM = Math.max(1e-6, ...mc.rows.map((r) => r.mgMl));
          const mcSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 540 ${38 + mc.rows.length * 18}" style="width:100%;max-width:540px;height:auto;border:1px solid #cbd5e1;border-radius:4px;background:#f8fafc;">
            <text x="14" y="17" font-size="9.5" font-weight="700" fill="#0f172a">4. CROSS-METHOD SOLUBILITY TREND (${esc(mc.referenceSolvent.slice(0, 34))})</text>
            ${mc.rows
              .map((r, i) => {
                const y = 26 + i * 18;
                const w = Math.max(4, Math.round((r.mgMl / maxM) * 230));
                const col = r.severity === 'ALERT' ? '#dc2626' : r.severity === 'WARN' ? '#d97706' : '#059669';
                return `<text x="14" y="${y + 10}" font-size="8" fill="#1e293b">${esc(r.shortLabel)}</text>
                  <rect x="132" y="${y + 1}" width="230" height="11" rx="2" fill="#e2e8f0" />
                  <rect x="132" y="${y + 1}" width="${w}" height="11" rx="2" fill="${col}" />
                  <text x="368" y="${y + 10}" font-size="7.8" font-weight="700" fill="${col}">${fmt(r.mgMl, 4)} mg/mL (${r.ratioVsShakeFlask.toFixed(2)}&times;)</text>`;
              })
              .join('')}
          </svg>`;
          const mcRows = mc.rows
            .map(
              (r) => `<tr>
                <td><strong>${esc(r.shortLabel)}</strong></td>
                <td>${esc(r.regime)}</td>
                <td><code>${esc(r.equationLabel)}</code></td>
                <td>${fmt(r.mgMl, 4)}</td>
                <td>${fmt(r.doseNumberDo, 2)}</td>
                <td>${r.ratioVsShakeFlask.toFixed(2)}&times;</td>
              </tr>`
            )
            .join('');
          return `<div style="margin:8px 0;">${mcSvg}</div>
            <p class="m2-small-p"><strong>Cross-Method Engine Comparison (${esc(mc.referenceSolvent)}):</strong></p>
            <table class="m2-compact-table">
              <thead><tr><th>Method</th><th>Regime</th><th>Active Equation</th><th>mg/mL</th><th>Do</th><th>vs. Shake-Flask</th></tr></thead>
              <tbody>${mcRows}</tbody>
            </table>`;
        })()}
        <p class="m2-small-p"><strong>Section 1 &middot; Simulated Solubility Matrix (${m5.sim_results.length} solvents):</strong></p>
        <table class="m2-compact-table">
          <thead><tr><th>Solvent / Buffer</th><th>pH</th><th>mg/mL</th><th>&micro;g/mL</th><th>mM</th><th>Do</th><th>Sink</th><th>USP Class</th></tr></thead>
          <tbody>${simRows}</tbody>
        </table>
        ${
          m5.wet_lab_samples.length
            ? `<p class="m2-small-p"><strong>Section 2 &middot; Wet-Lab Measured Solubility (${m5.wet_lab_samples.length} samples &middot; ${esc(m5.wet_lab_protocol.calibrationMode)}):</strong></p>
              <table class="m2-compact-table">
                <thead><tr><th>Solvent</th><th>pH Out</th><th>Abs / DF</th><th>Sat mg/mL</th><th>&micro;g/mL</th><th>mM</th><th>USP Class</th><th>vs. Sim</th></tr></thead>
                <tbody>${wlRows}</tbody>
              </table>`
            : ''
        }
        <p class="m2-small-p"><strong>Scientific Guardrail:</strong> GSE, Henderson&ndash;Hasselbalch, van &rsquo;t Hoff, cosolvent, and Ostwald&ndash;Freundlich simulations are deterministic pre-experimental estimates. Porosity, polymorphism, hydrate transitions, and solid-state packing require experimental confirmation.</p>
      </div>`;
    })()}
    ${
      !ledger.module5_assessment && ledger.m5.entries.length
        ? `<table>
            <thead><tr><th>Medium</th><th>mg/mL</th><th>&micro;g/mL</th><th>mM</th><th>Enhancement</th></tr></thead>
            <tbody>${solRows}</tbody>
          </table>`
        : ''
    }
    ${
      ledger.module6_assessment?.studies?.length
        ? (() => {
            const m6 = ledger.module6_assessment!;
            const s = m6.studies.find((x) => x.cs_id === (m6.locked_cs_id || m6.active_cs_id)) || m6.studies[0];
            if (!s) return '';

            const badgeColor = (v: string) =>
              v === 'COMPATIBLE' || v === 'SAFE' || v === 'CALIBRATED' || v === 'UNCHANGED'
                ? 'background:#dcfce7;color:#166534;border:1px solid #86efac;'
                : v === 'CAUTION' || v === 'MODERATE' || v === 'SHIFTED' || v === 'BROADENED' || v === 'SCREENING'
                ? 'background:#fef3c7;color:#92400e;border:1px solid #fcd34d;'
                : 'background:#fee2e2;color:#991b1b;border:1px solid #fca5a5;';

            // 1. Mixture composition dataset rows
            const compRows = s.components
              .map(
                (c) =>
                  `<tr>
                    <td><strong>${esc(c.name)}</strong></td>
                    <td>${esc(c.role)}</td>
                    <td>${esc(c.source)}${c.sourceId ? ` (${esc(c.sourceId)})` : ''}</td>
                    <td style="text-align:right;">${c.amount} ${esc(c.unit)}</td>
                    <td style="text-align:right;">${c.massMg.toFixed(2)}</td>
                    <td style="text-align:right;"><strong>${c.wtPct.toFixed(1)}%</strong></td>
                    <td style="text-align:right;">${c.molesMmol.toFixed(3)}</td>
                    <td style="text-align:right;">${c.mw.toFixed(2)}</td>
                    <td style="text-align:right;">${c.meltingPointC} &deg;C</td>
                    <td style="font-size:8.5px;color:#475569;">${esc(c.functionalGroups.slice(0, 6).join(', ') || '—')}</td>
                  </tr>`
              )
              .join('');

            // 2. Radar / Web SVG (6 domains)
            const domains = [
              { label: 'Physicochem.', value: s.domainScores.physicochemical },
              { label: 'Mol. Chem.', value: s.domainScores.molecularChemistry },
              { label: 'Thermo/DSC', value: s.domainScores.thermodynamics },
              { label: 'Process/Env', value: s.domainScores.processEnvironment },
              { label: 'Analytical', value: s.domainScores.analyticalScreening },
              { label: 'Bio-Perf.', value: s.domainScores.biologicalPerformance },
            ];
            const rcx = 135, rcy = 104, rR = 68;
            const rPt = (i: number, frac: number) => {
              const a = -Math.PI / 2 + (i * 2 * Math.PI) / domains.length;
              return [rcx + Math.cos(a) * rR * frac, rcy + Math.sin(a) * rR * frac];
            };
            const rPoly = (vals: number[]) =>
              vals.map((v, i) => rPt(i, Math.max(0.05, v / 100)).map((n) => n.toFixed(1)).join(',')).join(' ');
            const radarSvg = `<svg viewBox="0 0 270 208" style="width:100%;height:auto;border:1px solid #cbd5e1;border-radius:4px;background:#ffffff;">
              <text x="135" y="15" text-anchor="middle" font-family="Arial,sans-serif" font-size="9" font-weight="700" fill="#0f172a">6-Domain Compatibility Web</text>
              ${[25, 50, 75, 100].map((lvl) => `<polygon points="${rPoly(domains.map(() => lvl))}" fill="none" stroke="#e2e8f0" stroke-width="0.9"/>`).join('')}
              ${domains
                .map((d, i) => {
                  const [x, y] = rPt(i, 1);
                  const [lx, ly] = rPt(i, 1.27);
                  return `<line x1="${rcx}" y1="${rcy}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" stroke="#cbd5e1" stroke-width="0.8"/><text x="${lx.toFixed(1)}" y="${(ly + 3).toFixed(1)}" text-anchor="middle" font-family="Arial,sans-serif" font-size="7.5" fill="#334155">${esc(d.label)}</text>`;
                })
                .join('')}
              <polygon points="${rPoly(domains.map((d) => d.value))}" fill="rgba(217,119,6,0.20)" stroke="#d97706" stroke-width="1.8"/>
              ${domains
                .map((d, i) => {
                  const [x, y] = rPt(i, Math.max(0.05, d.value / 100));
                  return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="2.8" fill="#0284c7"/>`;
                })
                .join('')}
            </svg>`;

            // Domain Bar Chart SVG
            const domainBarsSvg = `<svg viewBox="0 0 380 208" style="width:100%;height:auto;border:1px solid #cbd5e1;border-radius:4px;background:#ffffff;">
              <text x="190" y="15" text-anchor="middle" font-family="Arial,sans-serif" font-size="9" font-weight="700" fill="#0f172a">Domain Score Breakdown (0–100)</text>
              ${domains
                .map((d, i) => {
                  const y = 32 + i * 27;
                  const bw = Math.max(2, (d.value / 100) * 218);
                  const fill = d.value >= 75 ? '#16a34a' : d.value >= 50 ? '#d97706' : '#dc2626';
                  return `<text x="96" y="${y + 11}" text-anchor="end" font-family="Arial,sans-serif" font-size="8.5" fill="#334155">${esc(d.label)}</text>
                    <rect x="104" y="${y}" width="218" height="15" rx="2" fill="#f1f5f9" stroke="#e2e8f0" stroke-width="0.6"/>
                    <rect x="104" y="${y}" width="${bw.toFixed(1)}" height="15" rx="2" fill="${fill}"/>
                    <text x="330" y="${y + 11}" font-family="Arial,sans-serif" font-size="8.5" font-weight="700" fill="#0f172a">${d.value}/100</text>`;
                })
                .join('')}
            </svg>`;

            // 3. Pairwise Bar Chart SVG + Full Matrix Table
            const pairBarsSvg = s.pairwise.length
              ? `<svg viewBox="0 0 680 ${Math.max(76, 36 + s.pairwise.length * 22)}" style="width:100%;height:auto;border:1px solid #cbd5e1;border-radius:4px;background:#ffffff;margin:6px 0;">
                  <text x="340" y="16" text-anchor="middle" font-family="Arial,sans-serif" font-size="9.5" font-weight="700" fill="#0f172a">Pairwise Compatibility Score Chart (Higher = Safer)</text>
                  ${s.pairwise
                    .map((p, idx) => {
                      const y = 28 + idx * 22;
                      const lbl = `${p.aName} ↔ ${p.bName}`;
                      const shortLbl = lbl.length > 34 ? lbl.slice(0, 33) + '…' : lbl;
                      const bw = Math.max(2, (p.compatScore / 100) * 340);
                      const col = p.severity === 'SAFE' ? '#16a34a' : p.severity === 'MODERATE' ? '#d97706' : '#dc2626';
                      return `<text x="235" y="${y + 11}" text-anchor="end" font-family="Arial,sans-serif" font-size="8" fill="#334155">${esc(shortLbl)}</text>
                        <rect x="242" y="${y}" width="340" height="13" rx="2" fill="#f1f5f9"/>
                        <rect x="242" y="${y}" width="${bw.toFixed(1)}" height="13" rx="2" fill="${col}"/>
                        <text x="588" y="${y + 10.5}" font-family="Arial,sans-serif" font-size="8" font-weight="700" fill="#0f172a">${p.compatScore}/100 (${esc(p.severity)})</text>`;
                    })
                    .join('')}
                </svg>`
              : '';

            const pairHtml = s.pairwise
              .map(
                (p) =>
                  `<tr>
                    <td><strong>${esc(p.aName)} &harr; ${esc(p.bName)}</strong></td>
                    <td style="text-align:right;">${p.stoichWeight}</td>
                    <td style="text-align:right;"><strong>${p.compatScore}/100</strong></td>
                    <td><span style="padding:1px 5px;border-radius:3px;font-size:8px;font-weight:700;${badgeColor(p.severity)}">${esc(p.severity)}</span></td>
                    <td style="font-size:8.5px;">${esc(p.rulesTriggered.join(', '))}</td>
                    <td style="font-size:8.5px;">${esc(p.mechanism)}</td>
                    <td style="font-size:8.5px;color:#166534;">${esc(p.mitigation)}</td>
                  </tr>`
              )
              .join('');

            // 4. Simulated ATR-FTIR SVG (inverted 4000 -> 400 cm-1) + Full Assignment Table
            const ftirSvg = s.ftirCurve.length
              ? (() => {
                  const xOf = (wn: number) => 46 + ((4000 - wn) / 3600) * 608;
                  const yOf = (t: number) => 136 - (t / 105) * 106;
                  const idealPts = s.ftirCurve.map((p) => `${xOf(p.wavenumber).toFixed(1)},${yOf(p.idealT).toFixed(1)}`).join(' ');
                  const mixPts = s.ftirCurve.map((p) => `${xOf(p.wavenumber).toFixed(1)},${yOf(p.mixtureT).toFixed(1)}`).join(' ');
                  return `<svg viewBox="0 0 680 164" style="width:100%;height:auto;border:1px solid #cbd5e1;border-radius:4px;background:#ffffff;margin:6px 0;">
                    <text x="340" y="16" text-anchor="middle" font-family="Arial,sans-serif" font-size="9.5" font-weight="700" fill="#0f172a">Simulated ATR-FTIR Spectrum (4000 &rarr; 400 cm&#8315;&sup1;) — ESTIMATED / REFERENCE-SHIFT</text>
                    ${[4000, 3500, 3000, 2500, 2000, 1500, 1000, 500]
                      .map((wn) => `<line x1="${xOf(wn).toFixed(1)}" y1="26" x2="${xOf(wn).toFixed(1)}" y2="136" stroke="#e2e8f0" stroke-dasharray="2,2"/><text x="${xOf(wn).toFixed(1)}" y="149" text-anchor="middle" font-family="Arial,sans-serif" font-size="7.5" fill="#475569">${wn}</text>`)
                      .join('')}
                    <text x="340" y="160" text-anchor="middle" font-family="Arial,sans-serif" font-size="7.5" fill="#64748b">Wavenumber (cm&#8315;&sup1;)</text>
                    <text x="40" y="34" text-anchor="end" font-family="Arial,sans-serif" font-size="7.5" fill="#475569">100%T</text>
                    <text x="40" y="136" text-anchor="end" font-family="Arial,sans-serif" font-size="7.5" fill="#475569">0%T</text>
                    <polyline fill="none" stroke="#0284c7" stroke-width="1.4" stroke-dasharray="4,2" points="${idealPts}"/>
                    <polyline fill="none" stroke="#d97706" stroke-width="2" points="${mixPts}"/>
                    <text x="652" y="35" text-anchor="end" font-family="Arial,sans-serif" font-size="8" font-weight="700" fill="#d97706">&#9472; Mixture</text>
                    <text x="595" y="35" text-anchor="end" font-family="Arial,sans-serif" font-size="8" fill="#0284c7">&#9476; Ideal</text>
                  </svg>`;
                })()
              : '';

            const ftirHtml = s.ftirTable
              .map(
                (r) =>
                  `<tr>
                    <td><strong>${r.wavenumberCm1 || '&mdash;'} &rarr; ${r.shiftedWavenumberCm1}</strong></td>
                    <td style="text-align:right;">${r.deltaCm1 ? (r.deltaCm1 > 0 ? `+${r.deltaCm1}` : r.deltaCm1) : '0'}</td>
                    <td>${esc(r.componentName)}</td>
                    <td>${esc(r.bondGroup)}</td>
                    <td>${esc(r.intensity)}</td>
                    <td><span style="padding:1px 4px;border-radius:3px;font-size:7.5px;font-weight:700;${badgeColor(r.status)}">${esc(r.status)}</span></td>
                    <td style="font-size:8.5px;">${esc(r.interpretation)}</td>
                  </tr>`
              )
              .join('');

            // 5. Simulated DSC Thermogram SVG + Full Temperature Table
            const dscSvg = s.dscCurve.length
              ? (() => {
                  const vals = s.dscCurve.flatMap((p) => [p.idealHeatFlow, p.mixtureHeatFlow]);
                  const minV = Math.min(-4, ...vals);
                  const maxV = Math.max(2, ...vals);
                  const rng = Math.max(1, maxV - minV);
                  const xOf = (t: number) => 46 + ((t - 25) / 275) * 608;
                  const yOf = (v: number) => 136 - ((v - minV) / rng) * 106;
                  const idealPts = s.dscCurve.map((p) => `${xOf(p.tempC).toFixed(1)},${yOf(p.idealHeatFlow).toFixed(1)}`).join(' ');
                  const mixPts = s.dscCurve.map((p) => `${xOf(p.tempC).toFixed(1)},${yOf(p.mixtureHeatFlow).toFixed(1)}`).join(' ');
                  return `<svg viewBox="0 0 680 164" style="width:100%;height:auto;border:1px solid #cbd5e1;border-radius:4px;background:#ffffff;margin:6px 0;">
                    <text x="340" y="16" text-anchor="middle" font-family="Arial,sans-serif" font-size="9.5" font-weight="700" fill="#0f172a">Simulated DSC Thermogram (25 &rarr; 300 &deg;C &middot; Endotherm &darr; &middot; SvL &Delta;T<sub>m</sub> = ${s.eutecticDeltaTmC ?? 0} &deg;C)</text>
                    <line x1="46" y1="${yOf(0).toFixed(1)}" x2="654" y2="${yOf(0).toFixed(1)}" stroke="#94a3b8" stroke-dasharray="3,2"/>
                    ${[50, 100, 150, 200, 250, 300]
                      .map((t) => `<line x1="${xOf(t).toFixed(1)}" y1="26" x2="${xOf(t).toFixed(1)}" y2="136" stroke="#e2e8f0" stroke-dasharray="2,2"/><text x="${xOf(t).toFixed(1)}" y="149" text-anchor="middle" font-family="Arial,sans-serif" font-size="7.5" fill="#475569">${t}&deg;C</text>`)
                      .join('')}
                    <text x="340" y="160" text-anchor="middle" font-family="Arial,sans-serif" font-size="7.5" fill="#64748b">Temperature (&deg;C)</text>
                    <text x="40" y="34" text-anchor="end" font-family="Arial,sans-serif" font-size="7.5" fill="#475569">${maxV.toFixed(1)} mW</text>
                    <text x="40" y="135" text-anchor="end" font-family="Arial,sans-serif" font-size="7.5" fill="#475569">${minV.toFixed(1)} mW</text>
                    <polyline fill="none" stroke="#0284c7" stroke-width="1.4" stroke-dasharray="4,2" points="${idealPts}"/>
                    <polyline fill="none" stroke="#d97706" stroke-width="2" points="${mixPts}"/>
                    <text x="652" y="35" text-anchor="end" font-family="Arial,sans-serif" font-size="8" font-weight="700" fill="#d97706">&#9472; Mixture</text>
                    <text x="595" y="35" text-anchor="end" font-family="Arial,sans-serif" font-size="8" fill="#0284c7">&#9476; Ideal</text>
                  </svg>`;
                })()
              : '';

            const dscHtml = s.dscTable
              .map(
                (r) =>
                  `<tr>
                    <td><strong>${r.tempC} &deg;C</strong></td>
                    <td style="text-align:right;">${r.idealMw.toFixed(2)}</td>
                    <td style="text-align:right;">${r.mixtureMw.toFixed(2)}</td>
                    <td style="text-align:right;">${r.deltaMw >= 0 ? `+${r.deltaMw.toFixed(2)}` : r.deltaMw.toFixed(2)}</td>
                    <td><strong>${esc(r.event)}</strong></td>
                    <td style="font-size:8.5px;">${esc(r.interpretation)}</td>
                  </tr>`
              )
              .join('');

            // 6. Dual Biostatistics SVGs: Assay Retention vs Time & Arrhenius ln(k) vs 1000/T
            const retentionSvg = s.stats.stressSeries.length
              ? (() => {
                  const maxD = Math.max(1, ...s.stats.stressSeries.map((p) => p.day));
                  const xOf = (d: number) => 38 + (d / maxD) * 268;
                  const yOf = (r: number) => 116 - (r / 105) * 86;
                  const pts = s.stats.stressSeries.map((p) => `${xOf(p.day).toFixed(1)},${yOf(p.retentionPct).toFixed(1)}`).join(' ');
                  return `<svg viewBox="0 0 330 142" style="width:100%;height:auto;border:1px solid #cbd5e1;border-radius:4px;background:#ffffff;">
                    <text x="165" y="15" text-anchor="middle" font-family="Arial,sans-serif" font-size="8.5" font-weight="700" fill="#0f172a">Assay Retention vs Time (R&sup2; = ${s.stats.linearityR2})</text>
                    <line x1="38" y1="${yOf(90).toFixed(1)}" x2="306" y2="${yOf(90).toFixed(1)}" stroke="#dc2626" stroke-dasharray="3,2"/>
                    <text x="304" y="${(yOf(90) - 3).toFixed(1)}" text-anchor="end" font-family="Arial,sans-serif" font-size="7" fill="#dc2626">90% Shelf-Life Limit</text>
                    <polyline fill="none" stroke="#d97706" stroke-width="2" points="${pts}"/>
                    ${s.stats.stressSeries
                      .map((p) => `<circle cx="${xOf(p.day).toFixed(1)}" cy="${yOf(p.retentionPct).toFixed(1)}" r="2.8" fill="#0284c7"/><text x="${xOf(p.day).toFixed(1)}" y="130" text-anchor="middle" font-family="Arial,sans-serif" font-size="7" fill="#475569">${p.day}d</text>`)
                      .join('')}
                    <text x="33" y="34" text-anchor="end" font-family="Arial,sans-serif" font-size="7" fill="#475569">100%</text>
                    <text x="33" y="116" text-anchor="end" font-family="Arial,sans-serif" font-size="7" fill="#475569">0%</text>
                  </svg>`;
                })()
              : '';

            const arrheniusSvg = s.stats.arrheniusPlot?.length
              ? (() => {
                  const ap = s.stats.arrheniusPlot;
                  const xs = ap.map((p) => p.invTKx1000);
                  const ys = ap.map((p) => p.lnK);
                  const minX = Math.min(...xs) - 0.05;
                  const maxX = Math.max(...xs) + 0.05;
                  const minY = Math.min(...ys) - 0.5;
                  const maxY = Math.max(...ys) + 0.5;
                  const xOf = (v: number) => 42 + ((v - minX) / Math.max(0.05, maxX - minX)) * 264;
                  const yOf = (v: number) => 116 - ((v - minY) / Math.max(0.5, maxY - minY)) * 84;
                  const pts = ap.map((p) => `${xOf(p.invTKx1000).toFixed(1)},${yOf(p.lnK).toFixed(1)}`).join(' ');
                  const isMeas = s.stats.arrheniusMode === 'MEASURED_OLS';
                  return `<svg viewBox="0 0 330 142" style="width:100%;height:auto;border:1px solid #cbd5e1;border-radius:4px;background:#ffffff;">
                    <text x="165" y="15" text-anchor="middle" font-family="Arial,sans-serif" font-size="8.5" font-weight="700" fill="#0f172a">Arrhenius ln(k) vs 1000/T (${isMeas ? `OLS R²=${s.stats.arrheniusR2}` : 'Proxy'})</text>
                    <polyline fill="none" stroke="#0284c7" stroke-width="1.8" ${isMeas ? '' : 'stroke-dasharray="4,2"'} points="${pts}"/>
                    ${ap
                      .map((p) => `<circle cx="${xOf(p.invTKx1000).toFixed(1)}" cy="${yOf(p.lnK).toFixed(1)}" r="3" fill="#d97706"/><text x="${xOf(p.invTKx1000).toFixed(1)}" y="${(yOf(p.lnK) - 5).toFixed(1)}" text-anchor="middle" font-family="Arial,sans-serif" font-size="7" fill="#334155">${p.tempC}&deg;C</text>`)
                      .join('')}
                    <text x="174" y="134" text-anchor="middle" font-family="Arial,sans-serif" font-size="7.5" fill="#64748b">1000 / T (K&#8315;&sup1;)</text>
                  </svg>`;
                })()
              : '';

            // 7. Cross-Study CS-k Comparison Chart + Table
            const compareSvg = m6.studies.length > 0
              ? `<svg viewBox="0 0 680 ${Math.max(66, 36 + m6.studies.length * 22)}" style="width:100%;height:auto;border:1px solid #cbd5e1;border-radius:4px;background:#ffffff;margin:6px 0;">
                  <text x="340" y="16" text-anchor="middle" font-family="Arial,sans-serif" font-size="9.5" font-weight="700" fill="#0f172a">Saved Studies Comparison (CS-k Compatibility Index &plusmn; Uncertainty)</text>
                  ${m6.studies
                    .map((st, idx) => {
                      const y = 28 + idx * 22;
                      const lbl = `${st.cs_id}: ${st.label}`;
                      const shortLbl = lbl.length > 34 ? lbl.slice(0, 33) + '…' : lbl;
                      const bw = st.verdict === 'INVALID_OUT_OF_SCOPE' ? 0 : Math.max(2, (st.compatibilityScore / 100) * 340);
                      const col = st.verdict === 'COMPATIBLE' ? '#16a34a' : st.verdict === 'CAUTION' ? '#d97706' : '#dc2626';
                      return `<text x="235" y="${y + 11}" text-anchor="end" font-family="Arial,sans-serif" font-size="8" fill="#334155">${esc(shortLbl)}</text>
                        <rect x="242" y="${y}" width="340" height="13" rx="2" fill="#f1f5f9"/>
                        <rect x="242" y="${y}" width="${bw.toFixed(1)}" height="13" rx="2" fill="${col}"/>
                        <text x="588" y="${y + 10.5}" font-family="Arial,sans-serif" font-size="8" font-weight="700" fill="#0f172a">${st.verdict === 'INVALID_OUT_OF_SCOPE' ? 'HALT' : `${st.compatibilityScore}±${st.scoreUncertainty ?? 14}`}</text>`;
                    })
                    .join('')}
                </svg>`
              : '';

            const compareRows = m6.studies
              .map(
                (st) =>
                  `<tr>
                    <td><strong>${esc(st.cs_id)}</strong>${st.cs_id === m6.locked_cs_id ? ' (LOCKED)' : ''}</td>
                    <td>${esc(st.label)}</td>
                    <td style="text-align:center;">${st.components.length}</td>
                    <td>${esc(st.condition.tier)}</td>
                    <td>${st.condition.tempC ?? '—'}&deg;C / ${st.condition.rhPct ?? '—'}% / ${st.condition.contactTimeDays}d</td>
                    <td style="text-align:right;"><strong>${st.verdict === 'INVALID_OUT_OF_SCOPE' ? '—' : `${st.compatibilityScore} &plusmn; ${st.scoreUncertainty ?? 14}`}</strong></td>
                    <td style="text-align:right;">${st.stats.predictedAssayRetentionPct}%</td>
                    <td style="text-align:right;">${st.stats.activationEnergyKjMol} kJ/mol</td>
                    <td style="text-align:right;">${st.stats.projectedShelfLifeDays} d</td>
                    <td><span style="padding:1px 4px;border-radius:3px;font-size:7.5px;font-weight:700;${badgeColor(st.verdict)}">${esc(st.verdict)}</span></td>
                  </tr>`
              )
              .join('');

            const arrPtsHtml = (s.analytical.arrheniusPoints || []).length
              ? `<p style="margin-top:6px;"><strong>Entered Multi-Temperature Arrhenius Calibration Data (Wet-Lab HPLC)</strong></p>
                 <table><thead><tr><th>Temp (&deg;C)</th><th>Time (days)</th><th>Measured Retention (%)</th></tr></thead>
                 <tbody>${(s.analytical.arrheniusPoints || [])
                   .map((pt) => `<tr><td>${pt.tempC} &deg;C</td><td>${pt.timeDays} d</td><td>${pt.retentionPct}%</td></tr>`)
                   .join('')}</tbody></table>`
              : '';

            const refusalHtml = s.refusalReasons?.length
              ? `<div style="margin:6px 0;padding:8px 10px;border:1px solid #fca5a5;background:#fef2f2;border-radius:4px;font-size:9px;color:#991b1b;">
                  <strong>REFUSAL / OUT-OF-SCOPE SAFETY GATE TRIGGERED:</strong>
                  <ul style="margin:4px 0 0 16px;">${s.refusalReasons.map((r) => `<li>${esc(r)}</li>`).join('')}</ul>
                </div>`
              : '';

            return `<div class="m2-subhead">2E. Module 6 — Compatibility Studies &amp; Stability Screening (${esc(s.cs_id)}: ${esc(s.label)}) ${m2StatusBadge(s.provenance === 'MIXED (ESTIMATED + WET-LAB)' ? 'COMPUTED' : 'ESTIMATED')}</div>
              <div style="display:grid;grid-template-columns:repeat(6,1fr);gap:6px;margin:6px 0 8px 0;">
                <div style="border:1px solid #cbd5e1;border-radius:4px;padding:6px;background:#f8fafc;">
                  <div style="font-size:7.5px;color:#64748b;text-transform:uppercase;">Compat. Index</div>
                  <div style="font-size:13px;font-weight:700;color:#0f172a;">${s.verdict === 'INVALID_OUT_OF_SCOPE' ? 'HALT' : `${s.compatibilityScore} &plusmn; ${s.scoreUncertainty ?? 14}`}</div>
                  <div style="font-size:7.5px;font-weight:700;">${esc(s.verdict)}</div>
                </div>
                <div style="border:1px solid #cbd5e1;border-radius:4px;padding:6px;background:#f8fafc;">
                  <div style="font-size:7.5px;color:#64748b;text-transform:uppercase;">Confidence Tier</div>
                  <div style="font-size:11px;font-weight:700;color:#0284c7;">${esc(s.confidenceTier || 'SCREENING')}</div>
                  <div style="font-size:7.5px;color:#475569;">${esc(s.provenance)}</div>
                </div>
                <div style="border:1px solid #cbd5e1;border-radius:4px;padding:6px;background:#f8fafc;">
                  <div style="font-size:7.5px;color:#64748b;text-transform:uppercase;">Condition Tier</div>
                  <div style="font-size:10.5px;font-weight:700;color:#0f172a;">${esc(s.condition.tier)}</div>
                  <div style="font-size:7.5px;color:#475569;">${s.condition.tempC ?? '—'}&deg;C / ${s.condition.rhPct ?? '—'}% RH / ${s.condition.contactTimeDays}d</div>
                </div>
                <div style="border:1px solid #cbd5e1;border-radius:4px;padding:6px;background:#f8fafc;">
                  <div style="font-size:7.5px;color:#64748b;text-transform:uppercase;">High-Risk Pairs</div>
                  <div style="font-size:12px;font-weight:700;color:#b91c1c;">${s.pairwise.filter((p) => p.severity === 'INCOMPATIBLE' || p.severity === 'SEVERE').length} / ${s.pairwise.length}</div>
                  <div style="font-size:7.5px;color:#475569;">20-rule matrix</div>
                </div>
                <div style="border:1px solid #cbd5e1;border-radius:4px;padding:6px;background:#f8fafc;">
                  <div style="font-size:7.5px;color:#64748b;text-transform:uppercase;">Arrhenius E<sub>a</sub> / t<sub>90</sub></div>
                  <div style="font-size:10.5px;font-weight:700;color:#0f172a;">${s.stats.activationEnergyKjMol} kJ/mol</div>
                  <div style="font-size:7.5px;color:#475569;">${s.stats.shelfLife25CLowDays ?? s.stats.projectedShelfLifeDays}–${s.stats.shelfLife25CHighDays ?? s.stats.projectedShelfLifeDays} d @ 25&deg;C</div>
                </div>
                <div style="border:1px solid #cbd5e1;border-radius:4px;padding:6px;background:#f8fafc;">
                  <div style="font-size:7.5px;color:#64748b;text-transform:uppercase;">SvL Eutectic &Delta;T<sub>m</sub></div>
                  <div style="font-size:12px;font-weight:700;color:#0f172a;">${s.eutecticDeltaTmC ?? 0} &deg;C</div>
                  <div style="font-size:7.5px;color:#475569;">Schr&ouml;der&ndash;van Laar</div>
                </div>
              </div>
              ${refusalHtml}
              <p>${esc(s.conclusionSummary)}</p>

              <p><strong>2E.1 Heterogeneous Mixture Composition &amp; Stoichiometry Dataset</strong></p>
              <table>
                <thead><tr><th>Component</th><th>Role</th><th>Source</th><th>Amount</th><th>Mass (mg)</th><th>w/w%</th><th>mmol</th><th>MW</th><th>T<sub>m</sub></th><th>Functional Groups</th></tr></thead>
                <tbody>${compRows}</tbody>
              </table>

              <p><strong>2E.2 Multi-Domain Compatibility Profile (Radar Web &amp; Scores)</strong></p>
              <div style="display:grid;grid-template-columns:1fr 1.4fr;gap:8px;align-items:center;margin:6px 0;">
                ${radarSvg}
                ${domainBarsSvg}
              </div>

              ${pairHtml ? `<p><strong>2E.3 Pairwise Reactive Interaction Analysis (20-Rule Matrix)</strong></p>${pairBarsSvg}<table><thead><tr><th>Pair</th><th>w</th><th>Score</th><th>Severity</th><th>Rules Triggered</th><th>Mechanism</th><th>Recommended Mitigation</th></tr></thead><tbody>${pairHtml}</tbody></table>` : ''}

              ${ftirSvg ? `<p><strong>2E.4 Simulated ATR-FTIR Spectrum &amp; Wavenumber Assignment Table (ESTIMATED)</strong></p>${ftirSvg}<table><thead><tr><th>cm<sup>-1</sup> (Ref&rarr;Mix)</th><th>&Delta;</th><th>Component</th><th>Bond / Group</th><th>Intensity</th><th>Status</th><th>Interpretation</th></tr></thead><tbody>${ftirHtml}</tbody></table>` : ''}

              ${dscSvg ? `<p><strong>2E.5 Simulated DSC Thermogram &amp; Temperature-Step Table (ESTIMATED)</strong></p>${dscSvg}<table><thead><tr><th>Temp</th><th>Ideal (mW)</th><th>Mix (mW)</th><th>&Delta; mW</th><th>Event</th><th>Interpretation</th></tr></thead><tbody>${dscHtml}</tbody></table>` : ''}

              <p><strong>2E.6 Applied Biostatistics, Linearity &amp; Multi-Temperature Arrhenius Kinetics</strong></p>
              <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:6px 0;">
                ${retentionSvg}
                ${arrheniusSvg}
              </div>
              <table>
                <thead><tr><th>Pair Mean &plusmn; SD</th><th>95% CI</th><th>Min–Max Score</th><th>Degrad. Slope</th><th>Linearity R<sup>2</sup></th><th>Arrhenius Mode</th><th>E<sub>a</sub> (kJ/mol)</th><th>t<sub>90</sub> @ 25&deg;C</th></tr></thead>
                <tbody><tr>
                  <td>${s.stats.meanScore} &plusmn; ${s.stats.sdScore}</td>
                  <td>${s.stats.ci95Low}–${s.stats.ci95High}</td>
                  <td>${s.stats.minScore}–${s.stats.maxScore}</td>
                  <td>${s.stats.linearitySlope}</td>
                  <td><strong>${s.stats.linearityR2}</strong></td>
                  <td>${esc(s.stats.arrheniusMode || 'ESTIMATED_PROXY')}${s.stats.arrheniusR2 != null ? ` (R²=${s.stats.arrheniusR2})` : ''}</td>
                  <td>${s.stats.activationEnergyKjMol}</td>
                  <td>${s.stats.projectedShelfLifeDays} d (${s.stats.shelfLife25CLowDays ?? s.stats.projectedShelfLifeDays}–${s.stats.shelfLife25CHighDays ?? s.stats.projectedShelfLifeDays} d)</td>
                </tr></tbody>
              </table>
              ${arrPtsHtml}

              ${compareRows ? `<p><strong>2E.7 Saved Studies Comparison Dataset (${m6.studies.length} Study/Studies)</strong></p>${compareSvg}<table><thead><tr><th>Study</th><th>Label</th><th>n</th><th>Tier</th><th>T / RH / Time</th><th>Score &plusmn; Unc</th><th>Ret. %</th><th>E<sub>a</sub></th><th>t<sub>90</sub></th><th>Verdict</th></tr></thead><tbody>${compareRows}</tbody></table>` : ''}

              <p><strong>2E.8 Prioritized Recommendations &amp; Required Wet-Lab Confirmation Checklist</strong></p>
              <ul style="margin:4px 0 8px 18px;font-size:9px;color:#1e293b;">${s.recommendations.map((r) => `<li>${esc(r)}</li>`).join('')}</ul>
              <ul style="margin:4px 0 8px 18px;font-size:9px;color:#475569;">${s.wetLabChecklist.map((r) => `<li>${esc(r)}</li>`).join('')}</ul>`;
          })()
        : ledger.m6.length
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
      ledger.module7_assessment?.studies?.length
        ? (() => {
            const m7 = ledger.module7_assessment!;
            const st = m7.studies.find((x) => x.doe_id === (m7.locked_doe_id || m7.active_doe_id)) || m7.studies[0];
            if (!st) return '';
            const firstRes = st.responses[0];
            const an = firstRes ? st.analyses[firstRes.id] : undefined;
            const anovaHtml = an
              ? an.anova
                  .map(
                    (r) =>
                      `<tr><td><strong>${esc(r.source)}</strong></td><td style="text-align:right;">${r.ss}</td><td style="text-align:right;">${r.df}</td><td style="text-align:right;">${r.ms || '&mdash;'}</td><td style="text-align:right;">${r.fValue ?? '&mdash;'}</td><td style="text-align:right;"><strong>${r.pValue != null ? (r.pValue < 0.0001 ? '&lt;0.0001' : r.pValue.toFixed(4)) : '&mdash;'}</strong></td></tr>`
                  )
                  .join('')
              : '';
            const paretoSvg = an?.effects?.length
              ? (() => {
                  const effs = an.effects.slice(0, 8);
                  const maxT = Math.max(2.5, ...effs.map((e) => e.tValue));
                  return `<svg viewBox="0 0 640 ${Math.max(80, 36 + effs.length * 19)}" style="width:100%;height:auto;border:1px solid #cbd5e1;border-radius:4px;background:#fff;margin:6px 0;">
                    <text x="320" y="15" text-anchor="middle" font-family="Arial,sans-serif" font-size="9" font-weight="700" fill="#0f172a">Pareto Chart of Standardized Effects (|t-value| — ${esc(an.responseName)})</text>
                    ${effs
                      .map((e, i) => {
                        const y = 26 + i * 19;
                        const w = Math.max(2, (e.tValue / maxT) * 420);
                        return `<text x="112" y="${y + 10.5}" text-anchor="end" font-family="Arial,sans-serif" font-size="8" fill="#334155">${esc(e.term)}</text>
                          <rect x="120" y="${y}" width="${w.toFixed(1)}" height="12" fill="${e.positive ? '#d97706' : '#0284c7'}"/>
                          <text x="${(126 + w).toFixed(1)}" y="${y + 10}" font-family="Arial,sans-serif" font-size="7.5" fill="#0f172a">${e.tValue.toFixed(2)}</text>`;
                      })
                      .join('')}
                  </svg>`;
                })()
              : '';
            const solHtml = st.optimizationSolutions
              .slice(0, 5)
              .map(
                (sol) =>
                  `<tr><td>${sol.rank}</td>${st.factors.map((f) => `<td style="text-align:right;">${sol.actual[f.code]}</td>`).join('')}${st.responses.map((r) => `<td style="text-align:right;">${sol.predicted[r.id]}</td>`).join('')}<td style="text-align:right;"><strong>${sol.overallDesirability.toFixed(3)}</strong></td><td style="text-align:right;">${sol.poeScorePct != null ? `${sol.poeScorePct}%` : '&mdash;'}</td></tr>`
              )
              .join('');
            const confHtml = st.confirmationChecks
              .map(
                (c) =>
                  `<tr><td><strong>${esc(c.responseName)}</strong></td><td style="text-align:right;">${c.predictedMean}</td><td style="text-align:right;">${c.piLow}–${c.piHigh}</td><td style="text-align:right;">${c.observedMean ?? '&mdash;'}</td><td style="text-align:right;">${c.relErrorPct != null ? `${c.relErrorPct}%` : '&mdash;'}</td><td><strong>${esc(c.status)}</strong></td></tr>`
              )
              .join('');
            return `<div class="m2-subhead">2F. Module 7 — Design of Experiments &amp; QbD Optimization (${esc(st.doe_id)}: ${esc(st.label)}) ${m2StatusBadge('COMPUTED')}</div>
              <p><strong>Design Family:</strong> ${esc(st.designFamily)} &nbsp;|&nbsp; <strong>Runs:</strong> ${st.runs.length} &nbsp;|&nbsp; <strong>Avg Power:</strong> ${st.evaluation.avgPowerPct}% &nbsp;|&nbsp; <strong>D-Eff.:</strong> ${st.evaluation.dEfficiency}% &nbsp;|&nbsp; <strong>I-Eff.:</strong> ${st.evaluation.iEfficiency ?? '&mdash;'}% &nbsp;|&nbsp; <strong>Max VIF:</strong> ${st.evaluation.maxVif ?? '&mdash;'}${an ? ` &nbsp;|&nbsp; <strong>R&sup2;:</strong> ${an.r2.toFixed(4)} &nbsp;|&nbsp; <strong>Adj R&sup2;:</strong> ${an.adjR2.toFixed(4)} &nbsp;|&nbsp; <strong>Pred R&sup2;:</strong> ${an.predR2.toFixed(4)} &nbsp;|&nbsp; <strong>AICc:</strong> ${an.aicc ?? '&mdash;'} &nbsp;|&nbsp; <strong>BIC:</strong> ${an.bic ?? '&mdash;'} &nbsp;|&nbsp; <strong>Adeq. Prec.:</strong> ${an.adeqPrecision}` : ''}</p>
              ${an ? `<p><strong>Coded Equation (${esc(an.responseName)}):</strong> ${esc(an.codedEquation)}<br/><strong>Actual Equation (blocks excluded):</strong> ${esc(an.actualEquation)}</p>${paretoSvg}<table><thead><tr><th>Source</th><th>SS</th><th>df</th><th>MS</th><th>F</th><th>p-value</th></tr></thead><tbody>${anovaHtml}</tbody></table>` : ''}
              ${solHtml ? `<p><strong>Multi-Response Desirability Solutions &amp; POE Robustness</strong></p><table><thead><tr><th>#</th>${st.factors.map((f) => `<th>${esc(f.code)}</th>`).join('')}${st.responses.map((r) => `<th>${esc(r.name)}</th>`).join('')}<th>D</th><th>POE %</th></tr></thead><tbody>${solHtml}</tbody></table>` : ''}
              ${confHtml ? `<p><strong>Confirmation Runs (95% Prediction Interval Gate)</strong></p><table><thead><tr><th>Response</th><th>Predicted</th><th>95% PI</th><th>Observed Mean</th><th>% Error</th><th>Status</th></tr></thead><tbody>${confHtml}</tbody></table>` : ''}`;
          })()
        : ledger.m7.runs.length
        ? `<p>Design of Experiments (DOE) analysis encompassed <strong>${ledger.m7.runs.length} experimental runs</strong> targeting <em>${esc(ledger.m7.targetResponse)}</em>. Confirmation testing demonstrated a predicted value of ${ledger.m7.confirmationPredicted} versus an observed experimental response of <strong>${ledger.m7.confirmationObserved}</strong>.</p>`
        : ''
    }

    <h3>4. Analytical &amp; Solid-State Characterization</h3>
    ${
      ledger.module9_assessment
        ? (() => {
            const m9 = ledger.module9_assessment!;
            const pred = runPredictiveUvVis(m9.predictive);
            const cal = runWetLabCalibration(m9.calibration);
            const solv = getSolventSpec(m9.predictive.solventId);

            // Inline SVG 1: Simulated UV-Vis Spectrum (200–700 nm)
            const spL = 52, spT = 26, spW = 408, spH = 160, spB = spT + spH;
            const maxPredY = Math.max(1.2, Math.ceil((Math.max(...pred.spectrum.map((p) => p.absorbance), 0.9) * 1.1) * 5) / 5);
            const spX = (nm: number) => spL + ((nm - 200) / 500) * spW;
            const spY = (a: number) => spB - (Math.min(maxPredY, Math.max(0, a)) / maxPredY) * spH;
            const spPath = pred.spectrum.map((p, i) => `${i === 0 ? 'M' : 'L'} ${spX(p.nm).toFixed(1)} ${spY(p.absorbance).toFixed(1)}`).join(' ');
            const predSvg = `<svg viewBox="0 0 480 222" style="width:100%;max-width:640px;height:auto;border:1px solid #cbd5e1;border-radius:6px;background:#fff;margin:8px 0;">
              <rect x="0" y="0" width="480" height="222" fill="#FFFFFF"/>
              <text x="256" y="16" text-anchor="middle" font-size="10.5" font-weight="bold" fill="#0F172A">${esc(m9.predictive.sampleName)} — Simulated UV-Vis Spectrum (ESTIMATED / SIMULATED)</text>
              <rect x="${spL}" y="${spY(Math.min(0.8, maxPredY)).toFixed(1)}" width="${spW}" height="${Math.max(0, spY(0.2) - spY(Math.min(0.8, maxPredY))).toFixed(1)}" fill="#DCFCE7" opacity="0.55"/>
              <line x1="${spX(Math.max(200, pred.solventCutoffNm)).toFixed(1)}" y1="${spT}" x2="${spX(Math.max(200, pred.solventCutoffNm)).toFixed(1)}" y2="${spB}" stroke="#DC2626" stroke-width="1" stroke-dasharray="4,3"/>
              <rect x="${spL}" y="${spT}" width="${spW}" height="${spH}" fill="none" stroke="#0F172A" stroke-width="1.1"/>
              ${[0, 0.25, 0.5, 0.75, 1].map((f) => { const v = maxPredY * f; return `<text x="${spL - 6}" y="${(spY(v) + 3).toFixed(1)}" text-anchor="end" font-size="8.5" fill="#0F172A">${v.toFixed(2)}</text>`; }).join('')}
              ${[200, 300, 400, 500, 600, 700].map((nm) => `<text x="${spX(nm).toFixed(1)}" y="${spB + 13}" text-anchor="middle" font-size="8.5" fill="#0F172A">${nm}</text>`).join('')}
              <path d="${spPath}" fill="none" stroke="#D97706" stroke-width="2.1"/>
              <circle cx="${spX(pred.estimatedLambdaMaxNm).toFixed(1)}" cy="${spY(pred.estimatedAbsorbance).toFixed(1)}" r="3.6" fill="#D97706" stroke="#fff" stroke-width="1.1"/>
              <text x="${spL + spW - 6}" y="${spB - 6}" text-anchor="end" font-size="7.5" font-weight="bold" fill="#B45309">ESTIMATED / SIMULATED</text>
              <text x="${spL + spW / 2}" y="212" text-anchor="middle" font-size="9.5" font-weight="bold" fill="#0F172A">Wavelength (nm)</text>
              <text transform="translate(14 ${spT + spH / 2}) rotate(-90)" text-anchor="middle" font-size="9.5" font-weight="bold" fill="#0F172A">Est. Absorbance (AU)</text>
            </svg>`;

            // Inline SVG 2: Wet-Lab Beer-Lambert Calibration Curve
            const cpL = 54, cpT = 26, cpW = 406, cpH = 166, cpB = cpT + cpH;
            const cXs = [...cal.residuals.map((r) => r.conc), cal.rawConc].filter((v) => Number.isFinite(v) && v >= 0);
            const cYs = [...cal.residuals.map((r) => r.netAbs), cal.netAbsorbance].filter((v) => Number.isFinite(v) && v >= 0);
            const maxCX = Math.max(1, (cXs.length ? Math.max(...cXs) : 12) * 1.1);
            const maxCY = Math.max(0.2, (cYs.length ? Math.max(...cYs) : 1.0) * 1.12);
            const cxF = (x: number) => cpL + (Math.max(0, Math.min(maxCX, x)) / maxCX) * cpW;
            const cyF = (y: number) => cpB - (Math.max(0, Math.min(maxCY, y)) / maxCY) * cpH;
            const calSvg = `<svg viewBox="0 0 480 228" style="width:100%;max-width:640px;height:auto;border:1px solid #cbd5e1;border-radius:6px;background:#fff;margin:8px 0;">
              <rect x="0" y="0" width="480" height="228" fill="#FFFFFF"/>
              <text x="257" y="16" text-anchor="middle" font-size="10.2" font-weight="bold" fill="#0F172A">y = ${cal.slope.toFixed(5)}x ${cal.intercept >= 0 ? '+' : '−'} ${Math.abs(cal.intercept).toFixed(5)} | R² = ${cal.r2.toFixed(5)} (CALIBRATED)</text>
              <rect x="${cpL}" y="${cpT}" width="${cpW}" height="${cpH}" fill="#FFFFFF" stroke="#0F172A" stroke-width="1.1"/>
              ${[0, 0.25, 0.5, 0.75, 1].map((f) => { const yv = maxCY * f; const xv = maxCX * f; return `<text x="${cpL - 6}" y="${(cyF(yv) + 3).toFixed(1)}" text-anchor="end" font-size="8.5" fill="#0F172A">${yv.toFixed(2)}</text><text x="${cxF(xv).toFixed(1)}" y="${cpB + 13}" text-anchor="middle" font-size="8.5" fill="#0F172A">${xv.toFixed(1)}</text>`; }).join('')}
              <line x1="${cxF(0).toFixed(1)}" y1="${cyF(cal.intercept).toFixed(1)}" x2="${cxF(maxCX).toFixed(1)}" y2="${cyF(cal.intercept + cal.slope * maxCX).toFixed(1)}" stroke="#0F172A" stroke-width="1.7"/>
              ${cal.rawConc >= 0 && cal.netAbsorbance >= 0 ? `<line x1="${cpL}" y1="${cyF(cal.netAbsorbance).toFixed(1)}" x2="${cxF(cal.rawConc).toFixed(1)}" y2="${cyF(cal.netAbsorbance).toFixed(1)}" stroke="#059669" stroke-width="1.1" stroke-dasharray="4,3"/><line x1="${cxF(cal.rawConc).toFixed(1)}" y1="${cyF(cal.netAbsorbance).toFixed(1)}" x2="${cxF(cal.rawConc).toFixed(1)}" y2="${cpB}" stroke="#059669" stroke-width="1.1" stroke-dasharray="4,3"/><polygon points="${cxF(cal.rawConc).toFixed(1)},${(cyF(cal.netAbsorbance) - 5).toFixed(1)} ${(cxF(cal.rawConc) + 5).toFixed(1)},${cyF(cal.netAbsorbance).toFixed(1)} ${cxF(cal.rawConc).toFixed(1)},${(cyF(cal.netAbsorbance) + 5).toFixed(1)} ${(cxF(cal.rawConc) - 5).toFixed(1)},${cyF(cal.netAbsorbance).toFixed(1)}" fill="#10B981" stroke="#064E3B" stroke-width="1.1"/>` : ''}
              ${cal.residuals.map((r) => `<circle cx="${cxF(r.conc).toFixed(1)}" cy="${cyF(r.netAbs).toFixed(1)}" r="3.6" fill="#FFFFFF" stroke="#0284C7" stroke-width="1.8"/>`).join('')}
              <text x="${cpL + cpW - 6}" y="${cpB - 6}" text-anchor="end" font-size="7.5" font-weight="bold" fill="#059669">CALIBRATED</text>
              <text x="${cpL + cpW / 2}" y="218" text-anchor="middle" font-size="9.5" font-weight="bold" fill="#0F172A">Concentration (${esc(m9.calibration.concUnit)})</text>
              <text transform="translate(14 ${cpT + cpH / 2}) rotate(-90)" text-anchor="middle" font-size="9.5" font-weight="bold" fill="#0F172A">Blank-Corrected Absorbance (AU)</text>
            </svg>`;

            const residRowsHtml = cal.residuals
              .map((r) => {
                const flagged = Math.abs(r.zResidual) > 2.5;
                return `<tr><td><strong>${esc(r.id)}</strong></td><td style="text-align:right;">${r.conc.toFixed(2)}</td><td style="text-align:right;">${r.rawAbs.toFixed(4)}</td><td style="text-align:right;">${r.netAbs.toFixed(4)}</td><td style="text-align:right;">${r.predicted.toFixed(4)}</td><td style="text-align:right;">${r.residual >= 0 ? '+' : ''}${r.residual.toFixed(5)}</td><td style="text-align:right;">${r.zResidual >= 0 ? '+' : ''}${r.zResidual.toFixed(2)}</td><td><strong>${flagged ? 'OUTLIER?' : 'OK'}</strong></td></tr>`;
              })
              .join('');

            return `<div class="m2-subhead">4A. Module 9 &mdash; UV-Vis Spectrophotometry &amp; Beer&ndash;Lambert Calibration</div>
              <p><strong>Section 1 &mdash; Predictive / Pre-Benchwork Triage [ESTIMATED / SIMULATED]:</strong> Chromophore-based pre-experimental triage was conducted for <em>${esc(m9.predictive.sampleName)}</em> (MW = ${m9.predictive.mw.toFixed(2)} g/mol${m9.predictive.molecularFormula ? `; formula ${esc(m9.predictive.molecularFormula)}` : ''}) in <strong>${esc(solv.label)}</strong> (UV cutoff: ${solv.uvCutoffNm} nm; pH ${m9.predictive.ph.toFixed(1)}; optical pathlength <em>b</em> = ${m9.predictive.pathlengthCm} cm) at a nominal concentration of ${m9.predictive.concentration} ${esc(m9.predictive.concUnit)}. Using <em>${esc(pred.method)}</em>, the predicted absorption maximum was <strong>&lambda;<sub>max</sub> &approx; ${pred.estimatedLambdaMaxNm} nm</strong> with an estimated molar absorptivity of <strong>&epsilon; &approx; ${pred.estimatedEpsilon.toLocaleString()} L&middot;mol<sup>&minus;1</sup>&middot;cm<sup>&minus;1</sup></strong> (A<sup>1%</sup><sub>1cm</sub> &approx; ${pred.estimatedA1Pct1Cm}), yielding an approximate absorbance of <strong>A<sub>est</sub> &approx; ${pred.estimatedAbsorbance.toFixed(4)} AU</strong> (<em>${esc(pred.beerLambertWindow)}</em>). <em>Note: Predictive values serve solely for experimental triage and do not substitute for wet-lab calibration standards.</em></p>
              <p><code>canonical_smiles: ${esc(m9.predictive.canonicalSmiles)}</code></p>
              ${predSvg}
              <p><strong>Section 2 &mdash; Quantitative Wet-Lab Calibration [CALIBRATED]:</strong> Experimental quantification of <em>${esc(m9.calibration.sampleLabel)}</em> at <strong>&lambda; = ${m9.calibration.wavelengthNm} nm</strong> (<em>b</em> = ${m9.calibration.pathlengthCm} cm; blank A<sub>blank</sub> = ${m9.calibration.blankAbsorbance.toFixed(4)} AU; dilution factor DF = ${m9.calibration.dilutionFactor}&times;) was evaluated via ordinary least-squares (OLS) regression across <strong>n = ${cal.residuals.length}</strong> calibration standards. The resulting linear model, <code>A<sub>net</sub> = ${cal.slope.toFixed(6)}&middot;C ${cal.intercept >= 0 ? '+' : '&minus;'} ${Math.abs(cal.intercept).toFixed(6)}</code>, demonstrated a coefficient of determination of <strong>R&sup2; = ${cal.r2.toFixed(5)}</strong> (Adjusted R&sup2; = ${cal.adjR2.toFixed(5)}; S<sub>y</sub> = ${cal.seY.toFixed(5)} AU), yielding an assessment of <strong>${esc(cal.linearityStatus)}</strong> against ICH Q2(R1) linearity criteria. Derived intrinsic optical constants were <strong>&epsilon;<sub>true</sub> = ${cal.trueEpsilon.toLocaleString()} L&middot;mol<sup>&minus;1</sup>&middot;cm<sup>&minus;1</sup></strong> and <strong>A<sup>1%</sup><sub>1cm</sub> = ${cal.trueA1Pct1Cm.toFixed(2)}</strong>. Per ICH Q2(R1) (3.3&middot;S<sub>y</sub>/m and 10&middot;S<sub>y</sub>/m), the Limit of Detection (LOD) and Limit of Quantification (LOQ) were <strong>${cal.lod.toFixed(4)}</strong> and <strong>${cal.loq.toFixed(4)} ${esc(m9.calibration.concUnit)}</strong>, respectively. From the blank-corrected sample reading (A<sub>net</sub> = <strong>${cal.netAbsorbance.toFixed(5)} AU</strong>), the interpolated in-cuvette concentration was <strong>${cal.rawConc.toFixed(4)} ${esc(m9.calibration.concUnit)}</strong>, corresponding to a dilution-adjusted stock concentration of <strong>${cal.dfAdjustedConc.toFixed(4)} ${esc(m9.calibration.concUnit)}</strong> (${esc(cal.rangeNote)}).</p>
              ${calSvg}
              <table>
                <thead><tr><th>Standard</th><th>Conc (${esc(m9.calibration.concUnit)})</th><th>Raw A (AU)</th><th>Net A (AU)</th><th>Predicted &ycirc;</th><th>Residual (e)</th><th>z-Residual</th><th>Status</th></tr></thead>
                <tbody>${residRowsHtml}</tbody>
              </table>`;
          })()
        : calStd.length >= 2
          ? `<p>Ordinary least-squares (OLS) spectrophotometric calibration produced the regression equation <code>A = ${fit.slope.toFixed(5)}C ${fit.intercept >= 0 ? '+' : '-'} ${Math.abs(fit.intercept).toFixed(5)}</code> with a coefficient of determination of <strong>R&sup2; = ${fit.r2.toFixed(5)}</strong> (Adjusted R&sup2; = ${fit.adjR2.toFixed(5)}), satisfying the ICH Q2(R1) linearity gate (${fit.r2 >= 0.995 ? 'PASS &ge; 0.995' : 'REVIEW &lt; 0.995'}). The calculated Limit of Detection (LOD) and Limit of Quantification (LOQ) were <strong>${fit.lod.toFixed(3)}</strong> and <strong>${fit.loq.toFixed(3)}</strong> concentration units, respectively.</p>`
          : `<p>Calibration standards have not yet been entered for this experiment.</p>`
    }
    ${
      ledger.module10_assessment
        ? (() => {
            const m10 = ledger.module10_assessment!;
            const pred = runPredictiveNmr(m10.predictive);
            const solv = getNmrSolvent(m10.wetlabSolventId);
            const filtered = m10.measuredPeaks.filter((p) => p.nucleus === m10.wetlabNucleus);
            const assigned = analyzeMeasuredPeaks(filtered, m10.wetlabSolventId);
            const qres = calculateQnmr(m10.qnmr);
            const cmp = comparePredictedVsMeasured(
              m10.wetlabNucleus === '1H' ? pred.peaks1H : pred.peaks13C,
              assigned,
              m10.wetlabNucleus,
              m10.wetlabSolventId,
              pred.method
            );
            const maxPpm = m10.wetlabNucleus === '1H' ? Math.max(12, Math.ceil(Math.max(...assigned.map((p) => p.deltaPpm), 11) + 0.5)) : 220;
            const trace = buildLorentzianSpectrum(
              assigned.map((p) => ({ ppm: p.deltaPpm, intensity: p.integration || 1, multiplicity: p.multiplicity, jHz: p.jHz })),
              m10.wetlabNucleus,
              maxPpm,
              320
            );
            const npL = 28, npT = 22, npW = 434, npH = 148, npB = npT + npH, nBase = npB - 12;
            const nx = (ppm: number) => npL + ((maxPpm - Math.min(maxPpm, Math.max(0, ppm))) / maxPpm) * npW;
            const nPath = trace.map((pt, i) => `${i === 0 ? 'M' : 'L'} ${nx(pt.ppm).toFixed(1)} ${(nBase - pt.y * (npH - 34)).toFixed(1)}`).join(' ');
            const nmrSvg = assigned.length
              ? `<svg viewBox="0 0 480 202" style="width:100%;max-width:640px;height:auto;border:1px solid #cbd5e1;border-radius:6px;background:#fff;margin:8px 0;">
                  <rect x="0" y="0" width="480" height="202" fill="#FFFFFF"/>
                  <text x="245" y="15" text-anchor="middle" font-size="10" font-weight="bold" fill="#0F172A">Measured ${esc(m10.wetlabNucleus)} NMR Lorentzian Trace (${esc(solv.formula)})</text>
                  <rect x="${npL}" y="${npT}" width="${npW}" height="${npH}" fill="#FFFFFF" stroke="#0F172A" stroke-width="1.1"/>
                  <line x1="${npL}" y1="${nBase}" x2="${npL + npW}" y2="${nBase}" stroke="#CBD5E1" stroke-width="0.9"/>
                  <path d="${nPath}" fill="none" stroke="#047857" stroke-width="1.5"/>
                  ${Array.from({ length: 6 }, (_, i) => Math.round((maxPpm * i) / 5)).map((t) => `<text x="${nx(t).toFixed(1)}" y="${npB + 12}" text-anchor="middle" font-size="8.2" fill="#0F172A">${t}</text>`).join('')}
                  <text x="${npL + npW / 2}" y="194" text-anchor="middle" font-size="9" font-weight="bold" fill="#0F172A">Chemical Shift &delta; (ppm) &mdash; Downfield &larr; &rarr; Upfield</text>
                </svg>`
              : '';
            const rows = assigned
              .map(
                (p) =>
                  `<tr><td style="text-align:right;"><strong>${p.deltaPpm.toFixed(2)}</strong></td><td style="text-align:right;">${p.integration.toFixed(2)}</td><td><strong>${esc(p.flag)}</strong></td><td>${esc(p.probableAssignment)}</td></tr>`
              )
              .join('');
            return `<div class="m2-subhead">4B. Module 10 &mdash; &sup1;H / &sup1;&sup3;C NMR &amp; qNMR Purity Analysis</div>
              <p><strong>Predictive Triage [ESTIMATED / SIMULATED]:</strong> Chemical-shift estimation for <em>${esc(m10.predictive.sampleName)}</em> (${esc(pred.method)}) in ${esc(getNmrSolvent(m10.predictive.solventId).label)} identified <strong>${pred.peaks1H.length}</strong> &sup1;H and <strong>${pred.peaks13C.length}</strong> &sup1;&sup3;C candidate resonance(s). ${esc(pred.uncertaintyNote)}</p>
              <p><strong>Wet-Lab Analysis [MEASURED / ANALYZED]:</strong> ${assigned.length} measured ${esc(m10.wetlabNucleus)} peak(s) in <strong>${esc(solv.label)}</strong> were screened against Fulmer et al. (2010) residual solvent, H<sub>2</sub>O/HOD, and grease reference shifts. <strong>Structure Check:</strong> ${esc(cmp.plainEnglishSummary)} ${qres.valid ? `USP &lang;761&rang; qNMR internal-standard assay yielded a purity of <strong>${qres.purityPct.toFixed(2)}% w/w</strong> (${qres.mgAnalyteFound.toFixed(3)} mg active per ${m10.qnmr.analyteMassMg.toFixed(3)} mg sample; molar ratio n<sub>x</sub>/n<sub>s</sub> = ${qres.molarRatio.toFixed(4)}; status: <strong>${esc(qres.status)}</strong>).` : ''}</p>
              ${nmrSvg}
              ${rows ? `<table><thead><tr><th>&delta; (ppm)</th><th>Integration</th><th>Flag</th><th>Probable Assignment</th></tr></thead><tbody>${rows}</tbody></table>` : ''}`;
          })()
        : ''
    }
    ${
      pStats.count > 0
        ? `<p>Particle-size distribution analysis (n = ${pStats.count}) yielded a mean diameter of <strong>${pStats.mean.toFixed(1)} nm</strong> (SD = ${pStats.sd.toFixed(1)} nm), with percentile values of D<sub>10</sub> = ${pStats.d10.toFixed(1)} nm, D<sub>50</sub> = ${pStats.d50.toFixed(1)} nm, and D<sub>90</sub> = ${pStats.d90.toFixed(1)} nm (Span = ${pStats.span.toFixed(3)}; PDI &approx; <strong>${pStats.pdi.toFixed(3)}</strong>).</p>`
        : ''
    }
    ${
      ledger.module11_assessment
        ? (() => {
            const m11 = ledger.module11_assessment!;
            const pred = runPredictiveFtir(m11.predictive);
            const activePts = m11.csvPoints.length ? m11.csvPoints : pred.spectrum;
            const yMode = m11.csvPoints.length ? m11.csvYMode : m11.predictive.yMode;
            const det = detectFtirPeaks(activePts, yMode, m11.minProminence);
            const cmp = compareFtirBands(pred.bands, det, 45);
            const fl = 46, ft = 22, fw = 418, fh = 152, fb = ft + fh;
            const fx = (wn: number) => fl + ((4000 - Math.min(4000, Math.max(400, wn))) / 3600) * fw;
            const fMaxY = yMode === 'transmittance' ? 105 : Math.max(0.5, Math.max(...activePts.map((p) => p.y), 1) * 1.15);
            const fy = (y: number) => fb - (Math.min(fMaxY, Math.max(0, y)) / fMaxY) * fh;
            const fPath = [...activePts].sort((a, b) => b.wn - a.wn).map((p, i) => `${i === 0 ? 'M' : 'L'} ${fx(p.wn).toFixed(1)} ${fy(p.y).toFixed(1)}`).join(' ');
            const ftirSvg = `<svg viewBox="0 0 480 206" style="width:100%;max-width:640px;height:auto;border:1px solid #cbd5e1;border-radius:6px;background:#fff;margin:8px 0;">
              <rect x="0" y="0" width="480" height="206" fill="#FFFFFF"/>
              <text x="255" y="15" text-anchor="middle" font-size="10" font-weight="bold" fill="#0F172A">${esc(m11.predictive.sampleName)} — FTIR Spectrum (4000–400 cm⁻¹)</text>
              ${pred.bands.slice(0, 12).map((b) => `<rect x="${(fx(b.wavenumber) - 4).toFixed(1)}" y="${ft}" width="8" height="${fh}" fill="${b.color}" opacity="0.12"/>`).join('')}
              <rect x="${fl}" y="${ft}" width="${fw}" height="${fh}" fill="none" stroke="#0F172A" stroke-width="1.1"/>
              ${[4000, 3500, 3000, 2500, 2000, 1500, 1000, 500].map((xt) => `<text x="${fx(xt).toFixed(1)}" y="${fb + 12}" text-anchor="middle" font-size="8" fill="#0F172A">${xt}</text>`).join('')}
              <path d="${fPath}" fill="none" stroke="#047857" stroke-width="1.5"/>
              <text x="${fl + fw / 2}" y="198" text-anchor="middle" font-size="9" font-weight="bold" fill="#0F172A">Wavenumber (cm⁻¹)</text>
              <text transform="translate(14 ${ft + fh / 2}) rotate(-90)" text-anchor="middle" font-size="9" font-weight="bold" fill="#0F172A">${yMode === 'transmittance' ? '%T' : 'Abs'}</text>
            </svg>`;
            const bandRows = pred.bands
              .map(
                (b) =>
                  `<tr><td style="text-align:right;"><strong>${b.wavenumber}</strong></td><td>${esc(b.intensity)}</td><td>${esc(b.group)}</td><td>${esc(b.vibrationType)}</td><td>${esc(b.behavior)}</td></tr>`
              )
              .join('');
            return `<div class="m2-subhead">4C. Module 11 &mdash; FTIR Vibrational Spectroscopy &amp; Functional-Group Analysis</div>
              <p><strong>Predictive FTIR [ESTIMATED / SIMULATED]:</strong> ${esc(pred.summary)} (${esc(pred.method)}). ${esc(pred.uncertaintyNote)}</p>
              <p><strong>Measured / Match Assessment:</strong> ${esc(cmp.summary)}${m11.imagePoints.length ? ` Vision-ML image digitization extracted <strong>${m11.imagePoints.length}</strong> curve points from <em>${esc(m11.imageConfig?.fileName || 'uploaded image')}</em>.` : ''}</p>
              ${ftirSvg}
              <table><thead><tr><th>cm<sup>&minus;1</sup></th><th>Int.</th><th>Functional Group</th><th>Vibration</th><th>Behavior</th></tr></thead><tbody>${bandRows}</tbody></table>`;
          })()
        : ftirPeaks.length > 0
          ? `<p>FTIR spectral inspection detected <strong>${ftirPeaks.length}</strong> prominent transmittance minima at ${ftirPeaks.slice(0, 6).map((p) => `${p.x} cm<sup>&minus;1</sup>`).join(', ')} (functional-group assignments are heuristic and should be confirmed against pharmacopeial reference spectra).</p>`
          : ''
    }
    ${
      ledger.module12_assessment
        ? (() => {
            const m12 = ledger.module12_assessment!;
            const dPred = runPredictiveDsc(m12.predictive);
            const dMeas = detectDscEvents(
              m12.csvPoints,
              m12.csvConvention,
              m12.minProminence,
              m12.predictive.heatingRateCMin
            );
            const dMatch = compareDscEvents(dPred.events, dMeas, 12);
            const dHits = searchDscLibrary(m12.csvPoints, m12.csvConvention, 3);
            const W = 680;
            const H = 175;
            const pL = 52;
            const pR = 16;
            const pT = 22;
            const pB = 28;
            const pw = W - pL - pR;
            const ph = H - pT - pB;
            const tVals = dPred.curve.map((p) => p.tempC);
            const tMin = tVals.length ? Math.min(...tVals) : 25;
            const tMax = tVals.length ? Math.max(...tVals) : 350;
            const yVals = dPred.curve.map((p) => p.heatFlow);
            const yMin = yVals.length ? Math.min(...yVals, -0.5) - 0.3 : -3;
            const yMax = yVals.length ? Math.max(...yVals, 0.5) + 0.3 : 3;
            const xF = (t: number) => pL + ((t - tMin) / Math.max(10, tMax - tMin)) * pw;
            const yF = (y: number) => pT + ph - ((y - yMin) / Math.max(0.2, yMax - yMin)) * ph;
            const pathD = dPred.curve
              .map((p, i) => `${i === 0 ? 'M' : 'L'}${xF(p.tempC).toFixed(1)},${yF(p.heatFlow).toFixed(1)}`)
              .join(' ');
            const dRows = dPred.events
              .map(
                (e) =>
                  `<tr><td><strong>${esc(e.eventType)}</strong></td><td>${e.onsetC}</td><td><strong>${e.peakC}</strong></td><td>${e.endsetC}</td><td>${e.enthalpyJg}</td><td>${esc(e.behavior)}</td></tr>`
              )
              .join('');
            const hqiNote = dHits.length
              ? `Top HQI library match: <strong>${esc(dHits[0].name)}</strong> (${dHits[0].hqi}/1000, ${esc(dHits[0].tier)}).`
              : '';
            return `<h3>4D. Module 12 &mdash; Differential Scanning Calorimetry (DSC)</h3>
              <p>${esc(dPred.summary)} ${dMeas.length ? `Uploaded trace (<em>${esc(m12.csvFileName)}</em>): ${esc(dMatch.summary)}` : ''} ${hqiNote}</p>
              <svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;border:1px solid #cbd5e1;background:#ffffff;margin:6px 0;">
                <rect x="0" y="0" width="${W}" height="${H}" fill="#ffffff"/>
                <text x="${pL}" y="14" font-size="10" font-weight="700" fill="#0f172a">Predicted DSC Thermogram (${esc(m12.predictive.sampleName)}, ${m12.predictive.heatingRateCMin} &deg;C/min, ${m12.predictive.convention === 'endo_down' ? 'Endo &darr;' : 'Endo &uarr;'})</text>
                <rect x="${pL}" y="${pT}" width="${pw}" height="${ph}" fill="none" stroke="#cbd5e1"/>
                <line x1="${pL}" y1="${yF(0).toFixed(1)}" x2="${W - pR}" y2="${yF(0).toFixed(1)}" stroke="#cbd5e1" stroke-dasharray="3,3"/>
                <path d="${pathD}" fill="none" stroke="#dc2626" stroke-width="1.8"/>
                <text x="${pL + pw / 2}" y="${H - 6}" text-anchor="middle" font-size="9" fill="#0f172a">Temperature (&deg;C)</text>
              </svg>
              <table>
                <thead><tr><th>Event</th><th>Onset (&deg;C)</th><th>Peak (&deg;C)</th><th>Endset (&deg;C)</th><th>&Delta;H (J/g)</th><th>Thermal Behavior</th></tr></thead>
                <tbody>${dRows}</tbody>
              </table>`;
          })()
        : dscPeaks.length > 0
        ? `<p>DSC thermal profiling identified <strong>${dscPeaks.length}</strong> endothermic transition peak(s) at ${dscPeaks.map((p) => `${p.x} &deg;C`).join(', ')}.</p>`
        : ''
    }

    ${
      ledger.module13_assessment
        ? (() => {
            const m13 = ledger.module13_assessment!;
            const res = runModule13Pipeline(m13, 'MAIN');
            const W = 680;
            const H = 165;
            const pL = 52;
            const pR = 16;
            const pT = 22;
            const pB = 28;
            const pw = W - pL - pR;
            const ph = H - pT - pB;
            const peak = Math.max(1e-6, ...res.pbmVolume, ...res.pbmIntensity);
            const xF = (nm: number) => pL + (Math.max(0, Math.min(6, Math.log10(Math.max(1, nm)))) / 6) * pw;
            const yF = (v: number) => pT + ph - (v / (peak * 1.12)) * ph;
            const vPath = res.pbmVolume.map((v, i) => `${i === 0 ? 'M' : 'L'}${xF(res.spineCentersNm[i]).toFixed(1)},${yF(v).toFixed(1)}`).join(' ');
            const iPath = res.pbmIntensity.map((v, i) => `${i === 0 ? 'M' : 'L'}${xF(res.spineCentersNm[i]).toFixed(1)},${yF(v).toFixed(1)}`).join(' ');
            const rows = [
              { n: 'PBM Number (q₀)', m: res.pbmMetricsNum },
              { n: 'PBM Volume (q₃)', m: res.pbmMetricsVol },
              { n: 'PBM Intensity (Mie)', m: res.pbmMetricsInt },
              ...(res.ldMetrics ? [{ n: 'Laser Diffraction (Vol)', m: res.ldMetrics }] : []),
            ]
              .map(
                (r) =>
                  `<tr><td><strong>${esc(r.n)}</strong></td><td>${r.m.d10Nm}</td><td><strong>${r.m.d50Nm}</strong></td><td>${r.m.d90Nm}</td><td>${r.m.span}</td><td>${r.m.d32Nm}</td><td>${r.m.pdi}</td></tr>`
              )
              .join('');
            return `<h3>4E. Module 13 &mdash; Particle Size, Morphology &amp; Particulate CQAs</h3>
              <p>${esc(res.summary)} Gates: <code>${esc(res.activeGates.join(', '))}</code>. Stokes settling (D50): <strong>${res.couplings.stokesD50UmS} &mu;m/s</strong>; Carr's Index: <strong>${res.couplings.carrIndex}%</strong> (${esc(res.couplings.flowabilityGrade)}).</p>
              <svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;border:1px solid #cbd5e1;background:#ffffff;margin:6px 0;">
                <rect x="0" y="0" width="${W}" height="${H}" fill="#ffffff"/>
                <text x="${pL}" y="14" font-size="10" font-weight="700" fill="#0f172a">Canonical Log-Spine PSD (${esc(res.provenanceHash)} &middot; ${esc(res.primaryGate)})</text>
                <rect x="${pL}" y="${pT}" width="${pw}" height="${ph}" fill="none" stroke="#cbd5e1"/>
                <path d="${vPath}" fill="none" stroke="#0f172a" stroke-width="1.8"/>
                <path d="${iPath}" fill="none" stroke="#dc2626" stroke-width="1.5" stroke-dasharray="4,2"/>
                <text x="${pL + pw / 2}" y="${H - 6}" text-anchor="middle" font-size="9" fill="#0f172a">Log Diameter (1 nm &rarr; 1 mm)</text>
              </svg>
              <table>
                <thead><tr><th>Basis / Source</th><th>D10 (nm)</th><th>D50 (nm)</th><th>D90 (nm)</th><th>Span</th><th>D[3,2] (nm)</th><th>PDI</th></tr></thead>
                <tbody>${rows}</tbody>
              </table>`;
          })()
        : ''
    }

    ${
      ledger.module14_assessment
        ? (() => {
            const m14 = ledger.module14_assessment!;
            const res = calculateDisintegrationMetrics(m14.formulation, {
              actualDT: m14.actualDT,
              assayConfirmed: m14.assayConfirmed,
            });
            return `<h3>4F. Module 14 &mdash; DisintegRx Virtual Disintegration Lab</h3>
              <p><strong>${esc(m14.formulation.name)}</strong> (${esc(m14.formulation.dosageForm)}, ${esc(m14.formulation.bufferType)}): Predicted DT = <strong>${res.predictedDT} s</strong> vs USP &lang;701&rang; limit &le; ${res.uspLimitSec} s (<strong>${res.uspPass ? 'PASS' : 'FAIL'}</strong>). Gates: <code>${esc(res.activeGates.join(', '))}</code> &middot; Hash: <code>${esc(res.provenanceHash)}</code>.</p>
              <table>
                <thead><tr><th>Metric</th><th>Value</th><th>Notes</th></tr></thead>
                <tbody>
                  <tr><td>Swelling Stress / Bond Ratio</td><td>${res.swellingStress} MPa / <strong>${res.bondStrengthRatio}</strong></td><td>&ge; 1.0 enables rapid rupture</td></tr>
                  <tr><td>Pore Stability / Porosity</td><td>${res.poreStabilityIndex} / ${m14.formulation.porosity}%</td><td>Particle D50 = ${m14.formulation.particleSize} &mu;m</td></tr>
                  <tr><td>Superdisintegrant / Aging Drift</td><td>${res.superdisintegrantPct}% / +${res.agingDrift} s</td><td>${esc(res.conclusion)}</td></tr>
                </tbody>
              </table>`;
          })()
        : ''
    }

    ${
      ledger.module15_assessment
        ? (() => {
            const m15 = runM15BridgeSimulation(ledger.module15_assessment!.params);
            return `<h3>4G. Module 15 &mdash; Disintegration &rarr; Dissolution Bridge</h3>
              <p>${esc(m15.summary)} Gates: <code>${esc(m15.activeGates.join(', '))}</code> &middot; Hash: <code>${esc(m15.provenanceHash)}</code>.</p>`;
          })()
        : ''
    }
    ${
      ledger.module16_assessment
        ? (() => {
            const m16 = analyzeModule16Dissolution(ledger.module16_assessment!);
            const rows = [...m16.models]
              .sort((x, y) => y.r2 - x.r2)
              .map((m) => `<tr><td><strong>${esc(m.name)}</strong></td><td>${m.r2.toFixed(4)}</td><td>${m.rmse.toFixed(2)}</td><td>${esc(m.paramLabel)}</td><td>${esc(m.mechanism)}</td></tr>`)
              .join('');
            return `<h3>4H. Module 16 &mdash; Dissolution Kinetics &amp; FDA f<sub>1</sub>/f<sub>2</sub></h3>
              <p>${esc(m16.summary)} DE<sub>test</sub>=${m16.deTestPct}%, MDT=${m16.mdtTestMin} min. Hash: <code>${esc(m16.provenanceHash)}</code>.</p>
              <table>
                <thead><tr><th>Model</th><th>R&sup2;</th><th>RMSE</th><th>Parameters</th><th>Mechanism</th></tr></thead>
                <tbody>${rows}</tbody>
              </table>`;
          })()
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
  @page { margin: 12mm 13mm; }
  body { font-family: Georgia, "Times New Roman", serif; color: #0f172a; line-height: 1.48; margin: 0; padding: 18px 24px; background: #ffffff; }
  .print-toolbar { display: flex; justify-content: flex-end; gap: 10px; margin-bottom: 12px; padding-bottom: 8px; border-bottom: 1px dashed #cbd5e1; font-family: Arial, sans-serif; }
  .print-btn { background: #ea580c; color: #fff; border: none; padding: 8px 16px; border-radius: 6px; font-weight: 700; cursor: pointer; font-size: 13px; }
  .cover-banner { border-bottom: 2.5px solid #0f172a; padding-bottom: 10px; margin-bottom: 14px; }
  .cover-top { display: flex; align-items: center; gap: 18px; margin-bottom: 8px; }
  .brand-logo { height: 110px; width: auto; max-width: 150px; object-fit: contain; flex-shrink: 0; background: #ffffff; }
  .cover-title-wrap { flex: 1; min-width: 0; }
  .brand { font-family: Arial, sans-serif; font-size: 10.5px; letter-spacing: 1.4px; text-transform: uppercase; color: #ea580c; font-weight: 700; }
  h1 { font-size: 21px; margin: 3px 0 4px; color: #0f172a; line-height: 1.22; }
  .subtitle { font-size: 12px; color: #475569; margin: 0; }
  .meta-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 4px 18px; font-family: Arial, sans-serif; font-size: 10.5px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 5px; padding: 7px 11px; }
  .experiment-block { margin-bottom: 20px; page-break-inside: auto; break-inside: auto; }
  .exp-header { border-left: 4px solid #ea580c; padding-left: 10px; margin-bottom: 10px; }
  .exp-id { font-family: "Courier New", monospace; font-size: 10.5px; color: #ea580c; font-weight: 700; }
  h2 { font-size: 17px; margin: 1px 0 3px; color: #0f172a; }
  h3 { font-family: Arial, sans-serif; font-size: 11.5px; text-transform: uppercase; letter-spacing: 0.6px; color: #1e293b; border-bottom: 1px solid #cbd5e1; padding-bottom: 2px; margin-top: 12px; margin-bottom: 6px; page-break-after: avoid; break-after: avoid; }
  p, li { font-size: 11.5px; text-align: justify; margin: 4px 0; }
  .lead { font-style: italic; color: #334155; }
  .meta-line { font-family: Arial, sans-serif; font-size: 10.5px; color: #475569; }
  code { font-family: "Courier New", monospace; background: #f1f5f9; padding: 1px 4px; border-radius: 3px; font-size: 10.5px; }
  table { border-collapse: collapse; width: 100%; margin: 6px 0 10px; font-family: Arial, sans-serif; font-size: 10.5px; }
  th, td { border: 1px solid #cbd5e1; padding: 4px 6px; text-align: left; }
  th { background: #f1f5f9; font-weight: 700; color: #0f172a; }
  .muted { color: #64748b; }
  .signature-row { display: flex; justify-content: space-between; margin-top: 24px; padding-top: 10px; border-top: 1px solid #cbd5e1; font-family: Arial, sans-serif; font-size: 10.5px; color: #334155; page-break-inside: avoid; break-inside: avoid; }
  .page-break { page-break-before: always; }
  .m2-subhead { font-family: Arial, sans-serif; font-size: 10.5px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.5px; color: #0b2a30; background: #f1f5f9; border-left: 3px solid #ea580c; padding: 4px 7px; margin: 0 0 6px; }
  .m2-entity-dossier { border: 1px solid #cbd5e1; border-radius: 6px; padding: 8px 10px; margin: 10px 0; background: #ffffff; page-break-inside: avoid; break-inside: avoid; }
  .m2-dossier-top { display: flex; gap: 10px; align-items: stretch; margin-bottom: 6px; }
  .m2-structure-box { width: 225px; flex-shrink: 0; border: 1px solid #cbd5e1; border-radius: 4px; background: #ffffff; padding: 5px; display: flex; flex-direction: column; align-items: center; justify-content: space-between; }
  .m2-structure-svg svg { width: 100%; height: auto; max-height: 145px; display: block; }
  .m2-structure-cap { font-family: Arial, sans-serif; font-size: 8.5px; color: #475569; margin-top: 3px; text-align: center; border-top: 1px dashed #e2e8f0; padding-top: 2px; width: 100%; }
  .m2-identity-col { flex: 1; min-width: 0; }
  .m2-mini-title { font-family: Arial, sans-serif; font-size: 9px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.4px; color: #0b2a30; margin: 6px 0 2px; border-bottom: 1px solid #e2e8f0; padding-bottom: 2px; }
  .m2-small-p { font-size: 10px; margin: 3px 0; text-align: left; }
  .m2-small-list { font-size: 10px; margin: 2px 0 5px; padding-left: 16px; }
  .m2-small-list li { font-size: 10px; margin: 1.5px 0; text-align: left; }
  .m2-compact-table { font-size: 9px; margin: 3px 0 6px; }
  .m2-compact-table th, .m2-compact-table td { padding: 3px 4px; vertical-align: top; }
  .m2-kv-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 3px 14px; font-family: Arial, sans-serif; font-size: 10px; background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 4px; padding: 5px 8px; margin: 3px 0 5px; }
  .m2-badge { display: inline-block; font-family: Arial, sans-serif; font-size: 8px; font-weight: 700; padding: 1px 4px; border-radius: 3px; text-transform: uppercase; letter-spacing: 0.3px; vertical-align: middle; }
  .badge-pass { background: #dcfce7; color: #166534; border: 1px solid #86efac; }
  .badge-warn { background: #fef3c7; color: #92400e; border: 1px solid #fcd34d; }
  .badge-err { background: #fee2e2; color: #991b1b; border: 1px solid #fca5a5; }
  .badge-info { background: #e0f2fe; color: #075985; border: 1px solid #7dd3fc; }
  .wrap-code { word-break: break-all; white-space: pre-wrap; display: inline-block; max-width: 100%; font-size: 8.5px; }
  .m2-links a { color: #0369a1; text-decoration: none; font-weight: 600; }
  @media print { .print-toolbar { display: none; } body { padding: 0; } .brand-logo, .m2-subhead, .m2-badge { -webkit-print-color-adjust: exact; print-color-adjust: exact; } }
</style>
</head>
<body>
  <div class="print-toolbar">
    <button class="print-btn" onclick="window.print()">Print / Save as PDF</button>
  </div>
  <header class="cover-banner">
    <div class="cover-top">
      <img src="${esc(typeof window !== 'undefined' ? `${window.location.origin}/logo-19bench-pdf.png` : '/logo-19bench-pdf.png')}" alt="19Bench Logo" class="brand-logo" />
      <div class="cover-title-wrap">
        <div class="brand">19Bench &middot; Academic Formulation &amp; Analytical Result Report</div>
        <h1>${esc(docTitle)}</h1>
        <p class="subtitle">${esc(subtitle)}</p>
      </div>
    </div>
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

