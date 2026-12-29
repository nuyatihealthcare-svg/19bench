import React, { useMemo, useState } from 'react';
import {
  Activity,
  BarChart3,
  CheckCircle2,
  Copy,
  Download,
  FlaskConical,
  Grid,
  Layers,
  Lock,
  Plus,
  RefreshCw,
  RotateCcw,
  Sliders,
  Sparkles,
  Target,
  Trash2,
  TrendingUp,
  Unlock,
  Upload,
} from 'lucide-react';
import type { ExperimentLedger } from '../../types/experiment';
import type {
  CcdAlphaType,
  DoeColorPalette,
  DoeDesignFamily,
  DoeFactorDef,
  DoeModelOrder,
  DoeResponseDef,
  DoeTransform,
  Module7Assessment,
  Module7Study,
  OptimizationGoal,
} from '../../types/module7';
import {
  analyzeFullStudy,
  backwardEliminationTerms,
  checkMixtureConstraints,
  computeDesignSpaceOverlay,
  computePredictionIntervals,
  createCurcuminSlnBbdDemo,
  createGranulationPbDemo,
  createMicroemulsionMixtureDemo,
  evaluateConfirmation,
  exportStudyCsv,
  foldOverStudy,
  formatFactorLevel,
  generateDoeRuns,
  mapPaletteColor,
  normalQuantile,
  parseDoeCsv,
  predictResponseValue,
  promoteScreeningToRsm,
  toLegacyDoeData,
} from './doeEngine';

interface Props {
  ledger: ExperimentLedger;
  manualId?: string;
  updateLedger: (updater: (prev: ExperimentLedger) => ExperimentLedger) => void;
}

type LeftStep = 1 | 2 | 3 | 4;
type RightTab =
  | 'fit'
  | 'anova'
  | 'effects'
  | 'diag'
  | 'interact'
  | 'contour'
  | 'surface3d'
  | 'overlay'
  | 'optimize';

const DESIGN_OPTIONS: Array<{ value: DoeDesignFamily; label: string; group: string; tip: string }> = [
  { value: 'PLACKETT_BURMAN', label: 'Plackett–Burman (12-run)', group: 'Screening', tip: 'Orthogonal Resolution III screening for 4–11 factors' },
  { value: 'DEFINITIVE_SCREENING', label: 'Definitive Screening (DSD)', group: 'Screening', tip: '3-level orthogonal screening capturing curvature simultaneously' },
  { value: 'FRACTIONAL_FACTORIAL', label: 'Fractional Factorial (2^(k-1))', group: 'Factorial', tip: 'Half-fraction factorial to screen key main effects efficiently' },
  { value: 'FULL_FACTORIAL', label: 'Full Factorial (2^k)', group: 'Factorial', tip: 'All corner combinations — unaliased main effects & interactions' },
  { value: 'BOX_BEHNKEN', label: 'Box–Behnken (BBD)', group: 'RSM', tip: '3-level rotatable RSM without extreme corner runs' },
  { value: 'CCD', label: 'Central Composite (CCD)', group: 'RSM', tip: 'Factorial + axial star points + center points for quadratic curvature' },
  { value: 'D_OPTIMAL', label: 'D-Optimal Custom', group: 'Optimal', tip: 'Maximizes information determinant for compact parameter precision' },
  { value: 'I_OPTIMAL', label: 'I-Optimal Custom', group: 'Optimal', tip: 'Minimizes average prediction variance across the design space' },
  { value: 'SIMPLEX_CENTROID', label: 'Simplex-Centroid', group: 'Mixture', tip: 'Vertices + binary/ternary centroids + check blends (sum = 100%)' },
  { value: 'SIMPLEX_LATTICE', label: 'Simplex-Lattice {q,2}', group: 'Mixture', tip: 'Augmented degree-2 mixture lattice for formulation blending' },
];

const TRANSFORMS: Array<{ value: DoeTransform; label: string }> = [
  { value: 'NONE', label: 'None' },
  { value: 'LN', label: 'Log (ln)' },
  { value: 'SQRT', label: 'Sqrt' },
  { value: 'INVERSE', label: 'Inverse (1/y)' },
  { value: 'INVERSE_SQRT', label: 'Inv. Sqrt' },
];

const MODEL_ORDERS: Array<{ value: DoeModelOrder; label: string }> = [
  { value: 'MEAN', label: 'Mean' },
  { value: 'LINEAR', label: 'Linear' },
  { value: 'TWO_FI', label: '2FI' },
  { value: 'QUADRATIC', label: 'Quadratic' },
  { value: 'SPECIAL_CUBIC', label: 'Special Cubic' },
];

const GOALS: OptimizationGoal[] = ['MAXIMIZE', 'MINIMIZE', 'TARGET', 'IN_RANGE'];

function migrateStudy(raw: Module7Study): Module7Study {
  const needsRecompute =
    !raw.evaluation?.termCorrelation ||
    !Array.isArray(raw.evaluation.termCorrelation.terms) ||
    !Array.isArray(raw.evaluation.termCorrelation.matrix) ||
    raw.evaluation.iEfficiency == null ||
    raw.evaluation.maxVif == null ||
    raw.replicates == null ||
    raw.evalDeltaSigma == null ||
    Object.values(raw.analyses || {}).some((a) => a.aicc == null || a.bic == null);

  const normalized: Module7Study = {
    ...raw,
    stage: raw.stage || (raw.designFamily === 'SIMPLEX_CENTROID' || raw.designFamily === 'SIMPLEX_LATTICE' ? 'MIXTURE' : raw.designFamily === 'PLACKETT_BURMAN' ? 'SCREENING' : 'RSM_OPTIMIZATION'),
    replicates: raw.replicates ?? 1,
    evalDeltaSigma: raw.evalDeltaSigma ?? 2.0,
    centerPoints: raw.centerPoints ?? 3,
    mixtureTotal: raw.mixtureTotal ?? 100,
    confirmationRunsCount: raw.confirmationRunsCount ?? 3,
    confirmationSettings: raw.confirmationSettings || {},
    confirmationChecks: raw.confirmationChecks || [],
    optimizationSolutions: raw.optimizationSolutions || [],
    analyses: raw.analyses || {},
    factors: raw.factors || [],
    responses: raw.responses || [],
    runs: raw.runs || [],
  };

  if (needsRecompute && normalized.factors.length > 0 && normalized.responses.length > 0 && normalized.runs.length > 0) {
    return analyzeFullStudy(normalized);
  }
  return normalized;
}

function initAssessment(ledger: ExperimentLedger): Module7Assessment {
  try {
    const existing = ledger.module7_assessment;
    if (existing && Array.isArray(existing.studies) && existing.studies.length > 0) {
      const migrated = existing.studies.map((st) => migrateStudy(st));
      const activeId = migrated.some((s) => s.doe_id === existing.active_doe_id)
        ? existing.active_doe_id
        : migrated[0].doe_id;
      return {
        ...existing,
        studies: migrated,
        active_doe_id: activeId,
      };
    }
  } catch (err) {
    console.warn('Module 7 legacy state migration failed; loading fresh demos.', err);
  }
  const s1 = createCurcuminSlnBbdDemo('DOE-1');
  const s2 = createMicroemulsionMixtureDemo('DOE-2');
  const s3 = createGranulationPbDemo('DOE-3');
  return {
    studies: [s1, s2, s3],
    active_doe_id: s1.doe_id,
    locked_doe_id: undefined,
  };
}

function fmt(n: number | null | undefined, digits = 3): string {
  if (n == null || !Number.isFinite(n)) return '—';
  return n.toFixed(digits);
}

