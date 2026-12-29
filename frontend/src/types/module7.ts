export type DoeDesignFamily =
  | 'FULL_FACTORIAL'
  | 'FRACTIONAL_FACTORIAL'
  | 'PLACKETT_BURMAN'
  | 'DEFINITIVE_SCREENING'
  | 'CCD'
  | 'BOX_BEHNKEN'
  | 'SIMPLEX_CENTROID'
  | 'SIMPLEX_LATTICE'
  | 'D_OPTIMAL'
  | 'I_OPTIMAL';

export type DoeStudyStage =
  | 'SCREENING'
  | 'RSM_OPTIMIZATION'
  | 'MIXTURE'
  | 'ROBUSTNESS';

export type CcdAlphaType =
  | 'rotatable'
  | 'face'
  | 'spherical'
  | 'orthogonal'
  | 'practical';

export type DoeModelOrder =
  | 'MEAN'
  | 'LINEAR'
  | 'TWO_FI'
  | 'QUADRATIC'
  | 'SPECIAL_CUBIC';

export type DoeTransform =
  | 'NONE'
  | 'LN'
  | 'SQRT'
  | 'INVERSE'
  | 'INVERSE_SQRT';

export type DoeColorPalette = 'VIRIDIS' | 'PLASMA' | 'CIVIDIS';

export type OptimizationGoal = 'MAXIMIZE' | 'MINIMIZE' | 'TARGET' | 'IN_RANGE';

export interface DoeFactorDef {
  id: string;
  code: string; // A, B, C, ...
  name: string;
  unit: string;
  low: number;
  high: number;
  type: 'NUMERIC' | 'MIXTURE' | 'CATEGORICAL' | 'DISCRETE';
  levels?: string[]; // for CATEGORICAL factors (e.g. ['Tween 80', 'Poloxamer 188'])
  discreteValues?: number[]; // for DISCRETE numeric factors (e.g. [100, 200, 400])
}

export interface DoeResponseDef {
  id: string;
  name: string;
  unit: string;
  goal: OptimizationGoal;
  lowerLimit: number;
  upperLimit: number;
  target?: number;
  weight: number; // 0.1 - 10
  importance: 1 | 2 | 3 | 4 | 5;
  transform: DoeTransform;
  selectedModel: DoeModelOrder;
  excludedTerms: string[];
}

export type DoePointType =
  | 'Factorial'
  | 'Axial'
  | 'Center'
  | 'Edge'
  | 'Vertex'
  | 'Binary'
  | 'Centroid'
  | 'Check'
  | 'Optimal'
  | 'Screening'
  | 'DSD';

export interface DoeRunRow {
  stdOrder: number;
  runOrder: number;
  block: number;
  pointType: DoePointType;
  coded: Record<string, number>; // keyed by factor code (A, B, C...)
  actual: Record<string, number>; // keyed by factor code
  responses: Record<string, number | null>; // keyed by response id
  disabled?: boolean;
}

export interface AnovaRow {
  source: string;
  ss: number;
  df: number;
  ms: number;
  fValue: number | null;
  pValue: number | null;
  significant: boolean;
}

export interface CoefficientRow {
  term: string;
  estimateCoded: number;
  se: number;
  tValue: number;
  pValue: number;
  ciLow: number;
  ciHigh: number;
  vif: number;
}

export interface DiagnosticCaseRow {
  runOrder: number;
  stdOrder: number;
  actual: number;
  predicted: number;
  residual: number;
  leverage: number;
  studentizedResid: number;
  cooksD: number;
  dffits: number;
  flagged: boolean;
}

export interface BoxCoxPoint {
  lambda: number;
  lnSse: number;
}

export interface SequentialSsRow {
  source: string;
  ss: number;
  df: number;
  ms: number;
  fValue: number | null;
  pValue: number | null;
  note?: string;
}

export interface FitSummaryRow {
  order: DoeModelOrder;
  label: string;
  termCount: number;
  dfResid: number;
  stdDev: number;
  r2: number;
  adjR2: number;
  predR2: number;
  press: number;
  aicc: number;
  bic: number;
  adeqPrecision: number;
  sequentialPValue?: number | null;
  lofPValue: number | null;
  aliased: boolean;
  recommended: boolean;
}

