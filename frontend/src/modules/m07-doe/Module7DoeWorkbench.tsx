import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  FileDown,
  Lock,
  Play,
  Plus,
  Trash2,
  Upload,
  AlertTriangle,
} from 'lucide-react';
import type { ExperimentLedger } from '../../types/experiment';
import type {
  CcdAlphaType,
  DoeColorPalette,
  DoeDesignFamily,
  DoeModelOrder,
  DoeTransform,
  Module7Study,
  OptimizationGoal,
} from '../../types/module7';
import {
  analyzeFullStudy,
  checkMixtureConstraints,
  codedToActual,
  computePredictionIntervals,
  createCurcuminSlnBbdDemo,
  createMicroemulsionMixtureDemo,
  evaluateConfirmation,
  generateDoeRuns,
  mapPaletteColor,
  normalQuantile,
  parseDoeCsv,
  predictResponseValue,
  toLegacyDoeData,
} from './doeEngine';
import { exportAcademicResultPDF } from '../../utils/exporters';

interface Module7DoeWorkbenchProps {
  ledger: ExperimentLedger;
  manualId?: string;
  updateLedger: (updater: (prev: ExperimentLedger) => ExperimentLedger) => void;
}

type M7Step = 'factors' | 'design' | 'runs';
type M7Tab = 'fit' | 'anova' | 'effects' | 'diagnostics' | 'perturb' | 'contour' | 'surface3d' | 'optimize';

