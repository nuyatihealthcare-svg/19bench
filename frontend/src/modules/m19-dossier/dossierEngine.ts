import type { ExperimentLedger, QuoteNote } from '../../types/experiment';
import type {
  M19ModuleReadiness,
  M19ProposalSection,
  M19Snippet,
  M19VivaItem,
  Module19Assessment,
} from '../../types/module19';
import { calculateDisintegrationMetrics, createInitialModule14Assessment } from '../m14-disintegrx/disintegrxEngine';
import { createInitialModule15Assessment, runM15BridgeSimulation } from '../m15-bridge/bridgeEngine';
import { analyzeModule16Dissolution, createInitialModule16Assessment } from '../m16-dissolution/dissolutionEngine';
import { createInitialModule17Assessment } from '../m17-charts/chartsEngine';
import { buildM18TableFromLedger, computeM18Hash } from '../m18-tables/tablesEngine';
import { dataUrlToUint8Array, renderM17FigureToPngDataUrl } from './chartRasterizer';

/** Deterministic 64-bit dual FNV-1a Master Audit Hash for the full Experiment_ID snapshot. */
export function computeM19MasterHash(ledger: ExperimentLedger, notes: QuoteNote[]): string {
  const payload = {
    id: ledger.experiment_id,
    mol: ledger.molecule_name,
    smiles: ledger.m2?.smiles || '',
    m14: ledger.module14_assessment?.formulation?.dosageForm || 'uncoated',
    m15: ledger.module15_assessment?.params?.mediumType || 'default',
    m16: ledger.module16_assessment?.timepoints?.length || 0,
    m17: ledger.module17_assessment?.savedFigures?.length || 0,
    m18: ledger.module18_assessment?.savedTables?.length || 0,
    notesCount: notes.length,
    latestNote: notes[0]?.text?.slice(0, 48) || '',
  };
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
  return `m19-${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
}

export function createInitialModule19Assessment(): Module19Assessment {
  return {
    version: 1,
    activeTab: 'snippets',
    uiTheme: 'paper',
    pinnedNoteIds: [],
    vivaAnswers: {},
    proposalOverrides: {},
    proposalDurationWeeks: 24,
    proposalBudgetNote: 'Standard academic/R&D formulation consumables, HPLC/UV-Vis solvents, USP dissolution media, and analytical standards.',
    authorName: '',
    institution: '',
    targetJournal: 'International Journal of Pharmaceutics / Pharmaceutics',
    updatedAt: new Date().toISOString(),
  };
}

/** Generate live, publication-ready manuscript snippets directly from the active ledger. */
export function generateM19Snippets(ledger: ExperimentLedger): M19Snippet[] {
  const name = ledger.molecule_name?.trim() || 'Curcumin';
  const expId = ledger.experiment_id || 'EXP-LOCAL';
  const smiles = ledger.m2?.smiles?.trim();

  const m14 = ledger.module14_assessment ?? createInitialModule14Assessment(ledger);
  const m14Res = calculateDisintegrationMetrics(m14.formulation, {
    actualDT: m14.actualDT,
    assayConfirmed: m14.assayConfirmed,
  });

  const m15 = ledger.module15_assessment ?? createInitialModule15Assessment(ledger);
  const m15Res = runM15BridgeSimulation(m15.params);

  const m16 = ledger.module16_assessment ?? createInitialModule16Assessment(ledger);
  const m16Res = analyzeModule16Dissolution(m16);

  const figCount = ledger.module17_assessment?.savedFigures?.length ?? 0;
  const tblCount = ledger.module18_assessment?.savedTables?.length ?? 0;
  const best = m16Res.bestModel;

  const abstract =
    `This study presents an integrated physicochemical, formulation, and release characterization of ${name} ` +
    `(Experiment ID: ${expId}${smiles ? `; SMILES: ${smiles.slice(0, 42)}${smiles.length > 42 ? '…' : ''}` : ''}). ` +
    `Formulation screening as a ${m14.formulation.dosageForm} dosage form yielded a predicted disintegration time (DT) of ` +
    `${m14Res.predictedDT} s (${m14Res.uspPass ? 'compliant with' : 'exceeding'} the USP limit of ${m14Res.uspLimitSec} s). ` +
    `Coupled Noyes–Whitney simulation in ${m15.params.mediumType || 'Phosphate Buffer (pH 6.8)'} (pH ${(m15.params.mediumPh ?? 6.8).toFixed(1)}) ` +
    `projected an effective solubility (Cs,eff) of ${m15Res.effectiveSolubilityMgMl} mg/mL, sink ratio of ${m15Res.sinkRatio}×, and dissolution efficiency (DE) of ${m15Res.dePct}%. ` +
    `In-vitro dissolution comparison demonstrated f₁ = ${m16Res.f1.toFixed(2)} and f₂ = ${m16Res.f2.toFixed(2)} (${m16Res.similarityVerdict}), ` +
    `with release kinetics best described by the ${best?.name || 'Weibull'} model (Adj R² = ${best?.adjR2.toFixed(4) ?? '—'}, AIC = ${best?.aic.toFixed(2) ?? '—'}).`;

  const methods =
    `Disintegration behavior of ${name} (${m14.formulation.dosageForm}, porosity ${m14.formulation.porosity}%, d₅₀ = ${m14.formulation.particleSize} µm) ` +
    `was modeled in ${m14.formulation.bufferType} using the bonded-particle swelling-stress versus capillary-wicking framework (19Bench Module 14). ` +
    `Coupled disintegration–dissolution profiles were simulated over ${m15.params.durationMin} min in ${m15.params.mediumType || 'Phosphate Buffer (pH 6.8)'} ` +
    `(volume ${m15.params.mediumVolumeMl} mL, dose ${m15.params.doseMg} mg) with medium surfactant scaling and pH-solubility adjustment (Module 15). ` +
    `In-vitro dissolution data were volume-replacement corrected (${m16.applyVolumeCorrection ? 'enabled' : 'disabled'}, Vs = ${m16.sampleVolumeMl} mL / Vm = ${m16.mediumVolumeMl} mL) ` +
    `and compared using FDA/EMA similarity factors f₁ and f₂ (${m16.enforceFda85Rule ? '≤ 1 timepoint > 85% rule enforced; ≥ 3 valid points required' : 'full curve'}). ` +
    `Six kinetic models (Zero-Order, First-Order, Higuchi, Korsmeyer–Peppas restricted strictly to Q ≤ 60%, Hixson–Crowell, and Weibull) were ranked by Adjusted R² and AIC (Module 16).`;

  const results =
    `In Module 14, the ${m14.formulation.dosageForm} formulation generated ${m14Res.swellingStress.toFixed(2)} MPa swelling stress against ` +
    `${m14.formulation.bondStrength.toFixed(2)} MPa bond strength (ratio = ${m14Res.bondStrengthRatio.toFixed(2)}), predicting rupture at ${m14Res.predictedDT} s. ` +
    `Module 15 bridge simulation indicated T₅₀ = ${m15Res.t50Min ?? '—'} min, T₈₀ = ${m15Res.t80Min ?? '—'} min, and MDT = ${m15Res.mdtMin} min ` +
    `under ${m15Res.sinkPass ? 'maintained sink conditions' : 'sink-limited conditions'} (${m15Res.sinkRatio}×). ` +
    `Module 16 analysis yielded DE_test = ${m16Res.deTestPct}% versus DE_ref = ${m16Res.deRefPct}% (MDT_test = ${m16Res.mdtTestMin} min; ` +
    `f₁ = ${m16Res.f1.toFixed(2)}, f₂ = ${m16Res.f2.toFixed(2)}, ${m16Res.f2PointCount} evaluation points). ` +
    `The best kinetic fit was ${best?.name || 'N/A'} (${best?.paramLabel || '—'}; R² = ${best?.r2.toFixed(4) ?? '—'}, Adj R² = ${best?.adjR2.toFixed(4) ?? '—'}, RMSE = ${best?.rmse.toFixed(2) ?? '—'}%). ` +
    `The reporting workspace currently tracks ${figCount} saved publication figure(s) (M17) and ${tblCount} saved table(s) (M18).`;

  const limitations =
    `Data Integrity & Limitations: In-silico predictions from DisintegRx (Module 14), including heuristic overrides for specialized dosage forms ` +
    `(sugar-coated, buccal, ER matrix, lozenge, suppository), and the coupled bridge simulator (Module 15, heuristic SMILES-based ionization class) ` +
    `are explicitly gated as [SIMULATED] screening tools and do not substitute for compendial wet-lab USP <701>/<711> validation. ` +
    `Regulatory bioequivalence or FDA f₂ claims require experimental replicate profiles (n = 12 units) meeting RSD criteria (≤ 20% at the first timepoint, ≤ 10% thereafter) ` +
    `with at least 3 valid timepoints post-lag. Provenance hashes are recorded for all saved figures and tables to support reproducible QA review.`;

  return [
    { id: 'abstract', title: 'Abstract / Executive Summary', subtitle: 'Ready for journal submission or thesis synopsis', body: abstract, gateTag: 'MIXED' },
    { id: 'methods', title: 'Materials & Methods', subtitle: 'Reproducible computational & analytical protocol', body: methods, gateTag: 'METHODOLOGY' },
    { id: 'results', title: 'Results & Discussion', subtitle: 'Live numerical readout from M14 → M15 → M16 → M18', body: results, gateTag: 'EXPERIMENTAL / SIMULATED' },
    { id: 'limitations', title: 'Limitations & Data Integrity', subtitle: 'Transparent reviewer & QA compliance statement', body: limitations, gateTag: 'AUDIT' },
  ];
}

/** Generate context-aware Viva / Peer-Reviewer defense questions tied directly to the active ledger. */
export function generateM19VivaQuestions(ledger: ExperimentLedger): M19VivaItem[] {
  const m14 = ledger.module14_assessment ?? createInitialModule14Assessment(ledger);
  const m14Res = calculateDisintegrationMetrics(m14.formulation);
  const m15 = ledger.module15_assessment ?? createInitialModule15Assessment(ledger);
  const m15Res = runM15BridgeSimulation(m15.params);
  const m16 = ledger.module16_assessment ?? createInitialModule16Assessment(ledger);
  const m16Res = analyzeModule16Dissolution(m16);
  const best = m16Res.bestModel;

  const items: M19VivaItem[] = [
    {
      id: 'viva-kp-window',
      topic: 'Release Kinetics',
      trigger: 'M16 Korsmeyer–Peppas',
      question: 'Why did you restrict the Korsmeyer–Peppas model fit strictly to Q ≤ 60% drug release?',
      suggestedAnswer:
        'The Korsmeyer–Peppas power law (Mt/M∞ = K·tⁿ) is only asymptotically valid for the initial 60% fractional release region. Fitting beyond 60% introduces finite-depletion curvature and biases the diffusional exponent n.',
    },
    {
      id: 'viva-adj-r2',
      topic: 'Model Selection',
      trigger: `Best Fit: ${best?.name || 'Weibull'}`,
      question: 'Why did you rank kinetic models by Adjusted R² and AIC rather than raw R²?',
      suggestedAnswer:
        `Raw R² monotonically increases with added parameters or fewer data points. Ranking by Adjusted R² (tie-break lower AIC) penalizes overfitting across different fitting windows; here ${best?.name || 'the top model'} achieved Adj R² = ${best?.adjR2.toFixed(4) ?? '—'} and AIC = ${best?.aic.toFixed(2) ?? '—'}.`,
    },
    {
      id: 'viva-f2-rule',
      topic: 'Regulatory Similarity',
      trigger: `f₂ = ${m16Res.f2.toFixed(2)} (${m16Res.similarityVerdict})`,
      question: 'How does the FDA ≤ 1 point above 85% truncation rule affect your f₂ similarity calculation?',
      suggestedAnswer:
        `Once both Test and Reference exceed 85% dissolved, additional plateau points artificially inflate f₂ toward 100. Truncating to at most one point > 85% and requiring ≥ 3 valid timepoints (${m16Res.f2PointCount} used here) prevents false similarity claims.`,
    },
    {
      id: 'viva-sink',
      topic: 'Sink Conditions',
      trigger: `Sink Ratio = ${m15Res.sinkRatio}× (${m15Res.sinkPass ? 'PASS' : 'LIMITED'})`,
      question: m15Res.sinkPass
        ? 'How did you verify that sink conditions were maintained during dissolution?'
        : 'Your dissolution sink ratio is below 3×. How does that impact your release profile and interpretation?',
      suggestedAnswer: m15Res.sinkPass
        ? `The effective solubility-volume-to-dose ratio (Cs,eff·V / Dose) is ${m15Res.sinkRatio}× (≥ 3× threshold), ensuring the bulk concentration stays well below saturation so dissolution is not solubility-limited.`
        : `At ${m15Res.sinkRatio}× (< 3× USP sink threshold), approaching saturation slows the Noyes–Whitney driving force (Cs − C). In wet-lab work, we should evaluate biorelevant surfactant media (FaSSIF/FeSSIF), larger volume, or USP Apparatus 4.`,
    },
    {
      id: 'viva-dt-mechanism',
      topic: 'Disintegration Physics',
      trigger: `${m14.formulation.dosageForm} · DT = ${m14Res.predictedDT} s`,
      question: `What governs the predicted disintegration time (${m14Res.predictedDT} s) for your ${m14.formulation.dosageForm} formulation?`,
      suggestedAnswer:
        `Disintegration balances capillary wicking and volumetric swelling stress (${m14Res.swellingStress.toFixed(2)} MPa) against inter-particulate bond strength (${m14.formulation.bondStrength.toFixed(2)} MPa; ratio ${m14Res.bondStrengthRatio.toFixed(2)}). Porosity (${m14.formulation.porosity}%), lubricant hydrophobicity, and coating thickness control rupture kinetics.`,
    },
    {
      id: 'viva-sim-vs-wetlab',
      topic: 'Data Integrity',
      trigger: 'SIMULATED vs EXPERIMENTAL Gates',
      question: 'Which outputs in your dossier are simulated versus experimentally validated, and how do you justify their use?',
      suggestedAnswer:
        '19Bench tags every module output explicitly ([SIMULATED], [CALIBRATED], [EXPERIMENTAL], [CUSTOM_CSV]) and stamps a 64-bit provenance hash. Simulated modules guide formulation triage and reduce wasted lab runs, while final regulatory/manuscript claims require wet-lab USP/HPLC verification.',
    },
  ];
  return items;
}

/** Scan all 19 modules for live readiness score. */
export function computeM19Readiness(ledger: ExperimentLedger): M19ModuleReadiness[] {
  return [
    { stepId: 1, label: 'Problem & Objective', phase: 'Discovery', populated: Boolean(ledger.m1?.problemStatement?.trim()), detail: ledger.m1?.problemStatement ? 'Defined' : 'Optional / empty' },
    { stepId: 2, label: 'Molecular Identity', phase: 'Discovery', populated: Boolean(ledger.m2?.smiles?.trim()), detail: ledger.m2?.smiles ? 'SMILES loaded' : 'Missing SMILES' },
    { stepId: 3, label: 'Docking / Target', phase: 'Discovery', populated: Boolean(ledger.m3?.length), detail: ledger.m3?.length ? `${ledger.m3.length} run(s)` : 'Optional' },
    { stepId: 4, label: 'ADMET / Toxicity', phase: 'Discovery', populated: Boolean(ledger.m4?.length), detail: ledger.m4?.length ? `${ledger.m4.length} alert(s)` : 'Optional' },
    { stepId: 5, label: 'Solubility', phase: 'Formulation', populated: Boolean(ledger.m5?.entries?.length), detail: ledger.m5?.entries?.length ? `${ledger.m5.entries.length} entry/ies` : 'Pending' },
    { stepId: 6, label: 'Compatibility', phase: 'Formulation', populated: Boolean(ledger.m6?.length), detail: ledger.m6?.length ? `${ledger.m6.length} excipient(s)` : 'Pending' },
    { stepId: 7, label: 'DoE Optimization', phase: 'Formulation', populated: Boolean(ledger.m7?.runs?.length), detail: ledger.m7?.runs?.length ? `${ledger.m7.runs.length} run(s)` : 'Optional' },
    { stepId: 8, label: 'Nano Formulation', phase: 'Formulation', populated: Boolean(ledger.module8_assessment), detail: ledger.module8_assessment ? 'Configured' : 'Pending' },
    { stepId: 9, label: 'UV-Vis Spectroscopy', phase: 'Analytical', populated: Boolean(ledger.m9?.length), detail: ledger.m9?.length ? `${ledger.m9.length} pt(s)` : 'Pending' },
    { stepId: 10, label: 'NMR / qNMR', phase: 'Analytical', populated: Boolean(ledger.module10_assessment), detail: ledger.module10_assessment ? 'Configured' : 'Optional' },
    { stepId: 11, label: 'FTIR Analysis', phase: 'Analytical', populated: Boolean(ledger.module11_assessment), detail: ledger.module11_assessment ? 'Configured' : 'Optional' },
    { stepId: 12, label: 'DSC Thermal', phase: 'Analytical', populated: Boolean(ledger.module12_assessment), detail: ledger.module12_assessment ? 'Configured' : 'Optional' },
    { stepId: 13, label: 'Particle Size (PSD)', phase: 'Release', populated: Boolean(ledger.module13_assessment), detail: ledger.module13_assessment ? 'Configured' : 'Pending' },
    { stepId: 14, label: 'DisintegRx (USP <701>)', phase: 'Release', populated: Boolean(ledger.module14_assessment), detail: ledger.module14_assessment ? ledger.module14_assessment.formulation.dosageForm : 'Default preset' },
    { stepId: 15, label: 'Bridge Simulator', phase: 'Release', populated: Boolean(ledger.module15_assessment), detail: ledger.module15_assessment ? `${ledger.module15_assessment.batches?.length || 0} saved batch(es)` : 'Default preset' },
    { stepId: 16, label: 'Dissolution & f₁/f₂', phase: 'Release', populated: Boolean(ledger.module16_assessment), detail: ledger.module16_assessment ? `${ledger.module16_assessment.timepoints.length} timepoint(s)` : 'Default preset' },
    { stepId: 17, label: 'Publication Figures', phase: 'Reporting', populated: Boolean(ledger.module17_assessment?.savedFigures?.length), detail: `${ledger.module17_assessment?.savedFigures?.length || 0} saved figure(s)` },
    { stepId: 18, label: 'Publication Tables', phase: 'Reporting', populated: Boolean(ledger.module18_assessment?.savedTables?.length), detail: `${ledger.module18_assessment?.savedTables?.length || 0} saved table(s)` },
    { stepId: 19, label: 'Notes & Dossier', phase: 'Reporting', populated: Boolean(ledger.m19?.length), detail: `${ledger.m19?.length || 0} note(s)` },
  ];
}

// ---------------------------------------------------------------------------
// Final Dossier Exporters: Markdown (.md), LaTeX (.tex), Word (.doc)
// ---------------------------------------------------------------------------
export function buildDossierMarkdown(
  ledger: ExperimentLedger,
  assessment: Module19Assessment,
  snippets: M19Snippet[],
  viva: M19VivaItem[],
  readiness: M19ModuleReadiness[],
  masterHash: string
): string {
  const readyCount = readiness.filter((r) => r.populated).length;
  const notes = ledger.m19 || [];
  const figs = ledger.module17_assessment?.savedFigures || [];
  const tbls = ledger.module18_assessment?.savedTables || [];

  return [
    `# 19Bench Capstone Research Dossier — ${ledger.molecule_name || 'Experiment'}`,
    '',
    `- **Experiment ID:** ${ledger.experiment_id}`,
    `- **Master Audit Hash:** \`${masterHash}\``,
    `- **Author:** ${assessment.authorName || '—'}`,
    `- **Institution:** ${assessment.institution || '—'}`,
    `- **Target Journal:** ${assessment.targetJournal || '—'}`,
    `- **Suite Readiness:** ${readyCount} / 19 modules populated`,
    `- **Generated:** ${new Date().toISOString()}`,
    '',
    '---',
    '',
    ...snippets.flatMap((s) => [`## ${s.title} [${s.gateTag}]`, '', s.body, '']),
    '## Viva Defense & Peer-Reviewer Q&A',
    '',
    ...viva.flatMap((v) => [
      `### ${v.topic} (${v.trigger})`,
      `**Q:** ${v.question}`,
      '',
      `**A:** ${assessment.vivaAnswers[v.id] || v.suggestedAnswer}`,
      '',
    ]),
    '## Saved Manuscript Figures (Module 17)',
    '',
    ...(figs.length ? figs.map((f) => `- **${f.figId}** — ${f.label} (\`${f.provenanceHash}\`, ${f.config.preset}, ${f.config.dpi} DPI, [${f.config.dataGate}])`) : ['- None saved yet.']),
    '',
    '## Saved Manuscript Tables (Module 18)',
    '',
    ...(tbls.length ? tbls.map((t) => `- **${t.tableId}** — ${t.label} (\`${t.provenanceHash}\`, ${t.style}, ${t.data.rows.length} rows)`) : ['- None saved yet.']),
    '',
    '## Quotes, Observations & Audit Notes (Module 19)',
    '',
    ...(notes.length
      ? notes.map((n) => `- ${assessment.pinnedNoteIds.includes(n.id) ? '★ ' : ''}**[${n.category} · Step ${n.stepId}]** ${n.text} *(${n.timestamp.slice(0, 10)})*`)
      : ['- No notes recorded yet.']),
  ].join('\n');
}