export interface EffectItem {
  term: string;
  codedCoef: number;
  absEffect: number;
  tValue: number;
  pValue: number;
  positive: boolean;
  selected: boolean;
}

export interface ResponseAnalysisResult {
  responseId: string;
  responseName: string;
  transform: DoeTransform;
  selectedModel: DoeModelOrder;
  terms: string[];
  fitSummary: FitSummaryRow[];
  sequentialSs?: SequentialSsRow[];
  anova: AnovaRow[];
  modelF: number | null;
  modelP: number | null;
  lofF: number | null;
  lofP: number | null;
  r2: number;
  adjR2: number;
  predR2: number;
  press: number;
  aicc: number;
  bic: number;
  stdDev: number;
  mean: number;
  cvPct: number;
  adeqPrecision: number;
  maxMinRatio: number;
  recommendTransform: boolean;
  coefficients: CoefficientRow[];
  codedEquation: string;
  actualEquation: string;
  effects: EffectItem[];
  diagnostics: DiagnosticCaseRow[];
  boxCoxCurve: BoxCoxPoint[];
  boxCoxBestLambda: number;
  boxCoxCiLow: number;
  boxCoxCiHigh: number;
  boxCoxCiThreshold?: number;
  currentLambda?: number;
  boxCoxRecommendation: string;
  cooksThreshold: number;
  leverageThreshold: number;
  hasBlocks?: boolean;
  blockSs?: number;
  blockDf?: number;
  warnings: string[];
}

export interface OptimizationSolution {
  rank: number;
  coded: Record<string, number>;
  actual: Record<string, number>;
  predicted: Record<string, number>;
  desirabilities: Record<string, number>;
  overallDesirability: number;
  poeScorePct?: number; // Robustness stability score (0-100%)
}

export interface IntervalPrediction {
  responseId: string;
  responseName: string;
  predictedMean: number;
  seMean: number;
  ciLow: number;
  ciHigh: number;
  piLow: number;
  piHigh: number;
  tiLow: number;
  tiHigh: number;
}

export interface ConfirmationCheck {
  responseId: string;
  responseName: string;
  predictedMean: number;
  piLow: number;
  piHigh: number;
  observedValues: number[];
  observedMean: number | null;
  relErrorPct: number | null;
  status: 'PENDING' | 'PASS' | 'FAIL';
}

export interface DesignTermCorrelation {
  terms: string[];
  matrix: number[][]; // Pearson correlation r in [-1, 1]
}

export interface DesignEvaluationSummary {
  nRuns: number;
  nFactors: number;
  alphaValue: number;
  deltaSigma: number;
  minPowerPct: number;
  avgPowerPct: number;
  conditionNumber: number;
  dEfficiency: number;
  iEfficiency: number;
  maxVif: number;
  aliasNotes: string[];
  termPowers: Array<{ term: string; powerPct: number; vif: number }>;
  fdsCurve: Array<{ fraction: number; sePred: number }>;
  termCorrelation: DesignTermCorrelation;
}

export interface DesignSpaceOverlayResult {
  xFactor: string;
  yFactor: string;
  gridSize: number;
  feasibleCount: number;
  totalCount: number;
  feasiblePct: number;
  grid: boolean[][];
  minDesirabilityGrid: number[][];
}

export interface Module7Study {
  doe_id: string;
  label: string;
  stage: DoeStudyStage;
  timestamp: string;
  designFamily: DoeDesignFamily;
  ccdAlphaType: CcdAlphaType;
  centerPoints: number;
  replicates: number;
  mixtureTotal: number;
  evalDeltaSigma: number;
  factors: DoeFactorDef[];
  responses: DoeResponseDef[];
  runs: DoeRunRow[];
  evaluation: DesignEvaluationSummary;
  analyses: Record<string, ResponseAnalysisResult>;
  optimizationSolutions: OptimizationSolution[];
  confirmationSettings: Record<string, number>; // actual factor values
  confirmationRunsCount: number;
  confirmationChecks: ConfirmationCheck[];
  locked_for_downstream: boolean;
}

export interface Module7Assessment {
  studies: Module7Study[];
  active_doe_id: string;
  locked_doe_id?: string;
}