export const Module7DoeWorkbench: React.FC<Module7DoeWorkbenchProps> = ({
  ledger,
  manualId = 'MAN-2026-01',
  updateLedger,
}) => {
  const savedM7 = ledger.module7_assessment || null;

  const [studies, setStudies] = useState<Module7Study[]>(() =>
    savedM7?.studies?.length ? savedM7.studies : [createCurcuminSlnBbdDemo('DOE-1')]
  );
  const [activeId, setActiveId] = useState<string>(savedM7?.active_doe_id || studies[0]?.doe_id || 'DOE-1');
  const [lockedId, setLockedId] = useState<string | undefined>(savedM7?.locked_doe_id);

  const study = useMemo(() => studies.find((s) => s.doe_id === activeId) || studies[0], [studies, activeId]);
  const [step, setStep] = useState<M7Step>('runs');
  const [tab, setTab] = useState<M7Tab>('fit');
  const [activeRespId, setActiveRespId] = useState<string>(study.responses[0]?.id || 'r1');
  const [sortBy, setSortBy] = useState<'runOrder' | 'stdOrder'>('runOrder');
  const [viewCoded, setViewCoded] = useState<boolean>(false);
  const [palette, setPalette] = useState<DoeColorPalette>('VIRIDIS');
  const [csvText, setCsvText] = useState<string>('');
  const [showCsv, setShowCsv] = useState<boolean>(false);
  const [banner, setBanner] = useState<string | null>(null);

  // Contour & 3D Surface controls
  const [axisX, setAxisX] = useState<string>(study.factors[0]?.code || 'A');
  const [axisY, setAxisY] = useState<string>(study.factors[1]?.code || 'B');
  const [sliceCoded, setSliceCoded] = useState<Record<string, number>>({});
  const [hoverInfo, setHoverInfo] = useState<string | null>(null);
  const [yawDeg, setYawDeg] = useState<number>(38);
  const [pitchDeg, setPitchDeg] = useState<number>(28);

  // Confirmation run inputs
  const [confObsText, setConfObsText] = useState<Record<string, string>>({});

  const activeResp = study.responses.find((r) => r.id === activeRespId) || study.responses[0];
  const activeAnalysis = activeResp ? study.analyses[activeResp.id] : undefined;
  const isMixture = study.designFamily === 'SIMPLEX_CENTROID' || study.designFamily === 'SIMPLEX_LATTICE';

  const mixCheck = useMemo(
    () => (isMixture ? checkMixtureConstraints(study.factors, study.mixtureTotal) : { valid: true, warnings: [] }),
    [isMixture, study.factors, study.mixtureTotal]
  );

  const persist = (nextStudies: Module7Study[], nextActive: string, nextLocked?: string) => {
    const chosen = nextStudies.find((s) => s.doe_id === nextActive) || nextStudies[0];
    setStudies(nextStudies);
    setActiveId(nextActive);
    if (nextLocked !== undefined) setLockedId(nextLocked);
    updateLedger((prev) => ({
      ...prev,
      m7: chosen ? toLegacyDoeData(chosen) : prev.m7,
      module7_assessment: {
        studies: nextStudies,
        active_doe_id: nextActive,
        locked_doe_id: nextLocked !== undefined ? nextLocked : prev.module7_assessment?.locked_doe_id,
      },
      updated_at: new Date().toISOString(),
    }));
  };

  const updateStudy = (mutator: (s: Module7Study) => Module7Study, reanalyze = true) => {
    const updatedRaw = mutator(study);
    const finalStudy = reanalyze ? analyzeFullStudy(updatedRaw) : updatedRaw;
    const next = studies.map((s) => (s.doe_id === study.doe_id ? finalStudy : s));
    persist(next, finalStudy.doe_id);
  };

  const handleLoadDemo = (kind: 'sln' | 'mix') => {
    const nums = studies.map((s) => Number(s.doe_id.replace('DOE-', '')) || 0);
    const nextId = `DOE-${Math.max(0, ...nums) + 1}`;
    const demo = kind === 'sln' ? createCurcuminSlnBbdDemo(nextId) : createMicroemulsionMixtureDemo(nextId);
    persist([...studies, demo], nextId);
    setActiveRespId(demo.responses[0]?.id || 'r1');
    setAxisX(demo.factors[0]?.code || 'A');
    setAxisY(demo.factors[1]?.code || 'B');
    setBanner(`Loaded original synthetic demo "${demo.label}" (${demo.runs.length} runs).`);
  };

  const handleRegenerateDesign = () => {
    const { runs, alphaValue } = generateDoeRuns({
      factors: study.factors,
      responses: study.responses,
      family: study.designFamily,
      ccdAlphaType: study.ccdAlphaType,
      centerPoints: study.centerPoints,
      mixtureTotal: study.mixtureTotal,
      randomize: true,
    });
    updateStudy((s) => ({
      ...s,
      runs,
      evaluation: { ...s.evaluation, alphaValue },
    }));
    setBanner(`Generated ${runs.length} randomized runs (${study.designFamily}). Enter responses or import CSV.`);
  };

  const handleImportCsv = () => {
    const parsed = parseDoeCsv(csvText);
    if (!parsed.rows.length) {
      setBanner('Could not parse CSV — include a header row + comma/tab-separated numeric rows.');
      return;
    }
    const fCount = study.factors.length;
    const importedRuns = parsed.rows.map((vals, i) => {
      const coded: Record<string, number> = {};
      const actual: Record<string, number> = {};
      study.factors.forEach((f, j) => {
        const v = vals[j] ?? (f.low + f.high) / 2;
        actual[f.code] = v;
        coded[f.code] = isMixture
          ? v / Math.max(1, study.mixtureTotal)
          : (f.high - f.low) !== 0
          ? (v - (f.low + f.high) / 2) / ((f.high - f.low) / 2)
          : 0;
      });
      const responses: Record<string, number | null> = {};
      study.responses.forEach((r, j) => {
        responses[r.id] = Number.isFinite(vals[fCount + j]) ? vals[fCount + j] : null;
      });
      return { stdOrder: i + 1, runOrder: i + 1, block: 1, pointType: 'Optimal' as const, coded, actual, responses };
    });
    updateStudy((s) => ({ ...s, runs: importedRuns }));
    setShowCsv(false);
    setCsvText('');
    setBanner(`Imported ${importedRuns.length} experimental runs from CSV and updated ANOVA.`);
  };

  const handleLock = () => {
    const next = studies.map((s) => ({ ...s, locked_for_downstream: s.doe_id === study.doe_id }));
    persist(next, study.doe_id, study.doe_id);
    setBanner(`Locked ${study.doe_id} for downstream Modules 8–19.`);
  };

  const handleApplyConfirmation = () => {
    const intervals = computePredictionIntervals(
      study.factors,
      study.runs,
      study.responses,
      study.analyses,
      study.confirmationSettings,
      study.confirmationRunsCount,
      isMixture,
      study.mixtureTotal
    );
    const obsMap: Record<string, number[]> = {};
    for (const r of study.responses) {
      const raw = confObsText[r.id] || '';
      obsMap[r.id] = raw
        .split(/[\s,;]+/)
        .map((x) => Number(x))
        .filter((n) => Number.isFinite(n));
    }
    const checks = evaluateConfirmation(intervals, obsMap);
    updateStudy((s) => ({ ...s, confirmationChecks: checks }), false);
    setBanner('Updated confirmation runs against model 95% Prediction Intervals (PI).');
  };

  const sortedRuns = useMemo(() => {
    return [...study.runs].sort((a, b) => a[sortBy] - b[sortBy]);
  }, [study.runs, sortBy]);

  const fX = study.factors.find((f) => f.code === axisX) || study.factors[0];
  const fY = study.factors.find((f) => f.code === axisY && f.code !== fX?.code) || study.factors.find((f) => f.code !== fX?.code) || study.factors[1];

  return (
    <div className="bench-module-surface text-[#e4ebf2] text-[10px] space-y-2" data-module="07">
      {/* Telemetry Strip */}
      <div className="ws-panel px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-2 font-mono text-[9px]">
        <div className="flex flex-wrap items-center gap-2">
          <span className="px-1.5 py-0.5 border border-[#F5A623]/60 text-[#F5A623] font-bold">07/19</span>
          <span className="text-[#e4ebf2] font-semibold">DOE &amp; QBD OPTIMIZATION WORKBENCH</span>
          <span className="text-[#788b9e]">{manualId} · {ledger.experiment_id}</span>
          <span className="px-1.5 py-0.5 border border-[#2a3b4c] text-cyan-300">{study.doe_id}</span>
          <span className="px-1.5 py-0.5 border border-[#2a3b4c] text-[#b4c4d4]">{study.designFamily}</span>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => exportAcademicResultPDF(ledger)}
            className="px-2 py-1 border border-[#2d4052] bg-[#0e1620] hover:border-[#F5A623] text-[#c7d4e2] flex items-center gap-1 text-[8.5px]"
          >
            <FileDown className="w-3 h-3" /> Result PDF
          </button>
          <button
            type="button"
            onClick={handleLock}
            className="px-2.5 py-1 bg-[#F5A623] text-[#101316] font-bold border border-[#f9c870] flex items-center gap-1 text-[8.5px]"
          >
            <Lock className="w-3 h-3" /> {lockedId === study.doe_id ? `Locked ${study.doe_id}` : `Lock ${study.doe_id}`}
          </button>
        </div>
      </div>

      {/* Saved Studies & Demo Presets */}
      <div className="ws-panel px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-1.5 font-mono text-[8.5px]">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[#788b9e] uppercase">Studies:</span>
          {studies.map((s) => (
            <button
              key={s.doe_id}
              type="button"
              onClick={() => {
                setActiveId(s.doe_id);
                setActiveRespId(s.responses[0]?.id || 'r1');
                setAxisX(s.factors[0]?.code || 'A');
                setAxisY(s.factors[1]?.code || 'B');
              }}
              className={`px-2 py-0.5 border flex items-center gap-1 ${
                s.doe_id === study.doe_id
                  ? 'border-[#F5A623] bg-[#F5A623]/15 text-[#F5A623] font-bold'
                  : 'border-[#263340] bg-[#0a1016] text-[#c7d4e2] hover:border-[#F5A623]/60'
              }`}
            >
              <span>{s.doe_id}</span>
              <span className="opacity-70">({s.runs.length}r)</span>
              {lockedId === s.doe_id && <Lock className="w-2.5 h-2.5 text-emerald-300" />}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap gap-1">
          <button type="button" onClick={() => handleLoadDemo('sln')} className="px-2 py-0.5 border border-cyan-500/40 text-cyan-300 hover:bg-cyan-950/30">+ SLN BBD Demo</button>
          <button type="button" onClick={() => handleLoadDemo('mix')} className="px-2 py-0.5 border border-emerald-500/40 text-emerald-300 hover:bg-emerald-950/30">+ Mixture Demo</button>
        </div>
      </div>

      {banner && (
        <div className="px-2.5 py-1.5 border border-[#F5A623]/40 bg-[#0B2A30] text-[#d6edf2] font-mono text-[8.5px] flex items-center justify-between gap-2">
          <span>{banner}</span>
          <button type="button" onClick={() => setBanner(null)} className="text-[#788b9e] hover:text-white">×</button>
        </div>
      )}

      {/* Main 2-Column Workbench */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-2.5">
        {/* LEFT: 3-Step Design Wizard & Run Sheet */}
        <div className="xl:col-span-5 space-y-2 font-mono">
          <div className="grid grid-cols-3 gap-1">
            {([['factors', '1. Factors & Resp.'], ['design', '2. Design & Eval.'], ['runs', `3. Runs (${study.runs.length})`]] as Array<[M7Step, string]>).map(([id, lbl]) => (
              <button
                key={id}
                type="button"
                onClick={() => setStep(id)}
                className={`px-1.5 py-1.5 text-[8.5px] border font-semibold ${
                  step === id ? 'border-[#F5A623] bg-[#F5A623] text-[#101316]' : 'border-[#263340] bg-[#0b131b] text-[#b4c4d4] hover:border-[#F5A623]/60'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>

          <div className="ws-panel p-2.5 space-y-2.5">
            {step === 'factors' && (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[8.5px] text-[#F5A623] font-bold uppercase">Factors (CMAs / CPPs)</span>
                  <button
                    type="button"
                    onClick={() => {
                      const code = String.fromCharCode(65 + study.factors.length);
                      updateStudy((s) => ({
                        ...s,
                        factors: [...s.factors, { id: `f-${Date.now()}`, code, name: `Factor ${code}`, unit: 'u', low: 0, high: 10, type: isMixture ? 'MIXTURE' : 'NUMERIC' }],
                      }), false);
                    }}
                    className="px-1.5 py-0.5 border border-cyan-500/40 text-cyan-300 text-[7.5px] flex items-center gap-0.5"
                  >
                    <Plus className="w-2.5 h-2.5" /> Factor
                  </button>
                </div>
                <div className="space-y-1">
                  {study.factors.map((f) => (
                    <div key={f.id} className="grid grid-cols-12 gap-1 items-center text-[8px]">
                      <span className="col-span-1 text-[#F5A623] font-bold">{f.code}</span>
                      <input value={f.name} onChange={(e) => updateStudy((s) => ({ ...s, factors: s.factors.map((x) => x.id === f.id ? { ...x, name: e.target.value } : x) }), false)} className="col-span-4 px-1 py-0.5 bg-[#0a0f14] border border-[#263340]" />
                      <input type="number" step="any" value={f.low} onChange={(e) => updateStudy((s) => ({ ...s, factors: s.factors.map((x) => x.id === f.id ? { ...x, low: Number(e.target.value) } : x) }), false)} className="col-span-2 px-1 py-0.5 bg-[#0a0f14] border border-[#263340]" title="Low (-1)" />
                      <input type="number" step="any" value={f.high} onChange={(e) => updateStudy((s) => ({ ...s, factors: s.factors.map((x) => x.id === f.id ? { ...x, high: Number(e.target.value) } : x) }), false)} className="col-span-2 px-1 py-0.5 bg-[#0a0f14] border border-[#263340]" title="High (+1)" />
                      <input value={f.unit} onChange={(e) => updateStudy((s) => ({ ...s, factors: s.factors.map((x) => x.id === f.id ? { ...x, unit: e.target.value } : x) }), false)} className="col-span-2 px-1 py-0.5 bg-[#0a0f14] border border-[#263340]" title="Unit" />
                      {study.factors.length > 2 && (
                        <button type="button" onClick={() => updateStudy((s) => ({ ...s, factors: s.factors.filter((x) => x.id !== f.id) }), false)} className="col-span-1 text-[#788b9e] hover:text-rose-400">
                          <Trash2 className="w-2.5 h-2.5" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>

                {isMixture && !mixCheck.valid && (
                  <div className="p-1.5 border border-amber-500/50 bg-amber-950/30 text-amber-200 text-[7.5px] space-y-0.5">
                    {mixCheck.warnings.map((w, i) => <div key={i}>⚠ {w}</div>)}
                  </div>
                )}

                <div className="flex items-center justify-between pt-1">
                  <span className="text-[8.5px] text-[#F5A623] font-bold uppercase">Responses (CQAs)</span>
                  <button
                    type="button"
                    onClick={() => updateStudy((s) => ({
                      ...s,
                      responses: [...s.responses, { id: `r-${Date.now()}`, name: `Resp ${s.responses.length + 1}`, unit: '%', goal: 'MAXIMIZE', lowerLimit: 0, upperLimit: 100, weight: 1, importance: 3, transform: 'NONE', selectedModel: 'QUADRATIC', excludedTerms: [] }],
                    }), false)}
                    className="px-1.5 py-0.5 border border-cyan-500/40 text-cyan-300 text-[7.5px] flex items-center gap-0.5"
                  >
                    <Plus className="w-2.5 h-2.5" /> Response
                  </button>
                </div>
                <div className="space-y-1">
                  {study.responses.map((r) => (
                    <div key={r.id} className="grid grid-cols-12 gap-1 items-center text-[8px]">
                      <input value={r.name} onChange={(e) => updateStudy((s) => ({ ...s, responses: s.responses.map((x) => x.id === r.id ? { ...x, name: e.target.value } : x) }), false)} className="col-span-4 px-1 py-0.5 bg-[#0a0f14] border border-[#263340]" />
                      <select value={r.goal} onChange={(e) => updateStudy((s) => ({ ...s, responses: s.responses.map((x) => x.id === r.id ? { ...x, goal: e.target.value as OptimizationGoal } : x) }))} className="col-span-3 px-1 py-0.5 bg-[#0a0f14] border border-[#263340] text-[#F5A623]">
                        <option value="MAXIMIZE">Max</option>
                        <option value="MINIMIZE">Min</option>
                        <option value="TARGET">Target</option>
                        <option value="IN_RANGE">Range</option>
                      </select>
                      <input type="number" step="any" value={r.lowerLimit} onChange={(e) => updateStudy((s) => ({ ...s, responses: s.responses.map((x) => x.id === r.id ? { ...x, lowerLimit: Number(e.target.value) } : x) }))} className="col-span-2 px-1 py-0.5 bg-[#0a0f14] border border-[#263340]" title="Lower" />
                      <input type="number" step="any" value={r.upperLimit} onChange={(e) => updateStudy((s) => ({ ...s, responses: s.responses.map((x) => x.id === r.id ? { ...x, upperLimit: Number(e.target.value) } : x) }))} className="col-span-2 px-1 py-0.5 bg-[#0a0f14] border border-[#263340]" title="Upper" />
                      <span className="col-span-1 text-[7px] text-[#788b9e]">{r.unit}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {step === 'design' && (
              <div className="space-y-2">
                <div className="grid grid-cols-2 gap-1.5 text-[8.5px]">
                  <div>
                    <label className="text-[7.5px] text-[#788b9e] block mb-0.5">DESIGN FAMILY</label>
                    <select value={study.designFamily} onChange={(e) => updateStudy((s) => ({ ...s, designFamily: e.target.value as DoeDesignFamily }))} className="w-full px-1.5 py-1 bg-[#0a0f14] border border-[#263340] text-[#e4ebf2]">
                      <option value="BOX_BEHNKEN">Box–Behnken (RSM, 3-level)</option>
                      <option value="CCD">Central Composite (CCD)</option>
                      <option value="FULL_FACTORIAL">Full Factorial (2^k)</option>
                      <option value="FRACTIONAL_FACTORIAL">Fractional Factorial</option>
                      <option value="SIMPLEX_CENTROID">Simplex-Centroid (Mixture)</option>
                      <option value="SIMPLEX_LATTICE">Simplex-Lattice (Mixture)</option>
                      <option value="D_OPTIMAL">D-Optimal (Custom)</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-[7.5px] text-[#788b9e] block mb-0.5">CENTER REPLICATES</label>
                    <input type="number" min={0} max={10} value={study.centerPoints} onChange={(e) => updateStudy((s) => ({ ...s, centerPoints: Number(e.target.value) }), false)} className="w-full px-1.5 py-1 bg-[#0a0f14] border border-[#263340]" />
                  </div>
                  {study.designFamily === 'CCD' && (
                    <div className="col-span-2">
                      <label className="text-[7.5px] text-[#788b9e] block mb-0.5">CCD AXIAL ALPHA (α)</label>
                      <select value={study.ccdAlphaType} onChange={(e) => updateStudy((s) => ({ ...s, ccdAlphaType: e.target.value as CcdAlphaType }))} className="w-full px-1.5 py-1 bg-[#0a0f14] border border-[#263340] text-[#F5A623]">
                        <option value="rotatable">Rotatable (nf^¼)</option>
                        <option value="face">Face-Centered (α = 1.0)</option>
                        <option value="spherical">Spherical (√k)</option>
                        <option value="orthogonal">Orthogonal</option>
                        <option value="practical">Practical (k^¼)</option>
                      </select>
                    </div>
                  )}
                </div>

                <button type="button" onClick={handleRegenerateDesign} className="w-full py-1.5 bg-[#F5A623] text-[#101316] font-bold text-[8.5px]">
                  Generate Randomized Run Sheet
                </button>

                {/* Pre-Run Design Evaluation */}
                <div className="border border-[#223240] bg-[#070e14] p-2 space-y-1 text-[8px]">
                  <div className="text-cyan-300 font-bold uppercase">Pre-Run Design Evaluation</div>
                  <div className="grid grid-cols-3 gap-1">
                    <div><span className="text-[#788b9e]">Runs:</span> <strong>{study.evaluation.nRuns}</strong></div>
                    <div><span className="text-[#788b9e]">Avg Power:</span> <strong className={study.evaluation.avgPowerPct >= 80 ? 'text-emerald-300' : 'text-amber-300'}>{study.evaluation.avgPowerPct}%</strong></div>
                    <div><span className="text-[#788b9e]">D-Eff:</span> <strong>{study.evaluation.dEfficiency}%</strong></div>
                  </div>
                  {study.evaluation.aliasNotes.map((n, i) => <div key={i} className="text-[#9eb0c2]">• {n}</div>)}
                </div>
              </div>
            )}

            {step === 'runs' && (
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-1 text-[8px]">
                  <div className="flex gap-1">
                    <button type="button" onClick={() => setSortBy(sortBy === 'runOrder' ? 'stdOrder' : 'runOrder')} className="px-1.5 py-0.5 border border-[#2d4052] text-[#c7d4e2]">
                      Sort: {sortBy === 'runOrder' ? 'Run' : 'Std'}
                    </button>
                    <button type="button" onClick={() => setViewCoded((v) => !v)} className="px-1.5 py-0.5 border border-[#2d4052] text-cyan-300">
                      {viewCoded ? 'Coded' : 'Actual'}
                    </button>
                    <button type="button" onClick={() => setShowCsv((v) => !v)} className="px-1.5 py-0.5 border border-emerald-500/40 text-emerald-300 flex items-center gap-0.5">
                      <Upload className="w-2.5 h-2.5" /> CSV
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => updateStudy((s) => s, true)}
                    className="px-2 py-0.5 bg-[#F5A623] text-[#101316] font-bold flex items-center gap-1"
                  >
                    <Play className="w-2.5 h-2.5" /> Analyze
                  </button>
                </div>

                {showCsv && (
                  <div className="space-y-1 p-1.5 border border-emerald-500/40 bg-[#070e14]">
                    <textarea
                      rows={3}
                      placeholder="Paste CSV/TSV with header row (Factors first, then Responses)…"
                      value={csvText}
                      onChange={(e) => setCsvText(e.target.value)}
                      className="w-full p-1 bg-[#0a0f14] border border-[#263340] text-[8px]"
                    />
                    <button type="button" onClick={handleImportCsv} className="px-2 py-0.5 bg-emerald-500 text-[#071014] font-bold text-[8px]">Import Runs</button>
                  </div>
                )}

                <div className="border border-[#223240] bg-[#070e14] max-h-[340px] overflow-auto">
                  <table className="w-full text-left text-[7.5px]">
                    <thead className="bg-[#0e1620] text-[#788b9e] sticky top-0">
                      <tr>
                        <th className="p-1">Run</th>
                        <th className="p-1">Type</th>
                        {study.factors.map((f) => <th key={f.code} className="p-1 text-right">{f.code}</th>)}
                        {study.responses.map((r) => <th key={r.id} className="p-1 text-right text-[#F5A623]">{r.name.slice(0, 7)}</th>)}
                      </tr>
                    </thead>
                    <tbody>
                      {sortedRuns.map((run) => (
                        <tr key={run.stdOrder} className={`border-t border-[#1b2733] ${run.disabled ? 'opacity-40 line-through' : ''}`}>
                          <td className="p-1">
                            <button
                              type="button"
                              onClick={() => updateStudy((s) => ({ ...s, runs: s.runs.map((x) => x.stdOrder === run.stdOrder ? { ...x, disabled: !x.disabled } : x) }))}
                              title="Click to toggle include/exclude run"
                              className="text-cyan-300 font-bold"
                            >
                              {run.runOrder}
                            </button>
                          </td>
                          <td className="p-1 text-[#788b9e]">{run.pointType.slice(0, 4)}</td>
                          {study.factors.map((f) => (
                            <td key={f.code} className="p-1 text-right">
                              {viewCoded ? (run.coded[f.code] ?? 0).toFixed(2) : (run.actual[f.code] ?? 0)}
                            </td>
                          ))}
                          {study.responses.map((r) => (
                            <td key={r.id} className="p-0.5 text-right">
                              <input
                                type="number"
                                step="any"
                                value={run.responses[r.id] ?? ''}
                                onChange={(e) => {
                                  const val = e.target.value === '' ? null : Number(e.target.value);
                                  updateStudy((s) => ({
                                    ...s,
                                    runs: s.runs.map((x) => x.stdOrder === run.stdOrder ? { ...x, responses: { ...x.responses, [r.id]: val } } : x),
                                  }), false);
                                }}
                                className="w-[46px] px-0.5 py-0.5 bg-[#0a0f14] border border-[#263340] text-right text-[#e4ebf2]"
                              />
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* RIGHT: Pinned KPI + 8-Tab Statistical & QbD Inspector */}
        <div className="xl:col-span-7 space-y-2 font-mono">
          {/* Response Selector & #0B2A30 KPI Strip */}
          <div className="p-2.5 border border-[#1d545e] bg-[#0B2A30] space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-1 items-center">
                <span className="text-[7.5px] text-[#83bcc6] uppercase mr-1">Response:</span>
                {study.responses.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => setActiveRespId(r.id)}
                    className={`px-2 py-0.5 text-[8px] border ${
                      r.id === activeResp?.id ? 'border-[#F5A623] bg-[#F5A623]/20 text-[#F5A623] font-bold' : 'border-[#255b66] text-[#c7e6ec]'
                    }`}
                  >
                    {r.name} ({r.unit})
                  </button>
                ))}
              </div>
              {activeResp && (
                <div className="flex gap-1 text-[7.5px]">
                  <select
                    value={activeResp.transform}
                    onChange={(e) => updateStudy((s) => ({ ...s, responses: s.responses.map((x) => x.id === activeResp.id ? { ...x, transform: e.target.value as DoeTransform } : x) }))}
                    className="px-1 py-0.5 bg-[#071c21] border border-[#255b66] text-cyan-200"
                    title="Response Transform"
                  >
                    <option value="NONE">Transform: None</option>
                    <option value="LN">LN (Natural Log)</option>
                    <option value="SQRT">Square Root</option>
                    <option value="INVERSE">Inverse (1/Y)</option>
                    <option value="INVERSE_SQRT">Inv. Sqrt</option>
                  </select>
                  <select
                    value={activeResp.selectedModel}
                    onChange={(e) => updateStudy((s) => ({ ...s, responses: s.responses.map((x) => x.id === activeResp.id ? { ...x, selectedModel: e.target.value as DoeModelOrder, excludedTerms: [] } : x) }))}
                    className="px-1 py-0.5 bg-[#071c21] border border-[#255b66] text-[#F5A623]"
                    title="Model Order"
                  >
                    <option value="LINEAR">Model: Linear</option>
                    <option value="TWO_FI">Model: 2FI</option>
                    <option value="QUADRATIC">Model: Quadratic</option>
                    {isMixture && <option value="SPECIAL_CUBIC">Model: Special Cubic</option>}
                  </select>
                </div>
              )}
            </div>

            {activeAnalysis && (
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 text-[8px]">
                <div><div className="text-[#83bcc6] text-[7px]">R²</div><div className="text-[13px] font-bold text-[#F5A623]">{activeAnalysis.r2.toFixed(3)}</div></div>
                <div><div className="text-[#83bcc6] text-[7px]">ADJ R²</div><div className="text-[13px] font-bold text-[#e4ebf2]">{activeAnalysis.adjR2.toFixed(3)}</div></div>
                <div><div className="text-[#83bcc6] text-[7px]">PRED R²</div><div className="text-[13px] font-bold text-cyan-300">{activeAnalysis.predR2.toFixed(3)}</div></div>
                <div><div className="text-[#83bcc6] text-[7px]">ADEQ. PREC.</div><div className={`text-[13px] font-bold ${activeAnalysis.adeqPrecision >= 4 ? 'text-emerald-300' : 'text-rose-300'}`}>{activeAnalysis.adeqPrecision}</div></div>
                <div><div className="text-[#83bcc6] text-[7px]">MODEL p</div><div className="text-[11px] font-bold text-emerald-300">{activeAnalysis.modelP != null ? (activeAnalysis.modelP < 0.0001 ? '<0.0001' : activeAnalysis.modelP) : '—'}</div></div>
                <div><div className="text-[#83bcc6] text-[7px]">LOF p</div><div className={`text-[11px] font-bold ${activeAnalysis.lofP == null || activeAnalysis.lofP >= 0.05 ? 'text-emerald-300' : 'text-rose-300'}`}>{activeAnalysis.lofP ?? '—'}</div></div>
              </div>
            )}
          </div>

          {activeAnalysis?.warnings?.length ? (
            <div className="px-2 py-1 border border-amber-500/40 bg-amber-950/25 text-amber-200 text-[7.5px] flex items-start gap-1.5">
              <AlertTriangle className="w-3 h-3 shrink-0 mt-0.5" />
              <div>{activeAnalysis.warnings.join(' · ')}</div>
            </div>
          ) : null}

          {/* 8-Tab Switcher */}
          <div className="flex flex-wrap gap-1">
            {([
              ['fit', 'Fit Summary'],
              ['anova', 'ANOVA & Eq.'],
              ['effects', 'Effects'],
              ['diagnostics', 'Diagnostics (6)'],
              ['perturb', 'Perturbation'],
              ['contour', '2D Contour'],
              ['surface3d', '3D Surface'],
              ['optimize', 'Optimize & Confirm'],
            ] as Array<[M7Tab, string]>).map(([id, lbl]) => (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`px-2 py-1 text-[8px] border ${
                  tab === id ? 'border-[#F5A623] bg-[#F5A623]/15 text-[#F5A623] font-bold' : 'border-[#263340] bg-[#0a1016] text-[#9eb0c2] hover:border-[#F5A623]/60'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>

          {/* TAB 1: Fit Summary */}
          {tab === 'fit' && activeAnalysis && (
            <div className="ws-panel p-2.5 space-y-2 overflow-x-auto">
              <div className="text-[9px] text-[#F5A623] font-bold uppercase">Model Order Fit Summary (PRESS / Pred R² / Lack of Fit)</div>
              <table className="w-full text-left text-[8px]">
                <thead className="bg-[#0e1620] text-[#788b9e]">
                  <tr><th className="p-1.5">Model</th><th className="p-1.5 text-right">Terms</th><th className="p-1.5 text-right">Std Dev</th><th className="p-1.5 text-right">R²</th><th className="p-1.5 text-right">Adj R²</th><th className="p-1.5 text-right">Pred R²</th><th className="p-1.5 text-right">PRESS</th><th className="p-1.5 text-right">LOF p</th><th className="p-1.5">Status</th></tr>
                </thead>
                <tbody>
                  {activeAnalysis.fitSummary.map((f) => (
                    <tr key={f.order} className={`border-t border-[#1b2733] ${f.recommended ? 'bg-emerald-950/25' : ''}`}>
                      <td className="p-1.5 font-bold">{f.label}</td>
                      <td className="p-1.5 text-right">{f.termCount}</td>
                      <td className="p-1.5 text-right">{f.stdDev}</td>
                      <td className="p-1.5 text-right">{f.r2.toFixed(4)}</td>
                      <td className="p-1.5 text-right">{f.adjR2.toFixed(4)}</td>
                      <td className="p-1.5 text-right font-bold text-cyan-300">{f.predR2.toFixed(4)}</td>
                      <td className="p-1.5 text-right">{f.press}</td>
                      <td className="p-1.5 text-right">{f.lofPValue ?? '—'}</td>
                      <td className="p-1.5">
                        {f.aliased ? <span className="text-rose-300">Aliased</span> : f.recommended ? <span className="text-emerald-300 font-bold">Suggested</span> : <span className="text-[#788b9e]">OK</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="text-[8px] text-[#9eb0c2]">
                Max/Min Ratio: <strong>{activeAnalysis.maxMinRatio}</strong> · Box–Cox Recommendation: <strong className="text-cyan-300">{activeAnalysis.boxCoxRecommendation}</strong>
              </div>
            </div>
          )}

          {/* TAB 2: ANOVA & Equations */}
          {tab === 'anova' && activeAnalysis && (
            <div className="ws-panel p-2.5 space-y-2">
              <div className="text-[9px] text-[#F5A623] font-bold uppercase">ANOVA Table &amp; Model Equations</div>
              <div className="overflow-x-auto max-h-[220px]">
                <table className="w-full text-left text-[8px]">
                  <thead className="bg-[#0e1620] text-[#788b9e] sticky top-0">
                    <tr><th className="p-1">Source</th><th className="p-1 text-right">SS</th><th className="p-1 text-right">df</th><th className="p-1 text-right">MS</th><th className="p-1 text-right">F</th><th className="p-1 text-right">p-value</th></tr>
                  </thead>
                  <tbody>
                    {activeAnalysis.anova.map((row) => (
                      <tr key={row.source} className={`border-t border-[#1b2733] ${row.significant ? 'text-[#e4ebf2]' : 'text-[#8ea0b2]'}`}>
                        <td className="p-1 font-bold">{row.source}</td>
                        <td className="p-1 text-right">{row.ss}</td>
                        <td className="p-1 text-right">{row.df}</td>
                        <td className="p-1 text-right">{row.ms || '—'}</td>
                        <td className="p-1 text-right">{row.fValue ?? '—'}</td>
                        <td className={`p-1 text-right font-bold ${row.significant ? 'text-emerald-300' : ''}`}>
                          {row.pValue != null ? (row.pValue < 0.0001 ? '<0.0001' : row.pValue.toFixed(4)) : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="p-2 border border-[#223240] bg-[#070e14] space-y-1 text-[8px]">
                <div><span className="text-[#F5A623] font-bold">CODED EQ:</span> <span className="text-[#e4ebf2]">{activeAnalysis.codedEquation}</span></div>
                <div><span className="text-cyan-300 font-bold">ACTUAL EQ (blocks excluded):</span> <span className="text-[#c7d4e2]">{activeAnalysis.actualEquation}</span></div>
              </div>
            </div>
          )}

          {/* TAB 3: Effects (Half-Normal + Pareto) */}
          {tab === 'effects' && activeAnalysis && (
            <div className="ws-panel p-2.5 grid grid-cols-1 md:grid-cols-2 gap-2">
              <svg viewBox="0 0 260 155" className="w-full h-auto bg-[#0a1016] border border-[#223240]">
                <text x="130" y="13" textAnchor="middle" fontSize="8" fill="#F5A623">Half-Normal Plot (|Effect|)</text>
                {(() => {
                  const effs = [...activeAnalysis.effects].sort((a, b) => a.absEffect - b.absEffect);
                  const maxE = Math.max(0.1, ...effs.map((e) => e.absEffect));
                  return effs.map((e, i) => {
                    const p = 0.5 + ((i + 0.5) / Math.max(1, effs.length)) * 0.48;
                    const z = normalQuantile(p);
                    const x = 32 + (e.absEffect / maxE) * 208;
                    const y = 132 - Math.min(1, z / 2.6) * 106;
                    return (
                      <g key={e.term}>
                        <rect x={x - 3} y={y - 3} width="6" height="6" fill={e.positive ? '#F5A623' : '#38bdf8'} stroke="#0a1016" />
                        <text x={x} y={y - 5} fontSize="6.5" fill="#e4ebf2" textAnchor="middle">{e.term}</text>
                      </g>
                    );
                  });
                })()}
                <text x="130" y="148" textAnchor="middle" fontSize="6.8" fill="#788b9e">Standardized |Effect|</text>
              </svg>

              <svg viewBox="0 0 260 155" className="w-full h-auto bg-[#0a1016] border border-[#223240]">
                <text x="130" y="13" textAnchor="middle" fontSize="8" fill="#38bdf8">Pareto Chart (|t-value|)</text>
                {(() => {
                  const effs = activeAnalysis.effects.slice(0, 9);
                  const maxT = Math.max(2.5, ...effs.map((e) => e.tValue));
                  const bh = Math.min(14, 110 / Math.max(1, effs.length));
                  const tLineX = 40 + (2.1 / maxT) * 200;
                  return (
                    <>
                      <line x1={tLineX} y1="22" x2={tLineX} y2="138" stroke="#f43f5e" strokeDasharray="3,2" />
                      {effs.map((e, i) => {
                        const y = 26 + i * (bh + 2);
                        const w = Math.max(2, (e.tValue / maxT) * 200);
                        return (
                          <g key={e.term}>
                            <text x="36" y={y + bh * 0.72} fontSize="6.8" fill="#c7d4e2" textAnchor="end">{e.term}</text>
                            <rect x="40" y={y} width={w} height={bh} fill={e.positive ? '#F5A623' : '#38bdf8'} />
                            <text x={43 + w} y={y + bh * 0.72} fontSize="6.2" fill="#e4ebf2">{e.tValue.toFixed(1)}</text>
                          </g>
                        );
                      })}
                    </>
                  );
                })()}
              </svg>
            </div>
          )}

          {/* TAB 4: Diagnostics (6 Panels) */}
          {tab === 'diagnostics' && activeAnalysis && (
            <div className="ws-panel p-2.5 grid grid-cols-2 md:grid-cols-3 gap-1.5">
              {/* Normal % */}
              <svg viewBox="0 0 180 120" className="w-full h-auto bg-[#0a1016] border border-[#223240]">
                <text x="90" y="12" textAnchor="middle" fontSize="7" fill="#F5A623">Normal % Residuals</text>
                <line x1="25" y1="98" x2="155" y2="24" stroke="#f43f5e" strokeWidth="0.8" strokeDasharray="2,2" />
                {[...activeAnalysis.diagnostics].sort((a, b) => a.studentizedResid - b.studentizedResid).map((d, i, arr) => {
                  const z = normalQuantile((i + 0.5) / Math.max(1, arr.length));
                  const x = 90 + Math.max(-3, Math.min(3, d.studentizedResid)) * 20;
                  const y = 60 - Math.max(-2.5, Math.min(2.5, z)) * 16;
                  return <circle key={d.stdOrder} cx={x} cy={y} r="2.3" fill={d.flagged ? '#f43f5e' : '#38bdf8'} />;
                })}
              </svg>
              {/* Resid vs Pred */}
              <svg viewBox="0 0 180 120" className="w-full h-auto bg-[#0a1016] border border-[#223240]">
                <text x="90" y="12" textAnchor="middle" fontSize="7" fill="#F5A623">Resid vs Predicted</text>
                <line x1="20" y1="60" x2="165" y2="60" stroke="#334155" />
                <line x1="20" y1="28" x2="165" y2="28" stroke="#f43f5e" strokeDasharray="2,2" />
                <line x1="20" y1="92" x2="165" y2="92" stroke="#f43f5e" strokeDasharray="2,2" />
                {(() => {
                  const ps = activeAnalysis.diagnostics.map((d) => d.predicted);
                  const minP = Math.min(...ps), maxP = Math.max(...ps);
                  return activeAnalysis.diagnostics.map((d) => {
                    const x = 24 + ((d.predicted - minP) / Math.max(1e-6, maxP - minP)) * 136;
                    const y = 60 - Math.max(-3.5, Math.min(3.5, d.studentizedResid)) * 9;
                    return <circle key={d.stdOrder} cx={x} cy={y} r="2.3" fill="#F5A623" />;
                  });
                })()}
              </svg>
              {/* Resid vs Run */}
              <svg viewBox="0 0 180 120" className="w-full h-auto bg-[#0a1016] border border-[#223240]">
                <text x="90" y="12" textAnchor="middle" fontSize="7" fill="#F5A623">Resid vs Run (Outlier t)</text>
                <line x1="20" y1="60" x2="165" y2="60" stroke="#334155" />
                <line x1="20" y1="28" x2="165" y2="28" stroke="#f43f5e" strokeDasharray="2,2" />
                <line x1="20" y1="92" x2="165" y2="92" stroke="#f43f5e" strokeDasharray="2,2" />
                {activeAnalysis.diagnostics.map((d, i, arr) => {
                  const x = 24 + (i / Math.max(1, arr.length - 1)) * 136;
                  const y = 60 - Math.max(-3.5, Math.min(3.5, d.studentizedResid)) * 9;
                  return <circle key={d.stdOrder} cx={x} cy={y} r="2.3" fill="#22c55e" />;
                })}
              </svg>
              {/* Pred vs Actual */}
              <svg viewBox="0 0 180 120" className="w-full h-auto bg-[#0a1016] border border-[#223240]">
                <text x="90" y="12" textAnchor="middle" fontSize="7" fill="#F5A623">Predicted vs Actual</text>
                <line x1="24" y1="98" x2="156" y2="24" stroke="#38bdf8" strokeDasharray="2,2" />
                {(() => {
                  const vals = activeAnalysis.diagnostics.flatMap((d) => [d.actual, d.predicted]);
                  const mn = Math.min(...vals), mx = Math.max(...vals);
                  return activeAnalysis.diagnostics.map((d) => {
                    const x = 24 + ((d.actual - mn) / Math.max(1e-6, mx - mn)) * 132;
                    const y = 98 - ((d.predicted - mn) / Math.max(1e-6, mx - mn)) * 74;
                    return <circle key={d.stdOrder} cx={x} cy={y} r="2.3" fill="#F5A623" />;
                  });
                })()}
              </svg>
              {/* Box-Cox */}
              <svg viewBox="0 0 180 120" className="w-full h-auto bg-[#0a1016] border border-[#223240]">
                <text x="90" y="12" textAnchor="middle" fontSize="7" fill="#F5A623">Box–Cox (Best λ={activeAnalysis.boxCoxBestLambda})</text>
                {activeAnalysis.boxCoxCurve.length > 0 && (() => {
                  const ys = activeAnalysis.boxCoxCurve.map((p) => p.lnSse);
                  const mn = Math.min(...ys), mx = Math.max(...ys);
                  const xOf = (l: number) => 22 + ((l + 3) / 6) * 138;
                  const yOf = (v: number) => 98 - ((v - mn) / Math.max(0.1, mx - mn)) * 72;
                  const pts = activeAnalysis.boxCoxCurve.map((p) => `${xOf(p.lambda).toFixed(1)},${yOf(p.lnSse).toFixed(1)}`).join(' ');
                  return (
                    <>
                      <line x1={xOf(1)} y1="22" x2={xOf(1)} y2="100" stroke="#38bdf8" strokeDasharray="2,2" />
                      <line x1={xOf(activeAnalysis.boxCoxBestLambda)} y1="22" x2={xOf(activeAnalysis.boxCoxBestLambda)} y2="100" stroke="#22c55e" />
                      <polyline fill="none" stroke="#F5A623" strokeWidth="1.5" points={pts} />
                    </>
                  );
                })()}
              </svg>
              {/* Cook's Distance */}
              <svg viewBox="0 0 180 120" className="w-full h-auto bg-[#0a1016] border border-[#223240]">
                <text x="90" y="12" textAnchor="middle" fontSize="7" fill="#F5A623">Cook&apos;s Distance</text>
                {(() => {
                  const maxC = Math.max(1.0, activeAnalysis.cooksThreshold * 1.4, ...activeAnalysis.diagnostics.map((d) => d.cooksD));
                  const ly = 98 - (activeAnalysis.cooksThreshold / maxC) * 72;
                  return (
                    <>
                      <line x1="20" y1={ly} x2="162" y2={ly} stroke="#f43f5e" strokeDasharray="2,2" />
                      {activeAnalysis.diagnostics.map((d, i, arr) => {
                        const x = 24 + (i / Math.max(1, arr.length - 1)) * 134;
                        const h = (d.cooksD / maxC) * 72;
                        return <line key={d.stdOrder} x1={x} y1="98" x2={x} y2={98 - h} stroke={d.cooksD > activeAnalysis.cooksThreshold ? '#f43f5e' : '#38bdf8'} strokeWidth="2.5" />;
                      })}
                    </>
                  );
                })()}
              </svg>
            </div>
          )}

          {/* TAB 5: Perturbation / Trace Plot */}
          {tab === 'perturb' && activeAnalysis && (
            <div className="ws-panel p-2.5 space-y-1.5">
              <div className="text-[9px] text-[#F5A623] font-bold uppercase">Perturbation / Factor Sensitivity Plot (Centered at Coded 0)</div>
              <svg viewBox="0 0 500 180" className="w-full h-auto bg-[#0a1016] border border-[#223240]">
                {(() => {
                  const colors = ['#F5A623', '#38bdf8', '#22c55e', '#f43f5e', '#c084fc'];
                  const series = study.factors.map((f, idx) => {
                    const pts: Array<{ x: number; y: number }> = [];
                    for (let v = -1; v <= 1.001; v += 0.2) {
                      const pt: Record<string, number> = Object.fromEntries(study.factors.map((ff) => [ff.code, isMixture ? 1 / study.factors.length : 0]));
                      pt[f.code] = isMixture ? Math.max(0, Math.min(1, (v + 1) / 2)) : v;
                      pts.push({ x: v, y: predictResponseValue(activeAnalysis, pt) });
                    }
                    return { code: f.code, name: f.name, color: colors[idx % colors.length], pts };
                  });
                  const allY = series.flatMap((s) => s.pts.map((p) => p.y));
                  const minY = Math.min(...allY), maxY = Math.max(...allY);
                  const xOf = (v: number) => 46 + ((v + 1) / 2) * 428;
                  const yOf = (y: number) => 148 - ((y - minY) / Math.max(1e-6, maxY - minY)) * 116;
                  return (
                    <>
                      <line x1={xOf(0)} y1="24" x2={xOf(0)} y2="148" stroke="#334155" strokeDasharray="3,2" />
                      {series.map((s, idx) => (
                        <g key={s.code}>
                          <polyline fill="none" stroke={s.color} strokeWidth="2" points={s.pts.map((p) => `${xOf(p.x).toFixed(1)},${yOf(p.y).toFixed(1)}`).join(' ')} />
                          <text x={52 + idx * 92} y="16" fontSize="7.5" fill={s.color} fontWeight="bold">■ {s.code}: {s.name}</text>
                        </g>
                      ))}
                      <text x="40" y="34" fontSize="7" fill="#788b9e" textAnchor="end">{maxY.toFixed(1)}</text>
                      <text x="40" y="148" fontSize="7" fill="#788b9e" textAnchor="end">{minY.toFixed(1)}</text>
                      <text x="260" y="168" fontSize="7.5" fill="#788b9e" textAnchor="middle">Deviation from Reference Point (Coded -1 → +1)</text>
                    </>
                  );
                })()}
              </svg>
            </div>
          )}

          {/* TAB 6: 2D Contour (Perceptually Uniform Colorblind-Safe) */}
          {tab === 'contour' && activeAnalysis && fX && fY && (
            <div className="ws-panel p-2.5 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[8px]">
                <div className="flex items-center gap-1.5">
                  <span className="text-[#788b9e]">X:</span>
                  <select value={fX.code} onChange={(e) => setAxisX(e.target.value)} className="px-1 py-0.5 bg-[#0a0f14] border border-[#263340]">{study.factors.map((f) => <option key={f.code} value={f.code}>{f.code}: {f.name}</option>)}</select>
                  <span className="text-[#788b9e]">Y:</span>
                  <select value={fY.code} onChange={(e) => setAxisY(e.target.value)} className="px-1 py-0.5 bg-[#0a0f14] border border-[#263340]">{study.factors.map((f) => <option key={f.code} value={f.code}>{f.code}: {f.name}</option>)}</select>
                </div>
                <select value={palette} onChange={(e) => setPalette(e.target.value as DoeColorPalette)} className="px-1 py-0.5 bg-[#0a0f14] border border-[#263340] text-[#F5A623]">
                  <option value="VIRIDIS">Viridis (Colorblind-safe)</option>
                  <option value="PLASMA">Plasma</option>
                  <option value="CIVIDIS">Cividis</option>
                </select>
              </div>
              <svg viewBox="0 0 420 210" className="w-full h-auto bg-[#0a1016] border border-[#223240]" onMouseLeave={() => setHoverInfo(null)}>
                {(() => {
                  const N = 22;
                  const cells: Array<{ i: number; j: number; val: number; cx: number; cy: number }> = [];
                  for (let i = 0; i < N; i++) {
                    for (let j = 0; j < N; j++) {
                      const cx = -1 + (i / (N - 1)) * 2;
                      const cy = -1 + (j / (N - 1)) * 2;
                      const pt: Record<string, number> = Object.fromEntries(study.factors.map((f) => [f.code, sliceCoded[f.code] ?? (isMixture ? 1 / study.factors.length : 0)]));
                      pt[fX.code] = isMixture ? (cx + 1) / 2 : cx;
                      pt[fY.code] = isMixture ? (cy + 1) / 2 : cy;
                      cells.push({ i, j, val: predictResponseValue(activeAnalysis, pt), cx, cy });
                    }
                  }
                  const mn = Math.min(...cells.map((c) => c.val));
                  const mx = Math.max(...cells.map((c) => c.val));
                  const cw = 330 / N;
                  const ch = 160 / N;
                  return (
                    <>
                      {cells.map((c) => (
                        <rect
                          key={`${c.i}-${c.j}`}
                          x={50 + c.i * cw}
                          y={18 + (N - 1 - c.j) * ch}
                          width={cw + 0.6}
                          height={ch + 0.6}
                          fill={mapPaletteColor((c.val - mn) / Math.max(1e-6, mx - mn), palette)}
                          onMouseEnter={() =>
                            setHoverInfo(`${fX.code}=${codedToActual(c.cx, fX.low, fX.high, isMixture, study.mixtureTotal)}, ${fY.code}=${codedToActual(c.cy, fY.low, fY.high, isMixture, study.mixtureTotal)} → ${activeResp.name} ≈ ${c.val.toFixed(2)} ${activeResp.unit}`)
                          }
                        />
                      ))}
                      <text x="215" y="198" fontSize="8" fill="#c7d4e2" textAnchor="middle">{fX.code}: {fX.name} ({fX.low} → {fX.high} {fX.unit})</text>
                      <text x="392" y="28" fontSize="7" fill="#e4ebf2">{mx.toFixed(1)}</text>
                      <text x="392" y="176" fontSize="7" fill="#e4ebf2">{mn.toFixed(1)}</text>
                    </>
                  );
                })()}
              </svg>
              {study.factors.filter((f) => f.code !== fX.code && f.code !== fY.code).map((f) => (
                <div key={f.code} className="flex items-center gap-2 text-[8px]">
                  <span className="w-28 text-[#9eb0c2]">{f.code}: {f.name}</span>
                  <input type="range" min={-1} max={1} step={0.1} value={sliceCoded[f.code] ?? 0} onChange={(e) => setSliceCoded((p) => ({ ...p, [f.code]: Number(e.target.value) }))} className="flex-1" />
                  <span className="text-[#F5A623] w-16 text-right">{codedToActual(sliceCoded[f.code] ?? 0, f.low, f.high, isMixture, study.mixtureTotal)} {f.unit}</span>
                </div>
              ))}
              {hoverInfo && <div className="text-[8px] text-cyan-300 font-bold">{hoverInfo}</div>}
            </div>
          )}

          {/* TAB 7: Interactive 3D Response Surface */}
          {tab === 'surface3d' && activeAnalysis && fX && fY && (
            <div className="ws-panel p-2.5 space-y-2">
              <div className="flex flex-wrap items-center gap-3 text-[8px]">
                <label className="flex items-center gap-1">Yaw <input type="range" min={-90} max={90} value={yawDeg} onChange={(e) => setYawDeg(Number(e.target.value))} /></label>
                <label className="flex items-center gap-1">Pitch <input type="range" min={10} max={60} value={pitchDeg} onChange={(e) => setPitchDeg(Number(e.target.value))} /></label>
                <select value={palette} onChange={(e) => setPalette(e.target.value as DoeColorPalette)} className="px-1 py-0.5 bg-[#0a0f14] border border-[#263340] text-[#F5A623]">
                  <option value="VIRIDIS">Viridis</option>
                  <option value="PLASMA">Plasma</option>
                  <option value="CIVIDIS">Cividis</option>
                </select>
              </div>
              <svg viewBox="0 0 460 220" className="w-full h-auto bg-[#0a1016] border border-[#223240]">
                {(() => {
                  const G = 12;
                  const yaw = (yawDeg * Math.PI) / 180;
                  const pitch = (pitchDeg * Math.PI) / 180;
                  const grid: number[][] = [];
                  let mn = Infinity, mx = -Infinity;
                  for (let i = 0; i <= G; i++) {
                    const row: number[] = [];
                    for (let j = 0; j <= G; j++) {
                      const cx = -1 + (i / G) * 2;
                      const cy = -1 + (j / G) * 2;
                      const pt: Record<string, number> = Object.fromEntries(study.factors.map((f) => [f.code, sliceCoded[f.code] ?? (isMixture ? 1 / study.factors.length : 0)]));
                      pt[fX.code] = isMixture ? (cx + 1) / 2 : cx;
                      pt[fY.code] = isMixture ? (cy + 1) / 2 : cy;
                      const v = predictResponseValue(activeAnalysis, pt);
                      mn = Math.min(mn, v); mx = Math.max(mx, v);
                      row.push(v);
                    }
                    grid.push(row);
                  }
                  const proj = (x: number, y: number, z: number) => {
                    const rx = x * Math.cos(yaw) - y * Math.sin(yaw);
                    const ry = x * Math.sin(yaw) + y * Math.cos(yaw);
                    return [230 + rx * 92, 132 + ry * Math.sin(pitch) * 84 - z * 62];
                  };
                  const quads: Array<{ pts: string; col: string; depth: number }> = [];
                  for (let i = 0; i < G; i++) {
                    for (let j = 0; j < G; j++) {
                      const x0 = -1 + (i / G) * 2, x1 = -1 + ((i + 1) / G) * 2;
                      const y0 = -1 + (j / G) * 2, y1 = -1 + ((j + 1) / G) * 2;
                      const norm = (v: number) => (v - mn) / Math.max(1e-6, mx - mn);
                      const z00 = norm(grid[i][j]), z10 = norm(grid[i + 1][j]), z11 = norm(grid[i + 1][j + 1]), z01 = norm(grid[i][j + 1]);
                      const avgZ = (z00 + z10 + z11 + z01) / 4;
                      const p0 = proj(x0, y0, z00), p1 = proj(x1, y0, z10), p2 = proj(x1, y1, z11), p3 = proj(x0, y1, z01);
                      const depth = (x0 + x1) * Math.sin(yaw) + (y0 + y1) * Math.cos(yaw);
                      quads.push({
                        pts: [p0, p1, p2, p3].map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' '),
                        col: mapPaletteColor(avgZ, palette),
                        depth,
                      });
                    }
                  }
                  quads.sort((a, b) => a.depth - b.depth);
                  return quads.map((q, idx) => <polygon key={idx} points={q.pts} fill={q.col} stroke="#0a1016" strokeWidth="0.4" />);
                })()}
              </svg>
            </div>
          )}

          {/* TAB 8: Derringer–Suich Optimization & Confirmation */}
          {tab === 'optimize' && (
            <div className="ws-panel p-2.5 space-y-2.5">
              <div className="text-[9px] text-[#F5A623] font-bold uppercase">Multi-Response Desirability Optimization (Top Solutions)</div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-[8px]">
                  <thead className="bg-[#0e1620] text-[#788b9e]">
                    <tr>
                      <th className="p-1">#</th>
                      {study.factors.map((f) => <th key={f.code} className="p-1 text-right">{f.code}</th>)}
                      {study.responses.map((r) => <th key={r.id} className="p-1 text-right text-cyan-300">{r.name.slice(0, 8)}</th>)}
                      <th className="p-1 text-right text-[#F5A623]">D</th>
                      <th className="p-1"></th>
                    </tr>
                  </thead>
                  <tbody>
                    {study.optimizationSolutions.map((sol) => (
                      <tr key={sol.rank} className={`border-t border-[#1b2733] ${sol.rank === 1 ? 'bg-emerald-950/25' : ''}`}>
                        <td className="p-1 font-bold">{sol.rank}</td>
                        {study.factors.map((f) => <td key={f.code} className="p-1 text-right">{sol.actual[f.code]}</td>)}
                        {study.responses.map((r) => <td key={r.id} className="p-1 text-right">{sol.predicted[r.id]}</td>)}
                        <td className="p-1 text-right font-bold text-[#F5A623]">{sol.overallDesirability.toFixed(3)}</td>
                        <td className="p-1 text-right">
                          <button
                            type="button"
                            onClick={() => updateStudy((s) => ({ ...s, confirmationSettings: sol.actual }))}
                            className="px-1.5 py-0.5 border border-cyan-500/40 text-cyan-300 text-[7px]"
                          >
                            Use
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="border-t border-[#223240] pt-2 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[8.5px] text-cyan-300 font-bold uppercase">Confirmation Runs (95% PI Pass/Fail Gate)</span>
                  <button type="button" onClick={handleApplyConfirmation} className="px-2 py-0.5 bg-[#F5A623] text-[#101316] font-bold text-[8px]">Check 95% PI</button>
                </div>
                <div className="space-y-1">
                  {study.confirmationChecks.map((chk) => (
                    <div key={chk.responseId} className="grid grid-cols-12 gap-1 items-center p-1.5 border border-[#223240] bg-[#0a1016] text-[8px]">
                      <div className="col-span-3 font-bold truncate">{chk.responseName}</div>
                      <div className="col-span-3 text-[#9eb0c2]">Pred: {chk.predictedMean} [{chk.piLow}–{chk.piHigh}]</div>
                      <input
                        placeholder="Obs e.g. 90.2, 89.8"
                        value={confObsText[chk.responseId] || ''}
                        onChange={(e) => setConfObsText((p) => ({ ...p, [chk.responseId]: e.target.value }))}
                        className="col-span-4 px-1 py-0.5 bg-[#070e14] border border-[#263340] text-[#e4ebf2]"
                      />
                      <div className="col-span-2 text-right">
                        <span className={`px-1.5 py-0.5 border text-[7px] font-bold ${
                          chk.status === 'PASS' ? 'border-emerald-500/50 text-emerald-300' :
                          chk.status === 'FAIL' ? 'border-rose-500/50 text-rose-300' :
                          'border-[#334155] text-[#9eb0c2]'
                        }`}>
                          {chk.status === 'PASS' && <CheckCircle2 className="w-2.5 h-2.5 inline mr-0.5" />}
                          {chk.status}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Footer Status Bar */}
      <div className="ws-panel px-2.5 py-1 flex flex-wrap items-center justify-between text-[8px] font-mono text-[#788b9e]">
        <span>DoE Engine: READY (Clean-Room Public-Domain Math) | Runs: {study.runs.length} | Active: {study.doe_id}</span>
        <span>Palettes: Perceptually Uniform (Viridis/Plasma/Cividis) | EXP_ID: {ledger.experiment_id}</span>
      </div>
    </div>
  );
};
