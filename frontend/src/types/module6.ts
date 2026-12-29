export type CompatUnit = 'mg' | 'g' | 'ug' | 'mL' | 'uL';

export type CompatComponentRole =
  | 'API'
  | 'EXCIPIENT'
  | 'SOLVENT'
  | 'SOLUTE'
  | 'NANOCARRIER'
  | 'COFORMER'
  | 'BUFFER';

export type CompatConditionTier =
  | 'NOMINAL'
  | 'ELEVATED'
  | 'ACCELERATED'
  | 'OUT_OF_SCOPE';

export type CompatVerdict =
  | 'COMPATIBLE'
  | 'CAUTION'
  | 'INCOMPATIBLE'
  | 'INVALID_OUT_OF_SCOPE';

export interface CompatComponent {
  id: string;
  name: string;
  role: CompatComponentRole;
  source: 'PUBCHEM' | 'CHEMBL' | 'SMILES_LOCAL' | 'MODULE_1' | 'MODULE_2' | 'LIBRARY' | 'MANUAL';
  sourceId?: string;
  smiles: string;
  amount: number;
  unit: CompatUnit;
  massMg: number;
  wtPct: number;
  molesMmol: number;
  mw: number;
  clogp: number;
  meltingPointC: number;
  ph: number;
  densityGml: number;
  functionalGroups: string[];
}

export interface CompatConditionConfig {
  tier: CompatConditionTier;
  tempC: number | null;
  rhPct: number | null;
  ph: number | null;
  contactTimeDays: number;
  shearRpm: number;
  uvExposure: boolean;
  peroxideSpike: boolean;
  metalSpike: boolean;
  blankCalibrated: boolean;
  siteVerified: boolean;
}

export interface ArrheniusPoint {
  id: string;
  tempC: number;
  timeDays: number;
  retentionPct: number;
}

export interface CompatAnalyticalInputs {
  hplcRetentionPct: number | null;
  lcmsDegradantPct: number | null;
  pxrdObservation: string;
  ftirObservedShift: string;
  dscObservedShiftC: number | null;
  bioPerformanceNote: string;
  arrheniusPoints?: ArrheniusPoint[];
}

export interface PairwiseInteraction {
  aId: string;
  bId: string;
  aName: string;
  bName: string;
  riskScore: number; // 0 (safe) -> 100 (severe)
  compatScore: number; // 100 - riskScore
  severity: 'SAFE' | 'MODERATE' | 'SEVERE' | 'INCOMPATIBLE';
  rulesTriggered: string[];
  mechanism: string;
  mitigation: string;
  stoichWeight: number;
}

export interface FtirCurvePoint {
  wavenumber: number; // cm-1 (4000 -> 400)
  idealT: number; // % Transmittance
  mixtureT: number; // % Transmittance
}

export interface FtirAssignmentRow {
  wavenumberCm1: number;
  shiftedWavenumberCm1: number;
  deltaCm1: number;
  componentName: string;
  bondGroup: string;
  intensity: 'Strong' | 'Medium' | 'Weak' | 'Broad';
  status: 'UNCHANGED' | 'SHIFTED' | 'BROADENED' | 'DIMINISHED' | 'NEW_BAND';
  interpretation: string;
}

export interface DscCurvePoint {
  tempC: number;
  idealHeatFlow: number; // mW (endotherm negative)
  mixtureHeatFlow: number; // mW (endotherm negative)
}

export interface DscTempRow {
  tempC: number;
  idealMw: number;
  mixtureMw: number;
  deltaMw: number;
  event: string;
  interpretation: string;
}

export interface CompatDomainScores {
  physicochemical: number;
  molecularChemistry: number;
  thermodynamics: number;
  processEnvironment: number;
  analyticalScreening: number;
  biologicalPerformance: number;
}

export interface CompatStatsSummary {
  nPairs: number;
  meanScore: number;
  sdScore: number;
  minScore: number;
  maxScore: number;
  ci95Low: number;
  ci95High: number;
  stressSeries: Array<{ day: number; retentionPct: number; logRetention: number }>;
  linearitySlope: number;
  linearityIntercept: number;
  linearityR2: number;
  activationEnergyKjMol: number;
  projectedShelfLifeDays: number;
  predictedAssayRetentionPct: number;
  arrheniusMode: 'MEASURED_OLS' | 'ESTIMATED_PROXY';
  arrheniusR2: number | null;
  arrheniusSlope: number | null;
  arrheniusIntercept: number | null;
  arrheniusPlot: Array<{ invTKx1000: number; tempC: number; lnK: number; kDay: number }>;
  shelfLife25CLowDays: number;
  shelfLife25CHighDays: number;
}

export interface Module6Study {
  cs_id: string;
  label: string;
  timestamp: string;
  components: CompatComponent[];
  condition: CompatConditionConfig;
  analytical: CompatAnalyticalInputs;
  verdict: CompatVerdict;
  compatibilityScore: number; // 0..100
  scoreUncertainty: number; // ± points (shrinks with wet-lab & Arrhenius data)
  confidenceTier: 'SCREENING' | 'MODERATE' | 'CALIBRATED';
  eutecticDeltaTmC: number;
  refusalReasons: string[];
  domainScores: CompatDomainScores;
  pairwise: PairwiseInteraction[];
  ftirCurve: FtirCurvePoint[];
  ftirTable: FtirAssignmentRow[];
  dscCurve: DscCurvePoint[];
  dscTable: DscTempRow[];
  stats: CompatStatsSummary;
  conclusionSummary: string;
  recommendations: string[];
  wetLabChecklist: string[];
  provenance: 'ESTIMATED / SIMULATED' | 'MIXED (ESTIMATED + WET-LAB)';
  locked_for_downstream: boolean;
}

export interface Module6Assessment {
  studies: Module6Study[];
  active_cs_id: string;
  locked_cs_id?: string;
}
