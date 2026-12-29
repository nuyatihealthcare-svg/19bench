import React, { useMemo, useState } from 'react';
import {
  Activity,
  BarChart3,
  CheckCircle2,
  Copy,
  Download,
  FlaskConical,
  Grid,
  Info,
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
import { M7InfoHoverLayer } from './M7InfoHover';
import { M7UniversalImportModal } from './M7UniversalImportModal';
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
    Object.values(raw.analyses || {}).some(
      (a) =>
        a.aicc == null ||
        a.bic == null ||
        !Array.isArray(a.sequentialSs) ||
        a.sequentialSs.length === 0 ||
        a.boxCoxCiThreshold == null
    );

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

/** Crisp blue → green → yellow → red color scale for diagnostic points on white backgrounds. */
function valueColorRgb(frac: number): string {
  const t = Math.max(0, Math.min(1, frac));
  if (t < 0.33) {
    const u = t / 0.33;
    return `rgb(${Math.round(37 + (22 - 37) * u)},${Math.round(99 + (163 - 99) * u)},${Math.round(235 + (74 - 235) * u)})`;
  }
  if (t < 0.67) {
    const u = (t - 0.33) / 0.34;
    return `rgb(${Math.round(22 + (234 - 22) * u)},${Math.round(163 + (179 - 163) * u)},${Math.round(74 + (8 - 74) * u)})`;
  }
  const u = (t - 0.67) / 0.33;
  return `rgb(${Math.round(234 + (220 - 234) * u)},${Math.round(179 + (38 - 179) * u)},${Math.round(8 + (38 - 8) * u)})`;
}

/** Export any Module 7 SVG graph as a crisp 2× DPI pure-white publication PNG. */
function downloadSvgAsPng(svgId: string, title: string, filename: string) {
  const el = document.getElementById(svgId);
  if (!el) return;
  const clone = el.cloneNode(true) as SVGSVGElement;
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  // Ensure exported PNG has crisp white paper background & black axis labels
  const vb = clone.viewBox?.baseVal;
  const width = vb && vb.width > 0 ? vb.width : 360;
  const height = vb && vb.height > 0 ? vb.height : 225;
  clone.setAttribute('width', String(width * 2));
  clone.setAttribute('height', String(height * 2));
  const bg = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
  bg.setAttribute('x', '0');
  bg.setAttribute('y', '0');
  bg.setAttribute('width', String(width));
  bg.setAttribute('height', String(height));
  bg.setAttribute('fill', '#FFFFFF');
  clone.insertBefore(bg, clone.firstChild);
  clone.querySelectorAll('text').forEach((t) => {
    const f = (t.getAttribute('fill') || '').toUpperCase();
    if (f === '#F8FAFC' || f === '#E2E8F0' || f === '#FFFFFF' || f === '#CBD5E1') {
      t.setAttribute('fill', '#0F172A');
    }
  });
  clone.querySelectorAll('line').forEach((ln) => {
    const s = (ln.getAttribute('stroke') || '').toUpperCase();
    if (s === '#F8FAFC' || s === '#E2E8F0' || s === '#FFFFFF') {
      ln.setAttribute('stroke', '#111827');
    }
  });
  const xml = new XMLSerializer().serializeToString(clone);
  const svgBlob = new Blob([xml], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(svgBlob);
  const img = new Image();
  img.onload = () => {
    const canvas = document.createElement('canvas');
    canvas.width = width * 2;
    canvas.height = height * 2 + 36;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = '#0F172A';
      ctx.font = 'bold 20px Arial, sans-serif';
      ctx.fillText(title, 20, 26);
      ctx.drawImage(img, 0, 36, width * 2, height * 2);
      const a = document.createElement('a');
      a.href = canvas.toDataURL('image/png');
      a.download = filename.endsWith('.png') ? filename : `${filename}.png`;
      a.click();
    }
    URL.revokeObjectURL(url);
  };
  img.src = url;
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
  const [showCsvModal, setShowCsvModal] = useState(false);
  const [infoTipsOn, setInfoTipsOn] = useState(true);
  const [palette, setPalette] = useState<DoeColorPalette>('VIRIDIS');
  const [xFactor, setXFactor] = useState<string>(activeStudy.factors[0]?.code || 'A');
  const [yFactor, setYFactor] = useState<string>(activeStudy.factors[1]?.code || 'B');
  const [sliceCoded, setSliceCoded] = useState<Record<string, number>>({});
  const [hoverInfo, setHoverInfo] = useState<{ x: number; y: number; pred: number } | null>(null);
  const [hoveredRunOrder, setHoveredRunOrder] = useState<number | null>(null);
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
      <M7InfoHoverLayer enabled={infoTipsOn} />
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
              onClick={() => setInfoTipsOn((v) => !v)}
              className={`px-2.5 py-1.5 rounded-lg border text-xs flex items-center gap-1.5 transition ${
                infoTipsOn
                  ? 'bg-sky-500/15 border-sky-500/50 text-sky-300'
                  : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-400'
              }`}
              title="Toggle floating textbook formula & workflow info box on hover"
            >
              <Info className="w-3.5 h-3.5" /> Info Tips: {infoTipsOn ? 'ON' : 'OFF'}
            </button>
            <button
              data-m7-info="btn_export_csv"
              onClick={handleExportCsv}
              className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs flex items-center gap-1.5"
              title="Download run sheet as RFC-4180 CSV"
            >
              <Download className="w-3.5 h-3.5 text-slate-300" /> Export CSV
            </button>
            <button
              data-m7-info="btn_import"
              onClick={() => setShowCsvModal(true)}
              className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs flex items-center gap-1.5"
              title="Universal DoE Data Import & Reproducible Script Exporter"
            >
              <Upload className="w-3.5 h-3.5 text-amber-400" /> Import / Scripts
            </button>
            <button
              data-m7-info="btn_lock"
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
                { k: 'R²', info: 'kpi_r2', v: activeAnalysis ? fmt(activeAnalysis.r2, 3) : '—', tip: 'Coefficient of determination (variance explained)' },
                { k: 'Adj R²', info: 'kpi_adj_r2', v: activeAnalysis ? fmt(activeAnalysis.adjR2, 3) : '—', tip: 'Degrees-of-freedom adjusted R²' },
                { k: 'Pred R²', info: 'kpi_pred_r2', v: activeAnalysis ? fmt(activeAnalysis.predR2, 3) : '—', tip: 'Leave-one-out PRESS predictive R² (target within 0.20 of Adj R²)' },
                { k: 'Adeq P.', info: 'kpi_adeq', v: activeAnalysis ? fmt(activeAnalysis.adeqPrecision, 1) : '—', tip: 'Signal-to-noise ratio (> 4.0 desirable)' },
                { k: 'AICc', info: 'kpi_aicc', v: activeAnalysis ? fmt(activeAnalysis.aicc, 1) : '—', tip: 'Corrected Akaike Information Criterion (lower is better)' },
                { k: 'LOF p', info: 'kpi_lof', v: activeAnalysis?.lofP != null ? fmt(activeAnalysis.lofP, 3) : '—', tip: 'Lack-of-Fit p-value (> 0.05 desired = non-significant)' },
                { k: 'Opt. D', info: 'kpi_desirability', v: topSol ? fmt(topSol.overallDesirability, 3) : '—', tip: 'Peak Derringer–Suich overall desirability (0–1)' },
                { k: 'POE %', info: 'kpi_poe', v: topSol?.poeScorePct != null ? `${topSol.poeScorePct}%` : '—', tip: 'Propagation of Error robustness score under ±5% factor jitter' },
              ].map((m) => (
                <div
                  key={m.k}
                  data-m7-info={m.info}
                  className="bg-[#071D22] border border-cyan-900/50 hover:border-cyan-500/70 rounded-lg px-2 py-1.5 text-center cursor-help transition"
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
                [1, '1. Define', 'step_define'],
                [2, '2. Design', 'step_design'],
                [3, '3. Eval', 'step_eval'],
                [4, '4. Runs', 'step_runs'],
              ] as Array<[LeftStep, string, string]>).map(([step, label, info]) => (
                <button
                  key={step}
                  data-m7-info={info}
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
                data-m7-info={`tab_${id}`}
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
              <div className="space-y-4">
                {/* 2-Column White Statistical Evaluation Cards */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  {/* Left: Fit Summary */}
                  <div className="m7-white-box text-slate-900 border border-slate-300 rounded-xl p-3.5 shadow-sm">
                    <div className="flex items-center justify-between mb-2">
                      <div>
                        <h3 className="text-sm font-bold text-slate-900">Fit Summary</h3>
                        <p className="text-[11px] text-slate-500">{activeResponse?.name} ({activeResponse?.unit})</p>
                      </div>
                      <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-100 border border-slate-300 text-slate-700">
                        AICc / BIC
                      </span>
                    </div>
                    <div className="overflow-x-auto border border-slate-300 rounded">
                      <table className="w-full text-[11px] font-mono text-slate-800">
                        <thead className="bg-slate-100 text-slate-700 text-[10px] border-b border-slate-300">
                          <tr>
                            <th className="px-2 py-1.5 text-left">Source</th>
                            <th className="px-1.5 py-1.5 text-right">Seq. p</th>
                            <th className="px-1.5 py-1.5 text-right">LOF p</th>
                            <th className="px-1.5 py-1.5 text-right">Adj R²</th>
                            <th className="px-1.5 py-1.5 text-right">Pred R²</th>
                            <th className="px-1.5 py-1.5 text-right">AICc</th>
                            <th className="px-1.5 py-1.5 text-center">Flag</th>
                          </tr>
                        </thead>
                        <tbody>
                          {activeAnalysis.fitSummary.map((row) => (
                            <tr
                              key={row.order}
                              className={`border-t border-slate-200 ${row.recommended ? 'bg-emerald-50 font-semibold' : ''}`}
                            >
                              <td className="px-2 py-1.5 text-left">{row.label}</td>
                              <td className="px-1.5 py-1.5 text-right">{row.sequentialPValue != null ? fmt(row.sequentialPValue, 4) : '—'}</td>
                              <td className="px-1.5 py-1.5 text-right">{row.lofPValue != null ? fmt(row.lofPValue, 4) : '—'}</td>
                              <td className="px-1.5 py-1.5 text-right">{fmt(row.adjR2, 4)}</td>
                              <td className="px-1.5 py-1.5 text-right">{fmt(row.predR2, 4)}</td>
                              <td className="px-1.5 py-1.5 text-right">{fmt(row.aicc, 1)}</td>
                              <td className="px-1.5 py-1.5 text-center text-[10px]">
                                {row.recommended ? (
                                  <span className="font-bold text-emerald-700">Suggested</span>
                                ) : row.aliased ? (
                                  <span className="font-bold text-rose-600">Aliased</span>
                                ) : (
                                  <span className="text-slate-400">Valid</span>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    {(() => {
                      const rec = activeAnalysis.fitSummary.find((r) => r.recommended) || activeAnalysis.fitSummary[activeAnalysis.fitSummary.length - 1];
                      const rName = activeResponse?.name || 'your response';
                      const rUnit = activeResponse?.unit || '';
                      const lofOk = rec?.lofPValue == null || rec.lofPValue >= 0.05;
                      const gapOk = rec ? Math.abs(rec.adjR2 - rec.predR2) <= 0.2 : true;
                      return (
                        <div
                          className="mt-2.5 m7-white-box border border-slate-300 rounded-lg px-3 py-2.5 text-[11.5px] leading-relaxed"
                          style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}
                        >
                          <strong>Summary & Conclusion (Fit Summary):</strong>{' '}
                          This table compares simple straight-line models (<strong>Linear</strong>) against interaction (<strong>2FI</strong>) and curved models (<strong>Quadratic</strong>) to find the best mathematical shape for <strong>{rName} ({rUnit})</strong>.{' '}
                          The best choice right now is the <strong>{rec?.label || activeResponse?.selectedModel}</strong> model because it balances high accuracy (<strong>Adjusted R² = {fmt(rec?.adjR2, 4)}</strong>) with strong prediction power on unseen batches (<strong>Predicted R² = {fmt(rec?.predR2, 4)}</strong>) and a low complexity penalty (<strong>AICc = {fmt(rec?.aicc, 1)}</strong>).{' '}
                          {lofOk
                            ? 'Its Lack of Fit is not significant (good!), meaning any remaining mismatch is just normal lab noise.'
                            : 'Its Lack of Fit p-value is below 0.05, meaning the curve still misses a pattern in the data—try checking outliers or switching model order.'}{' '}
                          {gapOk
                            ? 'Conclusion: Adjusted R² and Predicted R² agree within 0.20, so this model is reliable and not overfitted.'
                            : 'Conclusion: Adjusted R² and Predicted R² differ by more than 0.20—try removing weak terms with Auto-Reduce in the ANOVA tab.'}
                        </div>
                      );
                    })()}
                  </div>

                  {/* Right: Sequential Model Sum of Squares [Type I] */}
                  <div className="m7-white-box text-slate-900 border border-slate-300 rounded-xl p-3.5 shadow-sm">
                    <div className="mb-2">
                      <h3 className="text-sm font-bold text-slate-900">Sequential Model Sum of Squares [Type I]</h3>
                      <p className="text-[11px] text-slate-500">Incremental variance test across polynomial orders</p>
                    </div>
                    <div className="overflow-x-auto border border-slate-300 rounded">
                      <table className="w-full text-[11px] font-mono text-slate-800">
                        <thead className="bg-slate-100 text-slate-700 text-[10px] border-b border-slate-300">
                          <tr>
                            <th className="px-2 py-1.5 text-left">Source</th>
                            <th className="px-1.5 py-1.5 text-right">SS</th>
                            <th className="px-1.5 py-1.5 text-right">df</th>
                            <th className="px-1.5 py-1.5 text-right">MS</th>
                            <th className="px-1.5 py-1.5 text-right">F</th>
                            <th className="px-1.5 py-1.5 text-right">p-value</th>
                          </tr>
                        </thead>
                        <tbody>
                          {(activeAnalysis.sequentialSs || []).map((row, idx) => (
                            <tr
                              key={idx}
                              className={`border-t border-slate-200 ${row.note === 'Suggested' ? 'bg-emerald-50 font-semibold' : row.note === 'Aliased' ? 'text-rose-700' : ''}`}
                            >
                              <td className="px-2 py-1.5 text-left whitespace-nowrap">
                                {row.source} {row.note && <span className={`ml-1 text-[9px] font-bold ${row.note === 'Aliased' ? 'text-rose-600' : 'text-emerald-700'}`}>({row.note})</span>}
                              </td>
                              <td className="px-1.5 py-1.5 text-right">{fmt(row.ss, 1)}</td>
                              <td className="px-1.5 py-1.5 text-right">{row.df}</td>
                              <td className="px-1.5 py-1.5 text-right">{fmt(row.ms, 1)}</td>
                              <td className="px-1.5 py-1.5 text-right">{row.fValue != null ? fmt(row.fValue, 2) : '—'}</td>
                              <td className="px-1.5 py-1.5 text-right">{row.pValue != null ? fmt(row.pValue, 4) : '—'}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    {(() => {
                      const seqRows = (activeAnalysis.sequentialSs || []).filter((r) => r.pValue != null);
                      const sugRow = seqRows.find((r) => r.note === 'Suggested') || seqRows.filter((r) => (r.pValue ?? 1) < 0.05 && r.note !== 'Aliased').slice(-1)[0];
                      const rName = activeResponse?.name || 'your response';
                      return (
                        <div
                          className="mt-2.5 m7-white-box border border-slate-300 rounded-lg px-3 py-2.5 text-[11.5px] leading-relaxed"
                          style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}
                        >
                          <strong>Summary & Conclusion (Sequential Model SS):</strong>{' '}
                          In plain English, this table works like climbing stairs—each row tests whether adding a more complex layer of math (first main factor lines, then factor interactions like AB, then curves like A²) actually explains meaningfully more change in <strong>{rName}</strong> than just random noise.{' '}
                          {sugRow
                            ? `The winning step is "${sugRow.source}" (F = ${fmt(sugRow.fValue, 2)}, p = ${fmt(sugRow.pValue, 4)}), which means adding those extra terms genuinely improved the model without hitting an aliased (unsolvable) trap.`
                            : 'None of the extra polynomial steps crossed the p < 0.05 threshold strongly—your data may follow a very flat or noisy trend, so check your factor ranges and lab replicates.'}{' '}
                          Conclusion: always pick the highest-order non-aliased model that meaningfully lowers error (small p-value), and avoid unnecessary extra terms.
                        </div>
                      );
                    })()}
                  </div>
                </div>

                {/* White-Background FDS Curve + Term Correlation Heatmap */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="m7-white-box text-slate-900 border border-slate-300 rounded-xl p-3.5 shadow-sm">
                    <div className="flex justify-between items-center mb-1.5">
                      <span className="text-xs font-bold text-slate-800">FDS Curve (Fraction of Design Space)</span>
                      <span className="text-[10px] font-mono text-slate-600">I-Eff: {activeStudy.evaluation.iEfficiency}% · D-Eff: {activeStudy.evaluation.dEfficiency}%</span>
                    </div>
                    <svg viewBox="0 0 300 175" className="w-full h-44 bg-white">
                      <rect x="40" y="12" width="244" height="128" fill="#FFFFFF" stroke="#111827" strokeWidth="1.2" />
                      {[0, 0.25, 0.5, 0.75, 1].map((g) => (
                        <g key={g}>
                          <line x1={40 + g * 244} y1={12} x2={40 + g * 244} y2={140} stroke="#E5E7EB" strokeWidth="0.8" />
                          <text x={33 + g * 244} y={152} fill="#374151" fontSize="8" fontFamily="Arial,sans-serif">{g.toFixed(2)}</text>
                        </g>
                      ))}
                      {(() => {
                        const pts = activeStudy.evaluation.fdsCurve;
                        if (!pts.length) return null;
                        const maxY = Math.max(1.2, ...pts.map((p) => p.sePred)) * 1.1;
                        const d = pts
                          .map((p, i) => `${i === 0 ? 'M' : 'L'} ${40 + p.fraction * 244} ${140 - (p.sePred / maxY) * 120}`)
                          .join(' ');
                        return (
                          <>
                            <path d={d} fill="none" stroke="#2563EB" strokeWidth="2.4" />
                            {pts.map((p, i) => (
                              <circle key={i} cx={40 + p.fraction * 244} cy={140 - (p.sePred / maxY) * 120} r="3.2" fill="#DC2626" stroke="#FFFFFF" strokeWidth="0.8" />
                            ))}
                            {[0, 0.5, 1].map((yf) => (
                              <g key={yf}>
                                <line x1={40} y1={140 - yf * 120} x2={284} y2={140 - yf * 120} stroke="#E5E7EB" strokeWidth="0.8" />
                                <text x="6" y={143 - yf * 120} fill="#374151" fontSize="8" fontFamily="Arial,sans-serif">{(yf * maxY).toFixed(2)}</text>
                              </g>
                            ))}
                          </>
                        );
                      })()}
                      <text x="115" y="168" fill="#111827" fontSize="9.5" fontWeight="bold" fontFamily="Arial,sans-serif">Fraction of Design Space</text>
                    </svg>
                  </div>

                  {/* White-background Pearson Term Correlation Heatmap */}
                  <div className="m7-white-box text-slate-900 border border-slate-300 rounded-xl p-3.5 shadow-sm">
                    <div className="flex justify-between items-center mb-2">
                      <span className="text-xs font-bold text-slate-800">Term Correlation Heatmap (|r|)</span>
                      <span className="text-[10px] font-mono text-slate-600">Max VIF: {activeStudy.evaluation?.maxVif ?? '—'}</span>
                    </div>
                    <div className="overflow-auto">
                      <table className="w-full text-[10px] font-mono text-center border-collapse">
                        <thead>
                          <tr>
                            <th />
                            {(activeStudy.evaluation?.termCorrelation?.terms || []).map((t) => (
                              <th key={t} className="p-1.5 text-slate-700 font-bold border border-slate-200 bg-slate-50">{t}</th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {(activeStudy.evaluation?.termCorrelation?.terms || []).map((rowT, ri) => (
                            <tr key={rowT}>
                              <td className="p-1.5 text-slate-700 font-bold border border-slate-200 bg-slate-50">{rowT}</td>
                              {(activeStudy.evaluation?.termCorrelation?.matrix?.[ri] || []).map((val, ci) => {
                                const abs = Math.abs(val);
                                const bg =
                                  ri === ci
                                    ? 'bg-sky-100 text-sky-900 font-bold'
                                    : abs < 0.1
                                      ? 'bg-emerald-50 text-emerald-800'
                                      : abs < 0.4
                                        ? 'bg-amber-100 text-amber-900'
                                        : 'bg-rose-100 text-rose-800 font-semibold';
                                return (
                                  <td key={ci} className={`p-1.5 border border-slate-200 ${bg}`}>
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
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                  {/* Left: ANOVA Table + Interpretation Callout */}
                  <div className="lg:col-span-6 m7-white-box text-slate-900 border border-slate-300 rounded-xl p-3.5 shadow-sm space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-bold text-slate-900">ANOVA for {activeResponse?.selectedModel} model</h3>
                        <p className="text-[11px] text-slate-500">{activeResponse?.name} ({activeResponse?.unit}) · Type III — Partial SS</p>
                      </div>
                      <button
                        onClick={runBackwardElimination}
                        className="px-2.5 py-1 rounded bg-sky-600 hover:bg-sky-700 text-white text-[10px] font-semibold flex items-center gap-1"
                        title="Automatically remove non-significant terms (p > 0.10) while strictly keeping hierarchy"
                      >
                        <Sparkles className="w-3 h-3" /> Auto-Reduce (p &gt; 0.10)
                      </button>
                    </div>
                    <div className="overflow-x-auto border border-slate-300 rounded">
                      <table className="w-full text-[11px] font-mono text-slate-800">
                        <thead className="bg-slate-100 text-slate-700 text-[10px] border-b border-slate-300">
                          <tr>
                            <th className="px-2 py-1.5 text-left">Source</th>
                            <th className="px-1.5 py-1.5 text-right">SS</th>
                            <th className="px-1.5 py-1.5 text-right">df</th>
                            <th className="px-1.5 py-1.5 text-right">MS</th>
                            <th className="px-1.5 py-1.5 text-right">F-value</th>
                            <th className="px-1.5 py-1.5 text-right">p-value</th>
                            <th className="px-1.5 py-1.5 text-center">Status</th>
                          </tr>
                        </thead>
                        <tbody>
                          {activeAnalysis.anova.map((row, idx) => (
                            <tr key={idx} className={`border-t border-slate-200 ${row.source === 'Model' ? 'bg-slate-50 font-semibold' : ''}`}>
                              <td className="px-2 py-1 whitespace-pre">{row.source}</td>
                              <td className="px-1.5 py-1 text-right">{fmt(row.ss, 2)}</td>
                              <td className="px-1.5 py-1 text-right">{row.df}</td>
                              <td className="px-1.5 py-1 text-right">{fmt(row.ms, 2)}</td>
                              <td className="px-1.5 py-1 text-right">{row.fValue != null ? fmt(row.fValue, 2) : '—'}</td>
                              <td className="px-1.5 py-1 text-right">{row.pValue != null ? fmt(row.pValue, 4) : '—'}</td>
                              <td className="px-1.5 py-1 text-center text-[10px]">
                                {row.significant ? (
                                  <span className="font-bold text-emerald-700">significant</span>
                                ) : row.pValue != null ? (
                                  <span className="text-slate-500">not sig.</span>
                                ) : ''}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    {(() => {
                      const rName = activeResponse?.name || 'your response';
                      const rUnit = activeResponse?.unit || '';
                      const sigTerms = activeAnalysis.effects.filter((e) => e.selected).map((e) => {
                        const fDef = activeStudy.factors.find((f) => f.code === e.term);
                        return fDef ? `${e.term} (${fDef.name})` : e.term;
                      });
                      const weakTerms = activeAnalysis.effects.filter((e) => e.pValue > 0.10).map((e) => e.term);
                      const isSig = activeAnalysis.modelP != null && activeAnalysis.modelP < 0.05;
                      const lofOk = activeAnalysis.lofP == null || activeAnalysis.lofP >= 0.05;
                      return (
                        <div
                          className="m7-white-box border border-slate-300 rounded-lg p-3 text-[11.5px] leading-relaxed"
                          style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}
                        >
                          <strong>Summary & Conclusion (ANOVA):</strong>{' '}
                          ANOVA tests whether your experimental changes in <strong>{rName} ({rUnit})</strong> are truly caused by your factors or just lucky/unlucky lab noise.{' '}
                          With a <strong>Model F-value of {activeAnalysis.modelF ?? '—'}</strong> (<strong>p = {activeAnalysis.modelP != null ? activeAnalysis.modelP.toFixed(4) : '—'}</strong>), the overall model is{' '}
                          <strong>{isSig ? 'statistically significant (real effect!)' : 'not statistically significant yet'}</strong>.{' '}
                          {sigTerms.length > 0
                            ? `The factors that genuinely drive ${rName} are: ${sigTerms.join(', ')}. `
                            : `No individual term passed p < 0.05 strongly. `}
                          {activeAnalysis.lofP != null && (
                            lofOk
                              ? `Lack of Fit is non-significant (p = ${activeAnalysis.lofP.toFixed(4)}), which is great—it means the model fits the real data closely. `
                              : `Lack of Fit is significant (p = ${activeAnalysis.lofP.toFixed(4)}), meaning some real trend is still uncaptured; check outliers or curvature. `
                          )}
                          {weakTerms.length > 0
                            ? `Conclusion: consider clicking "Auto-Reduce (p > 0.10)" to trim weak terms (${weakTerms.join(', ')}) and make predictions even cleaner.`
                            : 'Conclusion: all active terms contribute meaningfully—you are ready to check diagnostics and optimize.'}
                        </div>
                      );
                    })()}
                  </div>

                  {/* Right: Fit Statistics Card + Coefficients with Real VIF */}
                  <div className="lg:col-span-6 space-y-4">
                    <div className="m7-white-box text-slate-900 border border-slate-300 rounded-xl p-3.5 shadow-sm space-y-2">
                      <h3 className="text-sm font-bold text-slate-900">Fit Statistics</h3>
                      <div className="grid grid-cols-2 gap-x-4 gap-y-1 border border-slate-300 rounded p-2.5 text-[11px] font-mono bg-slate-50">
                        <div className="flex justify-between"><span>Std. Dev.</span><strong>{fmt(activeAnalysis.stdDev, 3)}</strong></div>
                        <div className="flex justify-between"><span>R²</span><strong>{fmt(activeAnalysis.r2, 4)}</strong></div>
                        <div className="flex justify-between"><span>Mean</span><strong>{fmt(activeAnalysis.mean, 2)}</strong></div>
                        <div className="flex justify-between"><span>Adjusted R²</span><strong>{fmt(activeAnalysis.adjR2, 4)}</strong></div>
                        <div className="flex justify-between"><span>C.V. %</span><strong>{fmt(activeAnalysis.cvPct, 2)}</strong></div>
                        <div className="flex justify-between"><span>Predicted R²</span><strong>{fmt(activeAnalysis.predR2, 4)}</strong></div>
                        <div className="flex justify-between"><span>PRESS</span><strong>{fmt(activeAnalysis.press, 1)}</strong></div>
                        <div className="flex justify-between"><span>Adeq Precision</span><strong>{fmt(activeAnalysis.adeqPrecision, 2)}</strong></div>
                      </div>
                      {(() => {
                        const rName = activeResponse?.name || 'your response';
                        const r2Pct = (activeAnalysis.r2 * 100).toFixed(1);
                        const gap = Math.abs(activeAnalysis.adjR2 - activeAnalysis.predR2);
                        const gapOk = activeAnalysis.predR2 >= 0 && gap <= 0.2;
                        const adeqOk = activeAnalysis.adeqPrecision >= 4;
                        return (
                          <div
                            className="m7-white-box border border-slate-300 rounded-lg p-3 text-[11.5px] leading-relaxed"
                            style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}
                          >
                            <strong>Summary & Conclusion (Fit Statistics):</strong>{' '}
                            Think of this box as your model's accuracy scorecard. Your equation explains <strong>{r2Pct}%</strong> of the total change measured in <strong>{rName}</strong> (<strong>R² = {fmt(activeAnalysis.r2, 4)}</strong>).{' '}
                            {activeAnalysis.predR2 < 0
                              ? `However, Predicted R² is negative (${fmt(activeAnalysis.predR2, 4)}), which means a simple average would predict new batches better than this model—try removing weak terms or checking outliers. `
                              : gapOk
                                ? `Adjusted R² (${fmt(activeAnalysis.adjR2, 4)}) and Predicted R² (${fmt(activeAnalysis.predR2, 4)}) are in strong agreement (gap = ${gap.toFixed(3)} ≤ 0.20), proving the model predicts new batches accurately without overfitting. `
                                : `Adjusted R² (${fmt(activeAnalysis.adjR2, 4)}) and Predicted R² (${fmt(activeAnalysis.predR2, 4)}) differ by ${gap.toFixed(3)} (> 0.20), hinting at extra noise or unnecessary terms. `}
                            Your noise level relative to the average (<strong>C.V. %</strong>) is <strong>{fmt(activeAnalysis.cvPct, 2)}%</strong>, and your signal-to-noise ratio (<strong>Adeq Precision = {fmt(activeAnalysis.adeqPrecision, 2)}</strong>) is{' '}
                            <strong>{adeqOk ? 'well above 4.0 (strong, clear signal!)' : 'below 4.0 (weak signal)'}</strong>.{' '}
                            Conclusion: {gapOk && adeqOk ? 'you can safely use this model to navigate the design space and pick optimal settings.' : 'refine the model before relying on its optimization forecast.'}
                          </div>
                        );
                      })()}
                    </div>

                    <div className="m7-white-box text-slate-900 border border-slate-300 rounded-xl p-3.5 shadow-sm space-y-2.5">
                      <h3 className="text-sm font-bold text-slate-900">Coefficients in Terms of Coded Factors</h3>
                      <div className="overflow-x-auto border border-slate-300 rounded">
                        <table className="w-full text-[10.5px] font-mono text-slate-800">
                          <thead className="bg-slate-100 text-slate-700 text-[9.5px] border-b border-slate-300">
                            <tr>
                              <th className="px-2 py-1 text-left">Factor</th>
                              <th className="px-1.5 py-1 text-right">Estimate</th>
                              <th className="px-1.5 py-1 text-right">SE</th>
                              <th className="px-1.5 py-1 text-right">95% CI Lo</th>
                              <th className="px-1.5 py-1 text-right">95% CI Hi</th>
                              <th className="px-1.5 py-1 text-right">VIF</th>
                            </tr>
                          </thead>
                          <tbody>
                            {activeAnalysis.coefficients.map((c) => (
                              <tr key={c.term} className="border-t border-slate-200">
                                <td className="px-2 py-1 font-semibold">{c.term}</td>
                                <td className="px-1.5 py-1 text-right">{fmt(c.estimateCoded, 3)}</td>
                                <td className="px-1.5 py-1 text-right">{fmt(c.se, 3)}</td>
                                <td className="px-1.5 py-1 text-right">{fmt(c.ciLow, 2)}</td>
                                <td className="px-1.5 py-1 text-right">{fmt(c.ciHigh, 2)}</td>
                                <td className={`px-1.5 py-1 text-right ${c.vif > 10 ? 'text-rose-600 font-bold' : ''}`}>{fmt(c.vif, 2)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                      {(() => {
                        const rName = activeResponse?.name || 'your response';
                        const rUnit = activeResponse?.unit || '';
                        const interceptRow = activeAnalysis.coefficients.find((c) => c.term === 'Intercept');
                        const nonInt = activeAnalysis.coefficients.filter((c) => c.term !== 'Intercept');
                        const strongestPos = [...nonInt].filter((c) => c.estimateCoded > 0).sort((a, b) => b.estimateCoded - a.estimateCoded)[0];
                        const strongestNeg = [...nonInt].filter((c) => c.estimateCoded < 0).sort((a, b) => a.estimateCoded - b.estimateCoded)[0];
                        const maxVifVal = nonInt.length ? Math.max(...nonInt.map((c) => c.vif)) : 1;
                        const labelOf = (code: string) => {
                          const fd = activeStudy.factors.find((f) => f.code === code);
                          return fd ? `${code} (${fd.name})` : code;
                        };
                        return (
                          <div
                            className="m7-white-box border border-slate-300 rounded-lg p-3 text-[11.5px] leading-relaxed"
                            style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}
                          >
                            <strong>Summary & Conclusion (Coded Coefficients):</strong>{' '}
                            Coded coefficients put every factor on the same fair scale (−1 = low setting, +1 = high setting), so you can directly compare who has the biggest impact on <strong>{rName} ({rUnit})</strong>.{' '}
                            {interceptRow && `At the center point (all factors at middle level), the expected baseline is ${fmt(interceptRow.estimateCoded, 2)} ${rUnit}. `}
                            {strongestPos && `The strongest upward driver is ${labelOf(strongestPos.term)} (+${fmt(strongestPos.estimateCoded, 2)} ${rUnit} per coded step). `}
                            {strongestNeg && `The strongest downward driver is ${labelOf(strongestNeg.term)} (${fmt(strongestNeg.estimateCoded, 2)} ${rUnit} per coded step). `}
                            Squared terms (like A²) show bending/sweet-spot peaks, and combined terms (like AC) show two factors interacting together.{' '}
                            <strong>VIF check:</strong> maximum VIF is <strong>{fmt(maxVifVal, 2)}</strong>{' '}
                            {maxVifVal <= 5
                              ? '(ideal! Your factors are completely independent, not overlapping).'
                              : maxVifVal <= 10
                                ? '(acceptable, slight overlap between factors).'
                                : '(high collinearity > 10—consider reducing model terms or augmenting runs).'}
                          </div>
                        );
                      })()}
                    </div>
                  </div>
                </div>

                {/* Coded & Actual Equations */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 font-mono text-[11px]">
                  <div className="m7-white-box text-slate-900 border border-slate-300 rounded-xl p-3 shadow-sm">
                    <div className="text-[10px] font-bold text-emerald-700 uppercase mb-1">Final Equation in Coded Factors</div>
                    <div className="break-words leading-relaxed">{activeAnalysis.codedEquation}</div>
                  </div>
                  <div className="m7-white-box text-slate-900 border border-slate-300 rounded-xl p-3 shadow-sm">
                    <div className="text-[10px] font-bold text-sky-700 uppercase mb-1">Final Equation in Actual Factors</div>
                    <div className="break-words leading-relaxed">{activeAnalysis.actualEquation}</div>
                  </div>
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
                  <div className="m7-white-box border border-slate-300 rounded-xl p-3.5 shadow-sm space-y-1.5">
                    <div className="text-xs font-bold text-slate-900">Half-Normal Probability Plot of |Effect|</div>
                    <svg viewBox="0 0 260 190" className="w-full h-56 bg-white">
                      <rect x="34" y="10" width="212" height="150" fill="#FFFFFF" stroke="#111827" strokeWidth="1.2" />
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
                                  <text x={Math.min(220, cx + 6)} y={Math.max(18, cy + 3)} fill="#111827" fontSize="8" fontFamily="monospace">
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
            {rightTab === 'diag' && activeAnalysis && (() => {
              const diagList = activeAnalysis.diagnostics;
              const vals = diagList.map((d) => d.actual);
              const vMin = vals.length ? Math.min(...vals) : 0;
              const vMax = vals.length ? Math.max(...vals) : 1;
              const vSpan = Math.max(1e-6, vMax - vMin);
              const colorOf = (val: number) => valueColorRgb((val - vMin) / vSpan);
              const maxStud = Math.max(3.5, ...diagList.map((d) => Math.abs(d.studentizedResid))) * 1.15;
              const flaggedRuns = diagList.filter((d) => d.flagged);
              const hoveredDiag = hoveredRunOrder != null ? diagList.find((d) => d.runOrder === hoveredRunOrder) : null;
              const maxCooks = diagList.length ? Math.max(...diagList.map((d) => d.cooksD)) : 0;
              const cooksExceed = diagList.filter((d) => d.cooksD > activeAnalysis.cooksThreshold);
              const studExceed = diagList.filter((d) => Math.abs(d.studentizedResid) > 3.0);
              const needsTransform = activeAnalysis.boxCoxCiLow > 1 || activeAnalysis.boxCoxCiHigh < 1;

              const respName = activeResponse?.name || 'Response';
              const respUnit = activeResponse?.unit || '';
              const minRun = diagList.reduce((a, b) => (b.actual < a.actual ? b : a), diagList[0]);
              const maxRun = diagList.reduce((a, b) => (b.actual > a.actual ? b : a), diagList[0]);
              const topFactor = activeAnalysis.effects[0];
              const topFactorDef = topFactor ? activeStudy.factors.find((f) => f.code === topFactor.term) : undefined;
              const topFactorLabel = topFactor
                ? `${topFactor.term}${topFactorDef ? ` (${topFactorDef.name})` : ''}`
                : activeStudy.factors.map((f) => f.name).join(', ');
              const factorListText = activeStudy.factors.map((f) => `${f.code}: ${f.name}`).join(', ');
              const modelSigText = activeAnalysis.modelP != null && activeAnalysis.modelP < 0.05
                ? `statistically significant (p = ${activeAnalysis.modelP.toFixed(4)})`
                : `not yet statistically significant (p = ${activeAnalysis.modelP != null ? activeAnalysis.modelP.toFixed(4) : '—'})`;

              const ColorLegend = () => (
                <div className="flex flex-col items-center justify-center gap-1 px-1.5 py-2 border border-slate-600 rounded bg-slate-900/70 shrink-0 text-[8.5px] font-mono text-slate-200">
                  <span className="font-bold text-red-400">MAX</span>
                  <span className="text-white">{fmt(vMax, 1)}</span>
                  <span
                    className="w-3.5 h-28 border border-slate-400 rounded-[2px]"
                    style={{ background: 'linear-gradient(180deg, rgb(220,38,38) 0%, rgb(234,179,8) 35%, rgb(22,163,74) 70%, rgb(37,99,235) 100%)' }}
                  />
                  <span className="text-white">{fmt(vMin, 1)}</span>
                  <span className="font-bold text-blue-400">MIN</span>
                </div>
              );

              const DownloadBtn = ({ id, title, file }: { id: string; title: string; file: string }) => (
                <button
                  onClick={() => downloadSvgAsPng(id, `${respName} — ${title}`, file)}
                  className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 border border-slate-600 text-[10px] font-mono text-amber-300 flex items-center gap-1 shrink-0"
                  title="Download high-resolution white-background PNG figure"
                >
                  <Download className="w-3 h-3" /> PNG
                </button>
              );

              return (
                <div className="space-y-4">
                  {/* Live Synchronized Hover Readout Banner (locked height prevents layout-shift shaking) */}
                  <div className="m7-white-box rounded-xl px-3.5 py-2 border shadow-sm h-[44px] flex items-center justify-between gap-3 text-xs font-mono overflow-hidden">
                    <div className="font-bold whitespace-nowrap shrink-0" style={{ color: '#0F172A' }}>
                      Interactive Diagnostics · {respName} ({respUnit})
                    </div>
                    {hoveredDiag ? (
                      <div className="flex items-center gap-2.5 text-[10.5px] bg-sky-100 border border-sky-300 rounded px-2.5 py-1 whitespace-nowrap overflow-x-auto shrink min-w-0 tabular-nums" style={{ color: '#0F172A' }}>
                        <span className="inline-block w-2.5 h-2.5 border border-slate-900 shrink-0" style={{ backgroundColor: colorOf(hoveredDiag.actual) }} />
                        <span><strong>Run #{hoveredDiag.runOrder}</strong> (Std #{hoveredDiag.stdOrder})</span>
                        <span>Act: <strong>{fmt(hoveredDiag.actual, 2)}</strong></span>
                        <span>Pred: <strong>{fmt(hoveredDiag.predicted, 2)}</strong></span>
                        <span>Stud R: <strong>{fmt(hoveredDiag.studentizedResid, 2)}</strong></span>
                        <span>Cook's D: <strong>{fmt(hoveredDiag.cooksD, 3)}</strong></span>
                        <span>Lev: <strong>{fmt(hoveredDiag.leverage, 3)}</strong></span>
                      </div>
                    ) : (
                      <div className="text-[11px] whitespace-nowrap truncate" style={{ color: '#334155' }}>
                        Hover any colored box or line to inspect & highlight that run across all 6 plots.
                      </div>
                    )}
                  </div>

                  {/* 6 Large Diagnostic Cards */}
                  <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                    {/* 1. Normal Plot of Residuals */}
                    <div className="border border-slate-700 bg-[#0F1722] rounded-xl p-4 space-y-2.5">
                      <div className="flex justify-between items-center gap-2">
                        <span className="text-sm font-bold text-white">1. Normal Plot of Residuals</span>
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] font-mono text-slate-300">Normality Check</span>
                          <DownloadBtn id="m7-diag-normal" title="Normal Plot of Residuals" file={`${activeStudy.doe_id}_normal_plot`} />
                        </div>
                      </div>
                      <div className="flex items-stretch gap-2">
                        <svg id="m7-diag-normal" viewBox="0 0 360 225" className="w-full h-64">
                          <rect x="48" y="14" width="294" height="170" fill="#FFFFFF" stroke="#111827" strokeWidth="1.3" />
                          {[0.25, 0.5, 0.75].map((g) => (
                            <line key={g} x1={48 + g * 294} y1={14} x2={48 + g * 294} y2={184} stroke="#E2E8F0" strokeWidth="0.8" />
                          ))}
                          <line x1={48} y1={184} x2={342} y2={14} stroke="#EF4444" strokeWidth="2.2" />
                          {(() => {
                            const sorted = [...diagList].sort((a, b) => a.studentizedResid - b.studentizedResid);
                            const xs = sorted.map((d) => d.studentizedResid);
                            const xMin = Math.min(-2.5, ...xs);
                            const xMax = Math.max(2.5, ...xs);
                            const xSpan = Math.max(0.2, xMax - xMin);
                            return (
                              <>
                                {[1, 5, 10, 20, 50, 80, 90, 95, 99].map((pct) => {
                                  const z = normalQuantile(pct / 100);
                                  const y = 99 - (z / 2.6) * 76;
                                  return (
                                    <g key={pct}>
                                      <line x1={44} y1={y} x2={48} y2={y} stroke="#F8FAFC" />
                                      <line x1={48} y1={y} x2={342} y2={y} stroke="#F1F5F9" strokeWidth="0.7" />
                                      <text x="40" y={y + 3} textAnchor="end" fontSize="8.5" fill="#F8FAFC" fontFamily="Arial,sans-serif">{pct}</text>
                                    </g>
                                  );
                                })}
                                {[0, 0.25, 0.5, 0.75, 1].map((t) => {
                                  const xv = xMin + t * xSpan;
                                  const tx = 48 + t * 294;
                                  return (
                                    <g key={t}>
                                      <line x1={tx} y1={184} x2={tx} y2={188} stroke="#F8FAFC" />
                                      <text x={tx} y={199} textAnchor="middle" fontSize="8.5" fill="#F8FAFC" fontFamily="Arial,sans-serif">{xv.toFixed(1)}</text>
                                    </g>
                                  );
                                })}
                                {sorted.map((d, i) => {
                                  const p = (i + 0.5) / Math.max(1, sorted.length);
                                  const z = normalQuantile(p);
                                  const cx = 48 + ((d.studentizedResid - xMin) / xSpan) * 294;
                                  const cy = Math.max(18, Math.min(180, 99 - (z / 2.6) * 76));
                                  const isHot = hoveredRunOrder === d.runOrder;
                                  const s = isHot ? 11 : 8;
                                  return (
                                    <rect
                                      key={i}
                                      x={cx - s / 2}
                                      y={cy - s / 2}
                                      width={s}
                                      height={s}
                                      fill={colorOf(d.actual)}
                                      stroke="#0F172A"
                                      strokeWidth={isHot ? 2 : 0.9}
                                      className="cursor-pointer"
                                      onMouseEnter={() => setHoveredRunOrder(d.runOrder)}
                                      onMouseLeave={() => setHoveredRunOrder(null)}
                                    >
                                      <title>{`Run #${d.runOrder} (Std #${d.stdOrder}) | Actual: ${fmt(d.actual, 2)} | Stud. R: ${fmt(d.studentizedResid, 2)}`}</title>
                                    </rect>
                                  );
                                })}
                                <text x="195" y="216" textAnchor="middle" fontSize="10" fill="#F8FAFC" fontWeight="bold" fontFamily="Arial,sans-serif">Externally Studentized Residuals</text>
                                <text x="13" y="99" textAnchor="middle" fontSize="9.5" fill="#F8FAFC" fontWeight="bold" transform="rotate(-90 13 99)" fontFamily="Arial,sans-serif">Normal % Probability</text>
                              </>
                            );
                          })()}
                        </svg>
                        <ColorLegend />
                      </div>
                      <div className="m7-white-box border rounded-lg px-3.5 py-2.5 text-[11.5px] leading-relaxed" style={{ color: '#0F172A' }}>
                        <strong>Simple Interpretation & Conclusion:</strong> This graph checks whether the small leftover errors in <strong>{respName} ({respUnit})</strong> behave like pure random lab noise after accounting for your factors (<strong>{factorListText}</strong>). Across your {diagList.length} experimental runs—from the lowest result (<strong>Run #{minRun?.runOrder} at {fmt(minRun?.actual, 2)} {respUnit}</strong>, blue box) to the highest result (<strong>Run #{maxRun?.runOrder} at {fmt(maxRun?.actual, 2)} {respUnit}</strong>, red box)—{studExceed.length === 0
                          ? `every single square stays neatly close to the straight red line. That means your model is healthy, unbiased, and statistically ${modelSigText}; you can safely trust its p-values and predictions when choosing the best factor settings.`
                          : `${studExceed.length} run(s) (${studExceed.map((r) => `Run #${r.runOrder}`).join(', ')}) sit noticeably far from the straight red line (|Stud. R| > 3.0). Check your lab notes for those runs for possible weighing, pipetting, or recording mistakes before locking in your optimum.`}
                      </div>
                    </div>

                    {/* 2. Residuals vs. Predicted */}
                    <div className="border border-slate-700 bg-[#0F1722] rounded-xl p-4 space-y-2.5">
                      <div className="flex justify-between items-center gap-2">
                        <span className="text-sm font-bold text-white">2. Residuals vs. Predicted</span>
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] font-mono text-slate-300">Constant Variance</span>
                          <DownloadBtn id="m7-diag-rvsp" title="Residuals vs. Predicted" file={`${activeStudy.doe_id}_resid_vs_pred`} />
                        </div>
                      </div>
                      <div className="flex items-stretch gap-2">
                        <svg id="m7-diag-rvsp" viewBox="0 0 360 225" className="w-full h-64">
                          <rect x="48" y="14" width="294" height="170" fill="#FFFFFF" stroke="#111827" strokeWidth="1.3" />
                          <line x1={48} y1={99} x2={342} y2={99} stroke="#111827" strokeWidth="1.2" />
                          <line x1={48} y1={30} x2={342} y2={30} stroke="#DC2626" strokeWidth="1.8" />
                          <line x1={48} y1={168} x2={342} y2={168} stroke="#DC2626" strokeWidth="1.8" />
                          <text x="53" y="26" fontSize="8" fill="#DC2626" fontWeight="bold" fontFamily="Arial,sans-serif">+{fmt(maxStud * 0.82, 2)}</text>
                          <text x="53" y="179" fontSize="8" fill="#DC2626" fontWeight="bold" fontFamily="Arial,sans-serif">-{fmt(maxStud * 0.82, 2)}</text>
                          {(() => {
                            const ps = diagList.map((d) => d.predicted);
                            const lo = Math.min(...ps);
                            const hi = Math.max(...ps);
                            const span = Math.max(1e-5, hi - lo);
                            return (
                              <>
                                {[0, 0.25, 0.5, 0.75, 1].map((t) => {
                                  const xv = lo + t * span;
                                  const tx = 54 + t * 282;
                                  return (
                                    <g key={t}>
                                      <line x1={tx} y1={184} x2={tx} y2={188} stroke="#F8FAFC" />
                                      <text x={tx} y={199} textAnchor="middle" fontSize="8.5" fill="#F8FAFC" fontFamily="Arial,sans-serif">{xv.toFixed(1)}</text>
                                    </g>
                                  );
                                })}
                                {[-1, -0.5, 0, 0.5, 1].map((yf) => {
                                  const y = 99 - yf * 69;
                                  const rv = yf * maxStud * 0.82;
                                  return (
                                    <text key={yf} x="42" y={y + 3} textAnchor="end" fontSize="8" fill="#F8FAFC" fontFamily="Arial,sans-serif">{rv.toFixed(1)}</text>
                                  );
                                })}
                                {diagList.map((d, i) => {
                                  const cx = 54 + ((d.predicted - lo) / span) * 282;
                                  const cy = Math.max(18, Math.min(180, 99 - (d.studentizedResid / maxStud) * 76));
                                  const isHot = hoveredRunOrder === d.runOrder;
                                  const s = isHot ? 11 : 8;
                                  return (
                                    <rect
                                      key={i}
                                      x={cx - s / 2}
                                      y={cy - s / 2}
                                      width={s}
                                      height={s}
                                      fill={colorOf(d.actual)}
                                      stroke="#0F172A"
                                      strokeWidth={isHot ? 2 : 0.9}
                                      className="cursor-pointer"
                                      onMouseEnter={() => setHoveredRunOrder(d.runOrder)}
                                      onMouseLeave={() => setHoveredRunOrder(null)}
                                    >
                                      <title>{`Run #${d.runOrder} | Pred: ${fmt(d.predicted, 2)} | Stud. R: ${fmt(d.studentizedResid, 2)}`}</title>
                                    </rect>
                                  );
                                })}
                                <text x="195" y="216" textAnchor="middle" fontSize="10" fill="#F8FAFC" fontWeight="bold" fontFamily="Arial,sans-serif">Predicted {respName}</text>
                                <text x="13" y="99" textAnchor="middle" fontSize="9.5" fill="#F8FAFC" fontWeight="bold" transform="rotate(-90 13 99)" fontFamily="Arial,sans-serif">Studentized Residual</text>
                              </>
                            );
                          })()}
                        </svg>
                        <ColorLegend />
                      </div>
                      <div className="m7-white-box border rounded-lg px-3.5 py-2.5 text-[11.5px] leading-relaxed" style={{ color: '#0F172A' }}>
                        <strong>Simple Interpretation & Conclusion:</strong> This plot tests whether your model predicts <strong>{respName} ({respUnit})</strong> equally accurately at both low and high values (controlled mainly by <strong>{topFactorLabel}</strong>). What you want to see is a random scatter inside the two red lines—no widening "cone" or U-shape curve. {studExceed.length === 0
                          ? `Your runs are evenly scattered around zero between the red safety boundaries, meaning the error size stays steady from ${fmt(vMin, 1)} to ${fmt(vMax, 1)} ${respUnit}. Conclusion: no extra data transformation is needed to stabilize variance.`
                          : `Run(s) ${studExceed.map((r) => `#${r.runOrder}`).join(', ')} push near or beyond the red limit lines. Conclusion: try inspecting those runs or check the Box–Cox plot below to see if a Log or Square-Root transform tightens the spread.`}
                      </div>
                    </div>

                    {/* 3. Box-Cox Plot for Power Transforms */}
                    <div className="border border-slate-700 bg-[#0F1722] rounded-xl p-4 space-y-2.5">
                      <div className="flex justify-between items-center gap-2">
                        <span className="text-sm font-bold text-white">3. Box–Cox Plot for Power Transforms</span>
                        <div className="flex items-center gap-2">
                          <span className="text-[10.5px] font-mono text-sky-300 font-semibold">λ = {activeAnalysis.currentLambda ?? 1} · Best = {fmt(activeAnalysis.boxCoxBestLambda, 2)}</span>
                          <DownloadBtn id="m7-diag-boxcox" title="Box-Cox Plot" file={`${activeStudy.doe_id}_boxcox`} />
                        </div>
                      </div>
                      <svg id="m7-diag-boxcox" viewBox="0 0 380 225" className="w-full h-64">
                        <rect x="52" y="14" width="310" height="170" fill="#FFFFFF" stroke="#111827" strokeWidth="1.3" />
                        {(() => {
                          const pts = activeAnalysis.boxCoxCurve;
                          if (!pts.length) return <text x="205" y="100" textAnchor="middle" fontSize="11" fill="#475569">Response has ≤ 0 values; shift positive to compute Box–Cox.</text>;
                          const lMin = pts[0].lambda;
                          const lMax = pts[pts.length - 1].lambda;
                          const lSpan = Math.max(1e-5, lMax - lMin);
                          const xOf = (lam: number) => 52 + ((lam - lMin) / lSpan) * 310;
                          const ys = pts.map((p) => p.lnSse);
                          const yLo = Math.min(...ys);
                          const yHi = Math.max(...ys);
                          const ySpan = Math.max(1e-5, yHi - yLo);
                          const yOf = (ln: number) => 176 - ((ln - yLo) / ySpan) * 152;
                          const dPath = pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${xOf(p.lambda)} ${yOf(p.lnSse)}`).join(' ');
                          const ciY = Math.max(16, Math.min(176, yOf(activeAnalysis.boxCoxCiThreshold ?? (yLo + ySpan * 0.2))));
                          const curLam = activeAnalysis.currentLambda ?? 1;
                          return (
                            <>
                              {[0, 0.25, 0.5, 0.75, 1].map((yf) => {
                                const yv = yLo + yf * ySpan;
                                const yy = 176 - yf * 152;
                                return (
                                  <g key={yf}>
                                    <line x1={52} y1={yy} x2={362} y2={yy} stroke="#F1F5F9" strokeWidth="0.8" />
                                    <text x="46" y={yy + 3} textAnchor="end" fontSize="8" fill="#F8FAFC" fontFamily="Arial,sans-serif">{yv.toFixed(1)}</text>
                                  </g>
                                );
                              })}
                              <line x1={52} y1={ciY} x2={362} y2={ciY} stroke="#94A3B8" strokeWidth="1.4" strokeDasharray="4,2" />
                              <line x1={xOf(activeAnalysis.boxCoxCiLow)} y1={14} x2={xOf(activeAnalysis.boxCoxCiLow)} y2={184} stroke="#EF4444" strokeWidth="1.4" />
                              <line x1={xOf(activeAnalysis.boxCoxCiHigh)} y1={14} x2={xOf(activeAnalysis.boxCoxCiHigh)} y2={184} stroke="#EF4444" strokeWidth="1.4" />
                              <line x1={xOf(activeAnalysis.boxCoxBestLambda)} y1={14} x2={xOf(activeAnalysis.boxCoxBestLambda)} y2={184} stroke="#16A34A" strokeWidth="2.2" />
                              <line x1={xOf(curLam)} y1={Math.max(14, ciY)} x2={xOf(curLam)} y2={184} stroke="#2563EB" strokeWidth="2" />
                              <path d={dPath} fill="none" stroke="#0F172A" strokeWidth="2.2" />
                              {[-3, -2, -1, 0, 1, 2, 3].map((tk) => (
                                <g key={tk}>
                                  <line x1={xOf(tk)} y1={184} x2={xOf(tk)} y2={188} stroke="#F8FAFC" />
                                  <text x={xOf(tk)} y={199} textAnchor="middle" fontSize="8.5" fill="#F8FAFC" fontFamily="Arial,sans-serif">{tk}</text>
                                </g>
                              ))}
                              <text x="207" y="216" textAnchor="middle" fontSize="10" fill="#F8FAFC" fontWeight="bold" fontFamily="Arial,sans-serif">Lambda (λ)</text>
                              <text x="14" y="99" textAnchor="middle" fontSize="9.5" fill="#F8FAFC" fontWeight="bold" transform="rotate(-90 14 99)" fontFamily="Arial,sans-serif">Ln(Residual SS)</text>
                            </>
                          );
                        })()}
                      </svg>
                      <div className="m7-white-box border rounded-lg px-3.5 py-2.5 text-[11.5px] leading-relaxed" style={{ color: '#0F172A' }}>
                        <strong>Simple Interpretation & Conclusion:</strong> The Box–Cox curve tells you whether transforming <strong>{respName}</strong> (for example taking Log or Square Root) would reduce prediction error. The <strong>green line</strong> shows the mathematical best λ ({fmt(activeAnalysis.boxCoxBestLambda, 2)}), the <strong>blue line</strong> is your current setting (λ = {activeAnalysis.currentLambda ?? 1}), and the <strong>two red lines</strong> mark the acceptable 95% range [{fmt(activeAnalysis.boxCoxCiLow, 2)}, {fmt(activeAnalysis.boxCoxCiHigh, 2)}].{' '}
                        {needsTransform
                          ? `Because your blue line sits outside the red range, the model suggests switching to: ${activeAnalysis.boxCoxRecommendation} using the Transform dropdown at the top.`
                          : `Because your blue line sits comfortably inside the red confidence band, leaving ${respName} in its original natural units (${respUnit}) is statistically sound—no transform is required.`}
                      </div>
                    </div>

                    {/* 4. Cook's Distance */}
                    <div className="border border-slate-700 bg-[#0F1722] rounded-xl p-4 space-y-2.5">
                      <div className="flex justify-between items-center gap-2">
                        <span className="text-sm font-bold text-white">4. Cook's Distance (Run Influence)</span>
                        <div className="flex items-center gap-2">
                          <span className="text-[10.5px] font-mono text-rose-400 font-semibold">Limit = {activeAnalysis.cooksThreshold}</span>
                          <DownloadBtn id="m7-diag-cooks" title="Cook's Distance" file={`${activeStudy.doe_id}_cooks_distance`} />
                        </div>
                      </div>
                      <div className="flex items-stretch gap-2">
                        <svg id="m7-diag-cooks" viewBox="0 0 360 225" className="w-full h-64">
                          <rect x="48" y="14" width="294" height="170" fill="#FFFFFF" stroke="#111827" strokeWidth="1.3" />
                          {(() => {
                            const byRun = [...diagList].sort((a, b) => a.runOrder - b.runOrder);
                            const maxC = Math.max(activeAnalysis.cooksThreshold * 1.4, 1.0, ...byRun.map((d) => d.cooksD));
                            const limY = 184 - (activeAnalysis.cooksThreshold / maxC) * 162;
                            return (
                              <>
                                {[0, 0.25, 0.5, 0.75, 1].map((yf) => {
                                  const y = 184 - yf * 162;
                                  return (
                                    <g key={yf}>
                                      <line x1={48} y1={y} x2={342} y2={y} stroke="#F1F5F9" strokeWidth="0.8" />
                                      <text x="42" y={y + 3} textAnchor="end" fontSize="8" fill="#F8FAFC" fontFamily="Arial,sans-serif">{(yf * maxC).toFixed(2)}</text>
                                    </g>
                                  );
                                })}
                                <line x1={48} y1={limY} x2={342} y2={limY} stroke="#DC2626" strokeWidth="1.8" />
                                {byRun.map((d, i) => {
                                  const cx = 56 + (i / Math.max(1, byRun.length - 1)) * 278;
                                  const cy = 184 - (d.cooksD / maxC) * 162;
                                  const isHot = hoveredRunOrder === d.runOrder;
                                  const s = isHot ? 11 : 8;
                                  const lineCol = d.cooksD > activeAnalysis.cooksThreshold ? '#DC2626' : colorOf(d.actual);
                                  return (
                                    <g
                                      key={i}
                                      className="cursor-pointer"
                                      onMouseEnter={() => setHoveredRunOrder(d.runOrder)}
                                      onMouseLeave={() => setHoveredRunOrder(null)}
                                    >
                                      <line x1={cx} y1={184} x2={cx} y2={cy} stroke={lineCol} strokeWidth={isHot ? 3 : 2} />
                                      <rect x={cx - s / 2} y={cy - s / 2} width={s} height={s} fill={colorOf(d.actual)} stroke="#0F172A" strokeWidth={isHot ? 2 : 0.9} />
                                      {(i % Math.max(1, Math.floor(byRun.length / 8)) === 0 || i === byRun.length - 1) && (
                                        <text x={cx} y={199} textAnchor="middle" fontSize="8" fill="#F8FAFC" fontFamily="Arial,sans-serif">{d.runOrder}</text>
                                      )}
                                      <title>{`Run #${d.runOrder} | Cook's D: ${fmt(d.cooksD, 3)} | Lever: ${fmt(d.leverage, 3)}`}</title>
                                    </g>
                                  );
                                })}
                                <text x="195" y="216" textAnchor="middle" fontSize="10" fill="#F8FAFC" fontWeight="bold" fontFamily="Arial,sans-serif">Run Number</text>
                                <text x="13" y="99" textAnchor="middle" fontSize="9.5" fill="#F8FAFC" fontWeight="bold" transform="rotate(-90 13 99)" fontFamily="Arial,sans-serif">Cook's Distance</text>
                              </>
                            );
                          })()}
                        </svg>
                        <ColorLegend />
                      </div>
                      <div className="m7-white-box border rounded-lg px-3.5 py-2.5 text-[11.5px] leading-relaxed" style={{ color: '#0F172A' }}>
                        <strong>Simple Interpretation & Conclusion:</strong> Cook's Distance measures how much the entire predicted formula for <strong>{respName}</strong> would shift if a single experiment were deleted. Short stems are ideal because every run shares equal influence.{' '}
                        {cooksExceed.length === 0
                          ? `All ${diagList.length} runs remain safely below the red danger line (${activeAnalysis.cooksThreshold}), with a maximum of ${fmt(maxCooks, 3)}. Conclusion: no single batch is overpowering your equation—your factor relationships are stable and reliable.`
                          : `${cooksExceed.length} run(s) (${cooksExceed.map((r) => `Run #${r.runOrder}`).join(', ')}) poke above the red line (${activeAnalysis.cooksThreshold}). Conclusion: double-check the raw lab data for those specific runs before finalizing your optimized formulation.`}
                      </div>
                    </div>

                    {/* 5. Predicted vs. Actual */}
                    <div className="border border-slate-700 bg-[#0F1722] rounded-xl p-4 space-y-2.5">
                      <div className="flex justify-between items-center gap-2">
                        <span className="text-sm font-bold text-white">5. Predicted vs. Actual</span>
                        <div className="flex items-center gap-2">
                          <span className="text-[10.5px] font-mono text-emerald-400 font-semibold">R² = {fmt(activeAnalysis.r2, 4)}</span>
                          <DownloadBtn id="m7-diag-pva" title="Predicted vs. Actual" file={`${activeStudy.doe_id}_pred_vs_actual`} />
                        </div>
                      </div>
                      <div className="flex items-stretch gap-2">
                        <svg id="m7-diag-pva" viewBox="0 0 360 225" className="w-full h-64">
                          <rect x="48" y="14" width="294" height="170" fill="#FFFFFF" stroke="#111827" strokeWidth="1.3" />
                          <line x1={48} y1={184} x2={342} y2={14} stroke="#16A34A" strokeWidth="2" strokeDasharray="5,3" />
                          {(() => {
                            const all = diagList.flatMap((d) => [d.actual, d.predicted]);
                            const lo = Math.min(...all);
                            const hi = Math.max(...all);
                            const span = Math.max(1e-5, hi - lo);
                            return (
                              <>
                                {[0, 0.25, 0.5, 0.75, 1].map((t) => {
                                  const tv = lo + t * span;
                                  const tx = 48 + t * 294;
                                  const ty = 184 - t * 170;
                                  return (
                                    <g key={t}>
                                      <line x1={tx} y1={14} x2={tx} y2={184} stroke="#F1F5F9" strokeWidth="0.8" />
                                      <line x1={48} y1={ty} x2={342} y2={ty} stroke="#F1F5F9" strokeWidth="0.8" />
                                      <text x={tx} y={199} textAnchor="middle" fontSize="8" fill="#F8FAFC" fontFamily="Arial,sans-serif">{tv.toFixed(1)}</text>
                                      <text x="42" y={ty + 3} textAnchor="end" fontSize="8" fill="#F8FAFC" fontFamily="Arial,sans-serif">{tv.toFixed(1)}</text>
                                    </g>
                                  );
                                })}
                                {diagList.map((d, i) => {
                                  const cx = 48 + ((d.actual - lo) / span) * 294;
                                  const cy = 184 - ((d.predicted - lo) / span) * 170;
                                  const isHot = hoveredRunOrder === d.runOrder;
                                  const s = isHot ? 11 : 8;
                                  return (
                                    <rect
                                      key={i}
                                      x={cx - s / 2}
                                      y={cy - s / 2}
                                      width={s}
                                      height={s}
                                      fill={colorOf(d.actual)}
                                      stroke="#0F172A"
                                      strokeWidth={isHot ? 2 : 0.9}
                                      className="cursor-pointer"
                                      onMouseEnter={() => setHoveredRunOrder(d.runOrder)}
                                      onMouseLeave={() => setHoveredRunOrder(null)}
                                    >
                                      <title>{`Run #${d.runOrder} | Actual: ${fmt(d.actual, 2)} | Predicted: ${fmt(d.predicted, 2)}`}</title>
                                    </rect>
                                  );
                                })}
                                <text x="195" y="216" textAnchor="middle" fontSize="10" fill="#F8FAFC" fontWeight="bold" fontFamily="Arial,sans-serif">Actual ({respUnit})</text>
                                <text x="13" y="99" textAnchor="middle" fontSize="9.5" fill="#F8FAFC" fontWeight="bold" transform="rotate(-90 13 99)" fontFamily="Arial,sans-serif">Predicted ({respUnit})</text>
                              </>
                            );
                          })()}
                        </svg>
                        <ColorLegend />
                      </div>
                      <div className="m7-white-box border rounded-lg px-3.5 py-2.5 text-[11.5px] leading-relaxed" style={{ color: '#0F172A' }}>
                        <strong>Simple Interpretation & Conclusion:</strong> This is the easiest "report card" for your experiment. Every colored square compares what your lab actually measured for <strong>{respName}</strong> against what your mathematical model predicted using <strong>{factorListText}</strong>.{' '}
                        {activeAnalysis.r2 >= 0.85
                          ? `Because your squares tightly hug the green 45° diagonal line (R² = ${fmt(activeAnalysis.r2, 4)}, Adjusted R² = ${fmt(activeAnalysis.adjR2, 4)}), your equation accurately captures real-world lab behavior. Conclusion: you can confidently use the 2D Contour and Optimization tabs to pick your target formula.`
                          : `The squares show noticeable scatter away from the green line (R² = ${fmt(activeAnalysis.r2, 4)}). Conclusion: the chosen factors explain only part of the change in ${respName}; consider pruning weak terms with Auto-Reduce, checking outliers, or testing a wider factor range.`}
                      </div>
                    </div>

                    {/* 6. Residuals vs. Run Order */}
                    <div className="border border-slate-700 bg-[#0F1722] rounded-xl p-4 space-y-2.5">
                      <div className="flex justify-between items-center gap-2">
                        <span className="text-sm font-bold text-white">6. Residuals vs. Run Order</span>
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] font-mono text-slate-300">Drift Check</span>
                          <DownloadBtn id="m7-diag-runorder" title="Residuals vs. Run Order" file={`${activeStudy.doe_id}_resid_vs_run`} />
                        </div>
                      </div>
                      <div className="flex items-stretch gap-2">
                        <svg id="m7-diag-runorder" viewBox="0 0 360 225" className="w-full h-64">
                          <rect x="48" y="14" width="294" height="170" fill="#FFFFFF" stroke="#111827" strokeWidth="1.3" />
                          <line x1={48} y1={99} x2={342} y2={99} stroke="#111827" strokeWidth="1.2" />
                          <line x1={48} y1={30} x2={342} y2={30} stroke="#DC2626" strokeWidth="1.8" />
                          <line x1={48} y1={168} x2={342} y2={168} stroke="#DC2626" strokeWidth="1.8" />
                          {(() => {
                            const byRun = [...diagList].sort((a, b) => a.runOrder - b.runOrder);
                            const pathD = byRun
                              .map((d, i) => `${i === 0 ? 'M' : 'L'} ${56 + (i / Math.max(1, byRun.length - 1)) * 278} ${99 - (d.studentizedResid / maxStud) * 76}`)
                              .join(' ');
                            return (
                              <>
                                {[-1, -0.5, 0, 0.5, 1].map((yf) => (
                                  <text key={yf} x="42" y={99 - yf * 69 + 3} textAnchor="end" fontSize="8" fill="#F8FAFC" fontFamily="Arial,sans-serif">{(yf * maxStud * 0.82).toFixed(1)}</text>
                                ))}
                                <path d={pathD} fill="none" stroke="#64748B" strokeWidth="1.5" />
                                {byRun.map((d, i) => {
                                  const cx = 56 + (i / Math.max(1, byRun.length - 1)) * 278;
                                  const cy = 99 - (d.studentizedResid / maxStud) * 76;
                                  const isHot = hoveredRunOrder === d.runOrder;
                                  const s = isHot ? 11 : 8;
                                  return (
                                    <g
                                      key={i}
                                      className="cursor-pointer"
                                      onMouseEnter={() => setHoveredRunOrder(d.runOrder)}
                                      onMouseLeave={() => setHoveredRunOrder(null)}
                                    >
                                      <rect x={cx - s / 2} y={cy - s / 2} width={s} height={s} fill={colorOf(d.actual)} stroke="#0F172A" strokeWidth={isHot ? 2 : 0.9} />
                                      {(i % Math.max(1, Math.floor(byRun.length / 8)) === 0 || i === byRun.length - 1) && (
                                        <text x={cx} y={199} textAnchor="middle" fontSize="8" fill="#F8FAFC" fontFamily="Arial,sans-serif">{d.runOrder}</text>
                                      )}
                                      <title>{`Run #${d.runOrder} | Stud. R: ${fmt(d.studentizedResid, 2)}`}</title>
                                    </g>
                                  );
                                })}
                                <text x="195" y="216" textAnchor="middle" fontSize="10" fill="#F8FAFC" fontWeight="bold" fontFamily="Arial,sans-serif">Run Order</text>
                                <text x="13" y="99" textAnchor="middle" fontSize="9.5" fill="#F8FAFC" fontWeight="bold" transform="rotate(-90 13 99)" fontFamily="Arial,sans-serif">Studentized Residual</text>
                              </>
                            );
                          })()}
                        </svg>
                        <ColorLegend />
                      </div>
                      <div className="m7-white-box border rounded-lg px-3.5 py-2.5 text-[11.5px] leading-relaxed" style={{ color: '#0F172A' }}>
                        <strong>Simple Interpretation & Conclusion:</strong> This timeline checks whether something unmeasured crept into your lab over time—like equipment warming up, raw material aging, or operator fatigue—while measuring <strong>{respName}</strong>.{' '}
                        {flaggedRuns.length === 0
                          ? `The zig-zag line jumps randomly up and down around zero from Run #1 to Run #${diagList.length}, staying inside both red limits. Conclusion: randomization worked properly and your experimental results are independent of run sequence.`
                          : `Flagged run(s) ${flaggedRuns.map((r) => `#${r.runOrder}`).join(', ')} stand out from the rest of the sequence. Conclusion: review whether a batch change, temperature shift, or calibration drift occurred during those specific runs.`}
                      </div>
                    </div>
                  </div>

                  {/* Influence Case Table */}
                  <div className="m7-white-box border rounded-xl p-4 shadow-sm space-y-2" style={{ color: '#0F172A' }}>
                    <div className="text-xs font-bold">Complete Diagnostic Case Statistics (All Runs)</div>
                    <div className="text-[11px] font-mono">
                      Box–Cox Recommendation: <strong className="text-emerald-700">{activeAnalysis.boxCoxRecommendation}</strong>
                      {' · '}Cook's D Limit: <strong>{activeAnalysis.cooksThreshold}</strong>
                      {' · '}Leverage Limit: <strong>{activeAnalysis.leverageThreshold}</strong>
                    </div>
                    <div className="overflow-x-auto max-h-60 border border-slate-300 rounded">
                      <table className="w-full text-[11px] font-mono" style={{ color: '#0F172A' }}>
                        <thead className="bg-slate-200 sticky top-0 border-b border-slate-300" style={{ color: '#0F172A' }}>
                          <tr>
                            <th className="px-2 py-1.5 text-left">Std</th>
                            <th className="px-2 py-1.5 text-left">Run</th>
                            <th className="px-2 py-1.5 text-right">Actual</th>
                            <th className="px-2 py-1.5 text-right">Pred</th>
                            <th className="px-2 py-1.5 text-right">Resid</th>
                            <th className="px-2 py-1.5 text-right">Lever</th>
                            <th className="px-2 py-1.5 text-right">Stud. R</th>
                            <th className="px-2 py-1.5 text-right">Cook's D</th>
                            <th className="px-2 py-1.5 text-right">DFFITS</th>
                          </tr>
                        </thead>
                        <tbody>
                          {diagList.map((d) => (
                            <tr
                              key={d.stdOrder}
                              onMouseEnter={() => setHoveredRunOrder(d.runOrder)}
                              onMouseLeave={() => setHoveredRunOrder(null)}
                              className={`border-t border-slate-200 cursor-pointer ${
                                hoveredRunOrder === d.runOrder
                                  ? 'bg-sky-200 font-semibold'
                                  : d.flagged
                                    ? 'bg-rose-100 text-rose-900 font-semibold'
                                    : ''
                              }`}
                            >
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
                </div>
              );
            })()}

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
                      <rect x="34" y="12" width="212" height="122" fill="#FFFFFF" stroke="#111827" strokeWidth="1.2" />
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
                      <rect x="34" y="12" width="212" height="122" fill="#FFFFFF" stroke="#111827" strokeWidth="1.2" />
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
                      <rect x="34" y="12" width="212" height="122" fill="#FFFFFF" stroke="#111827" strokeWidth="1.2" />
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
            {rightTab === 'contour' && surfaceData && activeResponse && (() => {
              const fX = activeStudy.factors.find((f) => f.code === safeX);
              const fY = activeStudy.factors.find((f) => f.code === safeY);
              const otherFactors = activeStudy.factors.filter((f) => f.code !== safeX && f.code !== safeY);
              // Aggregate design points projected onto (safeX, safeY)
              const ptMap = new Map<string, { cx: number; cy: number; count: number }>();
              activeStudy.runs.forEach((r) => {
                const vx = r.coded[safeX] ?? 0;
                const vy = r.coded[safeY] ?? 0;
                const key = `${vx.toFixed(2)},${vy.toFixed(2)}`;
                const prev = ptMap.get(key);
                if (prev) prev.count++;
                else ptMap.set(key, { cx: vx, cy: vy, count: 1 });
              });
              const plotX0 = 56, plotY0 = 24, plotW = 240, plotH = 220;
              return (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
                    <div className="flex gap-2">
                      <select value={safeX} onChange={(e) => setXFactor(e.target.value)} className="bg-slate-900 border border-slate-700 rounded px-2 py-1 text-amber-300">
                        {activeStudy.factors.map((f) => <option key={f.code} value={f.code}>X1: {f.code}</option>)}
                      </select>
                      <select value={safeY} onChange={(e) => setYFactor(e.target.value)} className="bg-slate-900 border border-slate-700 rounded px-2 py-1 text-cyan-300">
                        {activeStudy.factors.map((f) => <option key={f.code} value={f.code}>X2: {f.code}</option>)}
                      </select>
                      <select value={palette} onChange={(e) => setPalette(e.target.value as DoeColorPalette)} className="bg-slate-900 border border-slate-700 rounded px-2 py-1">
                        <option value="VIRIDIS">Viridis</option>
                        <option value="PLASMA">Plasma</option>
                        <option value="CIVIDIS">Cividis</option>
                      </select>
                    </div>
                    <div className="text-[11px] text-cyan-300 whitespace-nowrap tabular-nums min-h-[20px] flex items-center">
                      {hoverInfo
                        ? `(${safeX}=${fmt(hoverInfo.x, 2)}, ${safeY}=${fmt(hoverInfo.y, 2)}) → ${fmt(hoverInfo.pred, 2)} ${activeResponse.unit}`
                        : `Range: ${fmt(surfaceData.zMin, 1)} – ${fmt(surfaceData.zMax, 1)} ${activeResponse.unit}`}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
                    <div className="lg:col-span-9 border border-slate-700 bg-[#0F1722] rounded-xl p-3.5 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                        <span className="text-sm font-bold text-white">{activeResponse.name} ({activeResponse.unit})</span>
                        <div className="flex items-center gap-2 text-[10px] font-mono text-slate-200">
                          <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-red-600 border border-white inline-block" /> Design Points</span>
                          <span className="text-blue-300 font-bold">MIN {fmt(surfaceData.zMin, 1)}</span>
                          <span className="inline-block w-16 h-2.5 border border-slate-400" style={{ background: `linear-gradient(90deg, ${mapPaletteColor(0, palette)}, ${mapPaletteColor(0.5, palette)}, ${mapPaletteColor(1, palette)})` }} />
                          <span className="text-amber-300 font-bold">MAX {fmt(surfaceData.zMax, 1)}</span>
                          <button
                            onClick={() => downloadSvgAsPng('m7-contour-svg', `${activeResponse.name} — 2D Contour (${safeX} × ${safeY})`, `${activeStudy.doe_id}_contour_${safeX}_${safeY}`)}
                            className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 border border-slate-600 text-[10px] font-mono text-amber-300 flex items-center gap-1"
                            title="Download high-resolution white-background PNG contour plot"
                          >
                            <Download className="w-3 h-3" /> PNG
                          </button>
                        </div>
                      </div>
                      <svg id="m7-contour-svg" viewBox="0 0 360 290" className="w-full max-w-[560px] mx-auto block">
                        {surfaceData.zGrid.map((row, yi) =>
                          row.map((z, xi) => {
                            const frac = Math.max(0, Math.min(1, (z - surfaceData.zMin) / (surfaceData.zMax - surfaceData.zMin)));
                            const w = plotW / surfaceData.n;
                            const h = plotH / surfaceData.n;
                            return (
                              <rect
                                key={`${xi}-${yi}`}
                                x={plotX0 + xi * w}
                                y={plotY0 + (surfaceData.n - 1 - yi) * h}
                                width={w + 0.5}
                                height={h + 0.5}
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
                        <rect x={plotX0} y={plotY0} width={plotW} height={plotH} fill="none" stroke="#111827" strokeWidth="1.4" />
                        {/* Actual-unit X and Y ticks */}
                        {[0, 0.25, 0.5, 0.75, 1].map((t) => {
                          const tx = plotX0 + t * plotW;
                          const ty = plotY0 + (1 - t) * plotH;
                          const xv = fX ? fX.low + t * (fX.high - fX.low) : t;
                          const yv = fY ? fY.low + t * (fY.high - fY.low) : t;
                          return (
                            <g key={t}>
                              <line x1={tx} y1={plotY0 + plotH} x2={tx} y2={plotY0 + plotH + 4} stroke="#F8FAFC" />
                              <text x={tx} y={plotY0 + plotH + 14} textAnchor="middle" fontSize="8" fill="#F8FAFC" fontFamily="Arial,sans-serif">{xv.toFixed(1)}</text>
                              <line x1={plotX0 - 4} y1={ty} x2={plotX0} y2={ty} stroke="#F8FAFC" />
                              <text x={plotX0 - 7} y={ty + 3} textAnchor="end" fontSize="8" fill="#F8FAFC" fontFamily="Arial,sans-serif">{yv.toFixed(1)}</text>
                            </g>
                          );
                        })}
                        {/* Design point red markers with replicate count */}
                        {Array.from(ptMap.values()).map((pt, i) => {
                          const xNorm = isMix ? pt.cx : (pt.cx + 1) / 2;
                          const yNorm = isMix ? pt.cy : (pt.cy + 1) / 2;
                          if (xNorm < -0.05 || xNorm > 1.05 || yNorm < -0.05 || yNorm > 1.05) return null;
                          const px = plotX0 + Math.max(0, Math.min(1, xNorm)) * plotW;
                          const py = plotY0 + (1 - Math.max(0, Math.min(1, yNorm))) * plotH;
                          return (
                            <g key={i}>
                              <circle cx={px} cy={py} r="4" fill="#DC2626" stroke="#111827" strokeWidth="1" />
                              {pt.count > 1 && (
                                <text x={px - 7} y={py + 3} textAnchor="end" fontSize="8.5" fontWeight="bold" fill="#111827" stroke="#FFFFFF" strokeWidth="2" paintOrder="stroke" fontFamily="Arial,sans-serif">
                                  {pt.count}
                                </text>
                              )}
                            </g>
                          );
                        })}
                        <text x={plotX0 + plotW / 2} y={276} textAnchor="middle" fill="#F8FAFC" fontSize="9.5" fontWeight="bold" fontFamily="Arial,sans-serif">
                          {safeX}: {fX?.name || ''} ({fX?.unit || ''})
                        </text>
                        <text x={14} y={plotY0 + plotH / 2} textAnchor="middle" fill="#F8FAFC" fontSize="9.5" fontWeight="bold" fontFamily="Arial,sans-serif" transform={`rotate(-90 14 ${plotY0 + plotH / 2})`}>
                          {safeY}: {fY?.name || ''} ({fY?.unit || ''})
                        </text>
                      </svg>
                    </div>

                    {/* Right-hand Factors Slice Controls */}
                    <div className="lg:col-span-3 m7-white-box border rounded-xl p-3 shadow-sm space-y-2.5 text-xs" style={{ color: '#0F172A' }}>
                      <div className="font-bold border-b border-slate-300 pb-1">Factors Tool</div>
                      <div className="text-[11px] font-mono space-y-1">
                        <div><strong>X1:</strong> {safeX} ({fX?.name})</div>
                        <div><strong>X2:</strong> {safeY} ({fY?.name})</div>
                      </div>
                      {otherFactors.length > 0 && (
                        <div className="space-y-2 pt-1 border-t border-slate-300">
                          <div className="text-[10px] font-bold uppercase text-slate-600">Actual Factor Slices</div>
                          {otherFactors.map((f) => {
                            const cv = effectiveSlice[f.code] ?? 0;
                            const actVal = isMix ? cv * activeStudy.mixtureTotal : f.low + ((cv + 1) / 2) * (f.high - f.low);
                            return (
                              <div key={f.code} className="space-y-0.5">
                                <div className="flex justify-between text-[10px] font-mono">
                                  <span>{f.code}: {f.name}</span>
                                  <strong>{fmt(actVal, 2)}</strong>
                                </div>
                                <input
                                  type="range"
                                  min={isMix ? 0 : -1}
                                  max={1}
                                  step={0.05}
                                  value={cv}
                                  onChange={(e) => setSliceCoded((prev) => ({ ...prev, [f.code]: Number(e.target.value) }))}
                                  className="w-full accent-sky-600"
                                />
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="m7-white-box border rounded-xl px-4 py-3 text-[11.5px] leading-relaxed shadow-sm" style={{ color: '#0F172A' }}>
                    <strong>Simple Interpretation & Conclusion (2D Contour):</strong> This map shows how changing <strong>{safeX} ({fX?.name})</strong> and <strong>{safeY} ({fY?.name})</strong> together pushes <strong>{activeResponse.name}</strong> from its lowest predicted zone of <strong>{fmt(surfaceData.zMin, 2)} {activeResponse.unit}</strong> (cool/dark end of color bar) up to its highest zone of <strong>{fmt(surfaceData.zMax, 2)} {activeResponse.unit}</strong> (bright/warm end of color bar). Curved or tilted color bands mean the two factors interact with each other—changing one factor alters how strongly the other works. Red dots mark where your actual lab runs were performed (numbers show replicate runs at that point). To hit your target goal (<strong>{activeResponse.goal}</strong>), move into the matching color zone and confirm using the <strong>Optimize & Confirm</strong> tab.
                  </div>
                </div>
              );
            })()}

            {/* 7. 3D SURFACE */}
            {rightTab === 'surface3d' && surfaceData && activeResponse && (() => {
              const fX = activeStudy.factors.find((f) => f.code === safeX);
              const fY = activeStudy.factors.find((f) => f.code === safeY);
              const otherFactors = activeStudy.factors.filter((f) => f.code !== safeX && f.code !== safeY);
              const { n, zGrid, zMin, zMax } = surfaceData;
              const zSpan = Math.max(1e-6, zMax - zMin);
              const floorZ = -0.78;
              const topZ = 0.72;
              const zHeight = topZ - floorZ;

              const proj3D = (x: number, y: number, zNorm: number) => {
                // x, y in [-1, 1], zNorm in [floorZ, topZ]
                const rx = x * Math.cos(rotYaw) - y * Math.sin(rotYaw);
                const ry = x * Math.sin(rotYaw) + y * Math.cos(rotYaw);
                const sy = ry * Math.sin(rotPitch) - zNorm * Math.cos(rotPitch);
                // True rotated depth (larger = closer to viewer)
                const depth = ry * Math.cos(rotPitch) + zNorm * Math.sin(rotPitch);
                return { sx: 270 + rx * 128, sy: 196 + sy * 110, depth };
              };

              const zToNorm = (zVal: number) => floorZ + 0.25 + ((zVal - zMin) / zSpan) * (zHeight - 0.30);

              // Find peak & valley grid cells for summary paragraph
              let peakVal = -Infinity, peakX = 0, peakY = 0;
              let lowVal = Infinity, lowX = 0, lowY = 0;
              for (let yi = 0; yi < n; yi++) {
                for (let xi = 0; xi < n; xi++) {
                  const zv = zGrid[yi][xi];
                  const xv = fX ? fX.low + (xi / (n - 1)) * (fX.high - fX.low) : xi;
                  const yv = fY ? fY.low + (yi / (n - 1)) * (fY.high - fY.low) : yi;
                  if (zv > peakVal) { peakVal = zv; peakX = xv; peakY = yv; }
                  if (zv < lowVal) { lowVal = zv; lowX = xv; lowY = yv; }
                }
              }

              // Corners of 3D bounding box
              const c = {
                b00: proj3D(-1, -1, floorZ), b10: proj3D(1, -1, floorZ),
                b11: proj3D(1, 1, floorZ), b01: proj3D(-1, 1, floorZ),
                t00: proj3D(-1, -1, topZ), t10: proj3D(1, -1, topZ),
                t11: proj3D(1, 1, topZ), t01: proj3D(-1, 1, topZ),
              };
              const backWalls = [
                { pts: `${c.b00.sx},${c.b00.sy} ${c.b10.sx},${c.b10.sy} ${c.t10.sx},${c.t10.sy} ${c.t00.sx},${c.t00.sy}`, d: (c.b00.depth + c.b10.depth) / 2 },
                { pts: `${c.b10.sx},${c.b10.sy} ${c.b11.sx},${c.b11.sy} ${c.t11.sx},${c.t11.sy} ${c.t10.sx},${c.t10.sy}`, d: (c.b10.depth + c.b11.depth) / 2 },
                { pts: `${c.b11.sx},${c.b11.sy} ${c.b01.sx},${c.b01.sy} ${c.t01.sx},${c.t01.sy} ${c.t11.sx},${c.t11.sy}`, d: (c.b11.depth + c.b01.depth) / 2 },
                { pts: `${c.b01.sx},${c.b01.sy} ${c.b00.sx},${c.b00.sy} ${c.t00.sx},${c.t00.sy} ${c.t01.sx},${c.t01.sy}`, d: (c.b01.depth + c.b00.depth) / 2 },
              ].sort((a, b) => a.d - b.d).slice(0, 2);

              // Floor contour projection (subtle low-resolution tiles for speed & clarity)
              const floorQuads: Array<{ pts: string; color: string }> = [];
              const stepF = 2;
              for (let yi = 0; yi < n - stepF; yi += stepF) {
                for (let xi = 0; xi < n - stepF; xi += stepF) {
                  const x0 = -1 + (2 * xi) / (n - 1);
                  const x1 = -1 + (2 * (xi + stepF)) / (n - 1);
                  const y0 = -1 + (2 * yi) / (n - 1);
                  const y1 = -1 + (2 * (yi + stepF)) / (n - 1);
                  const p1 = proj3D(x0, y0, floorZ);
                  const p2 = proj3D(x1, y0, floorZ);
                  const p3 = proj3D(x1, y1, floorZ);
                  const p4 = proj3D(x0, y1, floorZ);
                  const avgZ = (zGrid[yi][xi] + zGrid[yi][xi + stepF] + zGrid[yi + stepF][xi + stepF] + zGrid[yi + stepF][xi]) / 4;
                  const frac = Math.max(0, Math.min(1, (avgZ - zMin) / zSpan));
                  floorQuads.push({
                    pts: `${p1.sx},${p1.sy} ${p2.sx},${p2.sy} ${p3.sx},${p3.sy} ${p4.sx},${p4.sy}`,
                    color: mapPaletteColor(frac, palette),
                  });
                }
              }

              // Main 3D surface polygons sorted by true camera depth
              const quads: Array<{ depth: number; pts: string; color: string }> = [];
              for (let yi = 0; yi < n - 1; yi++) {
                for (let xi = 0; xi < n - 1; xi++) {
                  const x0 = -1 + (2 * xi) / (n - 1);
                  const x1 = -1 + (2 * (xi + 1)) / (n - 1);
                  const y0 = -1 + (2 * yi) / (n - 1);
                  const y1 = -1 + (2 * (yi + 1)) / (n - 1);
                  const p1 = proj3D(x0, y0, zToNorm(zGrid[yi][xi]));
                  const p2 = proj3D(x1, y0, zToNorm(zGrid[yi][xi + 1]));
                  const p3 = proj3D(x1, y1, zToNorm(zGrid[yi + 1][xi + 1]));
                  const p4 = proj3D(x0, y1, zToNorm(zGrid[yi + 1][xi]));
                  const avgZ = (zGrid[yi][xi] + zGrid[yi][xi + 1] + zGrid[yi + 1][xi + 1] + zGrid[yi + 1][xi]) / 4;
                  const frac = Math.max(0, Math.min(1, (avgZ - zMin) / zSpan));
                  const depth = (p1.depth + p2.depth + p3.depth + p4.depth) / 4;
                  quads.push({
                    depth,
                    pts: `${p1.sx},${p1.sy} ${p2.sx},${p2.sy} ${p3.sx},${p3.sy} ${p4.sx},${p4.sy}`,
                    color: mapPaletteColor(frac, palette),
                  });
                }
              }
              quads.sort((a, b) => a.depth - b.depth);

              // Actual design points projected in 3D
              const designDots = activeStudy.runs
                .filter((r) => !r.disabled && r.responses[activeResponse.id] != null)
                .map((r) => {
                  const xC = Math.max(-1, Math.min(1, r.coded[safeX] ?? 0));
                  const yC = Math.max(-1, Math.min(1, r.coded[safeY] ?? 0));
                  const val = Number(r.responses[activeResponse.id]);
                  const zN = Math.max(floorZ, Math.min(topZ, zToNorm(val)));
                  return {
                    runOrder: r.runOrder,
                    val,
                    pt: proj3D(xC, yC, zN),
                    floorPt: proj3D(xC, yC, floorZ),
                  };
                });

              // Z-axis vertical corner (pick leftmost back corner for clean ticks)
              const zTicks = [0, 0.25, 0.5, 0.75, 1];
              const xyTicks = [0, 0.5, 1];

              return (
                <div className="space-y-3">
                  {/* Top Controls */}
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
                    <div className="flex flex-wrap items-center gap-2">
                      <select value={safeX} onChange={(e) => setXFactor(e.target.value)} className="bg-slate-900 border border-slate-700 rounded px-2 py-1 text-amber-300">
                        {activeStudy.factors.map((f) => <option key={f.code} value={f.code}>X1: {f.code}</option>)}
                      </select>
                      <select value={safeY} onChange={(e) => setYFactor(e.target.value)} className="bg-slate-900 border border-slate-700 rounded px-2 py-1 text-cyan-300">
                        {activeStudy.factors.map((f) => <option key={f.code} value={f.code}>X2: {f.code}</option>)}
                      </select>
                      <select value={palette} onChange={(e) => setPalette(e.target.value as DoeColorPalette)} className="bg-slate-900 border border-slate-700 rounded px-2 py-1">
                        <option value="VIRIDIS">Viridis</option>
                        <option value="PLASMA">Plasma</option>
                        <option value="CIVIDIS">Cividis</option>
                      </select>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => { setRotYaw(0.72); setRotPitch(0.48); }}
                        className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-200 flex items-center gap-1"
                      >
                        <RotateCcw className="w-3 h-3" /> Reset View
                      </button>
                      <button
                        onClick={() => downloadSvgAsPng('m7-surface3d-svg', `${activeResponse.name} — 3D Surface (${safeX} × ${safeY})`, `${activeStudy.doe_id}_3d_surface_${safeX}_${safeY}`)}
                        className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 border border-slate-600 text-amber-300 flex items-center gap-1"
                      >
                        <Download className="w-3 h-3" /> PNG
                      </button>
                    </div>
                  </div>

                  {/* White Publication 3D Card + Color Legend + Factors Tool */}
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
                    <div className="lg:col-span-9 m7-white-box border rounded-xl p-3.5 shadow-sm space-y-2" style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}>
                      <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                        <div>
                          <div className="text-sm font-bold" style={{ color: '#0F172A' }}>
                            3D Response Surface — {activeResponse.name} ({activeResponse.unit})
                          </div>
                          <div className="text-[10.5px] font-mono" style={{ color: '#475569' }}>
                            Drag anywhere inside the graph to rotate 360° · Red dots = experimental lab runs · Floor = 2D contour projection
                          </div>
                        </div>
                      </div>

                      <div className="flex items-stretch gap-2">
                        <svg
                          id="m7-surface3d-svg"
                          viewBox="0 0 540 370"
                          className="w-full h-[380px] m7-white-svg border border-slate-300 rounded-lg cursor-grab active:cursor-grabbing select-none"
                          style={{ backgroundColor: '#FFFFFF' }}
                          onMouseDown={(e) => setDragging({ x: e.clientX, y: e.clientY })}
                          onMouseMove={(e) => {
                            if (!dragging) return;
                            setRotYaw((v) => v + (e.clientX - dragging.x) * 0.01);
                            setRotPitch((v) => Math.max(0.18, Math.min(1.25, v + (e.clientY - dragging.y) * 0.01)));
                            setDragging({ x: e.clientX, y: e.clientY });
                          }}
                          onMouseUp={() => setDragging(null)}
                          onMouseLeave={() => setDragging(null)}
                        >
                          {/* Back Walls */}
                          {backWalls.map((w, idx) => (
                            <polygon key={idx} points={w.pts} fill="#F8FAFC" stroke="#94A3B8" strokeWidth="0.9" />
                          ))}

                          {/* Horizontal Z gridlines across back wall */}
                          {zTicks.map((t) => {
                            const zn = floorZ + t * zHeight;
                            const pA = proj3D(-1, -1, zn);
                            const pB = proj3D(1, -1, zn);
                            const pC = proj3D(1, 1, zn);
                            const pD = proj3D(-1, 1, zn);
                            return (
                              <g key={t}>
                                <polyline points={`${pA.sx},${pA.sy} ${pB.sx},${pB.sy} ${pC.sx},${pC.sy} ${pD.sx},${pD.sy}`} fill="none" stroke="#CBD5E1" strokeWidth="0.6" strokeDasharray="3,2" />
                              </g>
                            );
                          })}

                          {/* Floor Contour Projection */}
                          <g opacity="0.62">
                            {floorQuads.map((fq, i) => (
                              <polygon key={i} points={fq.pts} fill={fq.color} stroke="none" />
                            ))}
                          </g>

                          {/* Crisp Floor Bounding Box */}
                          <polygon
                            points={`${c.b00.sx},${c.b00.sy} ${c.b10.sx},${c.b10.sy} ${c.b11.sx},${c.b11.sy} ${c.b01.sx},${c.b01.sy}`}
                            fill="none"
                            stroke="#0F172A"
                            strokeWidth="1.3"
                          />

                          {/* Vertical Box Edges */}
                          <line x1={c.b00.sx} y1={c.b00.sy} x2={c.t00.sx} y2={c.t00.sy} stroke="#64748B" strokeWidth="0.9" />
                          <line x1={c.b10.sx} y1={c.b10.sy} x2={c.t10.sx} y2={c.t10.sy} stroke="#64748B" strokeWidth="0.9" />
                          <line x1={c.b11.sx} y1={c.b11.sy} x2={c.t11.sx} y2={c.t11.sy} stroke="#64748B" strokeWidth="0.9" />
                          <line x1={c.b01.sx} y1={c.b01.sy} x2={c.t01.sx} y2={c.t01.sy} stroke="#64748B" strokeWidth="0.9" />

                          {/* 3D Surface Mesh (True Depth-Sorted) */}
                          {quads.map((q, i) => (
                            <polygon key={i} points={q.pts} fill={q.color} stroke="#1E293B" strokeWidth="0.32" fillOpacity="0.96" />
                          ))}

                          {/* Actual Design Points + Drop Stems */}
                          {designDots.map((dotPt) => (
                            <g key={dotPt.runOrder}>
                              <line x1={dotPt.floorPt.sx} y1={dotPt.floorPt.sy} x2={dotPt.pt.sx} y2={dotPt.pt.sy} stroke="#DC2626" strokeWidth="0.7" strokeDasharray="2,2" opacity="0.6" />
                              <circle cx={dotPt.pt.sx} cy={dotPt.pt.sy} r="3.6" fill="#DC2626" stroke="#FFFFFF" strokeWidth="0.9">
                                <title>{`Run #${dotPt.runOrder}: ${fmt(dotPt.val, 2)} ${activeResponse.unit}`}</title>
                              </circle>
                            </g>
                          ))}

                          {/* Z-Axis Ticks & Label (leftmost vertical edge) */}
                          {zTicks.map((t) => {
                            const zn = floorZ + t * zHeight;
                            const zVal = zMin + (t * 0.9) * zSpan;
                            const p = proj3D(-1, -1, zn);
                            return (
                              <g key={t}>
                                <line x1={p.sx - 5} y1={p.sy} x2={p.sx} y2={p.sy} stroke="#0F172A" strokeWidth="1" />
                                <text x={p.sx - 8} y={p.sy + 3} textAnchor="end" fontSize="9" fill="#0F172A" fontFamily="Arial,sans-serif">{zVal.toFixed(1)}</text>
                              </g>
                            );
                          })}
                          {(() => {
                            const zp = proj3D(-1, -1, (floorZ + topZ) / 2);
                            return (
                              <text x={zp.sx - 44} y={zp.sy} textAnchor="middle" fontSize="10" fontWeight="bold" fill="#0F172A" fontFamily="Arial,sans-serif" transform={`rotate(-90 ${zp.sx - 44} ${zp.sy})`}>
                                {activeResponse.name} ({activeResponse.unit})
                              </text>
                            );
                          })()}

                          {/* X1 Axis Ticks & Title */}
                          {xyTicks.map((t) => {
                            const xC = -1 + 2 * t;
                            const xVal = fX ? fX.low + t * (fX.high - fX.low) : xC;
                            const p = proj3D(xC, -1, floorZ);
                            return (
                              <text key={t} x={p.sx} y={p.sy + 14} textAnchor="middle" fontSize="9" fill="#0F172A" fontFamily="Arial,sans-serif">{xVal.toFixed(1)}</text>
                            );
                          })}
                          {(() => {
                            const xp = proj3D(0, -1, floorZ);
                            return (
                              <text x={xp.sx} y={xp.sy + 28} textAnchor="middle" fontSize="10.5" fontWeight="bold" fill="#0F172A" fontFamily="Arial,sans-serif">
                                {safeX}: {fX?.name || ''} ({fX?.unit || ''})
                              </text>
                            );
                          })()}

                          {/* X2 Axis Ticks & Title */}
                          {xyTicks.map((t) => {
                            const yC = -1 + 2 * t;
                            const yVal = fY ? fY.low + t * (fY.high - fY.low) : yC;
                            const p = proj3D(1, yC, floorZ);
                            return (
                              <text key={t} x={p.sx + 10} y={p.sy + 10} textAnchor="start" fontSize="9" fill="#0F172A" fontFamily="Arial,sans-serif">{yVal.toFixed(1)}</text>
                            );
                          })}
                          {(() => {
                            const yp = proj3D(1, 0, floorZ);
                            return (
                              <text x={yp.sx + 26} y={yp.sy + 24} textAnchor="start" fontSize="10.5" fontWeight="bold" fill="#0F172A" fontFamily="Arial,sans-serif">
                                {safeY}: {fY?.name || ''} ({fY?.unit || ''})
                              </text>
                            );
                          })()}
                        </svg>

                        {/* Vertical Min -> Max Legend beside 3D Plot */}
                        <div className="flex flex-col items-center justify-center gap-1 px-2 py-2 border border-slate-300 rounded bg-slate-100 shrink-0 text-[9px] font-mono" style={{ color: '#0F172A' }}>
                          <span className="font-bold">MAX</span>
                          <span>{fmt(zMax, 1)}</span>
                          <span
                            className="w-4 h-40 border border-slate-700 rounded-[2px]"
                            style={{ background: `linear-gradient(180deg, ${mapPaletteColor(1, palette)}, ${mapPaletteColor(0.67, palette)}, ${mapPaletteColor(0.33, palette)}, ${mapPaletteColor(0, palette)})` }}
                          />
                          <span>{fmt(zMin, 1)}</span>
                          <span className="font-bold">MIN</span>
                        </div>
                      </div>
                    </div>

                    {/* Right-hand Factors Tool */}
                    <div className="lg:col-span-3 m7-white-box border rounded-xl p-3.5 shadow-sm space-y-2.5 text-xs" style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}>
                      <div className="font-bold border-b border-slate-300 pb-1">3D Factors Tool</div>
                      <div className="text-[11px] font-mono space-y-1">
                        <div><strong>X1:</strong> {safeX} ({fX?.name})</div>
                        <div><strong>X2:</strong> {safeY} ({fY?.name})</div>
                        <div><strong>Z:</strong> {activeResponse.name}</div>
                      </div>
                      {otherFactors.length > 0 && (
                        <div className="space-y-2 pt-2 border-t border-slate-300">
                          <div className="text-[10px] font-bold uppercase">Hold Other Factors At</div>
                          {otherFactors.map((f) => {
                            const cv = effectiveSlice[f.code] ?? 0;
                            const actVal = isMix ? cv * activeStudy.mixtureTotal : f.low + ((cv + 1) / 2) * (f.high - f.low);
                            return (
                              <div key={f.code} className="space-y-0.5">
                                <div className="flex justify-between text-[10px] font-mono">
                                  <span>{f.code}: {f.name}</span>
                                  <strong>{fmt(actVal, 2)}</strong>
                                </div>
                                <input
                                  type="range"
                                  min={isMix ? 0 : -1}
                                  max={1}
                                  step={0.05}
                                  value={cv}
                                  onChange={(e) => setSliceCoded((prev) => ({ ...prev, [f.code]: Number(e.target.value) }))}
                                  className="w-full accent-sky-600"
                                />
                              </div>
                            );
                          })}
                        </div>
                      )}
                      <div className="pt-2 border-t border-slate-300 text-[10px] font-mono space-y-0.5">
                        <div><strong>Peak:</strong> {fmt(peakVal, 2)} {activeResponse.unit}</div>
                        <div>at {safeX}={fmt(peakX, 2)}, {safeY}={fmt(peakY, 2)}</div>
                        <div className="pt-1"><strong>Valley:</strong> {fmt(lowVal, 2)} {activeResponse.unit}</div>
                        <div>at {safeX}={fmt(lowX, 2)}, {safeY}={fmt(lowY, 2)}</div>
                      </div>
                    </div>
                  </div>

                  {/* Deep Plain-English Experimental Conclusion */}
                  <div className="m7-white-box border rounded-xl px-4 py-3 text-[11.5px] leading-relaxed shadow-sm" style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}>
                    <strong>Simple Interpretation & Conclusion (3D Surface):</strong> This 3D surface shows the full landscape of how <strong>{safeX} ({fX?.name})</strong> and <strong>{safeY} ({fY?.name})</strong> work together to shape <strong>{activeResponse.name} ({activeResponse.unit})</strong>. The highest peak reaches <strong>{fmt(peakVal, 2)} {activeResponse.unit}</strong> around <strong>{safeX} = {fmt(peakX, 2)} {fX?.unit}</strong> and <strong>{safeY} = {fmt(peakY, 2)} {fY?.unit}</strong>, while the lowest valley drops to <strong>{fmt(lowVal, 2)} {activeResponse.unit}</strong> around <strong>{safeX} = {fmt(lowX, 2)} {fX?.unit}</strong> and <strong>{safeY} = {fmt(lowY, 2)} {fY?.unit}</strong>. Notice the colored flat shadow on the floor (the 2D contour projection) and the red dots showing where your real lab experiments sit. A curved dome or saddle means there is a clear sweet-spot interaction—adjust the slice sliders on the right or drag the graph to inspect hidden angles, then verify your target goal (<strong>{activeResponse.goal}</strong>) in <strong>Optimize & Confirm</strong>.
                  </div>
                </div>
              );
            })()}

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

                <svg viewBox="0 0 360 280" className="w-full max-w-[520px] mx-auto block border border-slate-300 rounded-xl shadow-sm bg-white">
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
                  <text x="170" y="262" fill="#111827" fontSize="10" fontFamily="monospace">{safeX}</text>
                  <text x="12" y="135" fill="#111827" fontSize="10" fontFamily="monospace">{safeY}</text>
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

      {/* Safe Universal DoE Data Import & Reproducible Script Exporter */}
      {showCsvModal && (
        <M7UniversalImportModal
          activeStudy={activeStudy}
          onClose={() => setShowCsvModal(false)}
          onImportCsvRows={(rows, matchBy, orderValues) => {
            updateStudy((s) => {
              const orderedTargets = [...s.runs].sort((a, b) =>
                matchBy === 'std' ? a.stdOrder - b.stdOrder : a.runOrder - b.runOrder
              );
              const byKey = new Map<number, number[]>();
              if (orderValues && orderValues.length === rows.length) {
                rows.forEach((vals, idx) => {
                  const key = Math.round(orderValues[idx]);
                  if (Number.isFinite(key)) byKey.set(key, vals);
                });
              }
              return {
                ...s,
                runs: s.runs.map((r) => {
                  const key = matchBy === 'std' ? r.stdOrder : r.runOrder;
                  const seqIdx = orderedTargets.findIndex((t) => t.stdOrder === r.stdOrder);
                  const vals = orderValues && byKey.size > 0 ? byKey.get(key) : rows[seqIdx];
                  if (!vals) return r;
                  const nextResp = { ...r.responses };
                  const offset = Math.max(0, vals.length - s.responses.length);
                  s.responses.forEach((res, j) => {
                    const v = vals[offset + j];
                    if (Number.isFinite(v)) nextResp[res.id] = v;
                  });
                  return { ...r, responses: nextResp };
                }),
              };
            });
          }}
          onImportJsonStudy={(study) => {
            const nextId = `DOE-${assessment.studies.length + 1}`;
            const imported = analyzeFullStudy({
              ...study,
              doe_id: nextId,
              timestamp: new Date().toISOString(),
              locked_for_downstream: false,
            });
            setActiveRespId(imported.responses[0]?.id || 'r1');
            setXFactor(imported.factors[0]?.code || 'A');
            setYFactor(imported.factors[1]?.code || 'B');
            commitAssessment({
              ...assessment,
              studies: [...assessment.studies, imported],
              active_doe_id: imported.doe_id,
            });
          }}
        />
      )}
    </div>
  );
};

export default Module7DoeWorkbench;
