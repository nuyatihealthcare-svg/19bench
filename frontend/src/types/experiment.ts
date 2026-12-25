export interface ModuleMeta {
  id: number;
  shortTitle: string;
  title: string;
  phase: 'Discovery' | 'Preformulation' | 'Formulation' | 'Analytical' | 'Performance' | 'Reporting';
  formulaTitle: string;
  formulaLatex: string;
  guideline: string;
  computeBadge?: 'Deterministic' | 'Queue Stub / Heuristic' | 'Interactive Simulator';
}

export interface ProblemScopeData {
  problemStatement: string;
  targetDisease: string;
  dosageForm: string;
  noveltyClaim: string;
  referenceNotes: string;
  uploadedRefNames: string[];
  noveltyScore: number;
  feasibilityScore: number;
  framingFlags: string[];
}

export interface SmilesData {
  smiles: string;
  compoundName: string;
  mw: number;
  logP: number;
  hbd: number;
  hba: number;
  tpsa: number;
  rotatableBonds: number;
  viewMode: '2D' | '3D';
}

export interface DockingRun {
  id: string;
  ligandId: string;
  proteinPdbId: string;
  gridCenter: string;
  exhaustiveness: number;
  status: 'Queued (Stub)' | 'Completed (Stub)';
  bindingAffinityKcal: number;
  rmsdUpper: number;
  keyInteractions: string;
}

export interface ToxicityAlert {
  id: string;
  category: string;
  pattern: string;
  risk: 'Low' | 'Moderate' | 'High';
  triggered: boolean;
  caveat: string;
}

export interface SolubilityEntry {
  id: string;
  medium: string;
  rawConc: number;
  unit: 'mg/mL' | 'ug/mL' | 'mM';
  mw: number;
  ph: number;
  tempC: number;
}

export interface CompatibilityRow {
  id: string;
  excipient: string;
  ratio: string;
  condition: string;
  physicalObs: string;
  assayRetentionPct: number;
  status: 'Compatible' | 'Caution' | 'Incompatible';
  notes: string;
}

export interface DoeRun {
  run: number;
  factors: Record<string, number>;
  responses: Record<string, number>;
}

export interface DoeData {
  factorNames: string[];
  responseNames: string[];
  runs: DoeRun[];
  targetResponse: string;
  goal: 'maximize' | 'minimize' | 'target';
  confirmationPredicted: number;
  confirmationObserved: number;
}

export interface NanoBatchData {
  batchName: string;
  drugMassMg: number;
  lipidMassMg: number;
  surfactantMassMg: number;
  aqueousVolumeMl: number;
  unentrappedDrugMg: number;
  overagePct: number;
  scaleFactor: number;
}

export interface CalibrationPoint {
  id: string;
  conc: number;
  absorbance: number;
  isUnknown?: boolean;
  label?: string;
}

export interface SpectrumPoint {
  x: number;
  y: number;
}

export interface ParticleSizeData {
  diametersNm: number[];
  imageName?: string;
  pixelScaleNmPerPx: number;
}

export interface DissolutionTimepoint {
  timeMin: number;
  testAbsOrPct: number;
  refPct: number;
}

export interface DissolutionData {
  mediumVolumeMl: number;
  sampleVolumeMl: number;
  doseMg: number;
  inputIsPct: boolean;
  timepoints: DissolutionTimepoint[];
}

export interface DisintegrationSimData {
  tabletHardnessN: number;
  porosityPct: number;
  disintegrantPct: number;
  mediumTempC: number;
  agitationRpm: number;
  coatingThicknessUm: number;
}

export interface DissolutionSimData {
  doseMg: number;
  solubilityMgMl: number;
  volumeMl: number;
  kRelease: number;
  exponentN: number;
  targetT50Min: number;
}

export interface OriginChartConfig {
  title: string;
  xLabel: string;
  yLabel: string;
  xScale: 'linear' | 'log';
  yScale: 'linear' | 'log';
  showErrorBars: boolean;
  preset: 'Nature' | 'ACS' | 'Elsevier' | 'Minimal';
  seriesSource: 'dissolution' | 'calibration' | 'ftir' | 'dsc';
}

export interface QuoteNote {
  id: string;
  stepId: number;
  category: 'Viva' | 'Manuscript' | 'Observation' | 'Audit';
  text: string;
  timestamp: string;
}

export interface ResearcherProfile {
  name: string;
  email: string;
  phone?: string;
  institute?: string;
  designation?: string;
  pinHash?: string;
  signedInAt?: string;
}

export interface ExperimentLedger {
  experiment_id: string;
  manual_id?: string;
  title: string;
  description?: string;
  molecule_name: string;
  updated_at: string;
  m1: ProblemScopeData;
  m2: SmilesData;
  m3: DockingRun[];
  m4: ToxicityAlert[];
  m5: { mw: number; baselineMgMl: number; entries: SolubilityEntry[] };
  m6: CompatibilityRow[];
  m7: DoeData;
  m8: NanoBatchData;
  m9: CalibrationPoint[];
  m10: { outlierThresholdZ: number; notes: string };
  m11: { fileName: string; points: SpectrumPoint[]; minProminence: number };
  m12: { fileName: string; points: SpectrumPoint[]; sampleMassMg: number };
  m13: ParticleSizeData;
  m14: DissolutionData;
  m15: DisintegrationSimData;
  m16: DissolutionSimData;
  m17: OriginChartConfig;
  m18: { selectedTable: 'solubility' | 'compatibility' | 'dissolution' | 'kinetics'; caption: string };
  m19: QuoteNote[];
}

export interface LabManual {
  id: string;
  title: string;
  description: string;
  created_at: string;
  updated_at: string;
  experiments: ExperimentLedger[];
}

