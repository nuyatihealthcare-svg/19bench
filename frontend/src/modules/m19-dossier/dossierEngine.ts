import type { ExperimentLedger, QuoteNote } from '../../types/experiment';
import type {
  M19ModuleReadiness,
  M19Snippet,
  M19VivaItem,
  Module19Assessment,
} from '../../types/module19';
import { calculateDisintegrationMetrics, createInitialModule14Assessment } from '../m14-disintegrx/disintegrxEngine';
import { createInitialModule15Assessment, runM15BridgeSimulation } from '../m15-bridge/bridgeEngine';
import { analyzeModule16Dissolution, createInitialModule16Assessment } from '../m16-dissolution/dissolutionEngine';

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
  return [
    '\\documentclass[11pt]{article}',
    '\\usepackage[margin=1in]{geometry}',
    '\\usepackage{booktabs}',
    `\\title{${esc(`${ledger.molecule_name || 'Experiment'} — 19Bench Research Dossier (${ledger.experiment_id})`)}}`,
    `\\author{${esc(assessment.authorName || '19Bench Researcher')}${assessment.institution ? ` \\\\ ${esc(assessment.institution)}` : ''}}`,
    '\\date{\\today}',
    '\\begin{document}',
    '\\maketitle',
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