export const Module7DoeWorkbench: React.FC<Props> = ({ ledger, updateLedger }) => {
  const assessment = useMemo(() => initAssessment(ledger), [ledger]);
  const activeStudy = useMemo(
    () => assessment.studies.find((s) => s.doe_id === assessment.active_doe_id) || assessment.studies[0],
    [assessment]
  );

  const [leftStep, setLeftStep] = useState<LeftStep>(1);
  const [rightTab, setRightTab] = useState<RightTab>('fit');
  const [activeRespId, setActiveRespId] = useState<string>(activeStudy.responses[0]?.id || 'r1');
  const [sortBy, setSortBy] = useState<'std' | 'run'>('std');
  const [showCoded, setShowCoded] = useState(false);
  const [csvText, setCsvText] = useState('');
  const [showCsvModal, setShowCsvModal] = useState(false);
  const [csvNotice, setCsvNotice] = useState<string | null>(null);
  const [palette, setPalette] = useState<DoeColorPalette>('VIRIDIS');
  const [xFactor, setXFactor] = useState<string>(activeStudy.factors[0]?.code || 'A');
  const [yFactor, setYFactor] = useState<string>(activeStudy.factors[1]?.code || 'B');
  const [sliceCoded, setSliceCoded] = useState<Record<string, number>>({});
  const [hoverInfo, setHoverInfo] = useState<{ x: number; y: number; pred: number } | null>(null);
  const [rotYaw, setRotYaw] = useState(0.75);
  const [rotPitch, setRotPitch] = useState(0.55);
  const [dragging, setDragging] = useState<{ x: number; y: number } | null>(null);

  const isMix = activeStudy.designFamily === 'SIMPLEX_CENTROID' || activeStudy.designFamily === 'SIMPLEX_LATTICE';
  const activeResponse = activeStudy.responses.find((r) => r.id === activeRespId) || activeStudy.responses[0];
  const activeAnalysis = activeResponse ? activeStudy.analyses[activeResponse.id] : undefined;
  const topSol = activeStudy.optimizationSolutions[0];
  const mixCheck = isMix ? checkMixtureConstraints(activeStudy.factors, activeStudy.mixtureTotal) : null;

  const commitAssessment = (nextAssessment: Module7Assessment) => {
    const active = nextAssessment.studies.find((s) => s.doe_id === nextAssessment.active_doe_id) || nextAssessment.studies[0];
    updateLedger((prev) => ({
      ...prev,
      module7_assessment: nextAssessment,
      m7: active ? toLegacyDoeData(active) : prev.m7,
    }));
  };

  const updateStudy = (mutator: (s: Module7Study) => Module7Study, reanalyze = true) => {
    const studies = assessment.studies.map((s) => {
      if (s.doe_id !== activeStudy.doe_id) return s;
      const updated = mutator(s);
      return reanalyze ? analyzeFullStudy(updated) : updated;
    });
    commitAssessment({ ...assessment, studies });
  };

  const switchStudy = (doe_id: string) => {
    const target = assessment.studies.find((s) => s.doe_id === doe_id);
    if (!target) return;
    setActiveRespId(target.responses[0]?.id || 'r1');
    setXFactor(target.factors[0]?.code || 'A');
    setYFactor(target.factors[1]?.code || 'B');
    setSliceCoded({});
    commitAssessment({ ...assessment, active_doe_id: doe_id });
  };

  const addDemoStudy = (kind: 'BBD' | 'MIX' | 'PB') => {
    const nextNum = assessment.studies.length + 1;
    const id = `DOE-${nextNum}`;
    const fresh =
      kind === 'BBD'
        ? createCurcuminSlnBbdDemo(id)
        : kind === 'MIX'
          ? createMicroemulsionMixtureDemo(id)
          : createGranulationPbDemo(id);
    setActiveRespId(fresh.responses[0]?.id || 'r1');
    setXFactor(fresh.factors[0]?.code || 'A');
    setYFactor(fresh.factors[1]?.code || 'B');
    commitAssessment({
      ...assessment,
      studies: [...assessment.studies, fresh],
      active_doe_id: fresh.doe_id,
    });
  };

  const duplicateStudy = () => {
    const id = `DOE-${assessment.studies.length + 1}`;
    const copy: Module7Study = {
      ...JSON.parse(JSON.stringify(activeStudy)),
      doe_id: id,
      label: `${activeStudy.label} (Copy)`,
      timestamp: new Date().toISOString(),
      locked_for_downstream: false,
    };
    commitAssessment({
      ...assessment,
      studies: [...assessment.studies, copy],
      active_doe_id: id,
    });
  };

  const deleteStudy = (doe_id: string) => {
    if (assessment.studies.length <= 1) return;
    const remaining = assessment.studies.filter((s) => s.doe_id !== doe_id);
    const nextActive = assessment.active_doe_id === doe_id ? remaining[0].doe_id : assessment.active_doe_id;
    commitAssessment({
      ...assessment,
      studies: remaining,
      active_doe_id: nextActive,
      locked_doe_id: assessment.locked_doe_id === doe_id ? undefined : assessment.locked_doe_id,
    });
  };

  const toggleLock = () => {
    const nextLocked = assessment.locked_doe_id === activeStudy.doe_id ? undefined : activeStudy.doe_id;
    const studies = assessment.studies.map((s) => ({
      ...s,
      locked_for_downstream: s.doe_id === nextLocked,
    }));
    commitAssessment({ ...assessment, studies, locked_doe_id: nextLocked });
  };

  const regenerateDesign = (override?: Partial<Pick<Module7Study, 'designFamily' | 'ccdAlphaType' | 'centerPoints' | 'replicates'>>) => {
    updateStudy((s) => {
      const family = override?.designFamily ?? s.designFamily;
      const ccdAlphaType = override?.ccdAlphaType ?? s.ccdAlphaType;
      const centerPoints = override?.centerPoints ?? s.centerPoints;
      const replicates = override?.replicates ?? s.replicates;
      const isNextMix = family === 'SIMPLEX_CENTROID' || family === 'SIMPLEX_LATTICE';
      const factors: DoeFactorDef[] = s.factors.map((f) => ({
        ...f,
        type: isNextMix ? 'MIXTURE' : 'NUMERIC',
      }));
      const { runs, alphaValue } = generateDoeRuns({
        factors,
        responses: s.responses,
        family,
        ccdAlphaType,
        centerPoints,
        replicates,
        mixtureTotal: s.mixtureTotal,
        randomize: true,
      });
      // Carry over existing response values by stdOrder if run counts match
      runs.forEach((r, idx) => {
        const old = s.runs[idx];
        if (old) r.responses = { ...old.responses };
      });
      return {
        ...s,
        designFamily: family,
        ccdAlphaType,
        centerPoints,
        replicates,
        factors,
        runs,
        evaluation: { ...s.evaluation, alphaValue },
      };
    });
  };

  const addFactor = () => {
    if (activeStudy.factors.length >= 8) return;
    const code = String.fromCharCode(65 + activeStudy.factors.length);
    const nextFactor: DoeFactorDef = {
      id: `f_${Date.now()}`,
      code,
      name: `Factor ${code}`,
      unit: 'unit',
      low: isMix ? 0 : 1,
      high: isMix ? 100 : 10,
      type: isMix ? 'MIXTURE' : 'NUMERIC',
    };
    updateStudy((s) => {
      const factors = [...s.factors, nextFactor];
      const { runs, alphaValue } = generateDoeRuns({
        factors,
        responses: s.responses,
        family: s.designFamily,
        ccdAlphaType: s.ccdAlphaType,
        centerPoints: s.centerPoints,
        replicates: s.replicates,
        mixtureTotal: s.mixtureTotal,
        randomize: true,
      });
      return { ...s, factors, runs, evaluation: { ...s.evaluation, alphaValue } };
    });
  };

  const addResponse = () => {
    if (activeStudy.responses.length >= 6) return;
    const id = `r_${Date.now()}`;
    const nextResp: DoeResponseDef = {
      id,
      name: `Response ${activeStudy.responses.length + 1}`,
      unit: '%',
      goal: 'MAXIMIZE',
      lowerLimit: 0,
      upperLimit: 100,
      weight: 1,
      importance: 3,
      transform: 'NONE',
      selectedModel: isMix ? 'TWO_FI' : 'QUADRATIC',
      excludedTerms: [],
    };
    updateStudy((s) => ({ ...s, responses: [...s.responses, nextResp] }));
    setActiveRespId(id);
  };

  const runBackwardElimination = () => {
    if (!activeResponse) return;
    const excluded = backwardEliminationTerms(activeStudy.factors, activeStudy.runs, activeResponse, isMix, 0.10);
    updateStudy((s) => ({
      ...s,
      responses: s.responses.map((r) => (r.id === activeResponse.id ? { ...r, excludedTerms: excluded } : r)),
    }));
  };

  const toggleEffectTerm = (term: string) => {
    if (!activeResponse) return;
    updateStudy((s) => ({
      ...s,
      responses: s.responses.map((r) => {
        if (r.id !== activeResponse.id) return r;
        const set = new Set(r.excludedTerms || []);
        if (set.has(term)) set.delete(term);
        else set.add(term);
        return { ...r, excludedTerms: Array.from(set) };
      }),
    }));
  };

  const handleExportCsv = () => {
    const csv = exportStudyCsv(activeStudy);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeStudy.doe_id}_${activeStudy.designFamily}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportCsv = () => {
    const parsed = parseDoeCsv(csvText);
    if (!parsed.rows.length) {
      setCsvNotice('No valid numeric rows found. Include a header row + comma/tab-separated numbers.');
      return;
    }
    updateStudy((s) => {
      const nextRuns = s.runs.map((r, i) => {
        const vals = parsed.rows[i];
        if (!vals) return r;
        const nextResp = { ...r.responses };
        // Map last M columns to responses
        const offset = Math.max(0, vals.length - s.responses.length);
        s.responses.forEach((res, j) => {
          const v = vals[offset + j];
          if (Number.isFinite(v)) nextResp[res.id] = v;
        });
        return { ...r, responses: nextResp };
      });
      return { ...s, runs: nextRuns };
    });
    setCsvNotice(`Imported ${parsed.rows.length} rows into response columns.`);
    setTimeout(() => {
      setShowCsvModal(false);
      setCsvNotice(null);
    }, 900);
  };

  const sortedRuns = useMemo(() => {
    const copy = [...activeStudy.runs];
    copy.sort((a, b) => (sortBy === 'std' ? a.stdOrder - b.stdOrder : a.runOrder - b.runOrder));
    return copy;
  }, [activeStudy.runs, sortBy]);

  const effectiveSlice = useMemo(() => {
    const base: Record<string, number> = {};
    for (const f of activeStudy.factors) {
      base[f.code] = sliceCoded[f.code] ?? (isMix ? Number((1 / activeStudy.factors.length).toFixed(3)) : 0);
    }
    return base;
  }, [activeStudy.factors, isMix, sliceCoded]);

  const safeX = activeStudy.factors.some((f) => f.code === xFactor) ? xFactor : activeStudy.factors[0]?.code || 'A';
  const safeY =
    activeStudy.factors.some((f) => f.code === yFactor) && yFactor !== safeX
      ? yFactor
      : activeStudy.factors.find((f) => f.code !== safeX)?.code || safeX;

  const overlayResult = useMemo(
    () => (rightTab === 'overlay' ? computeDesignSpaceOverlay(activeStudy, safeX, safeY, effectiveSlice, 34) : null),
    [rightTab, activeStudy, safeX, safeY, effectiveSlice]
  );

  // Contour grid & 3D surface grid
  const surfaceData = useMemo(() => {
    if (!activeAnalysis) return null;
    const n = 22;
    const zGrid: number[][] = [];
    let zMin = Infinity;
    let zMax = -Infinity;
    for (let yi = 0; yi < n; yi++) {
      const row: number[] = [];
      const yFrac = yi / (n - 1);
      const yVal = isMix ? yFrac : -1 + 2 * yFrac;
      for (let xi = 0; xi < n; xi++) {
        const xFrac = xi / (n - 1);
        const xVal = isMix ? xFrac : -1 + 2 * xFrac;
        const pt: Record<string, number> = { ...effectiveSlice, [safeX]: xVal, [safeY]: yVal };
        if (isMix) {
          const rem = Math.max(0, 1 - xVal - yVal);
          const other = activeStudy.factors.find((f) => f.code !== safeX && f.code !== safeY);
          if (other) pt[other.code] = rem;
        }
        const z = predictResponseValue(activeAnalysis, pt);
        row.push(z);
        if (!isMix || xVal + yVal <= 1.001) {
          if (z < zMin) zMin = z;
          if (z > zMax) zMax = z;
        }
      }
      zGrid.push(row);
    }
    if (!Number.isFinite(zMin)) { zMin = 0; zMax = 1; }
    if (Math.abs(zMax - zMin) < 1e-6) zMax = zMin + 1;
    return { n, zGrid, zMin, zMax };
  }, [activeAnalysis, isMix, safeX, safeY, effectiveSlice, activeStudy.factors]);

  const confirmIntervals = useMemo(
    () =>
      computePredictionIntervals(
        activeStudy.factors,
        activeStudy.runs,
        activeStudy.responses,
        activeStudy.analyses,
        activeStudy.confirmationSettings,
        activeStudy.confirmationRunsCount || 3,
        isMix,
        activeStudy.mixtureTotal
      ),
    [activeStudy, isMix]
  );

  const updateObserved = (respId: string, raw: string) => {
    const vals = raw
      .split(/[,\s]+/)
      .map((v) => Number(v.trim()))
      .filter((v) => Number.isFinite(v));
    const prevObs: Record<string, number[]> = {};
    for (const c of activeStudy.confirmationChecks) prevObs[c.responseId] = c.observedValues;
    prevObs[respId] = vals;
    const checks = evaluateConfirmation(confirmIntervals, prevObs);
    updateStudy((s) => ({ ...s, confirmationChecks: checks }), false);
  };

  return (
    <div
      data-module="07"
      className="min-h-screen bg-[#070B0F] text-slate-100 p-4 md:p-5 space-y-4 font-sans"
    >
      {/* Top Header & Study Switcher */}
      <div className="bg-[#0C131A] border border-slate-800 rounded-xl p-4 flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="px-2 py-1 rounded bg-[#F5A623]/15 border border-[#F5A623]/40 text-[#F5A623] font-mono text-xs font-semibold">
              07/19
            </span>
            <div>
              <h1 className="text-lg font-semibold tracking-tight flex items-center gap-2">
                DoE & QbD Optimization Workbench
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-500/10 border border-emerald-500/30 text-emerald-300">
                  CLEAN-ROOM ENGINE v2
                </span>
              </h1>
              <p className="text-xs text-slate-400">
                Textbook Screening, RSM, Mixture, ANOVA, Diagnostics, QbD Design Space Overlay & Derringer–Suich Desirability
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={handleExportCsv}
              className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs flex items-center gap-1.5"
              title="Download run sheet as RFC-4180 CSV"
            >
              <Download className="w-3.5 h-3.5 text-slate-300" /> Export CSV
            </button>
            <button
              onClick={() => setShowCsvModal(true)}
              className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs flex items-center gap-1.5"
              title="Paste experimental response columns from CSV or Excel"
            >
              <Upload className="w-3.5 h-3.5 text-amber-400" /> Import CSV
            </button>
            <button
              onClick={toggleLock}
              className={`px-3 py-1.5 rounded-lg border text-xs font-medium flex items-center gap-1.5 ${
                assessment.locked_doe_id === activeStudy.doe_id
                  ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-300'
                  : 'bg-[#F5A623]/15 border-[#F5A623]/40 text-[#F5A623] hover:bg-[#F5A623]/25'
              }`}
              title="Lock this DoE study optimum for downstream Module 8–19 formulation handoff & Result PDF 2F"
            >
              {assessment.locked_doe_id === activeStudy.doe_id ? (
                <>
                  <Lock className="w-3.5 h-3.5" /> Locked for Downstream
                </>
              ) : (
                <>
                  <Unlock className="w-3.5 h-3.5" /> Lock Optimum
                </>
              )}
            </button>
          </div>
        </div>

        {/* Multi-Study Rail */}
        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-800/80">
          {assessment.studies.map((st) => {
            const active = st.doe_id === activeStudy.doe_id;
            const locked = assessment.locked_doe_id === st.doe_id;
            return (
              <div
                key={st.doe_id}
                className={`group flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs cursor-pointer transition ${
                  active
                    ? 'bg-[#0B2A30] border-[#F5A623] text-amber-200'
                    : 'bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-600'
                }`}
                onClick={() => switchStudy(st.doe_id)}
              >
                <span className="font-mono font-semibold">{st.doe_id}</span>
                <span className="text-[11px] opacity-85 truncate max-w-[140px]">{st.label}</span>
                {locked && <Lock className="w-3 h-3 text-emerald-400" />}
                {assessment.studies.length > 1 && (
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      deleteStudy(st.doe_id);
                    }}
                    className="opacity-40 hover:opacity-100 hover:text-rose-400 ml-0.5"
                    title="Delete study"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                )}
              </div>
            );
          })}
          <button
            onClick={duplicateStudy}
            className="px-2 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-[11px] text-slate-300 flex items-center gap-1"
            title="Duplicate active study"
          >
            <Copy className="w-3 h-3" /> Duplicate
          </button>
          <div className="flex items-center gap-1 ml-auto text-[11px]">
            <span className="text-slate-500 mr-1">Demos:</span>
            <button onClick={() => addDemoStudy('BBD')} className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-amber-300">
              + SLN BBD
            </button>
            <button onClick={() => addDemoStudy('MIX')} className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-cyan-300">
              + Mixture
            </button>
            <button onClick={() => addDemoStudy('PB')} className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-emerald-300">
              + PB-12 Screen
            </button>
          </div>
        </div>
      </div>

      {/* Main Two-Column Workbench */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        {/* LEFT COLUMN: 4-Step Wizard + Pinned #0B2A30 KPI Readout */}
        <div className="xl:col-span-4 space-y-4">
          {/* Pinned Phosphor KPI Card */}
          <div className="bg-[#0B2A30] border border-cyan-800/60 rounded-xl p-3.5 shadow-inner">
            <div className="flex items-center justify-between mb-2">
              <span className="text-[10px] font-mono uppercase tracking-wider text-cyan-300">
                Active Model Telemetry · {activeResponse?.name || '—'}
              </span>
              <span className="text-[10px] font-mono text-amber-300">
                {activeStudy.designFamily.replace(/_/g, ' ')} · N={activeStudy.runs.length}
              </span>
            </div>
            <div className="grid grid-cols-4 gap-2 font-mono">
              {[
                { k: 'R²', v: activeAnalysis ? fmt(activeAnalysis.r2, 3) : '—', tip: 'Coefficient of determination (variance explained)' },
                { k: 'Adj R²', v: activeAnalysis ? fmt(activeAnalysis.adjR2, 3) : '—', tip: 'Degrees-of-freedom adjusted R²' },
                { k: 'Pred R²', v: activeAnalysis ? fmt(activeAnalysis.predR2, 3) : '—', tip: 'Leave-one-out PRESS predictive R² (target within 0.20 of Adj R²)' },
                { k: 'Adeq P.', v: activeAnalysis ? fmt(activeAnalysis.adeqPrecision, 1) : '—', tip: 'Signal-to-noise ratio (> 4.0 desirable)' },
                { k: 'AICc', v: activeAnalysis ? fmt(activeAnalysis.aicc, 1) : '—', tip: 'Corrected Akaike Information Criterion (lower is better)' },
                { k: 'LOF p', v: activeAnalysis?.lofP != null ? fmt(activeAnalysis.lofP, 3) : '—', tip: 'Lack-of-Fit p-value (> 0.05 desired = non-significant)' },
                { k: 'Opt. D', v: topSol ? fmt(topSol.overallDesirability, 3) : '—', tip: 'Peak Derringer–Suich overall desirability (0–1)' },
                { k: 'POE %', v: topSol?.poeScorePct != null ? `${topSol.poeScorePct}%` : '—', tip: 'Propagation of Error robustness score under ±5% factor jitter' },
              ].map((m) => (
                <div
                  key={m.k}
                  title={m.tip}
                  className="bg-[#071D22] border border-cyan-900/50 rounded-lg px-2 py-1.5 text-center"
                >
                  <div className="text-[9px] text-cyan-400/80">{m.k}</div>
                  <div className="text-xs font-semibold text-amber-200">{m.v}</div>
                </div>
              ))}
            </div>
            {activeAnalysis && activeAnalysis.warnings.length > 0 && (
              <div className="mt-2.5 text-[11px] bg-amber-500/10 border border-amber-500/30 text-amber-200 rounded-lg px-2.5 py-1.5 space-y-0.5">
                {activeAnalysis.warnings.map((w, i) => (
                  <div key={i}>• {w}</div>
                ))}
              </div>
            )}
          </div>

          {/* 4-Step Wizard Tabs */}
          <div className="bg-[#0C131A] border border-slate-800 rounded-xl overflow-hidden">
            <div className="grid grid-cols-4 border-b border-slate-800 bg-slate-950/60">
              {([
                [1, '1. Define'],
                [2, '2. Design'],
                [3, '3. Eval'],
                [4, '4. Runs'],
              ] as Array<[LeftStep, string]>).map(([step, label]) => (
                <button
                  key={step}
                  onClick={() => setLeftStep(step)}
                  className={`py-2.5 text-[11px] font-mono font-medium transition border-b-2 ${
                    leftStep === step
                      ? 'border-[#F5A623] text-[#F5A623] bg-[#0B2A30]/40'
                      : 'border-transparent text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="p-3.5 space-y-4 max-h-[68vh] overflow-y-auto">
              {/* STEP 1: DEFINE FACTORS & RESPONSES */}
              {leftStep === 1 && (
                <>
                  <div className="space-y-2">
                    <label className="text-[11px] font-mono text-slate-400 block">Study Label</label>
                    <input
                      value={activeStudy.label}
                      onChange={(e) => updateStudy((s) => ({ ...s, label: e.target.value }), false)}
                      className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs focus:border-[#F5A623] outline-none"
                    />
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-mono uppercase text-amber-300">Factors ({activeStudy.factors.length})</span>
                      <button
                        onClick={addFactor}
                        className="text-[11px] px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center gap-1"
                      >
                        <Plus className="w-3 h-3" /> Add
                      </button>
                    </div>
                    <div className="space-y-2">
                      {activeStudy.factors.map((f) => (
                        <div key={f.id} className="bg-slate-900/80 border border-slate-800 rounded-lg p-2 space-y-1.5">
                          <div className="flex items-center gap-1.5">
                            <span className="w-6 h-6 rounded bg-[#0B2A30] text-amber-300 font-mono text-xs font-bold flex items-center justify-center">
                              {f.code}
                            </span>
                            <input
                              value={f.name}
                              onChange={(e) =>
                                updateStudy((s) => ({
                                  ...s,
                                  factors: s.factors.map((x) => (x.id === f.id ? { ...x, name: e.target.value } : x)),
                                }), false)
                              }
                              className="flex-1 bg-slate-950 border border-slate-800 rounded px-2 py-1 text-xs"
                            />
                            <input
                              value={f.unit}
                              onChange={(e) =>
                                updateStudy((s) => ({
                                  ...s,
                                  factors: s.factors.map((x) => (x.id === f.id ? { ...x, unit: e.target.value } : x)),
                                }), false)
                              }
                              className="w-16 bg-slate-950 border border-slate-800 rounded px-1.5 py-1 text-[11px] font-mono"
                              placeholder="unit"
                            />
                            {activeStudy.factors.length > 2 && (
                              <button
                                onClick={() =>
                                  updateStudy((s) => {
                                    const factors = s.factors.filter((x) => x.id !== f.id).map((x, idx) => ({ ...x, code: String.fromCharCode(65 + idx) }));
                                    const { runs, alphaValue } = generateDoeRuns({
                                      factors,
                                      responses: s.responses,
                                      family: s.designFamily,
                                      ccdAlphaType: s.ccdAlphaType,
                                      centerPoints: s.centerPoints,
                                      replicates: s.replicates,
                                      mixtureTotal: s.mixtureTotal,
                                    });
                                    return { ...s, factors, runs, evaluation: { ...s.evaluation, alphaValue } };
                                  })
                                }
                                className="text-slate-500 hover:text-rose-400"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                          <div className="grid grid-cols-3 gap-1.5 text-[10px]">
                            <select
                              value={f.type}
                              onChange={(e) => {
                                const t = e.target.value as DoeFactorDef['type'];
                                updateStudy((s) => ({
                                  ...s,
                                  factors: s.factors.map((x) =>
                                    x.id === f.id
                                      ? {
                                          ...x,
                                          type: t,
                                          levels: t === 'CATEGORICAL' ? x.levels || ['Level A', 'Level B'] : x.levels,
                                          discreteValues: t === 'DISCRETE' ? x.discreteValues || [x.low, Number(((x.low + x.high) / 2).toFixed(2)), x.high] : x.discreteValues,
                                        }
                                      : x
                                  ),
                                }), false);
                              }}
                              className="bg-slate-950 border border-slate-800 rounded px-1 py-0.5 font-mono text-cyan-300"
                              title="Factor type"
                            >
                              <option value="NUMERIC">Numeric</option>
                              <option value="DISCRETE">Discrete</option>
                              <option value="CATEGORICAL">Categor.</option>
                              {isMix && <option value="MIXTURE">Mixture</option>}
                            </select>
                            {f.type === 'CATEGORICAL' ? (
                              <input
                                value={(f.levels || ['Level A', 'Level B']).join(', ')}
                                onChange={(e) =>
                                  updateStudy((s) => ({
                                    ...s,
                                    factors: s.factors.map((x) =>
                                      x.id === f.id
                                        ? { ...x, levels: e.target.value.split(',').map((v) => v.trim()).filter(Boolean) }
                                        : x
                                    ),
                                  }), false)
                                }
                                placeholder="L1, L2"
                                className="col-span-2 bg-slate-950 border border-slate-800 rounded px-1.5 py-0.5 font-mono text-slate-200"
                                title="Comma-separated categorical level labels"
                              />
                            ) : f.type === 'DISCRETE' ? (
                              <input
                                value={(f.discreteValues || [f.low, f.high]).join(', ')}
                                onChange={(e) => {
                                  const nums = e.target.value.split(',').map((v) => Number(v.trim())).filter((n) => Number.isFinite(n));
                                  updateStudy((s) => ({
                                    ...s,
                                    factors: s.factors.map((x) =>
                                      x.id === f.id
                                        ? {
                                            ...x,
                                            discreteValues: nums,
                                            low: nums.length ? Math.min(...nums) : x.low,
                                            high: nums.length ? Math.max(...nums) : x.high,
                                          }
                                        : x
                                    ),
                                  }), false);
                                }}
                                placeholder="100, 200, 400"
                                className="col-span-2 bg-slate-950 border border-slate-800 rounded px-1.5 py-0.5 font-mono text-slate-200"
                                title="Comma-separated discrete allowed numeric values"
                              />
                            ) : (
                              <>
                                <label className="flex items-center gap-1 text-slate-400">
                                  Lo
                                  <input
                                    type="number"
                                    value={f.low}
                                    onChange={(e) =>
                                      updateStudy((s) => ({
                                        ...s,
                                        factors: s.factors.map((x) => (x.id === f.id ? { ...x, low: Number(e.target.value) } : x)),
                                      }))
                                    }
                                    className="w-full bg-slate-950 border border-slate-800 rounded px-1 py-0.5 font-mono text-slate-200"
                                  />
                                </label>
                                <label className="flex items-center gap-1 text-slate-400">
                                  Hi
                                  <input
                                    type="number"
                                    value={f.high}
                                    onChange={(e) =>
                                      updateStudy((s) => ({
                                        ...s,
                                        factors: s.factors.map((x) => (x.id === f.id ? { ...x, high: Number(e.target.value) } : x)),
                                      }))
                                    }
                                    className="w-full bg-slate-950 border border-slate-800 rounded px-1 py-0.5 font-mono text-slate-200"
                                  />
                                </label>
                              </>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {isMix && mixCheck && !mixCheck.valid && (
                    <div className="text-[11px] bg-rose-500/10 border border-rose-500/40 text-rose-200 rounded-lg p-2">
                      {mixCheck.warnings.join(' ')}
                    </div>
                  )}

                  <div className="space-y-2 pt-2 border-t border-slate-800">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-mono uppercase text-cyan-300">Responses / CQAs ({activeStudy.responses.length})</span>
                      <button
                        onClick={addResponse}
                        className="text-[11px] px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center gap-1"
                      >
                        <Plus className="w-3 h-3" /> Add
                      </button>
                    </div>
                    <div className="space-y-2">
                      {activeStudy.responses.map((r) => (
                        <div
                          key={r.id}
                          onClick={() => setActiveRespId(r.id)}
                          className={`rounded-lg p-2 border space-y-1.5 cursor-pointer ${
                            r.id === activeResponse?.id
                              ? 'bg-[#0B2A30]/40 border-cyan-600/60'
                              : 'bg-slate-900/70 border-slate-800'
                          }`}
                        >
                          <div className="flex items-center gap-1.5">
                            <input
                              value={r.name}
                              onChange={(e) =>
                                updateStudy((s) => ({
                                  ...s,
                                  responses: s.responses.map((x) => (x.id === r.id ? { ...x, name: e.target.value } : x)),
                                }), false)
                              }
                              className="flex-1 bg-slate-950 border border-slate-800 rounded px-2 py-1 text-xs"
                            />
                            <select
                              value={r.goal}
                              onChange={(e) =>
                                updateStudy((s) => ({
                                  ...s,
                                  responses: s.responses.map((x) =>
                                    x.id === r.id ? { ...x, goal: e.target.value as OptimizationGoal } : x
                                  ),
                                }))
                              }
                              className="bg-slate-950 border border-slate-800 rounded px-1.5 py-1 text-[10px] font-mono text-amber-300"
                            >
                              {GOALS.map((g) => (
                                <option key={g} value={g}>{g}</option>
                              ))}
                            </select>
                          </div>
                          <div className="grid grid-cols-3 gap-1.5 text-[10px] font-mono">
                            <label className="text-slate-400">
                              Lower
                              <input
                                type="number"
                                value={r.lowerLimit}
                                onChange={(e) =>
                                  updateStudy((s) => ({
                                    ...s,
                                    responses: s.responses.map((x) => (x.id === r.id ? { ...x, lowerLimit: Number(e.target.value) } : x)),
                                  }))
                                }
                                className="w-full bg-slate-950 border border-slate-800 rounded px-1 py-0.5 text-slate-200"
                              />
                            </label>
                            <label className="text-slate-400">
                              Upper
                              <input
                                type="number"
                                value={r.upperLimit}
                                onChange={(e) =>
                                  updateStudy((s) => ({
                                    ...s,
                                    responses: s.responses.map((x) => (x.id === r.id ? { ...x, upperLimit: Number(e.target.value) } : x)),
                                  }))
                                }
                                className="w-full bg-slate-950 border border-slate-800 rounded px-1 py-0.5 text-slate-200"
                              />
                            </label>
                            <label className="text-slate-400">
                              Imp (1–5)
                              <select
                                value={r.importance}
                                onChange={(e) =>
                                  updateStudy((s) => ({
                                    ...s,
                                    responses: s.responses.map((x) =>
                                      x.id === r.id ? { ...x, importance: Number(e.target.value) as 1 | 2 | 3 | 4 | 5 } : x
                                    ),
                                  }))
                                }
                                className="w-full bg-slate-950 border border-slate-800 rounded px-1 py-0.5 text-slate-200"
                              >
                                {[1, 2, 3, 4, 5].map((n) => (
                                  <option key={n} value={n}>{n}</option>
                                ))}
                              </select>
                            </label>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </>
              )}

              {/* STEP 2: DESIGN BUILDER */}
              {leftStep === 2 && (
                <div className="space-y-3">
                  <div>
                    <label className="text-[11px] font-mono text-slate-400 block mb-1">Design Family</label>
                    <select
                      value={activeStudy.designFamily}
                      onChange={(e) => regenerateDesign({ designFamily: e.target.value as DoeDesignFamily })}
                      className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-2 text-xs text-slate-100"
                    >
                      {DESIGN_OPTIONS.map((d) => (
                        <option key={d.value} value={d.value}>
                          [{d.group}] {d.label}
                        </option>
                      ))}
                    </select>
                    <p className="text-[11px] text-slate-400 mt-1">
                      {DESIGN_OPTIONS.find((d) => d.value === activeStudy.designFamily)?.tip}
                    </p>
                  </div>

                  {activeStudy.designFamily === 'CCD' && (
                    <div>
                      <label className="text-[11px] font-mono text-slate-400 block mb-1">CCD Axial Alpha (α)</label>
                      <select
                        value={activeStudy.ccdAlphaType}
                        onChange={(e) => regenerateDesign({ ccdAlphaType: e.target.value as CcdAlphaType })}
                        className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs"
                      >
                        <option value="rotatable">Rotatable (F^(1/4))</option>
                        <option value="face">Face-Centered (α = 1.0)</option>
                        <option value="spherical">Spherical (√k)</option>
                        <option value="orthogonal">Orthogonal Quadratic</option>
                        <option value="practical">Practical (k^(1/4))</option>
                      </select>
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-2">
                    <label className="text-[11px] font-mono text-slate-400">
                      Center Points
                      <input
                        type="number"
                        min={0}
                        max={10}
                        value={activeStudy.centerPoints}
                        onChange={(e) => regenerateDesign({ centerPoints: Math.max(0, Math.min(10, Number(e.target.value))) })}
                        className="w-full mt-1 bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-slate-100"
                      />
                    </label>
                    <label className="text-[11px] font-mono text-slate-400">
                      Replicates
                      <input
                        type="number"
                        min={1}
                        max={4}
                        value={activeStudy.replicates || 1}
                        onChange={(e) => regenerateDesign({ replicates: Math.max(1, Math.min(4, Number(e.target.value))) })}
                        className="w-full mt-1 bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-slate-100"
                      />
                    </label>
                  </div>

                  {isMix && (
                    <label className="text-[11px] font-mono text-slate-400 block">
                      Mixture Total
                      <input
                        type="number"
                        value={activeStudy.mixtureTotal}
                        onChange={(e) => updateStudy((s) => ({ ...s, mixtureTotal: Math.max(1, Number(e.target.value)) }))}
                        className="w-full mt-1 bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-slate-100"
                      />
                    </label>
                  )}

                  <button
                    onClick={() => regenerateDesign()}
                    className="w-full py-2 rounded-lg bg-[#F5A623]/20 hover:bg-[#F5A623]/30 border border-[#F5A623]/50 text-[#F5A623] font-mono text-xs font-semibold flex items-center justify-center gap-1.5"
                  >
                    <RefreshCw className="w-3.5 h-3.5" /> Regenerate Design Matrix ({activeStudy.runs.length} runs)
                  </button>

                  {!isMix && (
                    <div className="pt-2 border-t border-slate-800 space-y-1.5">
                      <div className="text-[10px] font-mono uppercase text-slate-400">Augmentation & Handoff</div>
                      <button
                        onClick={() => updateStudy((s) => foldOverStudy(s))}
                        className="w-full py-1.5 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/40 text-cyan-300 font-mono text-[11px]"
                        title="Double the design with sign-flipped Block 2 runs to de-alias main effects from 2-factor interactions"
                      >
                        + Fold-Over Block 2 (De-Alias)
                      </button>
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          onClick={() => {
                            const id = `DOE-${assessment.studies.length + 1}`;
                            const next = promoteScreeningToRsm(activeStudy, id, 'BOX_BEHNKEN');
                            setActiveRespId(next.responses[0]?.id || 'r1');
                            setXFactor(next.factors[0]?.code || 'A');
                            setYFactor(next.factors[1]?.code || 'B');
                            commitAssessment({ ...assessment, studies: [...assessment.studies, next], active_doe_id: next.doe_id });
                          }}
                          className="py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-emerald-300 font-mono text-[10px]"
                          title="Promote top significant factors into a new Box–Behnken RSM study"
                        >
                          Promote → BBD
                        </button>
                        <button
                          onClick={() => {
                            const id = `DOE-${assessment.studies.length + 1}`;
                            const next = promoteScreeningToRsm(activeStudy, id, 'CCD');
                            setActiveRespId(next.responses[0]?.id || 'r1');
                            setXFactor(next.factors[0]?.code || 'A');
                            setYFactor(next.factors[1]?.code || 'B');
                            commitAssessment({ ...assessment, studies: [...assessment.studies, next], active_doe_id: next.doe_id });
                          }}
                          className="py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-emerald-300 font-mono text-[10px]"
                          title="Promote top significant factors into a new Central Composite Design (CCD) RSM study"
                        >
                          Promote → CCD
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* STEP 3: EVALUATE PRE-EXPERIMENT POWER */}
              {leftStep === 3 && (
                <div className="space-y-3">
                  <div className="bg-slate-900 border border-slate-800 rounded-lg p-2.5 space-y-1.5">
                    <div className="flex justify-between text-[11px] font-mono">
                      <span className="text-slate-400">Signal / Noise (Δ/σ)</span>
                      <span className="text-amber-300">{(activeStudy.evalDeltaSigma ?? 2.0).toFixed(1)}</span>
                    </div>
                    <input
                      type="range"
                      min={0.5}
                      max={4.0}
                      step={0.1}
                      value={activeStudy.evalDeltaSigma ?? 2.0}
                      onChange={(e) => updateStudy((s) => ({ ...s, evalDeltaSigma: Number(e.target.value) }))}
                      className="w-full accent-[#F5A623]"
                    />
                    <p className="text-[10px] text-slate-400">
                      Adjusts live statistical Power (%) calculation for detecting effects at α = 0.05. Target ≥ 80%.
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-2 font-mono text-xs">
                    <div className="bg-slate-900 border border-slate-800 rounded-lg p-2">
                      <div className="text-[10px] text-slate-400">D-Efficiency</div>
                      <div className="text-sm font-semibold text-emerald-300">{activeStudy.evaluation.dEfficiency}%</div>
                    </div>
                    <div className="bg-slate-900 border border-slate-800 rounded-lg p-2">
                      <div className="text-[10px] text-slate-400">I-Efficiency</div>
                      <div className="text-sm font-semibold text-cyan-300">{activeStudy.evaluation.iEfficiency}%</div>
                    </div>
                    <div className="bg-slate-900 border border-slate-800 rounded-lg p-2">
                      <div className="text-[10px] text-slate-400">Avg Power</div>
                      <div className="text-sm font-semibold text-amber-300">{activeStudy.evaluation.avgPowerPct}%</div>
                    </div>
                    <div className="bg-slate-900 border border-slate-800 rounded-lg p-2">
                      <div className="text-[10px] text-slate-400">Max VIF</div>
                      <div className={`text-sm font-semibold ${activeStudy.evaluation.maxVif > 10 ? 'text-rose-300' : 'text-slate-100'}`}>
                        {activeStudy.evaluation.maxVif}
                      </div>
                    </div>
                  </div>

                  <div className="space-y-1">
                    {activeStudy.evaluation.aliasNotes.map((n, i) => (
                      <div key={i} className="text-[11px] bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-2 text-slate-300">
                        {n}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* STEP 4: RUN MATRIX */}
              {leftStep === 4 && (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between text-[11px]">
                    <div className="flex gap-1">
                      <button
                        onClick={() => setSortBy('std')}
                        className={`px-2 py-0.5 rounded font-mono ${sortBy === 'std' ? 'bg-amber-500/20 text-amber-300' : 'bg-slate-800 text-slate-400'}`}
                      >
                        Std
                      </button>
                      <button
                        onClick={() => setSortBy('run')}
                        className={`px-2 py-0.5 rounded font-mono ${sortBy === 'run' ? 'bg-amber-500/20 text-amber-300' : 'bg-slate-800 text-slate-400'}`}
                      >
                        Run
                      </button>
                    </div>
                    <button
                      onClick={() => setShowCoded((v) => !v)}
                      className="px-2 py-0.5 rounded bg-slate-800 text-cyan-300 font-mono"
                    >
                      {showCoded ? 'Coded' : 'Actual'}
                    </button>
                  </div>

                  <div className="overflow-x-auto border border-slate-800 rounded-lg">
                    <table className="w-full text-[10px] font-mono">
                      <thead className="bg-slate-900 text-slate-400">
                        <tr>
                          <th className="px-1.5 py-1 text-left">#</th>
                          <th className="px-1.5 py-1 text-left">Type</th>
                          {activeStudy.factors.map((f) => (
                            <th key={f.code} className="px-1 py-1 text-right">{f.code}</th>
                          ))}
                          {activeStudy.responses.map((r) => (
                            <th key={r.id} className="px-1 py-1 text-right text-cyan-300 truncate max-w-[56px]">
                              {r.name.slice(0, 6)}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {sortedRuns.map((row) => (
                          <tr
                            key={row.stdOrder}
                            className={`border-t border-slate-800/70 ${row.disabled ? 'opacity-40 line-through' : 'hover:bg-slate-900/60'}`}
                          >
                            <td className="px-1.5 py-1">
                              <input
                                type="checkbox"
                                checked={!row.disabled}
                                onChange={() =>
                                  updateStudy((s) => ({
                                    ...s,
                                    runs: s.runs.map((x) =>
                                      x.stdOrder === row.stdOrder ? { ...x, disabled: !x.disabled } : x
                                    ),
                                  }))
                                }
                                title="Include/exclude run from regression"
                                className="mr-1 accent-amber-400"
                              />
                              {sortBy === 'std' ? row.stdOrder : row.runOrder}
                            </td>
                            <td className="px-1.5 py-1 text-slate-400">{row.pointType.slice(0, 4)}</td>
                            {activeStudy.factors.map((f) => (
                              <td key={f.code} className="px-1 py-1 text-right text-slate-300">
                                {showCoded ? fmt(row.coded[f.code], 2) : formatFactorLevel(f, row.coded[f.code] ?? 0, row.actual[f.code] ?? 0)}
                              </td>
                            ))}
                            {activeStudy.responses.map((r) => (
                              <td key={r.id} className="px-0.5 py-0.5 text-right">
                                <input
                                  type="number"
                                  value={row.responses[r.id] ?? ''}
                                  onChange={(e) => {
                                    const val = e.target.value === '' ? null : Number(e.target.value);
                                    updateStudy((s) => ({
                                      ...s,
                                      runs: s.runs.map((x) =>
                                        x.stdOrder === row.stdOrder
                                          ? { ...x, responses: { ...x.responses, [r.id]: val } }
                                          : x
                                      ),
                                    }));
                                  }}
                                  className="w-12 bg-slate-950 border border-slate-800 rounded px-1 py-0.5 text-right text-[10px] text-amber-200 focus:border-[#F5A623] outline-none"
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
        </div>

        {/* RIGHT COLUMN: 9-Tab Analytical Inspector */}
        <div className="xl:col-span-8 space-y-4">
          {/* Active Response Selector + Model Order & Transform Bar */}
          <div className="bg-[#0C131A] border border-slate-800 rounded-xl px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {activeStudy.responses.map((r) => (
                <button
                  key={r.id}
                  onClick={() => setActiveRespId(r.id)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-medium transition border ${
                    r.id === activeResponse?.id
                      ? 'bg-[#0B2A30] border-cyan-500/60 text-cyan-200'
                      : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {r.name} <span className="text-[10px] opacity-70">({r.unit})</span>
                </button>
              ))}
            </div>
            {activeResponse && (
              <div className="flex items-center gap-2 text-xs">
                <select
                  value={activeResponse.selectedModel}
                  onChange={(e) =>
                    updateStudy((s) => ({
                      ...s,
                      responses: s.responses.map((r) =>
                        r.id === activeResponse.id
                          ? { ...r, selectedModel: e.target.value as DoeModelOrder, excludedTerms: [] }
                          : r
                      ),
                    }))
                  }
                  className="bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-[11px] font-mono text-amber-300"
                  title="Polynomial model order"
                >
                  {MODEL_ORDERS.filter((m) => (isMix ? m.value !== 'MEAN' && m.value !== 'QUADRATIC' : m.value !== 'SPECIAL_CUBIC')).map((m) => (
                    <option key={m.value} value={m.value}>
                      {m.label}
                    </option>
                  ))}
                </select>
                <select
                  value={activeResponse.transform}
                  onChange={(e) =>
                    updateStudy((s) => ({
                      ...s,
                      responses: s.responses.map((r) =>
                        r.id === activeResponse.id ? { ...r, transform: e.target.value as DoeTransform } : r
                      ),
                    }))
                  }
                  className="bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-[11px] font-mono text-cyan-300"
                  title="Response power transformation (Box–Cox)"
                >
                  {TRANSFORMS.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {/* 9-Tab Navigation */}
          <div className="flex flex-wrap gap-1.5">
            {([
              ['fit', 'Fit & Eval', BarChart3],
              ['anova', 'ANOVA & Eq.', FlaskConical],
              ['effects', 'Effects', Activity],
              ['diag', 'Diagnostics (6)', TrendingUp],
              ['interact', '1F & Interact.', Sliders],
              ['contour', '2D Contour', Grid],
              ['surface3d', '3D Surface', Layers],
              ['overlay', 'Design Space', Target],
              ['optimize', 'Optimize & Confirm', Sparkles],
            ] as Array<[RightTab, string, React.FC<{ className?: string }>]>).map(([id, label, Icon]) => (
              <button
                key={id}
                onClick={() => setRightTab(id)}
                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-mono flex items-center gap-1.5 border transition ${
                  rightTab === id
                    ? 'bg-[#F5A623]/15 border-[#F5A623]/60 text-[#F5A623]'
                    : 'bg-[#0C131A] border-slate-800 text-slate-400 hover:text-slate-200'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {label}
              </button>
            ))}
          </div>

          {/* TAB CONTENT PANEL */}
          <div className="bg-[#0C131A] border border-slate-800 rounded-xl p-4 min-h-[460px]">
            {/* 1. FIT & EVAL */}
            {rightTab === 'fit' && activeAnalysis && (
              <div className="space-y-5">
                <div>
                  <h3 className="text-xs font-mono uppercase text-amber-300 mb-2">Model Fit Summary (with AICc & BIC)</h3>
                  <div className="overflow-x-auto border border-slate-800 rounded-lg">
                    <table className="w-full text-xs font-mono">
                      <thead className="bg-slate-900 text-slate-400 text-[10px]">
                        <tr>
                          <th className="px-2.5 py-1.5 text-left">Source</th>
                          <th className="px-2 py-1.5 text-right">df</th>
                          <th className="px-2 py-1.5 text-right">Std. Dev.</th>
                          <th className="px-2 py-1.5 text-right">R²</th>
                          <th className="px-2 py-1.5 text-right">Adj R²</th>
                          <th className="px-2 py-1.5 text-right">Pred R²</th>
                          <th className="px-2 py-1.5 text-right">AICc</th>
                          <th className="px-2 py-1.5 text-right">BIC</th>
                          <th className="px-2 py-1.5 text-right">LOF p</th>
                          <th className="px-2 py-1.5 text-center">Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {activeAnalysis.fitSummary.map((row) => (
                          <tr
                            key={row.order}
                            className={`border-t border-slate-800/70 ${
                              row.recommended ? 'bg-emerald-500/10' : ''
                            }`}
                          >
                            <td className="px-2.5 py-1.5 font-semibold">{row.label}</td>
                            <td className="px-2 py-1.5 text-right">{row.dfResid}</td>
                            <td className="px-2 py-1.5 text-right">{fmt(row.stdDev, 3)}</td>
                            <td className="px-2 py-1.5 text-right">{fmt(row.r2, 4)}</td>
                            <td className="px-2 py-1.5 text-right">{fmt(row.adjR2, 4)}</td>
                            <td className="px-2 py-1.5 text-right">{fmt(row.predR2, 4)}</td>
                            <td className="px-2 py-1.5 text-right">{fmt(row.aicc, 1)}</td>
                            <td className="px-2 py-1.5 text-right">{fmt(row.bic, 1)}</td>
                            <td className="px-2 py-1.5 text-right">{row.lofPValue != null ? fmt(row.lofPValue, 3) : '—'}</td>
                            <td className="px-2 py-1.5 text-center text-[10px]">
                              {row.recommended ? (
                                <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300">Suggested</span>
                              ) : row.aliased ? (
                                <span className="px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-300">Aliased</span>
                              ) : (
                                <span className="text-slate-500">Valid</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Power + FDS + Correlation Matrix */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* FDS Curve */}
                  <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-3">
                    <div className="flex justify-between items-center mb-2">
                      <span className="text-[11px] font-mono text-cyan-300">FDS Curve (Fraction of Design Space)</span>
                      <span className="text-[10px] font-mono text-slate-400">I-Eff {activeStudy.evaluation.iEfficiency}%</span>
                    </div>
                    <svg viewBox="0 0 280 150" className="w-full h-36">
                      <rect x="34" y="10" width="234" height="114" fill="#07131A" stroke="#1E293B" />
                      {[0, 0.25, 0.5, 0.75, 1].map((g) => (
                        <line key={g} x1={34 + g * 234} y1={10} x2={34 + g * 234} y2={124} stroke="#1E293B" strokeDasharray="2,2" />
                      ))}
                      {(() => {
                        const pts = activeStudy.evaluation.fdsCurve;
                        if (!pts.length) return null;
                        const maxY = Math.max(1.2, ...pts.map((p) => p.sePred)) * 1.1;
                        const d = pts
                          .map((p, i) => `${i === 0 ? 'M' : 'L'} ${34 + p.fraction * 234} ${124 - (p.sePred / maxY) * 108}`)
                          .join(' ');
                        return (
                          <>
                            <path d={d} fill="none" stroke="#F5A623" strokeWidth="2.5" />
                            {pts.map((p, i) => (
                              <circle key={i} cx={34 + p.fraction * 234} cy={124 - (p.sePred / maxY) * 108} r="3" fill="#22D3EE" />
                            ))}
                            <text x="6" y="20" fill="#94A3B8" fontSize="8">{maxY.toFixed(1)}</text>
                            <text x="12" y="124" fill="#94A3B8" fontSize="8">0</text>
                          </>
                        );
                      })()}
                      <text x="120" y="140" fill="#94A3B8" fontSize="9">Fraction of Design Space</text>
                    </svg>
                  </div>

                  {/* Pearson Term Correlation Heatmap */}
                  <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-3">
                    <div className="flex justify-between items-center mb-2">
                      <span className="text-[11px] font-mono text-amber-300">Term Correlation Heatmap (|r|)</span>
                      <span className="text-[10px] font-mono text-slate-400">Max VIF {activeStudy.evaluation?.maxVif ?? '—'}</span>
                    </div>
                    <div className="overflow-auto">
                      <table className="w-full text-[9px] font-mono text-center">
                        <thead>
                          <tr>
                            <th />
                            {(activeStudy.evaluation?.termCorrelation?.terms || []).map((t) => (
                              <th key={t} className="p-1 text-slate-400">{t}</th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {(activeStudy.evaluation?.termCorrelation?.terms || []).map((rowT, ri) => (
                            <tr key={rowT}>
                              <td className="p-1 text-slate-400 font-semibold">{rowT}</td>
                              {(activeStudy.evaluation?.termCorrelation?.matrix?.[ri] || []).map((val, ci) => {
                                const abs = Math.abs(val);
                                const bg =
                                  ri === ci
                                    ? 'bg-cyan-900/60 text-cyan-200'
                                    : abs < 0.1
                                      ? 'bg-emerald-900/30 text-emerald-300'
                                      : abs < 0.4
                                        ? 'bg-amber-900/40 text-amber-200'
                                        : 'bg-rose-900/50 text-rose-200';
                                return (
                                  <td key={ci} className={`p-1 border border-slate-900 ${bg}`}>
                                    {val.toFixed(2)}
                                  </td>
                                );
                              })}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* 2. ANOVA & EQUATIONS */}
            {rightTab === 'anova' && activeAnalysis && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-xs font-mono uppercase text-amber-300">Analysis of Variance (Partial Sum of Squares — Type III)</h3>
                  <button
                    onClick={runBackwardElimination}
                    className="px-2.5 py-1 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/40 text-cyan-300 text-[11px] font-mono flex items-center gap-1"
                    title="Automatically remove non-significant terms (p > 0.10) while strictly keeping hierarchy"
                  >
                    <Sparkles className="w-3 h-3" /> Auto-Reduce (p &gt; 0.10)
                  </button>
                </div>
                <div className="overflow-x-auto border border-slate-800 rounded-lg">
                  <table className="w-full text-xs font-mono">
                    <thead className="bg-slate-900 text-slate-400 text-[10px]">
                      <tr>
                        <th className="px-2.5 py-1.5 text-left">Source</th>
                        <th className="px-2 py-1.5 text-right">Sum of Squares</th>
                        <th className="px-2 py-1.5 text-right">df</th>
                        <th className="px-2 py-1.5 text-right">Mean Square</th>
                        <th className="px-2 py-1.5 text-right">F-value</th>
                        <th className="px-2 py-1.5 text-right">p-value</th>
                        <th className="px-2 py-1.5 text-center">Sig.</th>
                      </tr>
                    </thead>
                    <tbody>
                      {activeAnalysis.anova.map((row, idx) => (
                        <tr key={idx} className="border-t border-slate-800/70">
                          <td className="px-2.5 py-1.5 whitespace-pre">{row.source}</td>
                          <td className="px-2 py-1.5 text-right">{fmt(row.ss, 3)}</td>
                          <td className="px-2 py-1.5 text-right">{row.df}</td>
                          <td className="px-2 py-1.5 text-right">{fmt(row.ms, 3)}</td>
                          <td className="px-2 py-1.5 text-right">{row.fValue != null ? fmt(row.fValue, 2) : '—'}</td>
                          <td className="px-2 py-1.5 text-right">{row.pValue != null ? fmt(row.pValue, 4) : '—'}</td>
                          <td className="px-2 py-1.5 text-center text-[10px]">
                            {row.significant ? (
                              <span className="text-emerald-400 font-semibold">sig</span>
                            ) : (
                              <span className="text-slate-500">ns</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Final Equations */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 font-mono text-[11px]">
                  <div className="bg-[#0B2A30]/40 border border-cyan-900/60 rounded-lg p-3">
                    <div className="text-[10px] text-cyan-300 uppercase mb-1">Final Equation in Coded Factors</div>
                    <div className="text-slate-200 break-words leading-relaxed">{activeAnalysis.codedEquation}</div>
                  </div>
                  <div className="bg-slate-950/70 border border-slate-800 rounded-lg p-3">
                    <div className="text-[10px] text-amber-300 uppercase mb-1">Final Equation in Actual Factors</div>
                    <div className="text-slate-200 break-words leading-relaxed">{activeAnalysis.actualEquation}</div>
                  </div>
                </div>

                {/* Coefficients */}
                <div className="overflow-x-auto border border-slate-800 rounded-lg">
                  <table className="w-full text-[11px] font-mono">
                    <thead className="bg-slate-900 text-slate-400 text-[10px]">
                      <tr>
                        <th className="px-2 py-1 text-left">Term</th>
                        <th className="px-2 py-1 text-right">Est.</th>
                        <th className="px-2 py-1 text-right">SE</th>
                        <th className="px-2 py-1 text-right">t</th>
                        <th className="px-2 py-1 text-right">p</th>
                        <th className="px-2 py-1 text-right">95% CI Low</th>
                        <th className="px-2 py-1 text-right">95% CI High</th>
                      </tr>
                    </thead>
                    <tbody>
                      {activeAnalysis.coefficients.map((c) => (
                        <tr key={c.term} className="border-t border-slate-800/70">
                          <td className="px-2 py-1 font-semibold text-amber-200">{c.term}</td>
                          <td className="px-2 py-1 text-right">{fmt(c.estimateCoded, 4)}</td>
                          <td className="px-2 py-1 text-right">{fmt(c.se, 4)}</td>
                          <td className="px-2 py-1 text-right">{fmt(c.tValue, 2)}</td>
                          <td className={`px-2 py-1 text-right ${c.pValue < 0.05 ? 'text-emerald-300' : 'text-slate-400'}`}>
                            {fmt(c.pValue, 4)}
                          </td>
                          <td className="px-2 py-1 text-right">{fmt(c.ciLow, 4)}</td>
                          <td className="px-2 py-1 text-right">{fmt(c.ciHigh, 4)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* 3. EFFECTS (HALF-NORMAL + PARETO) */}
            {rightTab === 'effects' && activeAnalysis && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-mono text-amber-300 uppercase">Half-Normal Probability Plot & Pareto Chart (Click any term to toggle)</span>
                  <span className="text-[10px] font-mono text-slate-400">
                    Excluded: {activeResponse?.excludedTerms.length ? activeResponse.excludedTerms.join(', ') : 'None'}
                  </span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* Half-Normal Probability Plot */}
                  <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-3">
                    <div className="text-[10px] font-mono text-cyan-300 mb-1.5">Half-Normal Probability Plot of |Effect|</div>
                    <svg viewBox="0 0 260 190" className="w-full h-52">
                      <rect x="34" y="10" width="212" height="150" fill="#07131A" stroke="#1E293B" />
                      {(() => {
                        const asc = [...activeAnalysis.effects].sort((a, b) => a.absEffect - b.absEffect);
                        if (!asc.length) return null;
                        const maxE = Math.max(0.5, ...asc.map((e) => e.absEffect)) * 1.12;
                        const m = asc.length;
                        const lineX2 = 34 + ((asc[Math.min(m - 1, Math.floor(m * 0.4))].absEffect || maxE * 0.3) / maxE) * 212;
                        return (
                          <>
                            <line x1={34} y1={160} x2={Math.min(246, Math.max(100, lineX2 * 1.2))} y2={60} stroke="#475569" strokeDasharray="3,3" />
                            {asc.map((ef, i) => {
                              const pHalf = 0.5 + 0.5 * ((i + 0.5) / m);
                              const zHalf = Math.min(2.6, normalQuantile(pHalf));
                              const cx = 34 + (ef.absEffect / maxE) * 212;
                              const cy = 160 - (zHalf / 2.6) * 145;
                              return (
                                <g key={ef.term} className="cursor-pointer" onClick={() => toggleEffectTerm(ef.term)}>
                                  <title>{`${ef.term}: |Effect|=${fmt(ef.absEffect, 3)}, p=${ef.pValue}`}</title>
                                  <circle
                                    cx={cx}
                                    cy={cy}
                                    r={ef.selected ? 5 : 3.5}
                                    fill={ef.positive ? '#F5A623' : '#22D3EE'}
                                    stroke={ef.selected ? '#10B981' : '#07131A'}
                                    strokeWidth={ef.selected ? 1.5 : 0.6}
                                  />
                                  <text x={Math.min(220, cx + 6)} y={Math.max(18, cy + 3)} fill="#CBD5E1" fontSize="8" fontFamily="monospace">
                                    {ef.term}
                                  </text>
                                </g>
                              );
                            })}
                            <text x="115" y="178" fill="#94A3B8" fontSize="9">|Standardized Effect|</text>
                          </>
                        );
                      })()}
                    </svg>
                  </div>

                  {/* Pareto Chart */}
                  <div className="space-y-2">
                    <div className="text-[10px] font-mono text-amber-300 mb-1">Pareto Chart of |t|-Value</div>
                    {activeAnalysis.effects.map((ef) => {
                      const maxT = Math.max(3, ...activeAnalysis.effects.map((e) => e.tValue));
                      const w = Math.min(100, (ef.tValue / maxT) * 100);
                      return (
                        <button
                          key={ef.term}
                          onClick={() => toggleEffectTerm(ef.term)}
                          className="w-full flex items-center gap-2 text-left group"
                          title={`Click to exclude/include ${ef.term} (p = ${ef.pValue})`}
                        >
                          <span className="w-14 text-[10px] font-mono text-slate-300 group-hover:text-amber-300 truncate">{ef.term}</span>
                          <div className="flex-1 h-4 bg-slate-950 border border-slate-800 rounded overflow-hidden relative">
                            <div
                              style={{ width: `${w}%` }}
                              className={`h-full transition-all ${ef.positive ? 'bg-amber-500/80' : 'bg-cyan-500/80'}`}
                            />
                          </div>
                          <span className="w-12 text-right text-[10px] font-mono text-slate-300">{fmt(ef.tValue, 2)}</span>
                          <span className={`w-8 text-right text-[9px] font-mono ${ef.selected ? 'text-emerald-400' : 'text-slate-500'}`}>
                            {ef.selected ? 'SIG' : 'ns'}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
                <div className="flex items-center gap-4 text-[10px] font-mono text-slate-400 pt-2 border-t border-slate-800">
                  <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 bg-amber-500/80 rounded-sm inline-block" /> Positive Effect</span>
                  <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 bg-cyan-500/80 rounded-sm inline-block" /> Negative Effect</span>
                  <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 border border-emerald-400 rounded-full inline-block" /> Significant (p &lt; 0.05)</span>
                </div>
              </div>
            )}

            {/* 4. DIAGNOSTICS (6) */}
            {rightTab === 'diag' && activeAnalysis && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {/* Normal % Probability Plot */}
                  <div className="bg-slate-950/60 border border-slate-800 rounded-lg p-2.5">
                    <div className="text-[10px] font-mono text-cyan-300 mb-1">Normal % Probability of Studentized Residuals</div>
                    <svg viewBox="0 0 240 130" className="w-full h-32">
                      <rect x="28" y="8" width="202" height="104" fill="#07131A" stroke="#1E293B" />
                      {(() => {
                        const sorted = [...activeAnalysis.diagnostics].sort((a, b) => a.studentizedResid - b.studentizedResid);
                        const xs = sorted.map((d) => d.studentizedResid);
                        const xMin = Math.min(-2.5, ...xs);
                        const xMax = Math.max(2.5, ...xs);
                        return (
                          <>
                            <line x1={28} y1={112} x2={230} y2={8} stroke="#475569" strokeDasharray="3,3" />
                            {sorted.map((d, i) => {
                              const p = (i + 0.5) / Math.max(1, sorted.length);
                              const z = normalQuantile(p);
                              const cx = 28 + ((d.studentizedResid - xMin) / Math.max(0.1, xMax - xMin)) * 202;
                              const cy = 60 - z * 18;
                              return (
                                <circle key={i} cx={cx} cy={Math.max(10, Math.min(110, cy))} r="3" fill={d.flagged ? '#F43F5E' : '#F5A623'} />
                              );
                            })}
                          </>
                        );
                      })()}
                    </svg>
                  </div>

                  {/* Predicted vs Actual */}
                  <div className="bg-slate-950/60 border border-slate-800 rounded-lg p-2.5">
                    <div className="text-[10px] font-mono text-emerald-300 mb-1">Predicted vs. Actual</div>
                    <svg viewBox="0 0 240 130" className="w-full h-32">
                      <rect x="28" y="8" width="202" height="104" fill="#07131A" stroke="#1E293B" />
                      <line x1={28} y1={112} x2={230} y2={8} stroke="#34D399" strokeOpacity="0.4" strokeDasharray="3,3" />
                      {(() => {
                        const vals = activeAnalysis.diagnostics.flatMap((d) => [d.actual, d.predicted]);
                        const lo = Math.min(...vals);
                        const hi = Math.max(...vals);
                        const span = Math.max(1e-5, hi - lo);
                        return activeAnalysis.diagnostics.map((d, i) => (
                          <circle
                            key={i}
                            cx={28 + ((d.actual - lo) / span) * 202}
                            cy={112 - ((d.predicted - lo) / span) * 104}
                            r="3"
                            fill="#22D3EE"
                          />
                        ));
                      })()}
                    </svg>
                  </div>

                  {/* Residuals vs Run Order */}
                  <div className="bg-slate-950/60 border border-slate-800 rounded-lg p-2.5">
                    <div className="text-[10px] font-mono text-amber-300 mb-1">Residuals vs. Run Order (±3σ limits)</div>
                    <svg viewBox="0 0 240 130" className="w-full h-32">
                      <rect x="28" y="8" width="202" height="104" fill="#07131A" stroke="#1E293B" />
                      <line x1={28} y1={60} x2={230} y2={60} stroke="#475569" />
                      <line x1={28} y1={22} x2={230} y2={22} stroke="#F43F5E" strokeOpacity="0.5" strokeDasharray="3,3" />
                      <line x1={28} y1={98} x2={230} y2={98} stroke="#F43F5E" strokeOpacity="0.5" strokeDasharray="3,3" />
                      {(() => {
                        const byRun = [...activeAnalysis.diagnostics].sort((a, b) => a.runOrder - b.runOrder);
                        const maxR = Math.max(3.2, ...byRun.map((d) => Math.abs(d.studentizedResid)));
                        return byRun.map((d, i) => {
                          const cx = 32 + (i / Math.max(1, byRun.length - 1)) * 194;
                          const cy = 60 - (d.studentizedResid / maxR) * 48;
                          return <circle key={i} cx={cx} cy={cy} r="3" fill={d.flagged ? '#F43F5E' : '#F5A623'} />;
                        });
                      })()}
                    </svg>
                  </div>

                  {/* Box-Cox Plot */}
                  <div className="bg-slate-950/60 border border-slate-800 rounded-lg p-2.5">
                    <div className="flex justify-between text-[10px] font-mono mb-1">
                      <span className="text-purple-300">Box–Cox Power Plot (λ)</span>
                      <span className="text-slate-400">Best λ = {fmt(activeAnalysis.boxCoxBestLambda, 2)}</span>
                    </div>
                    <svg viewBox="0 0 240 130" className="w-full h-32">
                      <rect x="28" y="8" width="202" height="104" fill="#07131A" stroke="#1E293B" />
                      {(() => {
                        const pts = activeAnalysis.boxCoxCurve;
                        if (!pts.length) return null;
                        const ys = pts.map((p) => p.lnSse);
                        const lo = Math.min(...ys);
                        const hi = Math.max(...ys);
                        const span = Math.max(1e-5, hi - lo);
                        const d = pts
                          .map((p, i) => `${i === 0 ? 'M' : 'L'} ${28 + (i / Math.max(1, pts.length - 1)) * 202} ${108 - ((p.lnSse - lo) / span) * 92}`)
                          .join(' ');
                        return <path d={d} fill="none" stroke="#C084FC" strokeWidth="2" />;
                      })()}
                    </svg>
                  </div>

                  {/* Residuals vs Predicted */}
                  <div className="bg-slate-950/60 border border-slate-800 rounded-lg p-2.5">
                    <div className="text-[10px] font-mono text-rose-300 mb-1">Residuals vs. Predicted (Constant Variance Check)</div>
                    <svg viewBox="0 0 240 130" className="w-full h-32">
                      <rect x="28" y="8" width="202" height="104" fill="#07131A" stroke="#1E293B" />
                      <line x1={28} y1={60} x2={230} y2={60} stroke="#475569" />
                      <line x1={28} y1={22} x2={230} y2={22} stroke="#F43F5E" strokeOpacity="0.45" strokeDasharray="3,3" />
                      <line x1={28} y1={98} x2={230} y2={98} stroke="#F43F5E" strokeOpacity="0.45" strokeDasharray="3,3" />
                      {(() => {
                        const ps = activeAnalysis.diagnostics.map((d) => d.predicted);
                        const lo = Math.min(...ps);
                        const hi = Math.max(...ps);
                        const span = Math.max(1e-5, hi - lo);
                        const maxR = Math.max(3.2, ...activeAnalysis.diagnostics.map((d) => Math.abs(d.studentizedResid)));
                        return activeAnalysis.diagnostics.map((d, i) => (
                          <circle
                            key={i}
                            cx={28 + ((d.predicted - lo) / span) * 202}
                            cy={60 - (d.studentizedResid / maxR) * 48}
                            r="3"
                            fill={d.flagged ? '#F43F5E' : '#38BDF8'}
                          />
                        ));
                      })()}
                    </svg>
                  </div>

                  {/* Cook's D Bar Plot */}
                  <div className="bg-slate-950/60 border border-slate-800 rounded-lg p-2.5">
                    <div className="flex justify-between text-[10px] font-mono mb-1">
                      <span className="text-amber-300">Cook's Distance (Influence)</span>
                      <span className="text-slate-400">Limit = {activeAnalysis.cooksThreshold}</span>
                    </div>
                    <svg viewBox="0 0 240 130" className="w-full h-32">
                      <rect x="28" y="8" width="202" height="104" fill="#07131A" stroke="#1E293B" />
                      {(() => {
                        const ds = activeAnalysis.diagnostics;
                        const maxC = Math.max(activeAnalysis.cooksThreshold * 1.4, ...ds.map((d) => d.cooksD), 0.1);
                        const limY = 112 - (activeAnalysis.cooksThreshold / maxC) * 96;
                        return (
                          <>
                            <line x1={28} y1={limY} x2={230} y2={limY} stroke="#F43F5E" strokeDasharray="3,3" strokeWidth="1" />
                            {ds.map((d, i) => {
                              const x = 34 + (i / Math.max(1, ds.length - 1)) * 190;
                              const h = (d.cooksD / maxC) * 96;
                              return (
                                <line key={i} x1={x} y1={112} x2={x} y2={112 - h} stroke={d.flagged ? '#F43F5E' : '#F5A623'} strokeWidth="3.5" />
                              );
                            })}
                          </>
                        );
                      })()}
                    </svg>
                  </div>
                </div>
                <div className="text-[11px] font-mono text-slate-300 bg-slate-900 border border-slate-800 rounded-lg px-3 py-2">
                  Box–Cox Recommendation: <span className="text-cyan-300">{activeAnalysis.boxCoxRecommendation}</span>
                  {' · '}Cook's D Limit: <span className="text-amber-300">{activeAnalysis.cooksThreshold}</span>
                  {' · '}Leverage Limit: <span className="text-amber-300">{activeAnalysis.leverageThreshold}</span>
                </div>
                {/* Full Diagnostic Case Table */}
                <div className="overflow-x-auto max-h-52 border border-slate-800 rounded-lg">
                  <table className="w-full text-[10px] font-mono">
                    <thead className="bg-slate-900 text-slate-400 sticky top-0">
                      <tr>
                        <th className="px-2 py-1 text-left">Std</th>
                        <th className="px-2 py-1 text-left">Run</th>
                        <th className="px-2 py-1 text-right">Actual</th>
                        <th className="px-2 py-1 text-right">Pred</th>
                        <th className="px-2 py-1 text-right">Resid</th>
                        <th className="px-2 py-1 text-right">Lever</th>
                        <th className="px-2 py-1 text-right">Stud. R</th>
                        <th className="px-2 py-1 text-right">Cook's D</th>
                        <th className="px-2 py-1 text-right">DFFITS</th>
                      </tr>
                    </thead>
                    <tbody>
                      {activeAnalysis.diagnostics.map((d) => (
                        <tr key={d.stdOrder} className={`border-t border-slate-800/70 ${d.flagged ? 'bg-rose-500/10 text-rose-200' : ''}`}>
                          <td className="px-2 py-1">{d.stdOrder}</td>
                          <td className="px-2 py-1">{d.runOrder}</td>
                          <td className="px-2 py-1 text-right">{fmt(d.actual, 2)}</td>
                          <td className="px-2 py-1 text-right">{fmt(d.predicted, 2)}</td>
                          <td className="px-2 py-1 text-right">{fmt(d.residual, 2)}</td>
                          <td className="px-2 py-1 text-right">{fmt(d.leverage, 3)}</td>
                          <td className="px-2 py-1 text-right">{fmt(d.studentizedResid, 2)}</td>
                          <td className="px-2 py-1 text-right">{fmt(d.cooksD, 3)}</td>
                          <td className="px-2 py-1 text-right">{fmt(d.dffits, 2)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* 5. 1F & INTERACTION PLOTS */}
            {rightTab === 'interact' && activeAnalysis && (
              <div className="space-y-4">
                <div className="flex flex-wrap gap-3 text-xs font-mono">
                  <label className="flex items-center gap-1.5 text-slate-400">
                    Factor X
                    <select
                      value={safeX}
                      onChange={(e) => setXFactor(e.target.value)}
                      className="bg-slate-900 border border-slate-700 rounded px-2 py-1 text-amber-300"
                    >
                      {activeStudy.factors.map((f) => (
                        <option key={f.code} value={f.code}>{f.code}: {f.name}</option>
                      ))}
                    </select>
                  </label>
                  <label className="flex items-center gap-1.5 text-slate-400">
                    Factor Y
                    <select
                      value={safeY}
                      onChange={(e) => setYFactor(e.target.value)}
                      className="bg-slate-900 border border-slate-700 rounded px-2 py-1 text-cyan-300"
                    >
                      {activeStudy.factors.map((f) => (
                        <option key={f.code} value={f.code}>{f.code}: {f.name}</option>
                      ))}
                    </select>
                  </label>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* One-Factor Effect Plot */}
                  <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-3">
                    <div className="text-[11px] font-mono text-amber-300 mb-2">One-Factor Effect Plot ({safeX})</div>
                    <svg viewBox="0 0 260 160" className="w-full h-44">
                      <rect x="34" y="12" width="212" height="122" fill="#07131A" stroke="#1E293B" />
                      {(() => {
                        const steps = 16;
                        const pts = Array.from({ length: steps }, (_, i) => {
                          const xVal = isMix ? i / (steps - 1) : -1 + (2 * i) / (steps - 1);
                          const pt = { ...effectiveSlice, [safeX]: xVal };
                          return { xVal, y: predictResponseValue(activeAnalysis, pt) };
                        });
                        const ys = pts.map((p) => p.y);
                        const lo = Math.min(...ys) * 0.96;
                        const hi = Math.max(...ys) * 1.04;
                        const span = Math.max(1e-5, hi - lo);
                        const d = pts
                          .map((p, i) => `${i === 0 ? 'M' : 'L'} ${34 + (i / (steps - 1)) * 212} ${134 - ((p.y - lo) / span) * 122}`)
                          .join(' ');
                        return (
                          <>
                            <path d={d} fill="none" stroke="#F5A623" strokeWidth="2.5" />
                            <text x="4" y="20" fill="#94A3B8" fontSize="8">{hi.toFixed(1)}</text>
                            <text x="4" y="134" fill="#94A3B8" fontSize="8">{lo.toFixed(1)}</text>
                          </>
                        );
                      })()}
                    </svg>
                  </div>

                  {/* Two-Factor Interaction Plot */}
                  <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-3">
                    <div className="text-[11px] font-mono text-cyan-300 mb-2">
                      2-Factor Interaction ({safeX} × {safeY} Low/High)
                    </div>
                    <svg viewBox="0 0 260 160" className="w-full h-44">
                      <rect x="34" y="12" width="212" height="122" fill="#07131A" stroke="#1E293B" />
                      {(() => {
                        const loY = isMix ? 0.1 : -1;
                        const hiY = isMix ? 0.6 : 1;
                        const steps = 12;
                        const lineLo = Array.from({ length: steps }, (_, i) => {
                          const xVal = isMix ? i / (steps - 1) : -1 + (2 * i) / (steps - 1);
                          return predictResponseValue(activeAnalysis, { ...effectiveSlice, [safeX]: xVal, [safeY]: loY });
                        });
                        const lineHi = Array.from({ length: steps }, (_, i) => {
                          const xVal = isMix ? i / (steps - 1) : -1 + (2 * i) / (steps - 1);
                          return predictResponseValue(activeAnalysis, { ...effectiveSlice, [safeX]: xVal, [safeY]: hiY });
                        });
                        const all = [...lineLo, ...lineHi];
                        const lo = Math.min(...all) * 0.96;
                        const hi = Math.max(...all) * 1.04;
                        const span = Math.max(1e-5, hi - lo);
                        const pathLo = lineLo.map((y, i) => `${i === 0 ? 'M' : 'L'} ${34 + (i / (steps - 1)) * 212} ${134 - ((y - lo) / span) * 122}`).join(' ');
                        const pathHi = lineHi.map((y, i) => `${i === 0 ? 'M' : 'L'} ${34 + (i / (steps - 1)) * 212} ${134 - ((y - lo) / span) * 122}`).join(' ');
                        return (
                          <>
                            <path d={pathLo} fill="none" stroke="#22D3EE" strokeWidth="2.2" />
                            <path d={pathHi} fill="none" stroke="#F5A623" strokeWidth="2.2" strokeDasharray="4,2" />
                            <text x="155" y="24" fill="#22D3EE" fontSize="8">{safeY} Low</text>
                            <text x="155" y="34" fill="#F5A623" fontSize="8">{safeY} High</text>
                          </>
                        );
                      })()}
                    </svg>
                  </div>

                  {/* Perturbation Plot (All Factors Overlaid) */}
                  <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-3">
                    <div className="text-[11px] font-mono text-emerald-300 mb-2">Perturbation Plot (All Factors −1 → +1)</div>
                    <svg viewBox="0 0 260 160" className="w-full h-44">
                      <rect x="34" y="12" width="212" height="122" fill="#07131A" stroke="#1E293B" />
                      <line x1={140} y1={12} x2={140} y2={134} stroke="#475569" strokeDasharray="2,2" />
                      {(() => {
                        const colors = ['#F5A623', '#22D3EE', '#34D399', '#C084FC', '#FB7185', '#38BDF8'];
                        const steps = 11;
                        const series = activeStudy.factors.map((f, idx) => ({
                          code: f.code,
                          color: colors[idx % colors.length],
                          ys: Array.from({ length: steps }, (_, i) => {
                            const cv = isMix ? i / (steps - 1) : -1 + (2 * i) / (steps - 1);
                            return predictResponseValue(activeAnalysis, { ...effectiveSlice, [f.code]: cv });
                          }),
                        }));
                        const all = series.flatMap((s) => s.ys);
                        const lo = Math.min(...all) * 0.97;
                        const hi = Math.max(...all) * 1.03;
                        const span = Math.max(1e-5, hi - lo);
                        return (
                          <>
                            {series.map((s) => {
                              const d = s.ys
                                .map((y, i) => `${i === 0 ? 'M' : 'L'} ${34 + (i / (steps - 1)) * 212} ${134 - ((y - lo) / span) * 122}`)
                                .join(' ');
                              return <path key={s.code} d={d} fill="none" stroke={s.color} strokeWidth="2" />;
                            })}
                            {series.map((s, idx) => (
                              <text key={s.code} x={40 + idx * 32} y={23} fill={s.color} fontSize="8" fontFamily="monospace">
                                {s.code}
                              </text>
                            ))}
                            <text x="130" y="148" fill="#94A3B8" fontSize="8">Center (0)</text>
                          </>
                        );
                      })()}
                    </svg>
                  </div>

                  {/* 3-Factor Cube Plot */}
                  {activeStudy.factors.length >= 3 && !isMix && (
                    <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-3">
                      <div className="text-[11px] font-mono text-purple-300 mb-2">
                        Cube Plot ({activeStudy.factors[0].code} × {activeStudy.factors[1].code} × {activeStudy.factors[2].code})
                      </div>
                      <svg viewBox="0 0 260 160" className="w-full h-44">
                        {(() => {
                          const [fA, fB, fC] = activeStudy.factors;
                          const valAt = (a: number, b: number, c: number) =>
                            fmt(predictResponseValue(activeAnalysis, { ...effectiveSlice, [fA.code]: a, [fB.code]: b, [fC.code]: c }), 1);
                          const f = { bl: [55, 130], br: [165, 130], tl: [55, 55], tr: [165, 55] };
                          const b = { bl: [95, 100], br: [205, 100], tl: [95, 25], tr: [205, 25] };
                          const edges = [
                            [f.bl, f.br], [f.br, f.tr], [f.tr, f.tl], [f.tl, f.bl],
                            [b.bl, b.br], [b.br, b.tr], [b.tr, b.tl], [b.tl, b.bl],
                            [f.bl, b.bl], [f.br, b.br], [f.tl, b.tl], [f.tr, b.tr],
                          ];
                          const corners = [
                            { p: f.bl, v: valAt(-1, -1, -1) },
                            { p: f.br, v: valAt(1, -1, -1) },
                            { p: f.tl, v: valAt(-1, 1, -1) },
                            { p: f.tr, v: valAt(1, 1, -1) },
                            { p: b.bl, v: valAt(-1, -1, 1) },
                            { p: b.br, v: valAt(1, -1, 1) },
                            { p: b.tl, v: valAt(-1, 1, 1) },
                            { p: b.tr, v: valAt(1, 1, 1) },
                          ];
                          return (
                            <>
                              {edges.map(([p1, p2], idx) => (
                                <line key={idx} x1={p1[0]} y1={p1[1]} x2={p2[0]} y2={p2[1]} stroke="#475569" strokeWidth="1.2" />
                              ))}
                              {corners.map((c, idx) => (
                                <g key={idx}>
                                  <circle cx={c.p[0]} cy={c.p[1]} r="4" fill="#F5A623" />
                                  <text x={c.p[0] + 6} y={c.p[1] - 4} fill="#E2E8F0" fontSize="8.5" fontFamily="monospace" fontWeight="bold">
                                    {c.v}
                                  </text>
                                </g>
                              ))}
                              <text x="105" y="150" fill="#94A3B8" fontSize="8" fontFamily="monospace">{fA.code} (− → +)</text>
                            </>
                          );
                        })()}
                      </svg>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* 6. 2D CONTOUR */}
            {rightTab === 'contour' && surfaceData && activeResponse && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
                  <div className="flex gap-2">
                    <select value={safeX} onChange={(e) => setXFactor(e.target.value)} className="bg-slate-900 border border-slate-700 rounded px-2 py-1 text-amber-300">
                      {activeStudy.factors.map((f) => <option key={f.code} value={f.code}>X: {f.code}</option>)}
                    </select>
                    <select value={safeY} onChange={(e) => setYFactor(e.target.value)} className="bg-slate-900 border border-slate-700 rounded px-2 py-1 text-cyan-300">
                      {activeStudy.factors.map((f) => <option key={f.code} value={f.code}>Y: {f.code}</option>)}
                    </select>
                    <select value={palette} onChange={(e) => setPalette(e.target.value as DoeColorPalette)} className="bg-slate-900 border border-slate-700 rounded px-2 py-1">
                      <option value="VIRIDIS">Viridis</option>
                      <option value="PLASMA">Plasma</option>
                      <option value="CIVIDIS">Cividis</option>
                    </select>
                  </div>
                  <div className="text-[11px] text-cyan-300">
                    {hoverInfo
                      ? `(${safeX}=${fmt(hoverInfo.x, 2)}, ${safeY}=${fmt(hoverInfo.y, 2)}) → ${fmt(hoverInfo.pred, 2)} ${activeResponse.unit}`
                      : `Range: ${fmt(surfaceData.zMin, 1)} – ${fmt(surfaceData.zMax, 1)} ${activeResponse.unit}`}
                  </div>
                </div>

                <svg viewBox="0 0 360 280" className="w-full max-w-[520px] mx-auto block border border-slate-800 rounded-lg bg-[#07131A]">
                  {surfaceData.zGrid.map((row, yi) =>
                    row.map((z, xi) => {
                      const frac = Math.max(0, Math.min(1, (z - surfaceData.zMin) / (surfaceData.zMax - surfaceData.zMin)));
                      const w = 300 / surfaceData.n;
                      const h = 220 / surfaceData.n;
                      return (
                        <rect
                          key={`${xi}-${yi}`}
                          x={40 + xi * w}
                          y={20 + (surfaceData.n - 1 - yi) * h}
                          width={w + 0.6}
                          height={h + 0.6}
                          fill={mapPaletteColor(frac, palette)}
                          onMouseEnter={() => {
                            const xCoded = isMix ? xi / (surfaceData.n - 1) : -1 + (2 * xi) / (surfaceData.n - 1);
                            const yCoded = isMix ? yi / (surfaceData.n - 1) : -1 + (2 * yi) / (surfaceData.n - 1);
                            setHoverInfo({ x: xCoded, y: yCoded, pred: z });
                          }}
                        />
                      );
                    })
                  )}
                  <text x="170" y="262" fill="#CBD5E1" fontSize="10" fontFamily="monospace">{safeX}</text>
                  <text x="12" y="135" fill="#CBD5E1" fontSize="10" fontFamily="monospace">{safeY}</text>
                </svg>
              </div>
            )}

            {/* 7. 3D SURFACE */}
            {rightTab === 'surface3d' && surfaceData && (
              <div className="space-y-3">
                <div className="flex justify-between text-xs font-mono text-slate-400">
                  <span>Drag canvas to rotate 3D Response Surface ({safeX} × {safeY})</span>
                  <button
                    onClick={() => { setRotYaw(0.75); setRotPitch(0.55); }}
                    className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center gap-1"
                  >
                    <RotateCcw className="w-3 h-3" /> Reset
                  </button>
                </div>
                <svg
                  viewBox="0 0 420 280"
                  className="w-full max-w-[560px] mx-auto block bg-[#07131A] border border-slate-800 rounded-lg cursor-grab select-none"
                  onMouseDown={(e) => setDragging({ x: e.clientX, y: e.clientY })}
                  onMouseMove={(e) => {
                    if (!dragging) return;
                    setRotYaw((v) => v + (e.clientX - dragging.x) * 0.01);
                    setRotPitch((v) => Math.max(0.2, Math.min(1.2, v + (e.clientY - dragging.y) * 0.01)));
                    setDragging({ x: e.clientX, y: e.clientY });
                  }}
                  onMouseUp={() => setDragging(null)}
                  onMouseLeave={() => setDragging(null)}
                >
                  {(() => {
                    const { n, zGrid, zMin, zMax } = surfaceData;
                    const proj = (ix: number, iy: number, zVal: number) => {
                      const x = -1 + (2 * ix) / (n - 1);
                      const y = -1 + (2 * iy) / (n - 1);
                      const z = ((zVal - zMin) / (zMax - zMin)) * 1.4 - 0.5;
                      const rx = x * Math.cos(rotYaw) - y * Math.sin(rotYaw);
                      const ry = x * Math.sin(rotYaw) + y * Math.cos(rotYaw);
                      const sy = ry * Math.sin(rotPitch) - z * Math.cos(rotPitch);
                      return [210 + rx * 95, 165 + sy * 80] as [number, number];
                    };
                    const quads: Array<{ depth: number; pts: string; color: string }> = [];
                    for (let yi = 0; yi < n - 1; yi++) {
                      for (let xi = 0; xi < n - 1; xi++) {
                        const p1 = proj(xi, yi, zGrid[yi][xi]);
                        const p2 = proj(xi + 1, yi, zGrid[yi][xi + 1]);
                        const p3 = proj(xi + 1, yi + 1, zGrid[yi + 1][xi + 1]);
                        const p4 = proj(xi, yi + 1, zGrid[yi + 1][xi]);
                        const avgZ = (zGrid[yi][xi] + zGrid[yi][xi + 1] + zGrid[yi + 1][xi + 1] + zGrid[yi + 1][xi]) / 4;
                        const frac = (avgZ - zMin) / (zMax - zMin);
                        const depth = (p1[1] + p2[1] + p3[1] + p4[1]) / 4;
                        quads.push({
                          depth,
                          pts: `${p1[0]},${p1[1]} ${p2[0]},${p2[1]} ${p3[0]},${p3[1]} ${p4[0]},${p4[1]}`,
                          color: mapPaletteColor(frac, palette),
                        });
                      }
                    }
                    quads.sort((a, b) => a.depth - b.depth);
                    return quads.map((q, i) => (
                      <polygon key={i} points={q.pts} fill={q.color} stroke="#07131A" strokeWidth="0.35" />
                    ));
                  })()}
                </svg>
              </div>
            )}

            {/* 8. DESIGN SPACE OVERLAY (SWEET SPOT) */}
            {rightTab === 'overlay' && overlayResult && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs font-mono uppercase text-emerald-300">QbD Multi-Response Design Space Overlay (Sweet Spot)</h3>
                    <p className="text-[11px] text-slate-400">
                      Bright emerald cells satisfy ALL {activeStudy.responses.length} CQA [Lower, Upper] limits simultaneously.
                    </p>
                  </div>
                  <div className="px-3 py-1 rounded-lg bg-emerald-500/15 border border-emerald-500/40 font-mono text-xs text-emerald-300">
                    Feasible Space: {overlayResult.feasiblePct}%
                  </div>
                </div>

                <div className="flex gap-2 text-xs font-mono">
                  <select value={safeX} onChange={(e) => setXFactor(e.target.value)} className="bg-slate-900 border border-slate-700 rounded px-2 py-1 text-amber-300">
                    {activeStudy.factors.map((f) => <option key={f.code} value={f.code}>X: {f.code}</option>)}
                  </select>
                  <select value={safeY} onChange={(e) => setYFactor(e.target.value)} className="bg-slate-900 border border-slate-700 rounded px-2 py-1 text-cyan-300">
                    {activeStudy.factors.map((f) => <option key={f.code} value={f.code}>Y: {f.code}</option>)}
                  </select>
                </div>

                <svg viewBox="0 0 360 280" className="w-full max-w-[520px] mx-auto block border border-slate-800 rounded-lg bg-[#07131A]">
                  {overlayResult.grid.map((row, yi) =>
                    row.map((ok, xi) => {
                      const w = 300 / overlayResult.gridSize;
                      const h = 220 / overlayResult.gridSize;
                      const d = overlayResult.minDesirabilityGrid[yi][xi];
                      const fill = ok ? `rgba(16,185,129,${0.35 + d * 0.65})` : '#1E293B';
                      return (
                        <rect
                          key={`${xi}-${yi}`}
                          x={40 + xi * w}
                          y={20 + (overlayResult.gridSize - 1 - yi) * h}
                          width={w + 0.5}
                          height={h + 0.5}
                          fill={fill}
                        />
                      );
                    })
                  )}
                  <text x="170" y="262" fill="#CBD5E1" fontSize="10" fontFamily="monospace">{safeX}</text>
                  <text x="12" y="135" fill="#CBD5E1" fontSize="10" fontFamily="monospace">{safeY}</text>
                </svg>
              </div>
            )}

            {/* 9. OPTIMIZE & CONFIRM */}
            {rightTab === 'optimize' && (
              <div className="space-y-4">
                {/* Desirability Ramps */}
                {topSol && (
                  <div className="bg-[#0B2A30]/35 border border-cyan-900/50 rounded-xl p-3 space-y-2">
                    <div className="flex justify-between items-center text-xs font-mono">
                      <span className="text-amber-300 uppercase">Rank #1 Optimum Desirability Ramps</span>
                      <span className="text-emerald-300">
                        D = {fmt(topSol.overallDesirability, 4)} · POE Robustness = {topSol.poeScorePct ?? 100}%
                      </span>
                    </div>
                    <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
                      {activeStudy.factors.map((f) => {
                        const val = topSol.actual[f.code] ?? 0;
                        const pct = Math.max(0, Math.min(100, ((val - f.low) / Math.max(1e-9, f.high - f.low)) * 100));
                        return (
                          <div key={f.code} className="bg-slate-950/70 border border-slate-800 rounded-lg p-2 text-[10px] font-mono">
                            <div className="flex justify-between text-slate-300 mb-1">
                              <span>{f.code}: {f.name}</span>
                              <span className="text-amber-300">{fmt(val, 2)}</span>
                            </div>
                            <div className="h-1.5 bg-slate-800 rounded overflow-hidden">
                              <div className="h-full bg-amber-400" style={{ width: `${pct}%` }} />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Top Solutions Table */}
                <div className="overflow-x-auto border border-slate-800 rounded-lg">
                  <table className="w-full text-[11px] font-mono">
                    <thead className="bg-slate-900 text-slate-400 text-[10px]">
                      <tr>
                        <th className="px-2 py-1.5">#</th>
                        {activeStudy.factors.map((f) => <th key={f.code} className="px-2 py-1.5 text-right">{f.code}</th>)}
                        {activeStudy.responses.map((r) => <th key={r.id} className="px-2 py-1.5 text-right text-cyan-300">{r.name.slice(0, 8)}</th>)}
                        <th className="px-2 py-1.5 text-right text-amber-300">D</th>
                        <th className="px-2 py-1.5 text-right text-emerald-300">POE%</th>
                      </tr>
                    </thead>
                    <tbody>
                      {activeStudy.optimizationSolutions.map((sol) => (
                        <tr
                          key={sol.rank}
                          onClick={() => updateStudy((s) => ({ ...s, confirmationSettings: sol.actual }))}
                          className="border-t border-slate-800/70 hover:bg-slate-900/70 cursor-pointer"
                          title="Click to load into Confirmation Gate"
                        >
                          <td className="px-2 py-1 text-center font-bold">{sol.rank}</td>
                          {activeStudy.factors.map((f) => <td key={f.code} className="px-2 py-1 text-right">{fmt(sol.actual[f.code], 2)}</td>)}
                          {activeStudy.responses.map((r) => <td key={r.id} className="px-2 py-1 text-right">{fmt(sol.predicted[r.id], 2)}</td>)}
                          <td className="px-2 py-1 text-right text-amber-300 font-semibold">{fmt(sol.overallDesirability, 3)}</td>
                          <td className="px-2 py-1 text-right text-emerald-300">{sol.poeScorePct ?? '—'}%</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Confirmation Gate (95% PI Check) */}
                <div className="space-y-2">
                  <div className="flex items-center gap-2 text-xs font-mono text-emerald-300 uppercase">
                    <CheckCircle2 className="w-4 h-4" /> Confirmation Gate (95% Prediction Interval)
                  </div>
                  <div className="overflow-x-auto border border-slate-800 rounded-lg">
                    <table className="w-full text-[11px] font-mono">
                      <thead className="bg-slate-900 text-slate-400 text-[10px]">
                        <tr>
                          <th className="px-2 py-1.5 text-left">Response</th>
                          <th className="px-2 py-1.5 text-right">Pred Mean</th>
                          <th className="px-2 py-1.5 text-right">95% PI Low</th>
                          <th className="px-2 py-1.5 text-right">95% PI High</th>
                          <th className="px-2 py-1.5 text-left">Wet-Lab Obs. (comma-sep)</th>
                          <th className="px-2 py-1.5 text-center">Gate</th>
                        </tr>
                      </thead>
                      <tbody>
                        {activeStudy.confirmationChecks.map((chk) => (
                          <tr key={chk.responseId} className="border-t border-slate-800/70">
                            <td className="px-2 py-1.5 font-semibold">{chk.responseName}</td>
                            <td className="px-2 py-1.5 text-right">{fmt(chk.predictedMean, 2)}</td>
                            <td className="px-2 py-1.5 text-right text-slate-400">{fmt(chk.piLow, 2)}</td>
                            <td className="px-2 py-1.5 text-right text-slate-400">{fmt(chk.piHigh, 2)}</td>
                            <td className="px-2 py-1.5">
                              <input
                                defaultValue={chk.observedValues.join(', ')}
                                onBlur={(e) => updateObserved(chk.responseId, e.target.value)}
                                placeholder="e.g. 90.1, 89.4, 91.0"
                                className="w-full bg-slate-950 border border-slate-700 rounded px-2 py-0.5 text-[11px]"
                              />
                            </td>
                            <td className="px-2 py-1.5 text-center">
                              <span
                                className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                                  chk.status === 'PASS'
                                    ? 'bg-emerald-500/20 text-emerald-300'
                                    : chk.status === 'FAIL'
                                      ? 'bg-rose-500/20 text-rose-300'
                                      : 'bg-slate-800 text-slate-400'
                                }`}
                              >
                                {chk.status}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* CSV Import Modal */}
      {showCsvModal && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <div className="bg-[#0C131A] border border-slate-700 rounded-xl p-4 w-full max-w-lg space-y-3">
            <h3 className="text-sm font-mono text-amber-300">Import Response Data (CSV / TSV)</h3>
            <p className="text-xs text-slate-400">
              Paste a header row followed by numeric rows. The rightmost {activeStudy.responses.length} columns map into your responses in order.
            </p>
            <textarea
              rows={7}
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
              placeholder="EntrapmentEff,ParticleSize&#10;88.4,142.1&#10;91.2,128.5"
              className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2 text-xs font-mono"
            />
            {csvNotice && <div className="text-xs text-emerald-300 font-mono">{csvNotice}</div>}
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setShowCsvModal(false)}
                className="px-3 py-1.5 rounded-lg bg-slate-800 text-xs"
              >
                Cancel
              </button>
              <button
                onClick={handleImportCsv}
                className="px-3 py-1.5 rounded-lg bg-[#F5A623] text-black font-semibold text-xs"
              >
                Import Rows
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Module7DoeWorkbench;