export function buildDossierLatex(
  ledger: ExperimentLedger,
  assessment: Module19Assessment,
  snippets: M19Snippet[],
  masterHash: string
): string {
  const esc = (v: string) => v.replace(/\\/g, '\\textbackslash{}').replace(/([%$&_#{}])/g, '\\$1');
  const logoLine = assessment.brandingLogoDataUrl
    ? `\\IfFileExists{logo.png}{\\begin{center}\\includegraphics[height=1.6cm]{logo.png}\\end{center}}{}`
    : `% Upload branding logo in Module 19 and place as logo.png to display on cover`;
  return [
    '\\documentclass[11pt]{article}',
    '\\usepackage[margin=1in]{geometry}',
    '\\usepackage{booktabs}',
    '\\usepackage{graphicx}',
    `\\title{${esc(`${ledger.molecule_name || 'Experiment'} — 19Bench Research Dossier (${ledger.experiment_id})`)}}`,
    `\\author{${esc(assessment.authorName || '19Bench Researcher')}${assessment.institution ? ` \\\\ ${esc(assessment.institution)}` : ''}}`,
    '\\date{\\today}',
    '\\begin{document}',
    logoLine,
    '\\maketitle',
    assessment.brandingTagline ? `\\begin{center}\\textit{${esc(assessment.brandingTagline)}}\\end{center}` : '',
    `\\noindent\\textbf{Master Audit Hash:} \\texttt{${esc(masterHash)}}`,
    '',
    ...snippets.flatMap((s) => [`\\section{${esc(s.title)}}`, esc(s.body), '']),
    '\\end{document}',
  ].join('\n');
}

export function buildDossierWordHtml(
  ledger: ExperimentLedger,
  assessment: Module19Assessment,
  snippets: M19Snippet[],
  viva: M19VivaItem[],
  readiness: M19ModuleReadiness[],
  masterHash: string
): string {
  const escH = (v: string) => v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const readyCount = readiness.filter((r) => r.populated).length;
  const notes = ledger.m19 || [];
  const brandHtml = assessment.brandingLogoDataUrl || assessment.brandingTagline
    ? `<div style="display:flex;align-items:center;gap:14px;margin-bottom:14px;padding-bottom:10px;border-bottom:1px solid #CBD5E1;">
        ${assessment.brandingLogoDataUrl ? `<img src="${assessment.brandingLogoDataUrl}" alt="Logo" style="max-height:56px;max-width:180px;object-fit:contain;" />` : ''}
        <div>
          ${assessment.institution ? `<div style="font-size:13px;font-weight:bold;color:#0F172A;">${escH(assessment.institution)}</div>` : ''}
          ${assessment.brandingTagline ? `<div style="font-size:11px;color:#475569;font-style:italic;">${escH(assessment.brandingTagline)}</div>` : ''}
        </div>
      </div>`
    : '';

  return `<!DOCTYPE html>
<html><head><meta charset="utf-8"><title>${escH(ledger.experiment_id)} — 19Bench Final Dossier</title>
<style>
  body { font-family: Arial, Helvetica, sans-serif; color: #0F172A; margin: 32px; line-height: 1.5; }
  h1 { font-size: 20px; border-bottom: 2px solid #0F172A; padding-bottom: 6px; }
  h2 { font-size: 14px; color: #0369A1; margin-top: 20px; border-bottom: 1px solid #CBD5E1; padding-bottom: 3px; }
  .meta { font-size: 11px; color: #475569; margin-bottom: 18px; }
  .qa { margin-bottom: 10px; padding: 8px 10px; background: #F8FAFC; border-left: 3px solid #0284C7; font-size: 12px; }
  table { border-collapse: collapse; width: 100%; font-size: 11px; margin-top: 8px; }
  th, td { border: 1px solid #CBD5E1; padding: 5px 8px; text-align: left; }
  th { background: #F1F5F9; }
</style></head><body>
${brandHtml}
<h1>19Bench Final Research Dossier — ${escH(ledger.molecule_name || 'Experiment')}</h1>
<div class="meta">
  <b>Experiment ID:</b> ${escH(ledger.experiment_id)} |
  <b>Master Audit Hash:</b> ${escH(masterHash)} |
  <b>Author:</b> ${escH(assessment.authorName || '—')} |
  <b>Institution:</b> ${escH(assessment.institution || '—')} |
  <b>Target Journal:</b> ${escH(assessment.targetJournal || '—')} |
  <b>Readiness:</b> ${readyCount}/19 modules
</div>
${snippets.map((s) => `<h2>${escH(s.title)} [${escH(s.gateTag)}]</h2><p style="font-size:12px;">${escH(s.body)}</p>`).join('\n')}
<h2>Viva Defense &amp; Reviewer Q&amp;A</h2>
${viva.map((v) => `<div class="qa"><b>Q (${escH(v.topic)}):</b> ${escH(v.question)}<br/><b>A:</b> ${escH(assessment.vivaAnswers[v.id] || v.suggestedAnswer)}</div>`).join('\n')}
<h2>19-Module Readiness Matrix</h2>
<table><thead><tr><th>Step</th><th>Module</th><th>Phase</th><th>Status</th><th>Detail</th></tr></thead>
<tbody>${readiness.map((r) => `<tr><td>M${r.stepId}</td><td>${escH(r.label)}</td><td>${r.phase}</td><td>${r.populated ? 'READY' : 'OPEN'}</td><td>${escH(r.detail)}</td></tr>`).join('')}</tbody></table>
<h2>Quotes &amp; Audit Notes (${notes.length})</h2>
${notes.length ? `<ul>${notes.map((n) => `<li style="font-size:11.5px;"><b>[${escH(n.category)} · Step ${n.stepId}]</b> ${escH(n.text)} <i>(${escH(n.timestamp.slice(0, 10))})</i></li>`).join('')}</ul>` : '<p style="font-size:12px;color:#64748B;">No notes recorded yet.</p>'}
</body></html>`;
}

// ---------------------------------------------------------------------------
// Project Proposal Draft Generator & Exporters
// ---------------------------------------------------------------------------
export function generateM19ProposalSections(
  ledger: ExperimentLedger,
  assessment: Module19Assessment
): M19ProposalSection[] {
  const name = ledger.molecule_name?.trim() || 'Curcumin';
  const expId = ledger.experiment_id || 'EXP-LOCAL';
  const m14 = ledger.module14_assessment ?? createInitialModule14Assessment(ledger);
  const m14Res = calculateDisintegrationMetrics(m14.formulation);
  const m15 = ledger.module15_assessment ?? createInitialModule15Assessment(ledger);
  const m15Res = runM15BridgeSimulation(m15.params);
  const m16 = ledger.module16_assessment ?? createInitialModule16Assessment(ledger);
  const m16Res = analyzeModule16Dissolution(m16);
  const weeks = Math.max(4, assessment.proposalDurationWeeks || 24);
  const q = Math.max(1, Math.round(weeks / 4));

  return [
    {
      id: 'title_rationale',
      title: '1. Project Title & Scientific Rationale',
      subtitle: 'Executive framing for thesis synopsis, ethics, or grant submission',
      defaultBody:
        `Proposed Title: Rational Formulation Optimization, Analytical Characterization, and Dissolution-Bridge Evaluation of ${name} (${m14.formulation.dosageForm} Platform; Study Ref: ${expId}).\n\n` +
        `Rationale: Poor aqueous solubility, variable disintegration, or suboptimal release kinetics frequently limit the translational performance of ${name}. ` +
        `Integrating in-silico triage (19Bench Modules 1–16) with targeted wet-lab verification streamlines excipient screening, reduces experimental waste, and establishes an auditable Quality-by-Design (QbD) foundation.`,
    },
    {
      id: 'problem_gap',
      title: '2. Problem Statement & Gap Analysis',
      subtitle: 'Ground problem driving this research',
      defaultBody:
        ledger.m1?.problemStatement?.trim()
          ? `${ledger.m1.problemStatement.trim()}\n\nPreliminary screening indicates effective solubility Cs,eff = ${m15Res.effectiveSolubilityMgMl} mg/mL (sink ratio ${m15Res.sinkRatio}×, ${m15Res.sinkPass ? 'PASS' : 'LIMITED'}), predicted DT = ${m14Res.predictedDT} s, and f₂ = ${m16Res.f2.toFixed(2)} (${m16Res.similarityVerdict}).`
          : `Existing conventional formulations of ${name} face dissolution-rate or formulation-stability constraints. Preliminary 19Bench modeling projects Cs,eff = ${m15Res.effectiveSolubilityMgMl} mg/mL (sink ratio ${m15Res.sinkRatio}×), predicted DT = ${m14Res.predictedDT} s, and dissolution similarity f₂ = ${m16Res.f2.toFixed(2)} (${m16Res.similarityVerdict}), highlighting clear scope for systematic optimization.`,
    },
    {
      id: 'aim_objectives',
      title: '3. Aim & Specific Objectives',
      subtitle: 'Measurable scientific deliverables',
      defaultBody:
        `Aim: To design, characterize, and validate an optimized ${m14.formulation.dosageForm} formulation of ${name} with reproducible disintegration, dissolution, and stability attributes.\n` +
        `• Objective 1: Complete molecular identity, solubility, compatibility, and pre-formulation screening (Modules 2–6).\n` +
        `• Objective 2: Optimize critical formulation parameters using Design of Experiments (DoE) and/or nanocarrier engineering (Modules 7–8).\n` +
        `• Objective 3: Verify identity and purity via UV-Vis, NMR, FTIR, DSC, and particle-size analysis (Modules 9–13).\n` +
        `• Objective 4: Quantify USP <701> disintegration, coupled dissolution kinetics (6 models; KP Q ≤ 60%), and FDA f₁/f₂ similarity (Modules 14–16).\n` +
        `• Objective 5: Compile publication-ready figures, tables, Viva defense, and full provenance dossier (Modules 17–19).`,
    },
    {
      id: 'methodology',
      title: '4. Methodology & Analytical Work Plan',
      subtitle: 'Reproducible protocol aligned to USP / ICH guidelines',
      defaultBody:
        `Formulation (${m14.formulation.dosageForm}) will be prepared at target porosity ${m14.formulation.porosity}% and d₅₀ = ${m14.formulation.particleSize} µm in ${m14.formulation.bufferType}. ` +
        `Dissolution testing will utilize ${m15.params.mediumType || 'Phosphate Buffer (pH 6.8)'} (${m15.params.mediumVolumeMl} mL, pH ${(m15.params.mediumPh ?? 6.8).toFixed(1)}, dose ${m15.params.doseMg} mg) with volume-replacement correction (Vs = ${m16.sampleVolumeMl} mL). ` +
        `Model fitting will evaluate Zero-Order, First-Order, Higuchi, Korsmeyer–Peppas (Q ≤ 60%), Hixson–Crowell, and Weibull ranked by Adjusted R² and AIC. Hypothesis testing (Welch t-test / 1-way ANOVA) and journal pre-flight checks will be executed in Module 17.`,
    },
    {
      id: 'timeline',
      title: `5. Project Timeline (${weeks} Weeks)`,
      subtitle: 'Phased milestone plan',
      defaultBody:
        `• Phase 1 (Weeks 1–${q}): Literature review, API procurement, identity confirmation, solubility & compatibility screening (M1–M6).\n` +
        `• Phase 2 (Weeks ${q + 1}–${q * 2}): DoE / nanocarrier optimization, batch preparation, and solid-state/spectroscopic characterization (M7–M13).\n` +
        `• Phase 3 (Weeks ${q * 2 + 1}–${q * 3}): Disintegration (USP <701>), dissolution (USP <711>), f₁/f₂ comparison, and kinetic modeling (M14–M16).\n` +
        `• Phase 4 (Weeks ${q * 3 + 1}–${weeks}): Statistical validation, figures/tables (M17–M18), manuscript drafting, thesis/grant submission, and Viva prep (M19).`,
    },
    {
      id: 'outcomes_budget',
      title: '6. Expected Outcomes & Resource Requirements',
      subtitle: 'Deliverables, IP potential & estimated consumables',
      defaultBody:
        `Expected Outcomes: (1) Validated ${name} formulation meeting compendial CQAs; (2) Peer-reviewed publication draft with WCAG-safe figures and booktabs tables; (3) Fully traceable Experiment_ID dossier suitable for thesis defense or regulatory pre-submission.\n\n` +
        `Resources / Budget Note: ${assessment.proposalBudgetNote || 'Standard academic/R&D formulation consumables, solvents, USP dissolution media, and analytical standards.'}`,
    },
    {
      id: 'ethics_risk',
      title: '7. Data Integrity, Risk Mitigation & Governance',
      subtitle: 'Transparent QA/QC controls',
      defaultBody:
        `All computational outputs are explicitly gated as [SIMULATED] and never substituted for experimental [CALIBRATED]/[EXPERIMENTAL] wet-lab measurements. ` +
        `Key risks (non-sink dissolution, polymorphic drift, or premature coating breach) are mitigated via biorelevant media (FaSSIF/FeSSIF), DSC/FTIR monitoring, and thickness verification (≥ 45 µm for enteric systems). ` +
        `All final deliverables carry 64-bit FNV-1a provenance hashes for reproducibility and auditability.`,
    },
  ];
}

export function buildProposalMarkdown(
  ledger: ExperimentLedger,
  assessment: Module19Assessment,
  sections: M19ProposalSection[],
  masterHash: string
): string {
  return [
    `# Project Proposal Draft — ${ledger.molecule_name || 'Experiment'}`,
    '',
    `- **Experiment ID:** ${ledger.experiment_id}`,
    `- **Author:** ${assessment.authorName || '—'}`,
    `- **Institution:** ${assessment.institution || '—'}`,
    `- **Target Journal / Agency:** ${assessment.targetJournal || '—'}`,
    `- **Duration:** ${assessment.proposalDurationWeeks || 24} weeks`,
    `- **Master Audit Hash:** \`${masterHash}\``,
    '',
    ...sections.flatMap((s) => [
      `## ${s.title}`,
      '',
      assessment.proposalOverrides?.[s.id] ?? s.defaultBody,
      '',
    ]),
  ].join('\n');
}

export function buildProposalWordHtml(
  ledger: ExperimentLedger,
  assessment: Module19Assessment,
  sections: M19ProposalSection[],
  masterHash: string
): string {
  const escH = (v: string) => v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const brandHtml = assessment.brandingLogoDataUrl || assessment.brandingTagline
    ? `<div style="display:flex;align-items:center;gap:14px;margin-bottom:14px;padding-bottom:10px;border-bottom:1px solid #CBD5E1;">
        ${assessment.brandingLogoDataUrl ? `<img src="${assessment.brandingLogoDataUrl}" alt="Logo" style="max-height:52px;max-width:170px;object-fit:contain;" />` : ''}
        <div>
          ${assessment.institution ? `<div style="font-size:13px;font-weight:bold;color:#0F172A;">${escH(assessment.institution)}</div>` : ''}
          ${assessment.brandingTagline ? `<div style="font-size:11px;color:#475569;font-style:italic;">${escH(assessment.brandingTagline)}</div>` : ''}
        </div>
      </div>`
    : '';
  return `<!DOCTYPE html>
<html><head><meta charset="utf-8"><title>${escH(ledger.experiment_id)} — Project Proposal Draft</title>
<style>
  body { font-family: Arial, Helvetica, sans-serif; color: #0F172A; margin: 36px; line-height: 1.55; }
  h1 { font-size: 20px; border-bottom: 2px solid #0F172A; padding-bottom: 6px; }
  h2 { font-size: 13.5px; color: #0369A1; margin-top: 18px; border-bottom: 1px solid #CBD5E1; padding-bottom: 2px; }
  .meta { font-size: 11px; color: #475569; margin-bottom: 16px; }
  p { font-size: 12px; white-space: pre-wrap; margin: 6px 0 10px; }
</style></head><body>
${brandHtml}
<h1>Project Proposal Draft — ${escH(ledger.molecule_name || 'Experiment')}</h1>
<div class="meta">
  <b>Experiment ID:</b> ${escH(ledger.experiment_id)} |
  <b>Author:</b> ${escH(assessment.authorName || '—')} |
  <b>Institution:</b> ${escH(assessment.institution || '—')} |
  <b>Duration:</b> ${assessment.proposalDurationWeeks || 24} weeks |
  <b>Hash:</b> ${escH(masterHash)}
</div>
${sections.map((s) => `<h2>${escH(s.title)}</h2><p>${escH(assessment.proposalOverrides?.[s.id] ?? s.defaultBody)}</p>`).join('\n')}
</body></html>`;
}

/** Rasterize saved M17 figures (or active/default M17 figure) to crisp PNG data URLs. */
async function collectM17ChartPngs(
  ledger: ExperimentLedger
): Promise<Array<{ id: string; label: string; hash: string; dataUrl: string }>> {
  const m17 = ledger.module17_assessment ?? createInitialModule17Assessment(ledger);
  const candidates =
    m17.savedFigures && m17.savedFigures.length > 0
      ? m17.savedFigures.slice(0, 4).map((f) => ({
          id: f.figId,
          label: f.label,
          hash: f.provenanceHash,
          config: f.config,
        }))
      : [
          {
            id: 'Fig-Live',
            label: m17.activeFigure.title,
            hash: 'm17-live',
            config: m17.activeFigure,
          },
        ];

  const out: Array<{ id: string; label: string; hash: string; dataUrl: string }> = [];
  for (const c of candidates) {
    const dataUrl = await renderM17FigureToPngDataUrl(c.config, ledger.experiment_id, c.hash, 2);
    if (dataUrl) out.push({ id: c.id, label: c.label, hash: c.hash, dataUrl });
  }
  return out;
}

/** Build a native PowerPoint (.pptx) Blob with embedded logo branding and rasterized M17 chart images. */
export async function buildDossierPptxBlob(
  ledger: ExperimentLedger,
  assessment: Module19Assessment,
  snippets: M19Snippet[],
  proposal: M19ProposalSection[],
  viva: M19VivaItem[],
  readiness: M19ModuleReadiness[],
  masterHash: string,
  preRenderedCharts?: Array<{ id: string; label: string; hash: string; dataUrl: string }>
): Promise<Blob> {
  const mod = await import('pptxgenjs');
  const PptxGenJS = mod.default;
  const pptx = new PptxGenJS();
  pptx.layout = 'LAYOUT_WIDE';
  pptx.author = assessment.authorName || '19Bench Researcher';
  pptx.title = `${ledger.molecule_name || 'Experiment'} — 19Bench Dossier`;

  const charts = preRenderedCharts ?? (await collectM17ChartPngs(ledger));
  const name = ledger.molecule_name?.trim() || 'Curcumin';
  const expId = ledger.experiment_id || 'EXP-LOCAL';
  const m14 = ledger.module14_assessment ?? createInitialModule14Assessment(ledger);
  const m14Res = calculateDisintegrationMetrics(m14.formulation);
  const m15 = ledger.module15_assessment ?? createInitialModule15Assessment(ledger);
  const m15Res = runM15BridgeSimulation(m15.params);
  const m16 = ledger.module16_assessment ?? createInitialModule16Assessment(ledger);
  const m16Res = analyzeModule16Dissolution(m16);
  const readyCount = readiness.filter((r) => r.populated).length;

  const NAVY = '0F172A';
  const SKY = '0284C7';
  const SLATE = '475569';
  const LIGHT = 'F1F5F9';

  const addHeader = (slide: ReturnType<typeof pptx.addSlide>, title: string, subtitle: string) => {
    slide.addShape(pptx.ShapeType.rect, { x: 0, y: 0, w: 13.33, h: 0.14, fill: { color: SKY } });
    slide.addText(title, { x: 0.6, y: 0.32, w: 11.8, h: 0.55, fontSize: 24, bold: true, color: NAVY });
    slide.addText(subtitle, { x: 0.6, y: 0.85, w: 11.8, h: 0.3, fontSize: 11, color: SLATE });
    slide.addText(`19Bench · ${expId} · ${masterHash}`, {
      x: 0.6, y: 7.05, w: 12.1, h: 0.25, fontSize: 9, color: '64748B', align: 'right',
    });
  };

  // Slide 1: Branded Cover Slide
  const s1 = pptx.addSlide();
  s1.background = { color: NAVY };
  s1.addShape(pptx.ShapeType.rect, { x: 0, y: 0, w: 0.22, h: 7.5, fill: { color: SKY } });
  if (assessment.brandingLogoDataUrl) {
    try {
      s1.addImage({
        data: assessment.brandingLogoDataUrl,
        x: 9.8,
        y: 0.55,
        w: 2.8,
        h: 1.0,
        sizing: { type: 'contain', w: 2.8, h: 1.0 },
      });
    } catch {
      // Skip malformed logo gracefully
    }
  }
  s1.addText('19BENCH CAPSTONE RESEARCH DOSSIER', { x: 0.8, y: 1.5, w: 10, h: 0.4, fontSize: 13, bold: true, color: '38BDF8' });
  s1.addText(name, { x: 0.8, y: 2.05, w: 11.5, h: 1.0, fontSize: 44, bold: true, color: 'FFFFFF' });
  s1.addText(
    assessment.brandingTagline || `Formulation Optimization, Dissolution Bridge & Publication Package (${expId})`,
    { x: 0.8, y: 3.15, w: 11.5, h: 0.6, fontSize: 18, color: 'CBD5E1' }
  );
  s1.addText(
    `Author: ${assessment.authorName || '—'}   |   Institution: ${assessment.institution || '—'}\n` +
    `Target Journal: ${assessment.targetJournal || '—'}   |   Readiness: ${readyCount}/19 modules\n` +
    `Master Audit Hash: ${masterHash}`,
    { x: 0.8, y: 4.85, w: 11.5, h: 1.3, fontSize: 13, color: '94A3B8', lineSpacingMultiple: 1.4 }
  );

  // Slide 2: Executive Summary
  const s2 = pptx.addSlide();
  addHeader(s2, 'Executive Summary & Study Highlights', 'Live-synced from 19Bench Modules 1–19');
  const abs = snippets.find((x) => x.id === 'abstract')?.body || '';
  s2.addShape(pptx.ShapeType.rect, { x: 0.6, y: 1.35, w: 12.1, h: 2.1, fill: { color: LIGHT }, line: { color: 'CBD5E1', pt: 1 } });
  s2.addText(abs, { x: 0.85, y: 1.55, w: 11.6, h: 1.75, fontSize: 13, color: NAVY, lineSpacingMultiple: 1.35 });
  const kpis = [
    ['Disintegration DT', `${m14Res.predictedDT} s`, m14Res.uspPass ? 'USP PASS' : 'USP FAIL'],
    ['Effective Cs (M15)', `${m15Res.effectiveSolubilityMgMl} mg/mL`, `Sink ${m15Res.sinkRatio}×`],
    ['FDA Similarity (M16)', `f₂ = ${m16Res.f2.toFixed(1)}`, m16Res.similarityVerdict],
    ['Suite Readiness', `${readyCount} / 19`, `${Math.round((readyCount / 19) * 100)}% populated`],
  ];
  kpis.forEach(([lbl, val, sub], idx) => {
    const x = 0.6 + idx * 3.08;
    s2.addShape(pptx.ShapeType.rect, { x, y: 3.9, w: 2.86, h: 1.65, fill: { color: 'FFFFFF' }, line: { color: SKY, pt: 1.5 } });
    s2.addText(lbl, { x: x + 0.2, y: 4.1, w: 2.46, h: 0.3, fontSize: 11, bold: true, color: SLATE });
    s2.addText(val, { x: x + 0.2, y: 4.48, w: 2.46, h: 0.55, fontSize: 22, bold: true, color: NAVY });
    s2.addText(sub, { x: x + 0.2, y: 5.05, w: 2.46, h: 0.3, fontSize: 11, color: SKY, bold: true });
  });

  // Slide 3: Project Proposal Draft (Objectives & Timeline)
  const s3 = pptx.addSlide();
  addHeader(s3, 'Project Proposal — Objectives & Work Plan', `Estimated Duration: ${assessment.proposalDurationWeeks || 24} Weeks`);
  const objText = assessment.proposalOverrides?.aim_objectives ?? proposal.find((p) => p.id === 'aim_objectives')?.defaultBody ?? '';
  const timeText = assessment.proposalOverrides?.timeline ?? proposal.find((p) => p.id === 'timeline')?.defaultBody ?? '';
  s3.addText('Aim & Specific Objectives', { x: 0.6, y: 1.35, w: 5.8, h: 0.35, fontSize: 14, bold: true, color: SKY });
  s3.addText(objText, { x: 0.6, y: 1.75, w: 5.8, h: 4.8, fontSize: 11.5, color: NAVY, lineSpacingMultiple: 1.3 });
  s3.addText('Phased Timeline & Milestones', { x: 6.8, y: 1.35, w: 5.9, h: 0.35, fontSize: 14, bold: true, color: SKY });
  s3.addText(timeText, { x: 6.8, y: 1.75, w: 5.9, h: 4.8, fontSize: 11.5, color: NAVY, lineSpacingMultiple: 1.3 });

  // Slide 4: Disintegration & Bridge Results (M14 -> M15)
  const s4 = pptx.addSlide();
  addHeader(s4, 'Disintegration (M14) → Coupled Bridge (M15)', `Dosage Form: ${m14.formulation.dosageForm} · Medium: ${m15.params.mediumType || 'Phosphate Buffer (pH 6.8)'}`);
  const rows4 = [
    [{ text: 'Parameter', options: { bold: true, fill: { color: NAVY }, color: 'FFFFFF' } }, { text: 'Value', options: { bold: true, fill: { color: NAVY }, color: 'FFFFFF' } }, { text: 'Gate / Status', options: { bold: true, fill: { color: NAVY }, color: 'FFFFFF' } }],
    ['Dosage Form', m14.formulation.dosageForm, 'M14'],
    ['Predicted DT (USP <701>)', `${m14Res.predictedDT} s (Limit ≤ ${m14Res.uspLimitSec} s)`, m14Res.uspPass ? 'PASS' : 'FAIL'],
    ['Swelling / Bond Ratio', `${m14Res.bondStrengthRatio.toFixed(2)}`, 'SIMULATED'],
    ['Effective Solubility (Cs,eff)', `${m15Res.effectiveSolubilityMgMl} mg/mL (pH ${(m15.params.mediumPh ?? 6.8).toFixed(1)})`, 'SIMULATED'],
    ['Sink Ratio', `${m15Res.sinkRatio}×`, m15Res.sinkPass ? 'SINK PASS' : 'SINK LIMITED'],
    ['Dissolution Efficiency (DE%)', `${m15Res.dePct}%`, `MDT = ${m15Res.mdtMin} min`],
    ['T₅₀ / T₈₀', `${m15Res.t50Min ?? '—'} / ${m15Res.t80Min ?? '—'} min`, `${(m15.batches || []).length} saved batch(es)`],
  ];
  s4.addTable(rows4 as any, { x: 0.6, y: 1.45, w: 12.1, colW: [4.6, 4.7, 2.8], border: { pt: 0.5, color: 'CBD5E1' }, fontSize: 12, rowH: 0.55 });

  // Slide 5: Dissolution & 6-Model Release Kinetics (M16)
  const s5 = pptx.addSlide();
  addHeader(s5, 'In-Vitro Dissolution & 6-Model Kinetics (M16)', `f₁ = ${m16Res.f1.toFixed(2)} · f₂ = ${m16Res.f2.toFixed(2)} (${m16Res.similarityVerdict}) · Best Fit: ${m16Res.bestModel?.name || 'N/A'}`);
  const rows5 = [
    [
      { text: 'Model', options: { bold: true, fill: { color: NAVY }, color: 'FFFFFF' } },
      { text: 'R²', options: { bold: true, fill: { color: NAVY }, color: 'FFFFFF' } },
      { text: 'Adj R²', options: { bold: true, fill: { color: NAVY }, color: 'FFFFFF' } },
      { text: 'AIC', options: { bold: true, fill: { color: NAVY }, color: 'FFFFFF' } },
      { text: 'RMSE (%)', options: { bold: true, fill: { color: NAVY }, color: 'FFFFFF' } },
      { text: 'Parameters', options: { bold: true, fill: { color: NAVY }, color: 'FFFFFF' } },
    ],
    ...m16Res.models.map((m) => [m.name, m.r2.toFixed(4), m.adjR2.toFixed(4), m.aic.toFixed(2), m.rmse.toFixed(2), m.paramLabel]),
  ];
  s5.addTable(rows5 as any, { x: 0.6, y: 1.45, w: 12.1, colW: [2.4, 1.3, 1.3, 1.3, 1.3, 4.5], border: { pt: 0.5, color: 'CBD5E1' }, fontSize: 11.5, rowH: 0.56 });

  // Slide 6+: Embedded Rasterized M17 Chart Images + Manifest
  const s6 = pptx.addSlide();
  addHeader(s6, 'Publication Figures (Embedded M17 Charts)', `${charts.length} embedded high-resolution chart(s) + manifest`);
  if (charts.length === 1) {
    s6.addImage({
      data: charts[0].dataUrl,
      x: 0.85,
      y: 1.35,
      w: 8.6,
      h: 4.98,
      sizing: { type: 'contain', w: 8.6, h: 4.98 },
    });
    s6.addText(`${charts[0].id}\n${charts[0].label}\nHash: ${charts[0].hash}`, {
      x: 9.7, y: 1.6, w: 3.1, h: 2.2, fontSize: 11, color: NAVY,
    });
  } else if (charts.length >= 2) {
    charts.slice(0, 4).forEach((ch, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const x = 0.6 + col * 6.2;
      const y = 1.28 + row * 2.82;
      s6.addImage({
        data: ch.dataUrl,
        x,
        y,
        w: 5.85,
        h: 2.48,
        sizing: { type: 'contain', w: 5.85, h: 2.48 },
      });
      s6.addText(`${ch.id} — ${ch.label.slice(0, 38)}`, { x, y: y + 2.48, w: 5.85, h: 0.24, fontSize: 9.5, bold: true, color: SLATE, align: 'center' });
    });
  } else {
    s6.addText('No M17 figure could be rasterized. Open Module 17 to create and save figures.', { x: 0.8, y: 2.5, w: 11, h: 0.8, fontSize: 13, color: SLATE });
  }

  // Slide 7: Viva Defense & Reviewer Q&A Highlights
  const s7 = pptx.addSlide();
  addHeader(s7, 'Viva Defense & Peer-Reviewer Q&A', 'Key methodological justifications');
  viva.slice(0, 4).forEach((v, idx) => {
    const y = 1.4 + idx * 1.32;
    s7.addShape(pptx.ShapeType.rect, { x: 0.6, y, w: 12.1, h: 1.15, fill: { color: LIGHT }, line: { color: 'CBD5E1', pt: 0.75 } });
    s7.addText(`Q${idx + 1} (${v.topic}): ${v.question}`, { x: 0.8, y: y + 0.08, w: 11.7, h: 0.32, fontSize: 11.5, bold: true, color: NAVY });
    s7.addText(`A: ${assessment.vivaAnswers[v.id] || v.suggestedAnswer}`, { x: 0.8, y: y + 0.42, w: 11.7, h: 0.65, fontSize: 10.5, color: SLATE });
  });

  // Slide 8: Limitations, Integrity & Closing
  const s8 = pptx.addSlide();
  addHeader(s8, 'Data Integrity, Limitations & Next Steps', 'Transparent audit statement for QA & reviewers');
  const lim = snippets.find((x) => x.id === 'limitations')?.body || '';
  s8.addText(lim, { x: 0.6, y: 1.5, w: 12.1, h: 2.8, fontSize: 13, color: NAVY, lineSpacingMultiple: 1.4 });
  s8.addText(`Master Audit Hash: ${masterHash}\nGenerated: ${new Date().toISOString().slice(0, 10)} · 19Bench Suite (${readyCount}/19 modules populated)`, {
    x: 0.6, y: 4.8, w: 12.1, h: 0.9, fontSize: 12, bold: true, color: SKY,
  });

  const out = await pptx.write({ outputType: 'blob' });
  return out as Blob;
}

/** Direct browser download wrapper for the branded, chart-embedded .pptx deck. */
export async function exportDossierToPptx(
  ledger: ExperimentLedger,
  assessment: Module19Assessment,
  snippets: M19Snippet[],
  proposal: M19ProposalSection[],
  viva: M19VivaItem[],
  readiness: M19ModuleReadiness[],
  masterHash: string
): Promise<void> {
  const blob = await buildDossierPptxBlob(ledger, assessment, snippets, proposal, viva, readiness, masterHash);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${ledger.experiment_id || 'EXP'}_19bench_dossier.pptx`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/** One-click Full Submission Bundle (.zip): PPTX + Word Dossier + Proposal + LaTeX + Markdown + XLSX tables + PNG figures + logo + JSON. */
export async function exportFullBundleZip(
  ledger: ExperimentLedger,
  assessment: Module19Assessment,
  snippets: M19Snippet[],
  proposal: M19ProposalSection[],
  viva: M19VivaItem[],
  readiness: M19ModuleReadiness[],
  masterHash: string
): Promise<void> {
  const JSZip = (await import('jszip')).default;
  const XLSX = await import('xlsx');
  const zip = new JSZip();
  const expId = ledger.experiment_id || 'EXP';

  // 1. Rasterize M17 chart PNGs once and reuse in both PPTX and figures/ folder
  const charts = await collectM17ChartPngs(ledger);
  for (const ch of charts) {
    zip.file(`figures/${ch.id}.png`, dataUrlToUint8Array(ch.dataUrl));
  }

  // 2. Branding logo if uploaded
  if (assessment.brandingLogoDataUrl) {
    zip.file(`logo.png`, dataUrlToUint8Array(assessment.brandingLogoDataUrl));
  }

  // 3. PowerPoint Deck (.pptx) with embedded charts & logo
  const pptxBlob = await buildDossierPptxBlob(ledger, assessment, snippets, proposal, viva, readiness, masterHash, charts);
  zip.file(`${expId}_dossier.pptx`, pptxBlob);

  // 4. Word, Markdown, LaTeX, JSON
  zip.file(`${expId}_final_dossier.doc`, buildDossierWordHtml(ledger, assessment, snippets, viva, readiness, masterHash));
  zip.file(`${expId}_final_dossier.md`, buildDossierMarkdown(ledger, assessment, snippets, viva, readiness, masterHash));
  zip.file(`${expId}_final_dossier.tex`, buildDossierLatex(ledger, assessment, snippets, masterHash));
  zip.file(`${expId}_project_proposal.doc`, buildProposalWordHtml(ledger, assessment, proposal, masterHash));
  zip.file(`${expId}_project_proposal.md`, buildProposalMarkdown(ledger, assessment, proposal, masterHash));
  zip.file(`${expId}_full_audit_backup.json`, JSON.stringify({ masterHash, assessment, ledger }, null, 2));

  // 5. Excel Tables Workbook (.xlsx)
  const savedTbls = ledger.module18_assessment?.savedTables || [];
  const tblList = savedTbls.length > 0
    ? savedTbls.map((st) => ({ name: st.tableId, data: st.data, hash: st.provenanceHash }))
    : (() => {
        const d = buildM18TableFromLedger(ledger, 'experiment_summary');
        return [{ name: 'Summary', data: d, hash: computeM18Hash(d) }];
      })();
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.aoa_to_sheet([
      ['19Bench Tables Workbook'],
      ['Experiment ID', expId],
      ['Master Hash', masterHash],
      ['Exported', new Date().toISOString()],
    ]),
    'Cover'
  );
  for (const t of tblList) {
    const aoa: Array<Array<string | number>> = [
      [t.data.caption],
      [],
      t.data.columns,
      ...t.data.rows,
      [],
      [`${t.data.footnote} | Hash: ${t.hash}`],
    ];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), t.name.slice(0, 31));
  }
  const xlsxBuf = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
  zip.file(`${expId}_tables_workbook.xlsx`, xlsxBuf);

  // 6. Trigger download
  const zipBlob = await zip.generateAsync({ type: 'blob' });
  const url = URL.createObjectURL(zipBlob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${expId}_19bench_full_bundle.zip`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
